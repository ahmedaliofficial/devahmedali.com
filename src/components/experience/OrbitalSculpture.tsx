'use client'

import Image from 'next/image'
import { useEffect, useRef, type RefObject } from 'react'

export type OpeningRenderer = 'fallback' | 'webgl' | 'canvas2d'
interface OrbitalWorld {
  resize(width: number, height: number): void
  render(progress: number, elapsed: number, pointerX: number, pointerY: number, impulse: number): void
  dispose(): void
}
interface Surface extends OrbitalWorld {
  canvas: HTMLCanvasElement
  kind: Exclude<OpeningRenderer, 'fallback'>
}

async function createGPU(canvas: HTMLCanvasElement): Promise<Surface | undefined> {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' })
  if (!context) return
  const [THREE, { createOrbitalWorld }] = await Promise.all([import('three'), import('./orbitalWorld')])
  const gl = new THREE.WebGLRenderer({ canvas, context, alpha: false, antialias: true })
  try {
    const world = createOrbitalWorld(gl)
    return {
      kind: 'webgl',
      canvas,
      resize(width, height) {
        gl.setSize(width, height, false)
        world.resize(width, height)
      },
      render: world.render,
      dispose() {
        world.dispose()
        gl.dispose()
        if (!context.isContextLost()) gl.forceContextLoss()
      },
    }
  } catch (error) {
    gl.dispose()
    gl.forceContextLoss()
    throw error
  }
}

async function createCPU(): Promise<Surface | undefined> {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) return
  const { createOrbitalCanvas } = await import('./orbitalCanvas')
  const world = createOrbitalCanvas(context)
  return {
    kind: 'canvas2d',
    canvas,
    resize(width, height) {
      canvas.width = width
      canvas.height = height
      world.resize(width, height)
    },
    render: world.render,
    dispose: world.dispose,
  }
}

interface Props {
  paused: boolean
  progress: RefObject<number>
  registerDraw: (request: (() => void) | null) => void
  onRenderer: (value: OpeningRenderer) => void
}

export default function OrbitalSculpture({ paused, progress, registerDraw, onRenderer }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const freeze = useRef(paused)
  const wake = useRef<(() => void) | null>(null)

  useEffect(() => {
    freeze.current = paused
    wake.current?.()
  }, [paused])

  useEffect(() => {
    const element = host.current
    const mount = layer.current
    if (!element || !mount) return
    let surface: Surface | undefined
    let frame = 0
    let previousTime = 0
    let elapsed = 0
    let x = 0
    let y = 0
    let targetX = 0
    let targetY = 0
    let pulse = 0
    let visible = true
    let version = 0
    let lostCanvas: HTMLCanvasElement | undefined

    const paint = (now: number) => {
      frame = 0
      if (!surface || !visible || document.hidden) return
      const dt = previousTime ? Math.min((now - previousTime) / 1000, 0.12) : 1 / 60
      previousTime = now
      if (!freeze.current) {
        elapsed += dt
        const follow = 1 - Math.exp(-12 * dt)
        x += (targetX - x) * follow
        y += (targetY - y) * follow
        pulse *= Math.exp(-3.4 * dt)
      }
      surface.render(progress.current, elapsed, x, y, pulse)
      if (!freeze.current) request()
      else previousTime = 0
    }
    function request() {
      if (surface && !frame && visible && !document.hidden) frame = requestAnimationFrame(paint)
    }
    const resize = () => {
      if (!surface) return
      const width = element.clientWidth,
        height = element.clientHeight
      if (!width || !height) return
      const maxPixels = surface.kind === 'canvas2d' ? 630000 : 1800000
      const scale = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(maxPixels / (width * height)))
      surface.resize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)))
      request()
    }
    function release() {
      if (!surface) return
      surface.canvas.removeEventListener('webglcontextlost', lost)
      surface.dispose()
      surface.canvas.remove()
      surface = undefined
    }
    const install = async (preferGPU: boolean) => {
      const build = ++version
      let next: Surface | undefined
      if (preferGPU) {
        const canvas = document.createElement('canvas')
        try {
          next = await createGPU(canvas)
        } catch {
          /* The 2D renderer can draw the same interaction. */
        }
      }
      if (build !== version) {
        next?.dispose()
        return
      }
      if (!next) {
        try {
          next = await createCPU()
        } catch {
          /* Keep the server-rendered artwork available. */
        }
      }
      if (build !== version) {
        next?.dispose()
        return
      }
      release()
      if (!next) {
        element.dataset.renderer = 'fallback'
        onRenderer('fallback')
        return
      }
      surface = next
      if (surface.kind === 'webgl') surface.canvas.addEventListener('webglcontextlost', lost)
      mount.appendChild(surface.canvas)
      resize()
      // Paint before replacing the photographic first frame.
      surface.render(progress.current, elapsed, x, y, pulse)
      element.dataset.renderer = surface.kind
      onRenderer(surface.kind)
      request()
    }
    function restored() {
      lostCanvas = undefined
      void install(true)
    }
    function lost(event: Event) {
      event.preventDefault()
      lostCanvas = event.currentTarget as HTMLCanvasElement
      lostCanvas.addEventListener('webglcontextrestored', restored, { once: true })
      void install(false)
    }
    const point = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect()
      const clamp = (n: number) => Math.max(-1, Math.min(1, n))
      targetX = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1)
      targetY = clamp(1 - ((event.clientY - rect.top) / rect.height) * 2)
    }
    const press = (event: PointerEvent) => {
      if (event.button > 0 || freeze.current) return
      point(event)
      pulse = 1
      request()
    }
    const leave = () => {
      targetX = 0
      targetY = 0
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
      previousTime = 0
    }
    const visibility = () => {
      if (document.hidden || !visible) stop()
      else request()
    }
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      visibility()
    })
    const sizing = new ResizeObserver(resize)
    intersection.observe(element)
    sizing.observe(element)
    wake.current = request
    registerDraw(request)
    element.addEventListener('pointermove', point, { passive: true })
    element.addEventListener('pointerdown', press, { passive: true })
    element.addEventListener('pointerleave', leave)
    element.addEventListener('pointercancel', leave)
    document.addEventListener('visibilitychange', visibility)
    void install(true)
    return () => {
      ++version
      stop()
      wake.current = null
      registerDraw(null)
      intersection.disconnect()
      sizing.disconnect()
      lostCanvas?.removeEventListener('webglcontextrestored', restored)
      element.removeEventListener('pointermove', point)
      element.removeEventListener('pointerdown', press)
      element.removeEventListener('pointerleave', leave)
      element.removeEventListener('pointercancel', leave)
      document.removeEventListener('visibilitychange', visibility)
      release()
      element.dataset.renderer = 'fallback'
    }
  }, [progress, registerDraw, onRenderer])

  return (
    <div ref={host} className="orbital-sculpture" data-renderer="fallback" aria-hidden="true">
      <picture className="orbital-poster">
        <source media="(max-aspect-ratio: 4/5)" srcSet="/media/orbital-portrait.webp" />
        <Image unoptimized fetchPriority="high" loading="eager" src="/media/orbital-landscape.webp" alt="" width={1440} height={900} />
      </picture>
      <div className="orbital-canvas" ref={layer} />
    </div>
  )
}

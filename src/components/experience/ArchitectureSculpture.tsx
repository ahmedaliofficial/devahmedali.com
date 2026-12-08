'use client'

import { useEffect, useRef, type RefObject } from 'react'
import type { WebGLRenderer } from 'three'
import ArchitectureFallback from './ArchitectureFallback'

export type ArchitectureAnchor = { x: number; y: number }

interface ArchitectureWorld {
  resize(width: number, height: number): void
  render(progress: number, elapsed: number, pointerX?: number, pointerY?: number): void
  getAnchor?(): ArchitectureAnchor
  dispose(): void
}

type ArchitectureSculptureProps = {
  progress: RefObject<number>
  paused: boolean
  registerDraw?: (request: (() => void) | null) => void
  onUnavailable?: () => void
  onAnchor?: (point: ArchitectureAnchor) => void
}

export default function ArchitectureSculpture({ progress, paused, registerDraw, onUnavailable, onAnchor }: ArchitectureSculptureProps) {
  const host = useRef<HTMLDivElement>(null)
  const poster = useRef<HTMLDivElement>(null)
  const freeze = useRef(paused)
  const wake = useRef<(() => void) | null>(null)

  useEffect(() => {
    freeze.current = paused
    wake.current?.()
  }, [paused])

  useEffect(() => {
    const elementNode = host.current
    const fallbackNode = poster.current
    if (!elementNode || !fallbackNode) return
    const element = elementNode
    const fallback = fallbackNode
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let renderer: WebGLRenderer | undefined
    let world: ArchitectureWorld | undefined
    let canvas: HTMLCanvasElement | undefined
    let context: WebGL2RenderingContext | null = null
    let cancelled = false
    let failed = false
    let visible = false
    let painted = false
    let frame = 0
    let lastPaint = 0
    let elapsed = 0
    let x = 0
    let y = 0
    let targetX = 0
    let targetY = 0

    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
      lastPaint = 0
    }
    const release = () => {
      stop()
      canvas?.removeEventListener('webglcontextlost', lost)
      world?.dispose()
      world = undefined
      renderer?.dispose()
      if (context && !context.isContextLost()) context.getExtension('WEBGL_lose_context')?.loseContext()
      renderer = undefined
      context = null
      canvas?.remove()
      canvas = undefined
    }
    const unavailable = () => {
      if (cancelled || failed) return
      failed = true
      element.dataset.renderer = 'fallback'
      fallback.style.opacity = '1'
      release()
      onUnavailable?.()
    }
    function lost(event: Event) {
      event.preventDefault()
      unavailable()
    }
    const running = () => !freeze.current && !preference.matches
    function schedule() {
      if (cancelled || failed || !world || !visible || document.hidden || frame) return
      frame = requestAnimationFrame(paint)
    }
    function paint(now: number) {
      frame = 0
      if (cancelled || failed || !world || !visible || document.hidden) return
      // Thirty actual renders per second keep the scene calm and cap GPU work.
      if (lastPaint && now - lastPaint < 1000 / 30) {
        schedule()
        return
      }
      const animated = running()
      const dt = lastPaint ? Math.min((now - lastPaint) / 1000, 0.08) : 0
      lastPaint = now
      if (animated) {
        elapsed += dt
        const follow = 1 - Math.exp(-7 * dt)
        x += (targetX - x) * follow
        y += (targetY - y) * follow
      }
      try {
        world.render(progress.current, elapsed, preference.matches ? 0 : x, preference.matches ? 0 : y)
        element.dataset.sceneProgress = progress.current.toFixed(4)
      } catch {
        unavailable()
        return
      }
      if (!painted && canvas) {
        painted = true
        canvas.style.visibility = 'visible'
        fallback.style.opacity = '0'
        element.dataset.renderer = 'webgl'
      }
      if (onAnchor && world.getAnchor) onAnchor(world.getAnchor())
      if (animated) schedule()
      else lastPaint = 0
    }
    const request = () => {
      const rect = element.getBoundingClientRect()
      visible = rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth
      if (document.hidden || !visible) stop()
      else schedule()
    }
    const resize = () => {
      if (!world || !renderer) return
      const width = element.clientWidth
      const height = element.clientHeight
      if (!width || !height) return
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1_400_000 / (width * height)))
      renderer.setDrawingBufferSize(Math.round(width), Math.round(height), ratio)
      world.resize(width, height)
      request()
    }
    const visibility = request
    const point = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !running()) return
      const rect = element.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const clamp = (value: number) => Math.max(-1, Math.min(1, value))
      targetX = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1)
      targetY = clamp(1 - ((event.clientY - rect.top) / rect.height) * 2)
      request()
    }
    const leave = () => {
      targetX = targetY = 0
      request()
    }
    const motionChange = () => {
      x = y = targetX = targetY = 0
      stop()
      request()
    }
    const intersection = new IntersectionObserver(visibility)
    const sizing = new ResizeObserver(resize)
    let started = false
    const approach = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || started || cancelled) return
        started = true
        approach.disconnect()
        void install()
      },
      { rootMargin: '100% 0px' }
    )
    intersection.observe(element)
    sizing.observe(element)
    approach.observe(element)
    wake.current = request
    registerDraw?.(request)
    if (!registerDraw) window.addEventListener('scroll', visibility, { passive: true })
    element.addEventListener('pointermove', point, { passive: true })
    element.addEventListener('pointerleave', leave)
    element.addEventListener('pointercancel', leave)
    document.addEventListener('visibilitychange', visibility)
    preference.addEventListener('change', motionChange)

    async function install() {
      try {
        const [THREE, { createArchitectureWorld }] = await Promise.all([import('three'), import('./architectureWorld')])
        if (cancelled) return
        canvas = document.createElement('canvas')
        context = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' })
        if (!context) {
          unavailable()
          return
        }
        renderer = new THREE.WebGLRenderer({ canvas, context, alpha: false, antialias: true })
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1
        world = createArchitectureWorld(renderer)
        canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;visibility:hidden;'
        canvas.setAttribute('aria-hidden', 'true')
        canvas.addEventListener('webglcontextlost', lost)
        element.appendChild(canvas)
        visibility()
        resize()
      } catch {
        unavailable()
      }
    }
    return () => {
      cancelled = true
      wake.current = null
      registerDraw?.(null)
      intersection.disconnect()
      sizing.disconnect()
      approach.disconnect()
      if (!registerDraw) window.removeEventListener('scroll', visibility)
      element.removeEventListener('pointermove', point)
      element.removeEventListener('pointerleave', leave)
      element.removeEventListener('pointercancel', leave)
      document.removeEventListener('visibilitychange', visibility)
      preference.removeEventListener('change', motionChange)
      release()
    }
  }, [progress, registerDraw, onUnavailable, onAnchor])

  return (
    <div ref={host} className="architecture-sculpture" data-renderer="fallback" aria-hidden="true" style={{ position: 'absolute', inset: 0, touchAction: 'pan-y pinch-zoom', background: '#0d0f15' }}>
      <div ref={poster} style={{ position: 'absolute', inset: 0, transition: 'opacity 240ms ease', pointerEvents: 'none' }}>
        <ArchitectureFallback />
      </div>
    </div>
  )
}

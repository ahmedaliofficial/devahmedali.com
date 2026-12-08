'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import type { AboutFieldVariant, AboutFieldWorld } from './aboutFieldWorld'

const motionQuery = '(prefers-reduced-motion: reduce)'
const subscribe = (callback: () => void) => {
  const media = window.matchMedia(motionQuery)
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}
const getReduced = () => window.matchMedia(motionQuery).matches
const getServerReduced = () => true

function FieldFallback({ variant }: { variant: AboutFieldVariant }) {
  return (
    <svg className="about-field-fallback" viewBox="0 0 1600 1000" fill="none" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      {Array.from({ length: 180 }, (_, i) => {
        const angle = i * 2.39996
        const radius = 160 + Math.sin(i * 1.17) * 75
        let x = 930 + Math.cos(angle) * radius * 1.25 + Math.sin(angle * 3) * 80
        let y = 440 + Math.sin(angle) * radius * 1.2
        const layer = Math.floor(i / 60) - 1
        const u = (i % 12) / 11 - 0.5
        const v = (Math.floor(i / 12) % 5) / 4 - 0.5
        if (variant === 'work' || variant === 'writing') {
          x = 930 + u * (variant === 'work' ? 460 : 520) + layer * 45
          y = 440 + v * 280 + layer * 40 + (variant === 'writing' ? Math.sin(u * Math.PI * 2) * 80 : 0)
        } else if (variant === 'services') {
          const cluster = i % 6
          x = 930 + Math.cos((cluster * Math.PI) / 3) * 180 + Math.cos(angle) * 65
          y = 440 + Math.sin((cluster * Math.PI) / 3) * 180 + Math.sin(angle) * 65
        } else if (variant === 'expertise') {
          x = 930 + u * 470 + v * 85
          y = 440 + layer * 115 + v * 75
        } else if (variant === 'contact') {
          const side = i % 2 ? -1 : 1
          const along = i / 180
          x = 930 + side * (85 + along * 160) + Math.cos(along * Math.PI * 7) * 35
          y = 440 + (along - 0.5) * 390
        }
        return <circle key={i} cx={x.toFixed(2)} cy={y.toFixed(2)} r={2 + ((i * 7) % 8)} fill={i % 19 === 0 ? '#7587f0' : '#a8b6c8'} opacity={(0.2 + (i % 7) * 0.08).toFixed(2)} />
      })}
    </svg>
  )
}

type Props = {
  progress: RefObject<number>
  variant?: AboutFieldVariant
  registerDraw?: (draw: (() => void) | null) => void
  onReady?: (ready: boolean) => void
}

export default function AboutField({ progress, variant = 'about', registerDraw, onReady }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const mount = useRef<HTMLDivElement>(null)
  const freeze = useRef(true)
  const reducedRef = useRef(true)
  const wake = useRef<(() => void) | null>(null)
  const [ready, setReady] = useState(false)
  const [paused, setPaused] = useState(false)
  const reduced = useSyncExternalStore(subscribe, getReduced, getServerReduced)

  useEffect(() => {
    reducedRef.current = reduced
    freeze.current = paused || reduced
    wake.current?.()
  }, [paused, reduced])

  useEffect(() => {
    const element = root.current
    const layer = mount.current
    if (!element || !layer) return
    let world: AboutFieldWorld | undefined
    let canvas: HTMLCanvasElement | undefined
    let disposed = false
    let started = false
    let visible = false
    let frame = 0
    let last = 0
    let time = 0
    let pointerX = 0
    let pointerY = 0
    let targetX = 0
    let targetY = 0

    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
      last = 0
    }
    function request() {
      if (!disposed && world && visible && !document.hidden && !frame) frame = requestAnimationFrame(paint)
    }
    function paint(now: number) {
      frame = 0
      if (!world || !visible || document.hidden || disposed) return
      if (!freeze.current && last && now - last < 1000 / 30) {
        request()
        return
      }
      const dt = last ? Math.min(0.08, (now - last) / 1000) : 0
      last = now
      if (!freeze.current) {
        time += dt
        const follow = 1 - Math.exp(-4 * dt)
        pointerX += (targetX - pointerX) * follow
        pointerY += (targetY - pointerY) * follow
      }
      world.render(time, reducedRef.current ? 0 : pointerX, reducedRef.current ? 0 : pointerY, reducedRef.current ? 0 : progress.current)
      if (!freeze.current) request()
      else last = 0
    }
    const resize = () => {
      if (!world || !element.clientWidth || !element.clientHeight) return
      world.resize(element.clientWidth, element.clientHeight)
      request()
    }
    function lost(event: Event) {
      event.preventDefault()
      setReady(false)
      onReady?.(false)
      release()
    }
    function release() {
      stop()
      canvas?.removeEventListener('webglcontextlost', lost)
      world?.dispose()
      world = undefined
      canvas?.remove()
    }
    const install = async () => {
      if (started || disposed) return
      started = true
      try {
        const { createAboutFieldWorld } = await import('./aboutFieldWorld')
        if (disposed) return
        canvas = document.createElement('canvas')
        canvas.setAttribute('aria-hidden', 'true')
        world = createAboutFieldWorld(canvas, window.innerWidth < 768, variant)
        canvas.addEventListener('webglcontextlost', lost)
        layer.appendChild(canvas)
        resize()
        world.render(0, 0, 0, reducedRef.current ? 0 : progress.current)
        setReady(true)
        onReady?.(true)
        request()
      } catch {
        release()
        if (disposed) return
        setReady(false)
        onReady?.(false)
      }
    }
    const point = (event: PointerEvent) => {
      if (freeze.current || event.pointerType === 'touch') return
      const box = element.getBoundingClientRect()
      targetX = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1))
      targetY = Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height) * 2 - 1))
    }
    const leave = () => {
      targetX = 0
      targetY = 0
    }
    const visibility = () => {
      stop()
      if (visible && !document.hidden) {
        void install()
        request()
      }
    }
    const intersection = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting
        visibility()
      },
      { threshold: 0.01 }
    )
    const sizing = new ResizeObserver(resize)
    intersection.observe(element)
    sizing.observe(element)
    document.addEventListener('visibilitychange', visibility)
    // Listen on the stage so the decorative canvas can stay pointer-events:none.
    const pointerSurface = element.parentElement ?? element
    pointerSurface.addEventListener('pointermove', point, { passive: true })
    pointerSurface.addEventListener('pointerleave', leave)
    wake.current = () => {
      stop()
      request()
    }
    registerDraw?.(request)
    return () => {
      disposed = true
      wake.current = null
      registerDraw?.(null)
      intersection.disconnect()
      sizing.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      pointerSurface.removeEventListener('pointermove', point)
      pointerSurface.removeEventListener('pointerleave', leave)
      release()
    }
  }, [progress, registerDraw, onReady, variant])

  return (
    <div ref={root} className="about-field" data-variant={variant} data-renderer={ready ? 'webgl' : 'fallback'} data-motion={reduced ? 'reduced' : paused ? 'paused' : 'playing'}>
      <FieldFallback variant={variant} />
      <div ref={mount} className="about-field-canvas" aria-hidden="true" />
      {ready && !reduced && (
        <button className="about-field-toggle" type="button" aria-pressed={paused} aria-label={paused ? 'Play ambient animation' : 'Pause ambient animation'} onClick={() => setPaused((value) => !value)}>
          <span aria-hidden="true">{paused ? '▶' : 'Ⅱ'}</span>
          <span>{paused ? 'Play' : 'Pause'}</span>
        </button>
      )}
    </div>
  )
}

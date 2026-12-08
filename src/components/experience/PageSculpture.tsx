'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import type { PageSculptureVariant, PageSculptureWorld } from './pageSculptureWorld'

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'
const subscribeToMotion = (callback: () => void) => {
  const media = window.matchMedia(reducedMotionQuery)
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}
const getReducedMotion = () => window.matchMedia(reducedMotionQuery).matches
const getServerMotion = () => true

const compositions = {
  work: { number: '01', label: 'Selected work', title: 'Ideas, made tangible.' },
  services: { number: '02', label: 'Built together', title: 'The right pieces. In place.' },
  about: { number: '03', label: 'A connected perspective', title: 'Curiosity at the centre.' },
  writing: { number: '04', label: 'Notes from the practice', title: 'Thinking, in layers.' },
  expertise: { number: '05', label: 'Systems thinking', title: 'See how it all connects.' },
  contact: { number: '06', label: 'The next connection', title: 'Good things start here.' },
}

/** The illustration is present in the initial HTML, including without WebGL or JavaScript. */
function SculptureFallback({ variant }: { variant: PageSculptureVariant }) {
  const id = useId().replace(/:/g, '')
  const blue = `url(#${id}-blue)`
  const paper = `url(#${id}-paper)`
  return (
    <svg className="page-sculpture-fallback" viewBox="0 0 480 340" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-blue`} x1="100" y1="70" x2="340" y2="280" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8595ff" />
          <stop offset="0.45" stopColor="#334dff" />
          <stop offset="1" stopColor="#14237e" />
        </linearGradient>
        <linearGradient id={`${id}-paper`} x1="170" y1="70" x2="300" y2="280" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fffdf6" />
          <stop offset="0.65" stopColor="#e0dfed" />
          <stop offset="1" stopColor="#b5bbd3" />
        </linearGradient>
      </defs>
      {variant === 'work' && (
        <g transform="translate(240 170) rotate(-10) skewY(5)">
          <rect x="-128" y="-105" width="205" height="140" rx="12" fill="#282c40" />
          <rect x="-100" y="-78" width="205" height="140" rx="12" fill={blue} />
          <rect x="-72" y="-51" width="205" height="140" rx="12" fill={paper} />
          <rect x="-60" y="-24" width="181" height="101" rx="5" fill="#25293b" />
          <path d="M-55 -38h2m9 0h2m9 0h2" stroke="#334dff" strokeWidth="5" strokeLinecap="round" />
          <rect x="-48" y="-12" width="54" height="77" rx="5" fill={blue} />
          <path d="M20 3h78M20 22h64M20 41h47" stroke="#c5cbec" strokeWidth="8" strokeLinecap="round" />
        </g>
      )}
      {variant === 'services' && (
        <g transform="translate(240 165) rotate(-12) skewY(9)">
          {[
            [-1, -1],
            [0, -1],
            [1, -1],
            [-1, 0],
            [1, 0],
            [-1, 1],
            [0, 1],
            [1, 1],
          ].map(([x, y], i) => (
            <g key={i} transform={`translate(${x * 66} ${y * 66})`}>
              <rect x="-23" y="-23" width="59" height="59" rx="9" fill="#a5acc7" />
              <rect x="-30" y="-30" width="59" height="59" rx="9" fill={i % 3 === 0 ? blue : i % 3 === 1 ? paper : '#282c40'} />
            </g>
          ))}
          <circle r="17" fill={blue} />
        </g>
      )}
      {variant === 'about' && (
        <g transform="translate(240 170)">
          <ellipse rx="120" ry="56" transform="rotate(-30)" stroke="#a8b0cd" strokeWidth="6" />
          <ellipse rx="114" ry="62" transform="rotate(46)" stroke={paper} strokeWidth="17" />
          <ellipse rx="112" ry="46" transform="rotate(95)" stroke="#b5bdd6" strokeWidth="5" />
          <circle r="48" fill={blue} />
          <circle cx="100" cy="-55" r="13" fill="#282c40" />
          <circle cx="-65" cy="-76" r="16" fill={paper} />
        </g>
      )}
      {variant === 'writing' && (
        <g transform="translate(240 170) rotate(-12) skewY(5)">
          <rect x="-103" y="-111" width="150" height="191" rx="8" fill="#282c40" />
          <rect x="-80" y="-98" width="150" height="191" rx="8" fill={blue} />
          <rect x="-57" y="-85" width="150" height="191" rx="8" fill={paper} />
          <rect x="-39" y="-61" width="114" height="34" rx="4" fill={blue} />
          <path d="M-39 -4h114M-39 14h114M-39 32h114M-39 50h114M-39 68h72" stroke="#858ca6" strokeWidth="5" strokeLinecap="round" />
        </g>
      )}
      {variant === 'expertise' && (
        <g transform="translate(240 170)">
          <path d="M0-108 110-12 67 88-74 88-110-15ZM0 0 0-108M0 0 110-12M0 0 67 88M0 0-74 88M0 0-110-15" stroke="#aab2cc" strokeWidth="2" />
          {[
            [0, -108],
            [110, -12],
            [67, 88],
            [-74, 88],
            [-110, -15],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 2 ? 18 : 22} fill={i % 3 === 0 ? blue : i % 3 === 1 ? paper : '#282c40'} />
          ))}
          <rect x="-31" y="-31" width="62" height="62" rx="13" transform="rotate(-16)" fill={blue} />
        </g>
      )}
      {variant === 'contact' && (
        <g transform="translate(240 170) rotate(-18)">
          <ellipse cx="-42" rx="74" ry="83" transform="skewY(12)" stroke={blue} strokeWidth="28" />
          <ellipse cx="45" rx="72" ry="82" transform="skewY(-16)" stroke={paper} strokeWidth="28" />
          <path d="M-108 34c21 50 60 70 103 40" stroke={blue} strokeWidth="28" />
          <circle cx="122" cy="-73" r="13" fill="#8d99bf" />
        </g>
      )}
    </svg>
  )
}

interface PageSculptureProps {
  variant: PageSculptureVariant
  className?: string
  progress?: RefObject<number>
  registerDraw?: (draw: (() => void) | null) => void
  onRenderer?: (ready: boolean) => void
}

export default function PageSculpture({ variant, className = '', progress, registerDraw, onRenderer }: PageSculptureProps) {
  const stage = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const freeze = useRef(true)
  const wake = useRef<(() => void) | null>(null)
  const [paused, setPaused] = useState(false)
  const [readyVariant, setReadyVariant] = useState<PageSculptureVariant | null>(null)
  const ready = readyVariant === variant
  const reducedMotion = useSyncExternalStore(subscribeToMotion, getReducedMotion, getServerMotion)
  const composition = compositions[variant]

  useEffect(() => {
    freeze.current = paused || reducedMotion
    wake.current?.()
  }, [paused, reducedMotion])

  useEffect(() => {
    const element = stage.current
    const mount = layer.current
    if (!element || !mount) return
    let world: PageSculptureWorld | undefined
    let canvas: HTMLCanvasElement | undefined
    let disposed = false
    let started = false
    let visible = false
    let frame = 0
    let previousTime = 0
    let elapsed = 0
    let pointerX = 0
    let pointerY = 0
    let targetX = 0
    let targetY = 0

    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
      previousTime = 0
    }
    function request() {
      if (!disposed && world && visible && !document.hidden && !frame) frame = requestAnimationFrame(paint)
    }
    function paint(now: number) {
      frame = 0
      if (!world || !visible || document.hidden || disposed) return
      if (!freeze.current && previousTime && now - previousTime < 1000 / 30) {
        request()
        return
      }
      const dt = previousTime ? Math.min((now - previousTime) / 1000, 0.08) : 0
      previousTime = now
      if (!freeze.current) {
        elapsed += dt
        const follow = 1 - Math.exp(-5 * dt)
        pointerX += (targetX - pointerX) * follow
        pointerY += (targetY - pointerY) * follow
      }
      world.render(elapsed, pointerX, pointerY, progress?.current ?? 0)
      if (!freeze.current) request()
      else previousTime = 0
    }
    const resize = () => {
      if (!world || !element.clientWidth || !element.clientHeight) return
      world.resize(element.clientWidth, element.clientHeight)
      request()
    }
    const release = () => {
      stop()
      canvas?.removeEventListener('webglcontextlost', contextLost)
      world?.dispose()
      world = undefined
      canvas?.remove()
    }
    function contextLost(event: Event) {
      event.preventDefault()
      setReadyVariant(null)
      onRenderer?.(false)
      release()
    }
    const install = async () => {
      if (started || disposed) return
      started = true
      try {
        const { createPageSculptureWorld } = await import('./pageSculptureWorld')
        if (disposed) return
        canvas = document.createElement('canvas')
        world = createPageSculptureWorld(canvas, variant)
        canvas.addEventListener('webglcontextlost', contextLost)
        mount.appendChild(canvas)
        resize()
        world.render(elapsed, pointerX, pointerY, progress?.current ?? 0)
        setReadyVariant(variant)
        onRenderer?.(true)
        request()
      } catch {
        // The SVG stays visible when WebGL is unavailable or setup fails.
        release()
        if (disposed) return
        setReadyVariant(null)
        onRenderer?.(false)
      }
    }
    const point = (event: PointerEvent) => {
      if (freeze.current || event.pointerType === 'touch') return
      const rect = element.getBoundingClientRect()
      targetX = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1))
      targetY = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1))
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
    element.addEventListener('pointermove', point, { passive: true })
    element.addEventListener('pointerleave', leave)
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
      element.removeEventListener('pointermove', point)
      element.removeEventListener('pointerleave', leave)
      release()
    }
  }, [variant, progress, registerDraw, onRenderer])

  return (
    <figure className={`page-sculpture page-sculpture-${variant} ${className}`} data-renderer={ready ? 'webgl' : 'fallback'} data-motion={reducedMotion ? 'reduced' : paused ? 'paused' : 'playing'}>
      <div className="page-sculpture-topline" aria-hidden="true">
        <span>
          <i />
          {composition.label}
        </span>
        <span>{composition.number} / 06</span>
      </div>
      <div className="page-sculpture-stage" ref={stage} aria-hidden="true">
        <div className="page-sculpture-orbit" />
        <div className="page-sculpture-shadow" />
        <SculptureFallback variant={variant} />
        <div className="page-sculpture-canvas" ref={layer} />
      </div>
      <figcaption className="page-sculpture-caption">
        <span>{composition.title}</span>
        <button
          type="button"
          className="page-sculpture-toggle"
          onClick={() => setPaused((value) => !value)}
          disabled={reducedMotion || !ready}
          aria-label={reducedMotion ? 'Animation disabled by reduced motion preference' : paused ? 'Play idle animation' : 'Pause idle animation'}
          aria-pressed={paused}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
            {paused || reducedMotion ? <path d="M3 1.5 10 6 3 10.5Z" /> : <path d="M2 2h3v8H2zm5 0h3v8H7z" />}
          </svg>
          {reducedMotion ? 'Still' : paused ? 'Play' : 'Pause'}
        </button>
      </figcaption>
    </figure>
  )
}

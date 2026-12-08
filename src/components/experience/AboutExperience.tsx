'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import AboutField from './AboutField'

const motionQuery = '(prefers-reduced-motion: reduce)'
const subscribe = (callback: () => void) => {
  const preference = window.matchMedia(motionQuery)
  preference.addEventListener('change', callback)
  return () => preference.removeEventListener('change', callback)
}
const getMotion = () => window.matchMedia(motionQuery).matches
const getServerMotion = () => true
const clamp = (value: number) => Math.max(0, Math.min(1, value))
const smooth = (start: number, end: number, value: number) => {
  const t = clamp((value - start) / (end - start))
  return t * t * (3 - 2 * t)
}

export default function AboutExperience({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const intro = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const progress = useRef(0)
  const draw = useRef<(() => void) | null>(null)
  const [ready, setReady] = useState(false)
  const reduced = useSyncExternalStore(subscribe, getMotion, getServerMotion)
  const registerDraw = useCallback((callback: (() => void) | null) => {
    draw.current = callback
  }, [])

  useEffect(() => {
    const page = root.current
    const section = intro.current
    const viewport = stage.current
    if (!page || !section || !viewport) return
    const statements = [...page.querySelectorAll<HTMLElement>('[data-about-statement]')].map((element) => ({ element, words: [...element.querySelectorAll<HTMLElement>('[data-about-word]')] }))
    let frame = 0
    const paint = () => {
      frame = 0
      if (document.hidden) return
      const travel = section.offsetHeight - viewport.offsetHeight
      const value = reduced || !ready || travel <= 0 ? 0 : clamp(-section.getBoundingClientRect().top / travel)
      progress.current = value
      section.style.setProperty('--about-exit', smooth(0.04, 0.42, value).toFixed(4))
      section.style.setProperty('--about-enter', smooth(0.32, 0.64, value).toFixed(4))
      draw.current?.()
      statements.forEach(({ element, words }) => {
        const box = element.getBoundingClientRect()
        const read = reduced ? 1 : clamp((window.innerHeight * 0.8 - box.top) / Math.max(window.innerHeight * 0.48, box.height))
        words.forEach((word, index) => {
          const opacity = reduced ? 1 : 0.2 + 0.8 * clamp(read * (words.length + 3) - index)
          word.style.setProperty('--word-opacity', opacity.toFixed(3))
        })
      })
    }
    const request = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(paint)
    }
    const sizing = new ResizeObserver(request)
    sizing.observe(page)
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)
    document.addEventListener('visibilitychange', request)
    paint()
    return () => {
      cancelAnimationFrame(frame)
      sizing.disconnect()
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
      document.removeEventListener('visibilitychange', request)
      statements.forEach(({ words }) => words.forEach((word) => word.style.removeProperty('--word-opacity')))
    }
  }, [ready, reduced])

  return (
    <div className="about-experience" ref={root}>
      <section className="about-intro" ref={intro} data-enhanced={ready && !reduced ? 'true' : undefined} aria-labelledby="about-title">
        <div className="about-intro-stage" ref={stage}>
          <AboutField progress={progress} registerDraw={registerDraw} onReady={setReady} />
          <div className="about-intro-shade" aria-hidden="true" />
          <div className="about-intro-meta">
            <span>
              Independent mind.
              <br />
              Connected thinking.
            </span>
            <span>
              Software architecture
              <br />
              Product engineering / AI
            </span>
          </div>
          <div className="about-intro-name">
            <div className="about-registration" aria-hidden="true">
              <span>+</span>
              <span>+</span>
              <span>+</span>
              <span>+</span>
            </div>
            <h1 id="about-title">
              AHMED ALI<span aria-hidden="true">.</span>
            </h1>
          </div>
          <div className="about-intro-reveal">
            <p>From the first idea to the system behind it.</p>
            <h2>
              I make complex
              <br />
              things <em>work.</em>
            </h2>
            <span>Thoughtful products. Connected systems. Useful AI.</span>
          </div>
          <div className="about-intro-footer">
            <span>Software Architect &amp; Engineering Lead</span>
            <a href="#about-story">
              Explore my approach <span aria-hidden="true">↓</span>
            </a>
          </div>
        </div>
      </section>
      {children}
    </div>
  )
}

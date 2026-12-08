'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import OrbitalSculpture, { type OpeningRenderer } from './OrbitalSculpture'

const motionQuery = '(prefers-reduced-motion: reduce)'
const subscribe = (callback: () => void) => {
  const media = window.matchMedia(motionQuery)
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}
const getMotion = () => window.matchMedia(motionQuery).matches
const clamp = (value: number) => Math.max(0, Math.min(1, value))
const ease = (value: number) => value * value * (3 - 2 * value)

export default function ExperienceHero() {
  const root = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const progress = useRef(0)
  const redraw = useRef<(() => void) | null>(null)
  const registerDraw = useCallback((request: (() => void) | null) => {
    redraw.current = request
  }, [])
  const reduced = useSyncExternalStore(subscribe, getMotion, () => true)
  const [openingRenderer, setOpeningRenderer] = useState<OpeningRenderer | 'pending'>('pending')
  const [near, setNear] = useState(true)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const section = root.current
    const viewport = stage.current
    if (!section || !viewport) return
    section.dataset.enhanced = 'true'
    let visible = false
    const scrub = () => {
      const distance = section.offsetHeight - viewport.offsetHeight
      const offset = -section.getBoundingClientRect().top
      const travel = distance > 0 ? clamp(offset / distance) : 0
      const p = openingRenderer === 'fallback' ? 0 : travel
      progress.current = p
      redraw.current?.()
      section.style.setProperty('--expand', String(ease(clamp(p / 0.58))))
      section.style.setProperty('--title-out', String(ease(clamp(p / 0.35))))
      section.style.setProperty('--meter', String(travel))
      section.style.setProperty('--copy-in', String(ease(clamp((p - 0.74) / 0.2))))
      section.dataset.reading = String(p > 0.33)
    }
    const request = () => {
      if (!visible) return
      scrub()
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting
        setNear(visible)
        request()
      },
      { rootMargin: '80% 0px' }
    )
    observer.observe(section)
    scrub()
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
      delete section.dataset.enhanced
    }
  }, [openingRenderer])

  const title = 'I build interactive websites, digital products and AI tools for ambitious teams.'
  return (
    <section id="opening" ref={root} className="film-opening" data-webgl={openingRenderer === 'canvas2d' || openingRenderer === 'fallback' ? 'unavailable' : undefined} data-static={openingRenderer === 'fallback' ? 'true' : undefined} aria-labelledby="hero-heading">
      <div ref={stage} className="film-viewport">
        <h1 id="hero-heading" className="film-heading" aria-label={title}>
          {title.split(' ').map((word, index) => (
            <span className="film-word-mask" aria-hidden="true" key={word}>
              <span style={{ animationDelay: index * 32 + 'ms' }}>{word}</span>
            </span>
          ))}
        </h1>
        <div className="film-screen">
          <div className="film-stage">
            <OrbitalSculpture progress={progress} registerDraw={registerDraw} paused={paused || reduced} onRenderer={setOpeningRenderer} />
          </div>
          {!reduced && !paused && (openingRenderer === 'webgl' || openingRenderer === 'canvas2d') && (
            <div className="orbital-input-hint" aria-hidden="true">
              <span>Move to turn · Click to pulse</span>
              <span>Tap to pulse</span>
            </div>
          )}
          <p className="film-caption" aria-hidden="true">
            From a first idea
            <br />
            to a working product.
          </p>
          {near && !reduced && openingRenderer !== 'fallback' && (
            <button className="film-pause" type="button" aria-pressed={paused} aria-label={paused ? 'Resume animation' : 'Pause animation'} onClick={() => setPaused(!paused)}>
              <span aria-hidden="true">{paused ? '▷' : 'Ⅱ'}</span>
            </button>
          )}
        </div>
        <div className="film-rail">
          <i aria-hidden="true">+</i>
          <i aria-hidden="true">+</i>
          <a href="#studio-reel">
            Scroll to unfold <span aria-hidden="true">↓</span>
          </a>
          <i aria-hidden="true">+</i>
          <i aria-hidden="true">+</i>
        </div>
        {reduced && (
          <a className="orbital-skip" href="#studio-reel">
            Skip intro ↓
          </a>
        )}
      </div>
    </section>
  )
}

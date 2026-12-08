'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import ArchitectureJourney, { serviceChapters } from './ArchitectureJourney'
import FlightFallback from './FlightFallback'
import IdeaSculpture from './IdeaSculpture'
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

export default function ExperienceHero({ finale = false }: { finale?: boolean }) {
  const root = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const progress = useRef(finale ? 0.44 : 0)
  const interiorProgress = useRef(0)
  const redraw = useRef<(() => void) | null>(null)
  const registerDraw = useCallback((request: (() => void) | null) => {
    redraw.current = request
  }, [])
  const reduced = useSyncExternalStore(subscribe, getMotion, () => true)
  const [openingRenderer, setOpeningRenderer] = useState<OpeningRenderer | 'pending'>('pending')
  const [near, setNear] = useState(!finale)
  const [paused, setPaused] = useState(false)
  const [atExit, setAtExit] = useState(false)
  const [room, setRoom] = useState(-1)
  const [webglFailed, setWebglFailed] = useState(false)
  const onUnavailable = useCallback(() => setWebglFailed(true), [])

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
      const portalAt = 2.7 / 8.2
      const p = finale ? clamp(travel / portalAt) : openingRenderer === 'fallback' ? 0 : travel
      const inside = finale ? clamp((travel - portalAt) / (1 - portalAt)) : 0
      interiorProgress.current = inside
      progress.current = finale ? 0.44 + p * 0.56 : p
      redraw.current?.()
      section.style.setProperty('--expand', String(ease(clamp(p / (finale ? 0.32 : 0.58)))))
      section.style.setProperty('--title-out', String(ease(clamp(p / 0.35))))
      section.style.setProperty('--meter', String(travel))
      section.style.setProperty('--arrival', String(ease(clamp((p - 0.82) / 0.15)) * (1 - ease(clamp(inside / 0.065)))))
      section.style.setProperty('--copy-in', String(ease(clamp((p - (finale ? 0.52 : 0.74)) / 0.2))))
      section.dataset.reading = String(p > 0.33)
      if (finale) {
        setAtExit(p > 0.85 && inside < 0.065)
        const index = inside < 0.052 ? -1 : serviceChapters.findLastIndex((chapter) => chapter.start <= inside)
        setRoom(index)
        const start = index <= 0 ? 0.052 : serviceChapters[index].start
        const next = serviceChapters[index + 1]?.start ?? 1.1
        const copy = index < 0 ? 0 : Math.min(ease(clamp((inside - start) / 0.022)), ease(clamp((next - inside) / 0.018)))
        section.style.setProperty('--interior-copy', String(copy))
        section.style.setProperty('--interior-scrim', String(ease(clamp(inside / 0.1))))
        section.dataset.interiorProgress = inside.toFixed(4)
      }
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
      { rootMargin: finale ? '200% 0px' : '80% 0px' }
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
  }, [finale, openingRenderer])

  const title = finale ? 'Into the build.' : 'I build interactive websites, digital products and AI tools for ambitious teams.'
  return (
    <section
      id={finale ? 'flight' : 'opening'}
      ref={root}
      className={finale ? 'film-flight' : 'film-opening'}
      data-webgl={webglFailed || openingRenderer === 'canvas2d' || openingRenderer === 'fallback' ? 'unavailable' : undefined}
      data-static={!finale && openingRenderer === 'fallback' ? 'true' : undefined}
      aria-labelledby={finale ? 'flight-heading' : 'hero-heading'}
    >
      <div ref={stage} className="film-viewport">
        {finale ? (
          <h2 className="film-flight-heading" id="flight-heading">
            {title}
          </h2>
        ) : (
          <h1 id="hero-heading" className="film-heading" aria-label={title}>
            {title.split(' ').map((word, index) => (
              <span className="film-word-mask" aria-hidden="true" key={word}>
                <span style={{ animationDelay: index * 32 + 'ms' }}>{word}</span>
              </span>
            ))}
          </h1>
        )}
        <div className="film-screen">
          <div className="film-stage">
            {finale ? (
              near &&
              (webglFailed ? (
                <FlightFallback progress={progress} interiorProgress={interiorProgress} registerDraw={registerDraw} />
              ) : (
                <IdeaSculpture progress={progress} interiorProgress={interiorProgress} registerDraw={registerDraw} paused={paused || reduced} onUnavailable={onUnavailable} />
              ))
            ) : (
              <OrbitalSculpture progress={progress} registerDraw={registerDraw} paused={paused || reduced} onRenderer={setOpeningRenderer} />
            )}
          </div>
          {!finale && !reduced && !paused && (openingRenderer === 'webgl' || openingRenderer === 'canvas2d') && (
            <div className="orbital-input-hint" aria-hidden="true">
              <span>Move to turn · Click to pulse</span>
              <span>Tap to pulse</span>
            </div>
          )}
          {finale && <ArchitectureJourney active={room} />}
          {finale ? (
            <div className="film-arrival" inert={!atExit} aria-hidden={!atExit}>
              <h3>
                What’s next<span>?</span>
              </h3>
              <p>Follow one activity record through TrackHRS.</p>
            </div>
          ) : (
            <p className="film-caption" aria-hidden="true">
              From a first idea
              <br />
              to a working product.
            </p>
          )}
          {near && !reduced && !webglFailed && (finale || openingRenderer !== 'fallback') && (
            <button className="film-pause" type="button" aria-pressed={paused} aria-label={paused ? 'Resume animation' : 'Pause animation'} onClick={() => setPaused(!paused)}>
              <span aria-hidden="true">{paused ? '▷' : 'Ⅱ'}</span>
            </button>
          )}
        </div>
        <div className="film-rail">
          <i aria-hidden="true">+</i>
          <i aria-hidden="true">+</i>
          {finale ? (
            <span className="film-scroll-cue">Scroll to continue ↓</span>
          ) : (
            <a href="#studio-reel">
              Scroll to unfold <span aria-hidden="true">↓</span>
            </a>
          )}
          <i aria-hidden="true">+</i>
          <i aria-hidden="true">+</i>
        </div>
        {reduced && (
          <a className="orbital-skip" href={finale ? '#contact' : '#studio-reel'}>
            {finale ? 'Skip flight' : 'Skip intro'} ↓
          </a>
        )}
      </div>
      {finale && (
        <noscript>
          <article className="film-text-story">
            <h2>Inside TrackHRS</h2>
            <ol>
              {serviceChapters.map((chapter) => (
                <li key={chapter.scene}>
                  <strong>{chapter.name}.</strong> {chapter.detail}
                </li>
              ))}
            </ol>
          </article>
        </noscript>
      )}
    </section>
  )
}

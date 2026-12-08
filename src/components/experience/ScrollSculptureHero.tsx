'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import AboutField from './AboutField'
import type { AboutFieldVariant } from './aboutFieldWorld'

const motionQuery = '(prefers-reduced-motion: reduce)'
const subscribe = (callback: () => void) => {
  const media = window.matchMedia(motionQuery)
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}
const getMotion = () => window.matchMedia(motionQuery).matches
const getServerMotion = () => true
const stories = {
  work: { number: '01', label: 'Selected work', chapters: ['An idea worth pursuing.', 'Care for every layer.', 'Something real, in the world.'] },
  services: { number: '02', label: 'What we can make', chapters: ['A clear starting point.', 'The right pieces, together.', 'Built around your ambition.'] },
  about: { number: '03', label: 'A little about me', chapters: ['Stay curious.', 'Change perspective.', 'Connect the dots.'] },
  expertise: { number: '04', label: 'Engineering perspective', chapters: ['Look beneath the surface.', 'Understand the connections.', 'See the whole system.'] },
  writing: { number: '05', label: 'Notes from the work', chapters: ['A closer look.', 'An idea takes shape.', 'Something worth sharing.'] },
  contact: { number: '06', label: 'The next conversation', chapters: ['Your idea.', 'Our starting point.', 'What comes next.'] },
}

/** A shared visual language, with a distinct formation for each part of the practice. */
export default function ScrollSculptureHero({ variant, nextId, children, className = '' }: { variant: AboutFieldVariant; nextId: string; children: ReactNode; className?: string }) {
  const root = useRef<HTMLElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const progress = useRef(0)
  const redraw = useRef<(() => void) | null>(null)
  const reduced = useSyncExternalStore(subscribe, getMotion, getServerMotion)
  const [available, setAvailable] = useState(false)
  const registerDraw = useCallback((draw: (() => void) | null) => {
    redraw.current = draw
  }, [])
  const story = stories[variant]

  useEffect(() => {
    const section = root.current
    const stage = viewport.current
    if (!section || !stage) return
    const copy = section.querySelector<HTMLElement>('.page-journey-copy')
    let frame = 0
    let visible = true
    const paint = () => {
      frame = 0
      if (document.hidden) return
      const distance = section.dataset.enhanced === 'true' ? section.offsetHeight - stage.offsetHeight : stage.offsetHeight * 0.8
      const value = reduced ? 0 : Math.max(0, Math.min(1, -section.getBoundingClientRect().top / Math.max(1, distance)))
      progress.current = value
      section.style.setProperty('--journey-progress', value.toFixed(4))
      section.dataset.chapter = String(Math.min(2, Math.floor(value * 3)))
      redraw.current?.()
    }
    const request = () => {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(paint)
    }
    const measure = () => {
      // Content decides whether a pinned composition fits; small screens stay in normal flow.
      const fits = window.innerWidth >= 900 && (copy?.offsetHeight ?? 0) + 260 <= window.innerHeight
      section.dataset.enhanced = String(available && !reduced && fits && variant !== 'contact')
      request()
    }
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      request()
    })
    const sizing = new ResizeObserver(measure)
    visibility.observe(section)
    sizing.observe(stage)
    if (copy) sizing.observe(copy)
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', measure)
    document.addEventListener('visibilitychange', request)
    measure()
    paint()
    return () => {
      cancelAnimationFrame(frame)
      visibility.disconnect()
      sizing.disconnect()
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', measure)
      document.removeEventListener('visibilitychange', request)
      delete section.dataset.enhanced
    }
  }, [available, reduced, variant])

  return (
    <section ref={root} className={`page-journey page-journey-${variant} ${className}`} data-chapter="0" data-motion-section>
      <div ref={viewport} className="page-journey-viewport">
        <AboutField variant={variant} progress={progress} registerDraw={registerDraw} onReady={setAvailable} />
        <div className="page-journey-shade" aria-hidden="true" />
        <div className="page-journey-edition" aria-hidden="true">
          <span>
            {story.number} / {story.label}
          </span>
          <span>
            Independent thinking.
            <br />
            Connected outcomes.
          </span>
        </div>
        <div className="page-journey-copy">{children}</div>
        <div className="page-journey-rail">
          <div className="page-journey-chapters" aria-hidden="true">
            {story.chapters.map((chapter, i) => (
              <p key={chapter} data-step={i}>
                <span>0{i + 1}</span>
                {chapter}
              </p>
            ))}
          </div>
          <a href={`#${nextId}`} className="page-journey-skip">
            Explore below <span aria-hidden="true">↓</span>
          </a>
        </div>
      </div>
    </section>
  )
}

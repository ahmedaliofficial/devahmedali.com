'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import ArchitectureSculpture from './ArchitectureSculpture'
import { architectureChapters, architectureStep } from './architectureStory'

/** One readable system, explored with native scrolling or its chapter controls. */
export default function ArchitectureExperience() {
  const root = useRef<HTMLElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const progress = useRef(1)
  const redraw = useRef<(() => void) | null>(null)
  const connection = useRef<SVGSVGElement>(null)
  const connectionPath = useRef<SVGPathElement>(null)
  const connectionMarker = useRef<SVGGElement>(null)
  const connectionStart = useRef<SVGCircleElement>(null)
  const [active, setActive] = useState(0)
  const [enhanced, setEnhanced] = useState(false)
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(true)
  const [unavailable, setUnavailable] = useState(false)
  const registerDraw = useCallback((request: (() => void) | null) => {
    redraw.current = request
  }, [])
  const onUnavailable = useCallback(() => setUnavailable(true), [])
  const onAnchor = useCallback((point: { x: number; y: number }) => {
    const section = root.current
    const svg = connection.current
    const visual = section?.querySelector<HTMLElement>('.architecture-visual')
    const caption = section?.querySelector<HTMLElement>('.architecture-chapter:not([hidden]) h3')
    if (!svg || !visual || !caption || section?.dataset.enhanced !== 'true' || window.innerWidth <= 700) return
    const bounds = svg.getBoundingClientRect()
    const image = visual.getBoundingClientRect()
    const text = caption.getBoundingClientRect()
    const startX = text.right - bounds.left + 16
    const startY = text.top - bounds.top + Math.min(text.height / 2, 42)
    const endX = image.left - bounds.left + point.x * image.width
    const endY = image.top - bounds.top + point.y * image.height
    svg.style.opacity = endX > startX + 48 ? '1' : '0'
    connectionPath.current?.setAttribute('d', `M ${startX} ${startY} C ${startX + 54} ${startY}, ${endX - 90} ${endY}, ${endX - 15} ${endY}`)
    connectionStart.current?.setAttribute('cx', String(startX))
    connectionStart.current?.setAttribute('cy', String(startY))
    connectionMarker.current?.setAttribute('transform', `translate(${endX} ${endY})`)
  }, [])

  useEffect(() => {
    const section = root.current
    const stage = viewport.current
    if (!section || !stage) return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let scrollMode = false
    const preserveFocus = () => {
      if (document.activeElement?.closest('.architecture-navigation')) {
        section.querySelector<HTMLElement>('.architecture-chapter:not([hidden])')?.focus({ preventScroll: true })
      }
    }
    const paint = () => {
      frame = 0
      const visual = section.querySelector<HTMLElement>('.architecture-visual')
      // After React has switched to one chapter, keep zoomed or enlarged copy readable.
      const showingOneChapter = section.querySelectorAll('.architecture-chapter:not([hidden])').length === 1
      if (scrollMode && showingOneChapter && (stage.scrollHeight > stage.clientHeight + 2 || (visual && visual.clientHeight < (window.innerWidth <= 700 ? 200 : 250)))) {
        preserveFocus()
        scrollMode = false
        section.dataset.enhanced = 'false'
        setEnhanced(false)
      }
      const distance = section.offsetHeight - stage.offsetHeight
      const p = scrollMode && distance > 0 ? Math.max(0, Math.min(1, -section.getBoundingClientRect().top / distance)) : 1
      progress.current = p
      section.style.setProperty('--architecture-progress', String(p))
      section.dataset.progress = p.toFixed(4)
      if (scrollMode) setActive(architectureStep(p))
      redraw.current?.()
    }
    const request = () => {
      if (!frame) frame = requestAnimationFrame(paint)
    }
    const measure = () => {
      const nav = document.querySelector<HTMLElement>('.exp-nav')
      if (nav) section.style.setProperty('--architecture-nav-clearance', `${Math.ceil(nav.getBoundingClientRect().bottom + 24)}px`)
      // Short windows and enlarged text use an ordinary reading layout.
      scrollMode = !preference.matches && !unavailable && window.innerHeight >= 680 && window.innerWidth >= 350
      if (!scrollMode) preserveFocus()
      setReduced(preference.matches)
      setEnhanced(scrollMode)
      section.dataset.enhanced = String(scrollMode)
      request()
    }
    const observer = new ResizeObserver(request)
    observer.observe(section)
    observer.observe(stage)
    section.querySelectorAll('.architecture-intro, .architecture-story, .architecture-footnote').forEach((element) => observer.observe(element))
    measure()
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', measure)
    preference.addEventListener('change', measure)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', measure)
      preference.removeEventListener('change', measure)
    }
  }, [unavailable])

  const visit = (index: number) => {
    const section = root.current
    const stage = viewport.current
    if (!section || !stage || !enhanced) return
    const p = (index + 0.38) / architectureChapters.length
    const top = section.getBoundingClientRect().top + window.scrollY
    // A chapter is direct navigation, so it should not trigger a long camera flight.
    window.scrollTo({ top: top + (section.offsetHeight - stage.offsetHeight) * p, behavior: 'instant' })
    progress.current = p
    setActive(index)
    redraw.current?.()
  }

  return (
    <section id="flight" className="architecture-experience" ref={root} aria-labelledby="architecture-heading" data-enhanced={enhanced} data-active={active} data-webgl={unavailable ? 'unavailable' : undefined}>
      <div className="architecture-viewport" ref={viewport}>
        <header className="architecture-intro">
          <div>
            <p className="architecture-eyebrow">
              <span aria-hidden="true" /> Architecture, made clear
            </p>
            <h2 id="architecture-heading">Inside the architecture.</h2>
          </div>
          <p className="architecture-intro-note">
            Load balancing. Horizontal scale.
            <br />
            Event streams. Real-time delivery.
          </p>
        </header>

        <div id="architecture" className="architecture-main" data-active={active}>
          <ol className="architecture-story" aria-label="How a system scales from client traffic to real-time delivery">
            {architectureChapters.map((chapter, index) => (
              <li key={chapter.id} id={'architecture-' + chapter.id} className="architecture-chapter" data-architecture-step={chapter.id} tabIndex={-1} hidden={enhanced && index !== active}>
                <p className="architecture-chapter-number">
                  <span>{String(index + 1).padStart(2, '0')}</span> / {chapter.label}
                </p>
                <h3>{chapter.title}</h3>
                <p className="architecture-detail">{chapter.detail}</p>
                <p className="architecture-technology">{chapter.technology}</p>
              </li>
            ))}
          </ol>

          <div className="architecture-visual">
            <ArchitectureSculpture progress={progress} paused={paused || reduced} registerDraw={registerDraw} onUnavailable={onUnavailable} onAnchor={onAnchor} />
            <p className="architecture-object" aria-hidden="true">
              <span>{enhanced ? String(active + 1).padStart(2, '0') : '01—06'}</span>
              {enhanced ? architectureChapters[active].object : 'The complete system'}
            </p>
            {!reduced && !unavailable && (
              <button className="architecture-pause" type="button" aria-pressed={paused} aria-label={paused ? 'Resume architecture animation' : 'Pause architecture animation'} onClick={() => setPaused(!paused)}>
                <span aria-hidden="true">{paused ? '▷' : 'Ⅱ'}</span>
              </button>
            )}
          </div>
          <svg className="architecture-connection" ref={connection} aria-hidden="true">
            <path ref={connectionPath} />
            <circle className="architecture-connection-start" ref={connectionStart} r="2" />
            <g ref={connectionMarker}>
              <circle r="14" />
              <text textAnchor="middle" dominantBaseline="central">
                {String(active + 1).padStart(2, '0')}
              </text>
            </g>
          </svg>
        </div>

        {enhanced && (
          <nav className="architecture-navigation" aria-label="Architecture chapters">
            <ol>
              {architectureChapters.map((chapter, index) => (
                <li key={chapter.id}>
                  <button type="button" data-scroll-jump aria-current={active === index ? 'step' : undefined} aria-controls={'architecture-' + chapter.id} onClick={() => visit(index)}>
                    <span className="architecture-nav-number">{String(index + 1).padStart(2, '0')}</span>
                    <span>{chapter.label}</span>
                    <span className="architecture-nav-dot" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
            <span className="architecture-progress-track" aria-hidden="true">
              <span />
            </span>
          </nav>
        )}

        <footer className="architecture-footnote">
          <Link href="/work/trackhrs">
            Inside TrackHRS <span aria-hidden="true">↗</span>
          </Link>
          <span>{enhanced ? 'Scroll to follow the flow' : 'A simplified view of a system under growth'}</span>
          <a href="#contact">
            Let’s build yours <span aria-hidden="true">↘</span>
          </a>
        </footer>
      </div>
    </section>
  )
}

'use client'

import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { useEffect, useRef } from 'react'
import { penViewportHeight, strokeProgressAtHeight } from './strokeProgress'

/** Native scrolling stays in charge; motion enhances server-rendered content. */
export default function ExperienceMotion({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const page = root.current
    if (!page) return
    const scroll = new Lenis({
      autoRaf: true,
      lerp: 0.16,
      syncTouch: false,
      stopInertiaOnNavigate: true,
      respectReducedMotion: false,
      prevent: (node) => node.tagName === 'DIALOG',
      virtualScroll: ({ event }) => {
        if (event instanceof WheelEvent && (event.ctrlKey || event.metaKey || event.shiftKey)) return false
        return true
      },
    })
    const modalChange = () => {
      if (document.querySelector('dialog[open]')) scroll.stop()
      else scroll.start()
    }
    // A link or keyboard navigation owns the next position, even midway through a wheel glide.
    const stopAtLink = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a[href^="#"], [data-scroll-jump]')) scroll.reset()
    }
    const stopAtKey = (event: KeyboardEvent) => {
      if (['Home', 'End', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', ' '].includes(event.key)) scroll.reset()
    }
    page.addEventListener('click', stopAtLink, true)
    window.addEventListener('keydown', stopAtKey, true)
    document.addEventListener('toggle', modalChange, true)
    return () => {
      page.removeEventListener('click', stopAtLink, true)
      window.removeEventListener('keydown', stopAtKey, true)
      document.removeEventListener('toggle', modalChange, true)
      scroll.destroy()
    }
  }, [])
  useEffect(() => {
    const element = root.current
    if (!element) return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const reveals = [...element.querySelectorAll<HTMLElement>('.exp-reveal')].filter((item) => !item.closest('#capabilities'))
    let observer: IntersectionObserver | undefined
    const configure = () => {
      observer?.disconnect()
      if (media.matches) {
        delete element.dataset.motionReady
        return
      }
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              ;(entry.target as HTMLElement).dataset.visible = 'true'
              observer?.unobserve(entry.target)
            }
          })
        },
        { threshold: 0.06, rootMargin: '0px 0px -25px 0px' }
      )
      reveals.forEach((item) => {
        if (item.getBoundingClientRect().top < window.innerHeight) item.dataset.visible = 'true'
        else observer?.observe(item)
      })
      element.dataset.motionReady = 'true'
    }
    configure()
    media.addEventListener('change', configure)
    return () => {
      observer?.disconnect()
      media.removeEventListener('change', configure)
      delete element.dataset.motionReady
    }
  }, [])
  useEffect(() => {
    const page = root.current
    if (!page) return
    const opening = page.querySelector<HTMLElement>('#opening')
    const reel = page.querySelector<HTMLElement>('#studio-reel')
    const work = page.querySelector<HTMLElement>('#selected-work')
    const practice = page.querySelector<HTMLElement>('#capabilities')
    if (!opening || !reel || !work || !practice) return
    const practiceStroke = practice.querySelector<SVGPathElement>('.practice-trace path')
    const traceAtHeight = practiceStroke && strokeProgressAtHeight(practiceStroke)
    let practiceHeight = 1,
      viewportHeight = 1
    const header = document.querySelector<HTMLElement>('.exp-nav-home')
    const colors = [
      [16, 17, 22],
      [17, 19, 26],
      [20, 23, 32],
      [15, 17, 23],
      [17, 20, 28],
      [13, 15, 20],
    ]
    let stops: number[] = []
    let practiceY = 0
    let frame = 0
    let previousColor = ''
    const clamp = (n: number) => Math.max(0, Math.min(1, n))
    const paint = () => {
      frame = 0
      const y = window.scrollY
      let i = 0
      while (i < stops.length - 2 && y >= stops[i + 1]) i++
      const distance = Math.max(1, stops[i + 1] - stops[i])
      const t = clamp((y - stops[i]) / distance)
      const blend = t * t * (3 - 2 * t)
      const channels = colors[i].map((start, c) => Math.round(start + (colors[i + 1][c] - start) * blend))
      const paper = 'rgb(' + channels.join(' ') + ')'
      if (previousColor !== paper) {
        page.style.setProperty('--exp-paper', paper)
        header?.style.setProperty('--exp-paper', paper)
        previousColor = paper
      }
      const reveal = clamp((y - practiceY + innerHeight * 0.9) / (innerHeight * 0.72))
      practice.style.setProperty('--practice-reveal', String(reveal))
      if (traceAtHeight) {
        const nib = (y + viewportHeight * penViewportHeight - practiceY) / practiceHeight
        practice.style.setProperty('--practice-ink', String(traceAtHeight(nib * 640)))
      }
    }
    const measure = () => {
      const top = (el: HTMLElement) => el.getBoundingClientRect().top + window.scrollY
      practiceY = top(practice)
      practiceHeight = Math.max(1, practice.offsetHeight)
      viewportHeight = opening.querySelector<HTMLElement>('.film-viewport')?.offsetHeight || innerHeight
      const vh = window.innerHeight
      stops = [top(opening), top(opening) + Math.max(vh * 0.35, (opening.offsetHeight - vh) * 0.5), top(reel) - vh * 0.5, top(work) - vh * 0.35, practiceY - vh * 0.5, practiceY + practice.offsetHeight - vh * 0.15]
      paint()
    }
    const request = () => {
      if (!frame) frame = requestAnimationFrame(paint)
    }
    const sizing = new ResizeObserver(measure)
    for (const el of [opening, reel, work, practice]) sizing.observe(el)
    practice.dataset.scrubbed = 'true'
    measure()
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      sizing.disconnect()
      delete practice.dataset.scrubbed
      cancelAnimationFrame(frame)
      header?.style.removeProperty('--exp-paper')
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', measure)
    }
  }, [])
  return (
    <div ref={root} className="experience-page">
      {children}
    </div>
  )
}

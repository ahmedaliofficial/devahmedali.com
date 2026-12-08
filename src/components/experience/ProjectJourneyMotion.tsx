'use client'

import { useEffect, useRef, type ReactNode } from 'react'

const clamp = (value: number) => Math.max(0, Math.min(1, value))

/** Native scroll adds depth without pinning, hiding links, or changing page length. */
export default function ProjectJourneyMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = root.current
    if (!element) return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    const projects = [...element.querySelectorAll<HTMLElement>('[data-project-panel]')]
    const visible = new Set<HTMLElement>()
    let frame = 0
    let hovered: HTMLElement | null = null
    let pointerX = 0
    let pointerY = 0

    const paint = () => {
      frame = 0
      if (document.hidden) return
      visible.forEach((project) => {
        const box = project.getBoundingClientRect()
        const entrance = clamp((window.innerHeight - box.top) / Math.min(340, window.innerHeight * 0.42))
        const reveal = 1 - Math.pow(1 - entrance, 3)
        const progress = clamp((window.innerHeight - box.top) / (window.innerHeight + box.height))
        project.style.setProperty('--pj-reveal', preference.matches ? '1' : reveal.toFixed(4))
        project.style.setProperty('--pj-art-y', preference.matches || window.innerWidth < 768 ? '0px' : `${((progress - 0.5) * 34).toFixed(2)}px`)
      })
      if (hovered) {
        hovered.style.setProperty('--pj-tilt-x', `${(-pointerY * 1.5).toFixed(2)}deg`)
        hovered.style.setProperty('--pj-tilt-y', `${(pointerX * 1.8).toFixed(2)}deg`)
      }
    }
    const request = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(paint)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const project = entry.target as HTMLElement
          if (entry.isIntersecting) visible.add(project)
          else visible.delete(project)
        })
        request()
      },
      { rootMargin: '100px 0px' }
    )
    const resetPointer = () => {
      if (hovered) {
        hovered.style.removeProperty('--pj-tilt-x')
        hovered.style.removeProperty('--pj-tilt-y')
      }
      hovered = null
    }
    const movePointer = (event: PointerEvent) => {
      if (preference.matches || !pointer.matches || event.pointerType === 'touch') return
      const visual = event.target instanceof Element ? event.target.closest<HTMLElement>('.pj-visual') : null
      if (visual !== hovered) resetPointer()
      if (!visual) return
      hovered = visual
      const box = visual.getBoundingClientRect()
      pointerX = clamp((event.clientX - box.left) / box.width) * 2 - 1
      pointerY = clamp((event.clientY - box.top) / box.height) * 2 - 1
      request()
    }
    const configure = () => {
      resetPointer()
      element.dataset.enhanced = preference.matches ? 'false' : 'true'
      request()
    }
    projects.forEach((project) => observer.observe(project))
    element.addEventListener('pointermove', movePointer, { passive: true })
    element.addEventListener('pointerleave', resetPointer)
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)
    document.addEventListener('visibilitychange', request)
    preference.addEventListener('change', configure)
    pointer.addEventListener('change', configure)
    configure()

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      resetPointer()
      element.removeEventListener('pointermove', movePointer)
      element.removeEventListener('pointerleave', resetPointer)
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
      document.removeEventListener('visibilitychange', request)
      preference.removeEventListener('change', configure)
      pointer.removeEventListener('change', configure)
      delete element.dataset.enhanced
      projects.forEach((project) => {
        project.style.removeProperty('--pj-reveal')
        project.style.removeProperty('--pj-art-y')
      })
    }
  }, [])

  return (
    <div ref={root} className="pj-experience">
      {children}
    </div>
  )
}

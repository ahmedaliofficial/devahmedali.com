'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef, type ReactNode } from 'react'

const revealSelector = '[data-motion-card], [data-motion-heading], [data-motion-section] > .container > h2, .studio-contact-topline, .studio-contact-layout > h2, .studio-contact-layout > .studio-contact-copy, .studio-footer-main > div, .studio-footer-bottom'

/** Quiet, staggered entrances for inner pages; Home keeps its original scenes. */
export default function InnerPageMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const pathname = usePathname()

  useEffect(() => {
    const page = root.current
    if (!page || pathname === '/') return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const items = new Set<HTMLElement>()
    const images = new Set<HTMLElement>()
    const visibleImages = new Set<HTMLElement>()
    let frame = 0

    const reveal = (element: HTMLElement) => {
      element.dataset.motionState = 'visible'
      entrances.unobserve(element)
    }
    const entrances = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) reveal(entry.target as HTMLElement)
        })
      },
      { rootMargin: '0px', threshold: 0 }
    )

    const paint = () => {
      frame = 0
      if (document.hidden) return
      visibleImages.forEach((image) => {
        const box = image.parentElement?.getBoundingClientRect()
        if (!box) return
        const progress = Math.max(0, Math.min(1, (window.innerHeight - box.top) / (window.innerHeight + box.height)))
        const shift = preference.matches || window.innerWidth < 768 ? 0 : (progress - 0.5) * 20
        image.style.setProperty('--parallax-shift', `${shift.toFixed(2)}px`)
      })
    }
    const request = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(paint)
    }
    const visuals = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const image = entry.target as HTMLElement
          if (entry.isIntersecting) visibleImages.add(image)
          else visibleImages.delete(image)
        })
        request()
      },
      { rootMargin: '100px 0px' }
    )

    const scan = () => {
      items.forEach((element) => {
        if (!page.contains(element)) {
          entrances.unobserve(element)
          items.delete(element)
        }
      })
      images.forEach((image) => {
        if (!page.contains(image)) {
          visuals.unobserve(image)
          images.delete(image)
          visibleImages.delete(image)
        }
      })
      page.querySelectorAll<HTMLElement>(revealSelector).forEach((element) => {
        if (items.has(element) || element.closest('.page-journey, form, .studio-enquiry-panel') || element.parentElement?.closest(revealSelector)) return
        items.add(element)
        const siblings = [...(element.parentElement?.children ?? [])].filter((sibling) => sibling.matches(revealSelector))
        element.style.setProperty('--reveal-delay', `${Math.min(2, siblings.indexOf(element)) * 75}ms`)
        // Content already on screen stays stable, including restored scroll positions.
        element.dataset.motionState = preference.matches || element.getBoundingClientRect().top < window.innerHeight * 0.94 ? 'visible' : 'pending'
        if (element.dataset.motionState === 'pending') entrances.observe(element)
      })
      page.querySelectorAll<HTMLElement>('.project-visual-link > .project-image').forEach((image) => {
        if (images.has(image)) return
        images.add(image)
        image.dataset.motionParallax = 'true'
        visuals.observe(image)
      })
    }
    const focus = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return
      const item = event.target.closest<HTMLElement>('[data-motion-state]')
      if (item) reveal(item)
    }
    const preferenceChanged = () => {
      if (preference.matches) items.forEach(reveal)
      request()
    }
    const mutations = new MutationObserver(scan)
    mutations.observe(page, { childList: true, subtree: true })
    page.addEventListener('focusin', focus)
    preference.addEventListener('change', preferenceChanged)
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)
    document.addEventListener('visibilitychange', request)
    scan()

    return () => {
      cancelAnimationFrame(frame)
      entrances.disconnect()
      visuals.disconnect()
      mutations.disconnect()
      page.removeEventListener('focusin', focus)
      preference.removeEventListener('change', preferenceChanged)
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
      document.removeEventListener('visibilitychange', request)
      items.forEach((element) => {
        delete element.dataset.motionState
        element.style.removeProperty('--reveal-delay')
      })
      images.forEach((image) => {
        delete image.dataset.motionParallax
        image.style.removeProperty('--parallax-shift')
      })
    }
  }, [pathname])

  if (pathname === '/') return <>{children}</>

  return (
    <div className="inner-page-motion" ref={root}>
      {children}
    </div>
  )
}

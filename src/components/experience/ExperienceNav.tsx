'use client'

import Arrow from '@/components/ui/Arrow'
import { site } from '@/content/site'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

const destinations = [
  { label: 'Selected work', href: '/work' },
  { label: 'What I do', href: '/services' },
  { label: 'About Ahmed', href: '/about' },
  { label: 'Field notes', href: '/blog' },
  { label: 'Let’s talk', href: '/contact' },
] as const

export default function ExperienceNav() {
  const pathname = usePathname()
  const cinematic = ['/work', '/services', '/expertise', '/contact', '/blog'].includes(pathname) || pathname.startsWith('/blog/tag/') || pathname.startsWith('/blog/page/')
  const [menuPath, setMenuPath] = useState<string | null>(null)
  const open = menuPath === pathname
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element || !open) return

    // The native modal makes the page inert; the Tab loop also prevents focus reaching browser chrome.
    const previousOverflow = document.body.style.overflow
    const triggerElement = trigger.current
    document.body.style.overflow = 'hidden'
    element.showModal()
    closeButton.current?.focus({ preventScroll: true })

    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
      triggerElement?.focus({ preventScroll: true })
    }
  }, [open])

  return (
    <>
      <header className={pathname === '/' ? 'exp-nav exp-nav-home' : pathname === '/about' ? 'exp-nav exp-nav-about' : cinematic ? 'exp-nav exp-nav-cinematic' : 'exp-nav'}>
        <Link href="/" className="exp-wordmark" aria-label={`${site.name} home`}>
          ahmed ali<span aria-hidden="true">✳</span>
        </Link>
        <p className="exp-nav-note">
          Independent developer<span>Working worldwide</span>
        </p>
        <div className="exp-nav-actions">
          <Link href="/contact" className="exp-nav-contact">
            Let’s talk <Arrow diagonal />
          </Link>
          <button ref={trigger} className="exp-menu-trigger" type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls="experience-menu" onClick={() => setMenuPath(pathname)}>
            <span>Menu</span>
            <span className="exp-menu-icon" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
          </button>
        </div>
      </header>

      <dialog
        ref={dialog}
        id="experience-menu"
        className="exp-menu-dialog"
        aria-labelledby="experience-menu-title"
        onCancel={(event) => {
          event.preventDefault()
          setMenuPath(null)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return
          const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((element) => element.getClientRects().length > 0 && !element.closest('[hidden], [inert]'))
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          const active = document.activeElement
          if (!first || !last) {
            event.preventDefault()
            return
          }
          if (event.shiftKey && (active === first || !focusable.includes(active as HTMLElement))) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && (active === last || !focusable.includes(active as HTMLElement))) {
            event.preventDefault()
            first.focus()
          }
        }}
      >
        <div className="exp-menu-top">
          <Link href="/" className="exp-wordmark" aria-label={`${site.name} home`} onClick={() => setMenuPath(null)}>
            ahmed ali<span aria-hidden="true">✳</span>
          </Link>
          <button ref={closeButton} type="button" className="exp-menu-close" onClick={() => setMenuPath(null)} aria-label="Close navigation">
            Close <span aria-hidden="true">×</span>
          </button>
        </div>
        <div className="exp-menu-content">
          <p id="experience-menu-title" className="exp-menu-eyebrow">
            Menu
          </p>
          <nav aria-label="Main navigation" className="exp-menu-links">
            {destinations.map((destination) => (
              <Link href={destination.href} key={destination.href} className="exp-menu-link" aria-current={pathname === destination.href ? 'page' : undefined} onClick={() => setMenuPath(null)}>
                <span className="exp-menu-label">{destination.label}</span>
                <Arrow diagonal />
              </Link>
            ))}
          </nav>
          <div className="exp-menu-bottom">
            <a href={`mailto:${site.email}`}>{site.email}</a>
            <div>
              <a href={site.socials.github} target="_blank" rel="noreferrer">
                GitHub <Arrow diagonal />
              </a>
              <a href={site.socials.linkedin} target="_blank" rel="noreferrer">
                LinkedIn <Arrow diagonal />
              </a>
            </div>
          </div>
        </div>
      </dialog>
    </>
  )
}

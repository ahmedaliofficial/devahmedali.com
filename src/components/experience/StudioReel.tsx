'use client'

import Arrow from '@/components/ui/Arrow'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { penViewportHeight, strokeProgressAtHeight } from './strokeProgress'

export default function StudioReel() {
  const root = useRef<HTMLElement>(null)
  const preview = useRef<HTMLVideoElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const player = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const section = root.current
    const clip = preview.current
    if (!section || !clip) return
    const slot = section.querySelector<HTMLElement>('.film-reel-slot')
    const ink = section.querySelector<SVGSVGElement>('.film-ink')
    const line = ink?.querySelector('path')
    if (!slot || !ink || !line) return
    const fractionAtHeight = strokeProgressAtHeight(line)
    const openingStage = document.querySelector<HTMLElement>('#opening .film-viewport')
    const clamp = (n: number) => Math.max(0, Math.min(1, n))
    let inkY = 0,
      inkHeight = 1,
      growStart = 0,
      growLength = 1,
      vh = 1
    let visible = false,
      clipVisible = false
    let previousDraw = '',
      previousGrow = ''
    const paint = () => {
      const y = window.scrollY
      const nibY = ((y + vh * penViewportHeight - inkY) / inkHeight) * ink.viewBox.baseVal.height
      const draw = fractionAtHeight(nibY).toFixed(5)
      const t = clamp((y - growStart) / growLength)
      const grow = (t * t * (3 - 2 * t)).toFixed(5)
      if (draw !== previousDraw) {
        section.style.setProperty('--draw', draw)
        previousDraw = draw
      }
      if (grow !== previousGrow) {
        section.style.setProperty('--grow', grow)
        section.style.setProperty('--reel-copy', String(1 - clamp((Number(grow) - 0.1) / 0.43)))
        section.dataset.copyHidden = String(Number(grow) >= 0.53)
        previousGrow = grow
      }
    }
    const measure = () => {
      vh = openingStage?.offsetHeight || document.documentElement.clientHeight
      const inkBox = ink.getBoundingClientRect()
      inkY = inkBox.top + window.scrollY
      inkHeight = Math.max(1, inkBox.height)
      // The slot stays full size. Its animated child never participates in layout.
      const box = slot.getBoundingClientRect()
      growStart = box.top + window.scrollY - vh * 0.93
      growLength = vh * 0.74 + box.height * 0.6
      paint()
    }
    const onScroll = () => {
      if (visible) paint()
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting
        if (visible) measure()
      },
      { rootMargin: '50% 0px' }
    )
    observer.observe(section)
    const sizing = new ResizeObserver(measure)
    sizing.observe(slot)
    sizing.observe(section)
    if (openingStage?.parentElement) sizing.observe(openingStage.parentElement)
    const playback = () => {
      if (clipVisible && !document.hidden && !dialog.current?.open) {
        // Real-time decoding has its own clock. Seeking on wheel input creates visible cuts.
        void clip.play().catch(() => {})
      } else clip.pause()
    }
    const mediaObserver = new IntersectionObserver(([entry]) => {
      clipVisible = entry.isIntersecting
      playback()
    })
    mediaObserver.observe(slot)
    const modal = dialog.current
    modal?.addEventListener('close', playback)
    document.addEventListener('visibilitychange', playback)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', measure)
    measure()
    return () => {
      sizing.disconnect()
      observer.disconnect()
      mediaObserver.disconnect()
      clip.pause()
      modal?.removeEventListener('close', playback)
      document.removeEventListener('visibilitychange', playback)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', measure)
    }
  }, [])

  useEffect(() => {
    if (!playing) return
    const oldOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = oldOverflow
    }
  }, [playing])

  const play = () => {
    dialog.current?.showModal()
    preview.current?.pause()
    setPlaying(true)
    if (player.current) {
      player.current.currentTime = 0
      void player.current.play().catch(() => {})
    }
  }

  return (
    <section ref={root} id="studio-reel" className="film-manifesto" aria-labelledby="reel-heading">
      <svg className="film-ink" aria-hidden="true" viewBox="0 0 1440 1180" fill="none" preserveAspectRatio="none">
        <defs>
          <linearGradient id="reel-ink-color" x1="0" x2="0.3" y1="0" y2="1">
            <stop stopColor="#c7744a" />
            <stop offset=".42" stopColor="#9b689c" />
            <stop offset=".77" stopColor="#5455d6" />
            <stop offset=".9" stopColor="#3546ec" />
            <stop offset="1" stopColor="#3546ec" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path pathLength="1" stroke="url(#reel-ink-color)" d="M-48 54 C192 82 685 148 630 262 C596 340 68 353 110 448 C156 548 626 524 956 594 C1194 646 1368 677 1384 794 C1400 901 1378 1008 1303 1064 C1230 1115 940 1150 918 1180" />
      </svg>
      <h2 id="reel-heading">
        <span>From concept</span>
        <br />
        to first release.
      </h2>
      <div className="film-reel-body">
        <div className="film-reel-copy">
          <p>I’m Ahmed Ali, a software architect working across web, mobile, and AI. Here’s a look inside three products I’ve helped build.</p>
          <Link href="/about">
            About Ahmed <Arrow diagonal />
          </Link>
        </div>
        <div className="film-reel-slot">
          <a
            href="/media/selected-work-reel.mp4"
            className="film-reel-frame"
            onClick={(event) => {
              event.preventDefault()
              play()
            }}
            aria-label="Expand selected work reel"
          >
            <video ref={preview} muted loop playsInline preload="metadata" poster="/media/selected-work-reel.webp" aria-hidden="true" src="/media/selected-work-reel.mp4" />
            <span className="film-reel-overlay">
              Expand reel <Arrow diagonal />
            </span>
          </a>
        </div>
      </div>
      <dialog
        className="film-player"
        ref={dialog}
        aria-label="Selected work reel"
        onClose={() => {
          player.current?.pause()
          setPlaying(false)
        }}
      >
        <button type="button" onClick={() => dialog.current?.close()} autoFocus>
          Close <span aria-hidden="true">×</span>
        </button>
        <video ref={player} controls playsInline muted preload="none" poster="/media/selected-work-reel.webp" src="/media/selected-work-reel.mp4" aria-label="Portfolio reel of TrackHRS, AgentX and Hysab Kytab" onEnded={() => dialog.current?.close()} />
      </dialog>
    </section>
  )
}

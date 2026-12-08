'use client'

import { useEffect, useRef } from 'react'
import { penViewportHeight, strokeProgressAtHeight } from './strokeProgress'

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const ease = (value: number) => {
  const t = clamp(value)
  return t * t * (3 - 2 * t)
}
// The last chapter holds while the visitor approaches the following section.
const chapters = 2.65
const revealWidth = 0.72

/** This route stays in document space while the three page-sized pictures pin beneath it. */
function layOutInk(section: HTMLElement, track: HTMLElement, stage: HTMLElement, svg: SVGSVGElement, path: SVGPathElement) {
  const box = section.getBoundingClientRect()
  const width = box.width
  const height = box.height
  const headingHeight = track.getBoundingClientRect().top - box.top
  const text = section.querySelector<HTMLElement>('.pj-heading-row h2')!.getBoundingClientRect()
  const workLink = section.querySelector<HTMLElement>('.pj-heading-row a')!.getBoundingClientRect()
  const stageWidth = stage.clientWidth
  const stroke = Math.max(9, Math.min(26, width * 0.0165))
  const telephone = matchMedia('(max-width:720px) and (min-height:501px)').matches
  const start = width * 0.6375
  const end = width * 0.46
  const throughHeading = Math.min(workLink.left - box.left - stroke, Math.max(text.right - box.left + stroke, start - width * 0.07))
  const copy = stage.querySelector<HTMLElement>('.pj-copy')!.getBoundingClientRect()
  const art = stage.querySelector<HTMLElement>('.pj-art')!.getBoundingClientRect()
  const low = telephone ? width * 0.91 + stroke / 2 : copy.right - box.left + stroke / 2 + 2
  // Let the broadest bends graze the artwork's outer margin. A fixed minimum
  // arc keeps the route expressive when the columns are close on a small laptop.
  const high = telephone ? width - stroke / 2 - 4 : Math.max(low + width * 0.085, art.left - box.left + stageWidth * 0.01)
  const lane = (amount: number) => low + (high - low) * amount
  const reel = document.querySelector<SVGSVGElement>('#studio-reel .film-ink')
  const source = reel?.getScreenCTM()
  const incomingSlope = (-22 / 30) * (source ? source.a / source.d : 1)
  const handle = Math.min(22, headingHeight * 0.16)
  const headingExit = Math.min(headingHeight * 0.7, Math.max(headingHeight * 0.48, text.bottom - box.top))
  const commands = telephone
    ? [`M ${start} 0 C ${start + incomingSlope * handle} ${handle} ${throughHeading} ${headingExit * 0.6} ${throughHeading} ${headingExit}`]
    : [`M ${start} 0 C ${start + incomingSlope * handle} ${handle} ${lane(0.74)} ${headingHeight * 0.67} ${lane(0.74)} ${headingHeight}`]
  let x = telephone ? throughHeading : lane(0.74),
    y = telephone ? headingExit : headingHeight
  const bendTo = (nextX: number, nextY: number) => {
    const h = (nextY - y) * 0.47
    commands.push(`C ${x} ${y + h} ${nextX} ${nextY - h} ${nextX} ${nextY}`)
    x = nextX
    y = nextY
  }
  if (telephone) bendTo(lane(0.74), headingHeight)
  const navHeight = stage.querySelector('nav')!.offsetHeight
  const bottomOfArt = height - navHeight - 4
  const runway = bottomOfArt - headingHeight
  for (const [at, across] of [
    [0.11, 0],
    [0.24, 1],
    [0.37, 0.19],
    [0.52, 0.91],
    [0.68, 0.03],
    [0.81, 1],
  ]) {
    bendTo(lane(across), headingHeight + runway * at)
  }
  bendTo(lane(0.24), bottomOfArt - stage.clientHeight * (telephone ? 0.15 : 0.22))
  bendTo(end, bottomOfArt)
  bendTo(end, height)
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
  path.setAttribute('d', commands.join(' '))
  return { headingHeight, height, fractionAt: strokeProgressAtHeight(path) }
}

/** Every visible project state is a function of the page's current native scroll position. */
export default function ProjectJourneyMotion({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = root.current
    if (!element) return
    const track = element.querySelector<HTMLElement>('[data-project-track]')
    const stage = element.querySelector<HTMLElement>('.pj-stage')
    const section = element.closest<HTMLElement>('#selected-work')
    const svg = section?.querySelector<SVGSVGElement>('.pj-ink')
    const path = svg?.querySelector<SVGPathElement>('.pj-ink-track')
    if (!track || !stage || !section || !svg || !path) return
    const panels = [...element.querySelectorAll<HTMLElement>('[data-project-panel]')]
    const jumps = [...element.querySelectorAll<HTMLAnchorElement>('[data-project-jump]')]
    const skip = element.querySelector<HTMLAnchorElement>('.pj-skip')
    if (!panels.length || panels.length !== jumps.length) return
    let previousProgress = -1
    let previousIndex = -1
    let topOffset = 0
    let travel = 1
    let height = 1
    let ink: ReturnType<typeof layOutInk>
    let lastDraw = ''

    const update = () => {
      const trackTop = track.getBoundingClientRect().top
      const localY = ink.headingHeight - trackTop
      const pinStart = ink.headingHeight - topOffset
      const pinEnd = pinStart + travel
      const entry = -height * penViewportHeight
      const exit = ink.height - height * penViewportHeight
      // Let the nib descend across the pinned pictures. Both ends rejoin the
      // surrounding 77%-high scanline. Limit the rate of retreat on screen so
      // the tip always advances along the physical page when scrolling forward.
      const topPen = Math.max(0.34, penViewportHeight - (0.6 * (pinStart - entry)) / height)
      const bottomPen = Math.min(0.88, penViewportHeight + (0.6 * (exit - pinEnd)) / height)
      const progress = clamp((localY - pinStart) / travel)
      const pen =
        localY < pinStart
          ? penViewportHeight + (topPen - penViewportHeight) * ease((localY - entry) / Math.max(1, pinStart - entry))
          : localY <= pinEnd
            ? topPen + (bottomPen - topPen) * ease(progress)
            : bottomPen + (penViewportHeight - bottomPen) * ease((localY - pinEnd) / Math.max(1, exit - pinEnd))
      const draw = ink.fractionAt(localY + height * pen).toFixed(5)
      if (draw !== lastDraw) {
        svg.style.setProperty('--pj-draw', draw)
        svg.style.visibility = Number(draw) > 0 ? 'visible' : 'hidden'
        lastDraw = draw
      }
      if (progress === previousProgress) return
      previousProgress = progress
      const phase = progress * chapters
      const active = Math.min(panels.length - 1, Math.floor(phase + revealWidth / 2))

      panels.forEach((panel, index) => {
        const t = index === 0 ? 1 : clamp((phase - index + revealWidth) / revealWidth)
        panel.style.setProperty('--pj-enter', String(t * t * (3 - 2 * t)))
        const chapterLength = index === panels.length - 1 ? chapters - index : 1
        jumps[index].style.setProperty('--pj-chapter-progress', String(clamp((phase - index) / chapterLength)))
      })
      if (active === previousIndex) return
      panels[active].inert = false
      panels[active].removeAttribute('aria-hidden')
      if (previousIndex >= 0 && panels[previousIndex].contains(document.activeElement)) {
        jumps[active].focus({ preventScroll: true })
      }
      panels.forEach((panel, index) => {
        if (index === active) {
          jumps[index].setAttribute('aria-current', 'step')
        } else {
          panel.inert = true
          panel.setAttribute('aria-hidden', 'true')
          jumps[index].removeAttribute('aria-current')
        }
      })
      element.dataset.active = String(active)
      previousIndex = active
    }

    const measure = () => {
      topOffset = Number.parseFloat(getComputedStyle(stage).top) || 0
      travel = Math.max(1, track.offsetHeight - stage.offsetHeight)
      height = document.querySelector<HTMLElement>('#opening .film-viewport')?.offsetHeight || document.documentElement.clientHeight
      ink = layOutInk(section, track, stage, svg, path)
      previousProgress = -1
      update()
    }
    const moveTo = (top: number) => {
      window.scrollTo({ top, behavior: 'instant' })
      update()
    }
    const goToProject = (index: number) => {
      const progress = index === 0 ? 0 : (index + 0.12) / chapters
      moveTo(window.scrollY + track.getBoundingClientRect().top - topOffset + travel * progress)
    }
    const followHash = () => {
      const index = panels.findIndex((panel) => '#' + panel.id === window.location.hash)
      if (index >= 0) goToProject(index)
    }
    const onJump = (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
      const link = event.currentTarget as HTMLAnchorElement
      const destination = document.getElementById(link.hash.slice(1))
      if (!destination) return
      event.preventDefault()
      history.replaceState(history.state, '', link.hash)
      if (link === skip) {
        moveTo(window.scrollY + destination.getBoundingClientRect().top - topOffset)
        if (!destination.hasAttribute('tabindex')) {
          destination.tabIndex = -1
          destination.addEventListener('blur', () => destination.removeAttribute('tabindex'), { once: true })
        }
        destination.focus({ preventScroll: true })
      } else goToProject(Number(link.dataset.projectJump))
    }

    element.dataset.enhanced = 'true'
    measure()
    followHash()
    const resize = new ResizeObserver(measure)
    resize.observe(stage)
    resize.observe(track)
    resize.observe(section)
    const openingStage = document.querySelector('#opening .film-viewport')
    if (openingStage) resize.observe(openingStage)
    for (const measured of section.querySelectorAll('.pj-heading-row, .pj-heading-row h2, .pj-copy, .pj-art, .pj-navigation')) resize.observe(measured)
    // Re-sample the path after the browser lays out the previously offscreen SVG.
    const approach = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) measure()
      },
      { rootMargin: '80% 0px' }
    )
    approach.observe(section)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', measure)
    window.addEventListener('hashchange', followHash)
    jumps.forEach((jump) => jump.addEventListener('click', onJump))
    skip?.addEventListener('click', onJump)

    return () => {
      resize.disconnect()
      approach.disconnect()
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', measure)
      window.removeEventListener('hashchange', followHash)
      jumps.forEach((jump) => jump.removeEventListener('click', onJump))
      skip?.removeEventListener('click', onJump)
      delete element.dataset.enhanced
      delete element.dataset.active
      svg.style.removeProperty('visibility')
      svg.style.removeProperty('--pj-draw')
      panels.forEach((panel) => {
        panel.inert = false
        panel.removeAttribute('aria-hidden')
        panel.style.removeProperty('--pj-enter')
      })
      jumps.forEach((jump) => {
        jump.removeAttribute('aria-current')
        jump.style.removeProperty('--pj-chapter-progress')
      })
    }
  }, [])

  return (
    <div ref={root} className="pj-experience">
      {children}
    </div>
  )
}

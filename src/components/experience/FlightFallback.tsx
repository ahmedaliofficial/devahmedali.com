'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { serviceChapters } from './ArchitectureJourney'
import { paintActivityReport } from './activityReport'

type Props = { progress: RefObject<number>; interiorProgress: RefObject<number>; registerDraw: (request: (() => void) | null) => void }
const colors = [
  [121, 106, 238],
  [91, 151, 255],
  [122, 109, 255],
  [226, 145, 97],
  [236, 178, 87],
  [100, 207, 197],
  [176, 142, 230],
  [115, 197, 225],
]
const clamp = (n: number) => Math.max(0, Math.min(1, n))
function tint(z: number, alpha: number) {
  const bands = [0, 12, 24, 34, 53, 77, 100, 126]
  let i = 0
  while (i < bands.length - 2 && z > bands[i + 1]) i++
  const a = clamp((z - bands[i]) / (bands[i + 1] - bands[i]))
  const c = colors[i].map((v, k) => Math.round(v + (colors[i + 1][k] - v) * a))
  return 'rgba(' + c.join(',') + ',' + alpha + ')'
}
const centreX = (z: number) => 0.65 * Math.sin(z * 0.085) + 0.32 * Math.sin(z * 0.2)
const centreY = (z: number) => 0.38 * Math.cos(z * 0.094)

/** A depth-projected journey for browsers that have a 2D canvas but no WebGL context. */
export default function FlightFallback({ progress, interiorProgress, registerDraw }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d', { alpha: false })
    if (!el || !ctx) return
    const report = document.createElement('canvas')
    report.width = 1024
    report.height = 444
    const surface = report.getContext('2d')
    if (surface) paintActivityReport(surface, report.width, report.height)
    let width = 1,
      height = 1,
      frame = 0
    const paint = () => {
      frame = 0
      const intro = clamp((progress.current - 0.44) / 0.56)
      const u = interiorProgress.current
      const zCam = intro * 34 + u * 108
      const cameraX = centreX(zCam),
        cameraY = centreY(zCam)
      const f = Math.max(height * 0.91, width * 0.48)
      const point = (x: number, y: number, z: number) => {
        const k = f / Math.max(0.22, z - zCam)
        return { x: width * 0.5 + (centreX(z) - cameraX + x) * k, y: height * 0.5 + (centreY(z) - cameraY + y) * k, k }
      }
      const bg = ctx.createRadialGradient(width * 0.5, height * 0.48, 1, width * 0.5, height * 0.5, Math.max(width, height) * 0.75)
      bg.addColorStop(0, tint(zCam, 0.95))
      bg.addColorStop(0.16, '#24273e')
      bg.addColorStop(0.65, '#101322')
      bg.addColorStop(1, '#070914')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, width, height)
      const base = Math.floor(zCam / 2.4)
      for (let j = base + 34; j >= base + 1; j--) {
        const z = j * 2.4,
          depth = z - zCam
        if (depth < 0.32 || z > 152) continue
        const style = tint(z, 0.24 + 0.66 * (1 - depth / 85))
        const w = point(0, 0, z).k
        const room = z < 34 ? -1 : Math.min(4, Math.floor((z - 34) / 22))
        const sides = room === 0 ? 20 : room === 1 ? 6 : room === 2 ? 8 : room === 3 ? 12 : room === 4 ? 4 : z < 18 ? 8 : 12
        const radius = 3.05 + 0.18 * Math.sin(j * 0.55)
        const angle = room === 4 ? Math.PI / 4 : 0.08 * Math.sin(j * 0.47)
        const vertex = (k: number, dist: number) => {
          const theta = (k / sides) * Math.PI * 2 + angle
          return point(Math.cos(theta) * radius * (room === 4 ? 1.62 : 1), Math.sin(theta) * radius, dist)
        }
        ctx.strokeStyle = style
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        ctx.beginPath()
        for (let k = 0; k < sides; k++) {
          const v = vertex(k, z)
          if (k === 0) ctx.moveTo(v.x, v.y)
          else ctx.lineTo(v.x, v.y)
        }
        ctx.closePath()
        ctx.lineWidth = Math.max(0.55, Math.min(16, w * (z > 15 && z < 34 ? 0.12 : 0.033)))
        ctx.stroke()
        ctx.lineWidth = Math.max(0.5, Math.min(5, w * 0.012))
        ctx.beginPath()
        for (let k = 0; k < sides; k += room === 0 ? 4 : 2) {
          const v = vertex(k, z),
            far = vertex(k, z + 2.4)
          ctx.moveTo(v.x, v.y)
          ctx.lineTo(far.x, far.y)
          if (room === 2 || z < 15) {
            const diag = vertex(k + 1, z + 2.4)
            ctx.lineTo(diag.x, diag.y)
          }
        }
        ctx.stroke()
        if (room >= 0) {
          // Data travels along the walls, leaving the centre open for the camera.
          const side = j % 2 ? 1 : -1
          const a = point(side * (1.94 + 0.35 * Math.sin(j)), 0.56 * Math.sin(j * 1.6), z)
          ctx.fillStyle = style
          if (room === 0) {
            ctx.beginPath()
            ctx.ellipse(a.x, a.y, w * 0.34, w * 0.13, 0, 0, Math.PI * 2)
            ctx.stroke()
          } else if (room === 1 || room === 4) {
            for (let b = 0; b < 4; b++) {
              const h = (0.12 + 0.22 * (1 + Math.sin(j + b))) * w
              ctx.fillRect(a.x + b * w * 0.1, a.y - h, w * 0.056, h)
            }
          } else {
            ctx.beginPath()
            ctx.arc(a.x, a.y, Math.max(0.55, w * (room === 3 ? 0.11 : 0.065)), 0, Math.PI * 2)
            ctx.fill()
            const b = point(side * 2.68, 1.1 * Math.cos(j), z + 0.85)
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(b.x, b.y)
            ctx.stroke()
          }
          if (room === 3 && j % 2 === 0 && depth > 1.7) {
            const worker = (j / 2) % 5
            const side = worker % 2 === 0 ? -1 : 1
            const hub = point(side * 1.65, -0.65 + 0.59 * Math.sin(worker * 1.9), z)
            const phase = (u * 8.5 + worker * 0.27) % 1
            const running = phase > 0.24 && phase < 0.72
            const accent = running ? '#ffd197' : phase >= 0.72 ? '#80ddce' : '#ac9dd1'
            // A packet enters from one rail, passes the reading head, and leaves
            // on the opposite rail. The scanner travels only while the job runs.
            ctx.fillStyle = '#222336'
            ctx.strokeStyle = accent
            ctx.lineWidth = Math.max(0.8, w * 0.027)
            ctx.fillRect(hub.x - w * 0.55, hub.y - w * 0.28, w * 1.1, w * 0.57)
            ctx.strokeRect(hub.x - w * 0.55, hub.y - w * 0.28, w * 1.1, w * 0.57)
            ctx.beginPath()
            ctx.moveTo(hub.x - w, hub.y + w * 0.06)
            ctx.lineTo(hub.x + w, hub.y + w * 0.06)
            ctx.stroke()
            ctx.fillStyle = '#ffe2aa'
            ctx.fillRect(hub.x + w * (2 * phase - 1.04), hub.y + w * 0.01, w * 0.09, w * 0.09)
            if (running) {
              ctx.fillStyle = '#fd99b0'
              ctx.fillRect(hub.x + w * (phase - 0.5), hub.y - w * 0.22, w * 0.035, w * 0.43)
            }
            if (w > 25) {
              ctx.fillStyle = '#f4f2e8'
              ctx.font = '600 ' + Math.max(6, w * 0.13) + 'px monospace'
              ctx.fillText('WORKER 0' + (worker + 1), hub.x - w * 0.47, hub.y - w * 0.055)
            }
          }
        }
      }
      if (u > 0.72 && surface) {
        const terminal = point(0, -0.25, 151.5)
        const w = Math.min(width * 0.76, terminal.k * 5.35)
        const h = (w * report.height) / report.width
        const x = Math.max(w * 0.52, Math.min(width - w * 0.52, terminal.x)) - w / 2
        const y = terminal.y - h * 0.75
        ctx.drawImage(report, x, y, w, h)
        ctx.fillStyle = '#152633'
        ctx.fillRect(x, y + h, w, h * 0.6)
        for (let i = 0; i < 15; i++) {
          const bar = h * (0.14 + (Math.cos(i * 0.68) + 1) * 0.16)
          ctx.fillStyle = i % 3 === 0 ? '#ffbe79' : '#aed1dc'
          ctx.fillRect(x + w * (0.04 + i * 0.063), y + h * 1.55 - bar, w * 0.028, bar)
        }
      }
      if (u > 0) {
        const packet = point(0.85 * Math.sin(u * 14), -0.32 - Math.sin(u * 12) * 0.53, zCam + 8)
        const r = Math.max(2, packet.k * 0.115)
        ctx.save()
        ctx.translate(packet.x, packet.y)
        ctx.rotate(Math.PI * 0.25 + u * 3)
        ctx.strokeStyle = '#ffb354'
        ctx.lineWidth = r * 0.19
        ctx.strokeRect(-r, -r, 2 * r, 2 * r)
        ctx.fillStyle = '#fff0cb'
        ctx.fillRect(-r * 0.64, -r * 0.64, r * 1.28, r * 1.28)
        ctx.restore()
      }
      const index = Math.max(
        0,
        serviceChapters.findLastIndex((chapter) => chapter.start <= u)
      )
      el.dataset.interiorScene = u > 0 ? serviceChapters[index].scene : 'portal'
      el.dataset.interiorProgress = u.toFixed(4)
    }
    const request = () => {
      if (!frame) frame = requestAnimationFrame(paint)
    }
    const resize = () => {
      const ratio = Math.min(1.4, devicePixelRatio, Math.sqrt(850000 / Math.max(1, el.clientWidth * el.clientHeight)))
      width = el.width = Math.max(1, Math.round(el.clientWidth * ratio))
      height = el.height = Math.max(1, Math.round(el.clientHeight * ratio))
      request()
    }
    const size = new ResizeObserver(resize)
    size.observe(el)
    registerDraw(request)
    resize()
    return () => {
      size.disconnect()
      registerDraw(null)
      cancelAnimationFrame(frame)
    }
  }, [progress, interiorProgress, registerDraw])
  return <canvas ref={canvas} className="flight-fallback" data-renderer="canvas2d" aria-hidden="true" />
}

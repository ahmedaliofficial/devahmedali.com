type Vec3 = [number, number, number]
type Finish = 'coral' | 'ivory' | 'steel' | 'graphite' | 'bronze'
type Face = { indices: number[]; normal: Vec3; normalTangent?: Vec3; finish: Finish }
type Sector = { angle: number; vertices: Vec3[]; faces: Face[]; projected: Float64Array }
type Ring = { tilt: Vec3; speed: number; magnification: number; sectors: Sector[] }
type Surface = { sector: Sector; face: Face; depth: number; color: string | CanvasGradient }

const TAU = Math.PI * 2
const clamp = (t: number) => Math.max(0, Math.min(1, t))
const smooth = (a: number, b: number, t: number) => {
  const u = clamp((t - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const finishes: Record<Finish, [Vec3, Vec3]> = {
  coral: [
    [57, 18, 11],
    [234, 107, 61],
  ],
  ivory: [
    [77, 70, 61],
    [249, 236, 206],
  ],
  steel: [
    [44, 40, 40],
    [193, 183, 165],
  ],
  graphite: [
    [20, 17, 20],
    [79, 75, 78],
  ],
  bronze: [
    [63, 40, 26],
    [206, 147, 92],
  ],
}

function shade(finish: Finish, nx: number, ny: number, nz: number, ambient: Vec3, reflection: Vec3, shellColor: Vec3) {
  const shadow = finishes[finish][0]
  const base = finish === 'coral' ? shellColor : finishes[finish][1]
  const diffuse = Math.max(0, -0.46 * nx + 0.63 * ny + 0.63 * nz)
  const bounce = Math.max(0, 0.86 * nx - 0.25 * ny + 0.44 * nz)
  const value = clamp(0.12 + 0.69 * diffuse + 0.24 * bounce + 0.1 * ny)
  const softbox = Math.pow(Math.max(0, -0.34 * nx + 0.43 * ny + 0.837 * nz), 15)
  const rim = Math.pow(Math.max(0, 0.78 * nx + 0.19 * ny + 0.595 * nz), 13)
  const specular = clamp(0.7 * softbox + 0.91 * rim)
  const shadowWeight = (1 - value) * (1 - specular)
  const baseWeight = value * (1 - specular)
  const red = Math.round((shadow[0] + ambient[0]) * shadowWeight + base[0] * baseWeight + reflection[0] * specular)
  const green = Math.round((shadow[1] + ambient[1]) * shadowWeight + base[1] * baseWeight + reflection[1] * specular)
  const blue = Math.round((shadow[2] + ambient[2]) * shadowWeight + base[2] * baseWeight + reflection[2] * specular)
  return 'rgb(' + red + ',' + green + ',' + blue + ')'
}

function makeRing(radius: number, width: number, thickness: number, count: number, finish: Finish, tilt: Vec3, speed: number, magnification: number): Ring {
  const sides = Math.ceil(80 / count)
  const bevel = Math.min(width * 0.19, thickness * 0.23)
  const inner = radius - width
  const half = thickness / 2
  const profile = [
    [radius - bevel, half],
    [inner + bevel, half],
    [inner, half - bevel],
    [inner, -half + bevel],
    [inner + bevel, -half],
    [radius - bevel, -half],
    [radius, -half + bevel],
    [radius, half - bevel],
  ]
  const sectors = Array.from({ length: count }, (_, segment) => {
    const center = ((segment + 0.5) * TAU) / count
    const gap = count > 2 ? 0.095 : 0.065
    const start = (segment * TAU) / count + gap / 2
    const span = TAU / count - gap
    const vertices: Vec3[] = []
    const faces: Face[] = []
    for (let step = 0; step <= sides; step++) {
      const angle = start + (span * step) / sides
      const x = Math.cos(angle)
      const y = Math.sin(angle)
      for (const [r, z] of profile) vertices.push([x * r, y * r, z])
      if (step === sides) break
      const mid = angle + span / sides / 2
      for (let edge = 0; edge < profile.length; edge++) {
        const next = (edge + 1) % profile.length
        const dr = profile[next][0] - profile[edge][0]
        const dz = profile[next][1] - profile[edge][1]
        const n = Math.hypot(dr, dz)
        const i = step * profile.length
        const j = i + profile.length
        faces.push({
          indices: [i + edge, j + edge, j + next, i + next],
          normal: [(Math.cos(mid) * dz) / n, (Math.sin(mid) * dz) / n, -dr / n],
          normalTangent: dz ? [(-Math.sin(mid) * dz * span) / (n * sides * 2), (Math.cos(mid) * dz * span) / (n * sides * 2), 0] : undefined,
          finish: edge === 2 && finish !== 'graphite' ? 'bronze' : finish,
        })
      }
    }
    for (const end of [0, 1]) {
      const sign = end ? 1 : -1
      const angle = start + end * span
      const offset = end * sides * profile.length
      faces.push({ indices: profile.map((_, i) => offset + i), normal: [-Math.sin(angle) * sign, Math.cos(angle) * sign, 0], finish: 'steel' })
    }
    // Engraved index marks are embedded in the front face and move with each physical sector.
    const ticks = finish === 'graphite' ? 14 : 5
    for (let tick = 0; tick < ticks; tick++) {
      const angle = start + (span * (tick + 0.65)) / (ticks + 0.3)
      const length = width * (tick % 4 === 0 ? 0.45 : 0.22)
      const startIndex = vertices.length
      const a = radius - bevel * 1.25
      const b = a - length
      for (const [r, da] of [
        [a, -0.006],
        [a, 0.006],
        [b, 0.006],
        [b, -0.006],
      ])
        vertices.push([Math.cos(angle + da) * r, Math.sin(angle + da) * r, half + 0.004])
      faces.push({ indices: [startIndex, startIndex + 1, startIndex + 2, startIndex + 3], normal: [0, 0, 1], finish: finish === 'graphite' ? 'ivory' : 'graphite' })
    }
    return { angle: center, vertices, faces, projected: new Float64Array(vertices.length * 3) }
  })
  return { tilt, speed, magnification, sectors }
}

function orientation(rx: number, ry: number, rz: number) {
  const sx = Math.sin(rx),
    cx = Math.cos(rx)
  const sy = Math.sin(ry),
    cy = Math.cos(ry)
  const sz = Math.sin(rz),
    cz = Math.cos(rz)
  return [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx]
}

/** Perspective projection and a depth-sorted hard-surface model for browsers without a 3D context. */
export function createOrbitalCanvas(context: CanvasRenderingContext2D) {
  const rings = [
    makeRing(2.55, 0.34, 0.47, 3, 'coral', [0.75, -0.51, -0.37], 0.36, 2.55),
    makeRing(2.16, 0.26, 0.33, 3, 'ivory', [-0.84, 0.49, 0.35], -0.44, 2.0),
    makeRing(1.73, 0.23, 0.22, 2, 'steel', [0.35, 1.01, -0.5], 0.5, 1.63),
    makeRing(1.34, 0.26, 0.26, 3, 'graphite', [-0.48, -0.29, 0.61], -0.65, 1.4),
    makeRing(0.98, 0.12, 0.16, 2, 'bronze', [0.91, 0.45, 0.13], 0.7, 1.16),
  ]
  const surfaces: Surface[] = []
  let width = 1,
    height = 1
  let backdrop: CanvasGradient
  let lastSwatch = -1
  const ambient: Vec3 = [0, 0, 0]
  const reflection: Vec3 = [255, 242, 222]
  const shellColor: Vec3 = [234, 107, 61]
  const studioLight: Vec3[][] = [
    [
      [70, 48, 42],
      [38, 29, 32],
      [21, 20, 25],
      [13, 13, 18],
    ],
    [
      [89, 48, 61],
      [57, 29, 54],
      [29, 20, 36],
      [26, 15, 26],
    ],
    [
      [40, 46, 87],
      [35, 34, 69],
      [22, 22, 45],
      [11, 14, 30],
    ],
  ]
  let centerX = 0,
    centerY = 0,
    focal = 1,
    camera = 8

  function resize(nextWidth: number, nextHeight: number) {
    width = Math.max(1, nextWidth)
    height = Math.max(1, nextHeight)
    lastSwatch = -1
  }

  function lightStudio(progress: number) {
    const swatch = Math.round(progress * 255)
    if (swatch === lastSwatch) return
    lastSwatch = swatch
    const phase = swatch / 255
    const plum = smooth(0.03, 0.53, phase)
    const indigo = smooth(0.47, 0.94, phase)
    const mid = plum * (1 - indigo)
    const warm = 1 - mid - indigo
    ambient[0] = 18 * mid + 5 * indigo
    ambient[1] = -3 * mid + 5 * indigo
    ambient[2] = 21 * mid + 37 * indigo
    reflection[0] = 255 - 51 * indigo
    reflection[1] = 242 - 24 * mid - 19 * indigo
    reflection[2] = 222 + 17 * mid + 33 * indigo
    shellColor[0] = 234 * warm + 245 * mid + 140 * indigo
    shellColor[1] = 107 * warm + 161 * mid + 137 * indigo
    shellColor[2] = 61 * warm + 111 * mid + 227 * indigo
    backdrop = context.createRadialGradient(width * 0.43, height * 0.4, 0, width * 0.52, height * 0.47, Math.max(width, height) * 0.69)
    for (const [i, stop] of [0, 0.37, 0.75, 1].entries()) {
      const channels = studioLight[0][i].map((channel, j) => Math.round(channel * warm + studioLight[1][i][j] * mid + studioLight[2][i][j] * indigo))
      backdrop.addColorStop(stop, 'rgb(' + channels.join(',') + ')')
    }
  }

  function drawCore(x: number, y: number, r: number, spin: number) {
    const core = context.createRadialGradient(x - 0.38 * r, y - 0.46 * r, r * 0.02, x + r * 0.09, y + r * 0.12, r * 1.12)
    core.addColorStop(0, '#ffe8bd')
    core.addColorStop(0.15, '#ffb87d')
    core.addColorStop(0.36, '#df6e3d')
    core.addColorStop(0.59, '#af4927')
    core.addColorStop(0.8, '#5b281f')
    core.addColorStop(0.96, '#281c20')
    core.addColorStop(1, '#b76644')
    context.beginPath()
    context.arc(x, y, r, 0, TAU)
    context.fillStyle = core
    context.fill()
    context.save()
    context.clip()
    // Project recessed vents onto the rotating hub's visible hemisphere.
    const axis = orientation(0.62 + Math.sin(spin * 0.43) * 0.26, spin, -0.32)
    const vent = context.createLinearGradient(x - r, y, x + r, y)
    vent.addColorStop(0, '#301b19')
    vent.addColorStop(0.27, '#60453c')
    vent.addColorStop(0.57, '#1b171b')
    vent.addColorStop(1, '#332320')
    for (const latitude of [-0.84, -0.53, -0.22, 0.09, 0.4, 0.71]) {
      const path = new Path2D()
      let penDown = false
      for (let i = 0; i <= 80; i++) {
        const angle = (i * TAU) / 80
        const lx = Math.cos(angle) * Math.cos(latitude),
          ly = Math.sin(latitude),
          lz = Math.sin(angle) * Math.cos(latitude)
        const sx = axis[0] * lx + axis[1] * ly + axis[2] * lz
        const sy = axis[3] * lx + axis[4] * ly + axis[5] * lz
        const sz = axis[6] * lx + axis[7] * ly + axis[8] * lz
        if (sz >= 0) {
          if (penDown) path.lineTo(x + sx * r, y - sy * r)
          else path.moveTo(x + sx * r, y - sy * r)
        }
        penDown = sz >= 0
      }
      const grooveWidth = Math.max(0.8, r * 0.145 * Math.cos(latitude))
      context.lineWidth = grooveWidth
      context.strokeStyle = vent
      context.stroke(path)
      context.translate(0, grooveWidth * 0.47)
      context.lineWidth = Math.max(0.6, r * 0.017)
      context.strokeStyle = '#ffbe83'
      context.stroke(path)
      context.translate(0, -grooveWidth * 0.47)
    }
    // A recessed metal pivot follows the rotation of the core itself.
    if (axis[7] > 0.08) {
      const capX = x + r * 0.95 * axis[1]
      const capY = y - r * 0.95 * axis[4]
      context.translate(capX, capY)
      context.rotate(Math.atan2(-axis[4], axis[1]) + Math.PI / 2)
      context.scale(1, axis[7])
      const cap = context.createLinearGradient(0, -r * 0.19, 0, r * 0.19)
      cap.addColorStop(0, '#fff0cf')
      cap.addColorStop(0.32, '#bb9979')
      cap.addColorStop(0.55, '#504340')
      cap.addColorStop(1, '#e2bea0')
      for (const [radius, fill] of [
        [0.18, cap],
        [0.125, '#252125'],
        [0.07, cap],
      ] as const) {
        context.beginPath()
        context.arc(0, 0, r * radius, 0, TAU)
        context.fillStyle = fill
        context.fill()
      }
    }
    context.restore()
  }

  function collect(ring: Ring, index: number, progress: number, elapsed: number, px: number, py: number, impulse: number, travel: number, aligned: number, expansion: number) {
    const drift = elapsed * ring.speed
    const rx = (ring.tilt[0] + Math.sin(drift) * 0.48 - py * 0.25) * (1 - aligned) + aligned * 0.05 * Math.sin(index * 2)
    const ry = (ring.tilt[1] + Math.sin(drift * 0.79 + index * 0.9) * 0.43 + px * 0.29) * (1 - aligned) + aligned * 0.075 * Math.cos(index * 2)
    const rz = ring.tilt[2] + drift * 0.64 + progress * (index % 2 ? -0.78 : 0.95)
    const planeDepth = camera - 8.7 / (1 + (ring.magnification - 1) * travel)
    const m = orientation(rx, ry, rz)
    for (const sector of ring.sectors) {
      const spread = (0.46 - index * 0.07) * expansion + impulse * (0.46 - index * 0.045)
      const lx = Math.cos(sector.angle) * spread
      const ly = Math.sin(sector.angle) * spread
      const ox = m[0] * lx + m[1] * ly + expansion * Math.cos(index * 2.3) * 0.17
      const oy = m[3] * lx + m[4] * ly + expansion * Math.sin(index * 2.3) * 0.12
      const oz = m[6] * lx + m[7] * ly + planeDepth
      const screen = sector.projected
      sector.vertices.forEach(([x, y, z], i) => {
        const wx = m[0] * x + m[1] * y + m[2] * z + ox
        const wy = m[3] * x + m[4] * y + m[5] * z + oy
        const wz = m[6] * x + m[7] * y + m[8] * z + oz
        const ratio = focal / Math.max(0.16, camera - wz)
        screen[i * 3] = centerX + wx * ratio
        screen[i * 3 + 1] = centerY - wy * ratio
        screen[i * 3 + 2] = wz
      })
      for (const face of sector.faces) {
        const [nx, ny, nz] = face.normal
        const normalX = m[0] * nx + m[1] * ny + m[2] * nz
        const normalY = m[3] * nx + m[4] * ny + m[5] * nz
        const normalZ = m[6] * nx + m[7] * ny + m[8] * nz
        const head = face.indices[0] * 3
        if (normalZ - ((screen[head] - centerX) * normalX) / focal + ((screen[head + 1] - centerY) * normalY) / focal < 0) continue
        let depth = 0,
          left = Infinity,
          right = -Infinity,
          top = Infinity,
          bottom = -Infinity
        for (const vertex of face.indices) {
          const i = vertex * 3
          depth += screen[i + 2]
          left = Math.min(left, screen[i])
          right = Math.max(right, screen[i])
          top = Math.min(top, screen[i + 1])
          bottom = Math.max(bottom, screen[i + 1])
        }
        depth /= face.indices.length
        if (depth > camera - 0.2 || right < 0 || bottom < 0 || left > width || top > height) continue
        let color: string | CanvasGradient
        if (face.normalTangent) {
          const [tx, ty] = face.normalTangent
          const dx = m[0] * tx + m[1] * ty,
            dy = m[3] * tx + m[4] * ty,
            dz = m[6] * tx + m[7] * ty
          const next = face.indices[1] * 3
          const leftColor = shade(face.finish, normalX - dx, normalY - dy, normalZ - dz, ambient, reflection, shellColor)
          const rightColor = shade(face.finish, normalX + dx, normalY + dy, normalZ + dz, ambient, reflection, shellColor)
          if (leftColor === rightColor) color = leftColor
          else {
            const gradient = context.createLinearGradient(screen[head], screen[head + 1], screen[next], screen[next + 1])
            gradient.addColorStop(0, leftColor)
            gradient.addColorStop(1, rightColor)
            color = gradient
          }
        } else color = shade(face.finish, normalX, normalY, normalZ, ambient, reflection, shellColor)
        surfaces.push({ sector, face, depth, color })
      }
    }
  }

  function render(progress: number, elapsed: number, pointerX: number, pointerY: number, impulse: number) {
    lightStudio(progress)
    context.fillStyle = backdrop
    context.fillRect(0, 0, width, height)
    const travel = 0.12 * progress + 0.88 * smooth(0.04, 1, progress)
    const aligned = 0.18 * progress + 0.82 * smooth(0.02, 0.94, progress)
    const expansion = Math.sin(Math.PI * progress)
    camera = 8.7 * (1 - 0.38 * travel)
    focal = (Math.min(width * 0.407, height * 0.4) * 8.7) / 2.55
    centerX = width * (0.5 + 0.028 * travel + pointerX * 0.011)
    centerY = height * (0.5 - 0.009 * travel - pointerY * 0.011)
    const coreZ = camera - 8.7 / (1 + 0.02 * travel) - 0.22 * expansion
    const coreSize = (focal * (0.67 + travel * 0.06)) / (camera - coreZ)
    surfaces.length = 0
    rings.forEach((ring, index) => collect(ring, index, progress, elapsed, pointerX, pointerY, impulse, travel, aligned, expansion))
    surfaces.sort((a, b) => a.depth - b.depth)
    let coreDrawn = false
    context.lineJoin = 'round'
    context.lineWidth = Math.max(0.65, Math.min(1.35, width / 1000))
    for (const surface of surfaces) {
      if (!coreDrawn && surface.depth >= coreZ + 0.4) {
        drawCore(centerX, centerY, coreSize, elapsed * 0.42 + progress * 0.65)
        coreDrawn = true
      }
      const positions = surface.sector.projected
      context.beginPath()
      surface.face.indices.forEach((index, corner) => {
        if (corner === 0) context.moveTo(positions[index * 3], positions[index * 3 + 1])
        else context.lineTo(positions[index * 3], positions[index * 3 + 1])
      })
      context.closePath()
      context.fillStyle = surface.color
      context.strokeStyle = surface.color
      context.fill()
      // Cover fractional-pixel gaps between adjoining facets.
      context.stroke()
    }
    if (!coreDrawn) drawCore(centerX, centerY, coreSize, elapsed * 0.42 + progress * 0.65)
  }

  resize(context.canvas.width, context.canvas.height)
  return {
    resize,
    render,
    dispose() {
      surfaces.length = 0
      rings.length = 0
    },
  }
}

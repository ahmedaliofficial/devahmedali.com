import * as THREE from 'three'
import { paintActivityReport } from './activityReport'
import { createActivityTrace } from './activityTrace'
import { createServiceMachines } from './serviceMachines'

const TAU = Math.PI * 2
const smooth = (a: number, b: number, n: number) => THREE.MathUtils.smoothstep(n, a, b)
const levels = ['journal', 'partitions', 'ingestion', 'workers', 'reporting'] as const
const limits = [0, 0.2, 0.39, 0.61, 0.81, 1]
const roomEnds = [34, 65, 101, 134, 181]

/** Distance is measured down the existing flight's negative-Z axis. The first section
 * shares the old corridor's centre line, then curves between the actual service bays. */
function position(s: number, x = 0, y = 0, target = new THREE.Vector3()) {
  return target.set(
    x + 0.55 * smooth(13, 29, s) + 2.35 * smooth(32, 50, s) - 4.9 * smooth(57, 85, s) + 3.4 * smooth(96, 119, s) - 1.5 * smooth(128, 153, s),
    y + 0.45 * smooth(18, 32, s) - 1.1 * smooth(38, 61, s) + 1.35 * smooth(68, 87, s) - 1.05 * smooth(94, 114, s) + 0.5 * smooth(125, 145, s),
    -44 - s
  )
}

const radial = (s: number, angle: number, radius: number, height = 1) => position(s, Math.cos(angle) * radius, Math.sin(angle) * radius * height)

function sample(steps: number, at: (p: number) => THREE.Vector3) {
  return Array.from({ length: steps + 1 }, (_, i) => at(i / steps))
}

type Finish = 'wall' | 'metal' | 'edge' | 'light' | 'signal'
type Batch = { positions: number[]; normals: number[]; indices: number[]; uvs: number[] }
type Stream = { points: THREE.Vector3[]; color: THREE.Color; count: number; radius: number; speed: number; phase: number }
type Iris = { mesh: THREE.InstancedMesh; at: number; count: number; size: number }
type Room = { group: THREE.Group; start: number; end: number }

const palettes = [
  { wall: '#241a20', metal: '#b05b39', edge: '#edba88', light: '#ffb364', signal: '#ffecd1' },
  { wall: '#102631', metal: '#5596a6', edge: '#d2ede1', light: '#49ebc6', signal: '#ffb974' },
  { wall: '#201c36', metal: '#6363a7', edge: '#c8c3ec', light: '#9b94ff', signal: '#ffd274' },
  { wall: '#201a36', metal: '#855a9e', edge: '#d4a9db', light: '#fd80bb', signal: '#61eccd' },
  { wall: '#182939', metal: '#748fa4', edge: '#e3ece6', light: '#9bdfef', signal: '#ffbb77' },
]

/** A single tile of machined alloy with an engraved seam, recessed vents and
 * fasteners. Projected at world scale so close passes resolve material detail. */
function machineFinish() {
  const size = 256,
    surface = new Uint8Array(size * size * 4),
    relief = new Uint8Array(surface.length)
  let seed = 7839
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let y = 0; y < size; y++) {
    const brush = noise() * 7 - 3.5 + 2 * Math.sin(y * 0.43)
    for (let x = 0; x < size; x++) {
      let tint = 208 + brush + 10 * (noise() - 0.5),
        height = 157 + brush
      const seam = Math.min(x, y, size - x, size - y)
      if (seam < 2) {
        tint *= 0.59
        height = 40
      } else if (seam === 3) {
        tint += 15
        height = 199
      }
      // Nine milled slots grouped into a single recessed grille in the panel.
      if (x > 16 && x < 78 && y > 20 && y < 76) {
        const slot = (y - 21) % 6
        const inset = Math.min(x - 16, 78 - x, y - 20, 76 - y)
        if (inset > 1 && slot < 3) {
          tint *= 0.63
          height = 67
        } else if (slot === 3) {
          tint += 15
          height = 184
        }
      }
      const dx = Math.min(Math.abs(x - 10), Math.abs(x - 246)),
        dy = Math.min(Math.abs(y - 11), Math.abs(y - 245)),
        d = dx * dx + dy * dy
      if (d < 11) {
        tint *= d < 4 ? 0.46 : 0.73
        height = d < 4 ? 53 : 125
      } else if (d < 17) {
        tint += 14
        height = 192
      }
      const i = (y * size + x) * 4
      surface[i] = surface[i + 1] = surface[i + 2] = tint
      relief[i] = relief[i + 1] = relief[i + 2] = height
      surface[i + 3] = relief[i + 3] = 255
    }
  }
  const texture = (data: Uint8Array) => {
    const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.generateMipmaps = true
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.needsUpdate = true
    return map
  }
  return { alloy: texture(surface), height: texture(relief) }
}

/** One static mesh per finish per bay. Tubes and radial extrusions share GPU buffers
 * while retaining real cross sections, surface normals and perspective occlusion. */
function buildBay(group: THREE.Group, colors: (typeof palettes)[number], mobile: boolean, finishMaps: ReturnType<typeof machineFinish>) {
  const batches = new Map<Finish, Batch>()
  const batch = (finish: Finish) => {
    let data = batches.get(finish)
    if (!data) {
      data = { positions: [], normals: [], indices: [], uvs: [] }
      batches.set(finish, data)
    }
    return data
  }
  const tangent = new THREE.Vector3(),
    normal = new THREE.Vector3(),
    side = new THREE.Vector3()
  const u = new THREE.Vector3(),
    v = new THREE.Vector3(),
    n = new THREE.Vector3()
  function quad(finish: Finish, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
    const data = batch(finish),
      i = data.positions.length / 3
    n.crossVectors(u.subVectors(b, a), v.subVectors(c, a)).normalize()
    const axial = Math.abs(n.z) > Math.abs(n.y) && Math.abs(n.z) > Math.abs(n.x)
    for (const p of [a, b, c, d]) {
      data.positions.push(p.x, p.y, p.z)
      data.normals.push(n.x, n.y, n.z)
      data.uvs.push((axial || Math.abs(n.y) > Math.abs(n.x) ? p.x : p.y) / 3.4, (axial ? p.y : p.z) / 3.4)
    }
    data.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  function tube(points: THREE.Vector3[], radius: number, finish: Finish, sides = mobile ? 5 : 7) {
    const data = batch(finish),
      start = data.positions.length / 3
    const circle = Array.from({ length: sides }, (_, i) => [Math.cos((i * TAU) / sides), Math.sin((i * TAU) / sides)])
    tangent.subVectors(points[1], points[0]).normalize()
    normal.set(Math.abs(tangent.y) < 0.85 ? 0 : 1, Math.abs(tangent.y) < 0.85 ? 1 : 0, 0)
    let distance = 0
    for (let i = 0; i < points.length; i++) {
      const p = points[i]
      if (i > 0) distance += p.distanceTo(points[i - 1])
      tangent.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(0, i - 1)]).normalize()
      normal.addScaledVector(tangent, -tangent.dot(normal)).normalize()
      side.crossVectors(tangent, normal).normalize()
      for (let sideIndex = 0; sideIndex < sides; sideIndex++) {
        const [a, b] = circle[sideIndex]
        n.copy(normal).multiplyScalar(a).addScaledVector(side, b)
        data.positions.push(p.x + n.x * radius, p.y + n.y * radius, p.z + n.z * radius)
        data.normals.push(n.x, n.y, n.z)
        data.uvs.push((sideIndex / sides) * radius * 1.85, distance / 3.4)
      }
      if (i === 0) continue
      for (let j = 0; j < sides; j++) {
        const a = start + (i - 1) * sides + j,
          b = start + (i - 1) * sides + ((j + 1) % sides)
        data.indices.push(a, b, a + sides, b, b + sides, a + sides)
      }
    }
  }
  function arc(s: number, r: number, a: number, b: number, gauge: number, finish: Finish, h = 1) {
    tube(
      sample(Math.max(6, Math.ceil(Math.abs(b - a) * (mobile ? 6 : 9))), (p) => radial(s, a + p * (b - a), r, h)),
      gauge,
      finish
    )
  }
  function band(s: number, r: number, width: number, depth: number, a: number, b: number, finish: Finish, h = 1) {
    const steps = Math.max(5, Math.ceil(Math.abs(b - a) * (mobile ? 6 : 9)))
    let backOuter = radial(s, a, r, h),
      backInner = radial(s, a, r - width, h)
    let frontOuter = radial(s + depth, a, r, h),
      frontInner = radial(s + depth, a, r - width, h)
    quad(finish, backInner, frontInner, frontOuter, backOuter)
    for (let i = 1; i <= steps; i++) {
      const t = a + ((b - a) * i) / steps
      const bo = radial(s, t, r, h),
        bi = radial(s, t, r - width, h),
        fo = radial(s + depth, t, r, h),
        fi = radial(s + depth, t, r - width, h)
      quad(finish, backOuter, bo, bi, backInner)
      quad(finish, frontInner, fi, fo, frontOuter)
      quad(finish, backInner, bi, fi, frontInner)
      quad(finish, backOuter, frontOuter, fo, bo)
      backOuter = bo
      backInner = bi
      frontOuter = fo
      frontInner = fi
    }
    quad(finish, backOuter, frontOuter, frontInner, backInner)
  }
  function hull(start: number, end: number, r: number, facets: number, h = 1) {
    const rings = Math.ceil((end - start) / 5)
    for (let j = 0; j < rings; j++) {
      const a = start + ((end - start) * j) / rings,
        b = start + ((end - start) * (j + 1)) / rings - 0.04
      for (let i = 0; i < facets; i++) {
        const t = (i * TAU) / facets,
          w = TAU / facets - 0.008
        quad('wall', radial(a, t, r, h), radial(b, t, r, h), radial(b, t + w, r, h), radial(a, t + w, r, h))
      }
    }
  }
  function finish() {
    for (const [kind, data] of batches) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2))
      geometry.setIndex(data.indices)
      geometry.computeBoundingSphere()
      const color = colors[kind]
      const material =
        kind === 'light' || kind === 'signal'
          ? new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false })
          : new THREE.MeshStandardMaterial({
              color,
              side: THREE.DoubleSide,
              map: finishMaps.alloy,
              bumpMap: finishMaps.height,
              bumpScale: kind === 'wall' ? 0.018 : 0.009,
              roughnessMap: finishMaps.height,
              roughness: kind === 'edge' ? 0.42 : 0.68,
              metalness: kind === 'wall' ? 0.52 : 0.82,
              emissive: color,
              emissiveIntensity: kind === 'wall' ? 0.16 : 0.062,
            })
      group.add(new THREE.Mesh(geometry, material))
    }
    batches.clear()
  }
  return { quad, tube, arc, band, hull, finish }
}

export function createServiceInterior(scene: THREE.Scene, mobile: boolean) {
  const group = new THREE.Group()
  group.name = 'TrackHRS service interior'
  group.visible = false
  scene.add(group)
  const finishMaps = machineFinish()
  const displayMaps: THREE.Texture[] = []
  const updateActivityTrace = createActivityTrace(group, position)
  const machines = createServiceMachines(group, position)
  const rooms: Room[] = [],
    streams: Stream[] = [],
    irises: Iris[] = []
  function display(room: THREE.Group, s: number, x: number, y: number, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void) {
    const canvas = document.createElement('canvas')
    canvas.width = w > 4 ? 1024 : 512
    canvas.height = Math.round((canvas.width * h) / w)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    draw(ctx, canvas.width, canvas.height)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    displayMaps.push(texture)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }))
    position(s, x, y, face.position)
    room.add(face)
  }
  function label(room: THREE.Group, s: number, x: number, y: number, title: string, accent: string) {
    display(room, s, x, y, 2.15, 0.39, (ctx, w, h) => {
      ctx.fillStyle = '#192029'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = accent
      ctx.fillRect(0, 0, 8, h)
      ctx.fillStyle = '#edf1f3'
      ctx.font = '500 44px Consolas, monospace'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, 28, h * 0.53, w - 45)
    })
  }
  const addStream = (points: THREE.Vector3[], room: number, count = 5, radius = 0.12, speed = 0.055, signal = false) => {
    streams.push({ points, color: new THREE.Color(signal ? palettes[room].signal : palettes[room].light), count, radius, speed, phase: (streams.length * 0.381966) % 1 })
  }
  function addIris(room: THREE.Group, at: number, size: number, colors: (typeof palettes)[number]) {
    const leaf = new THREE.Shape()
    leaf.moveTo(0, -0.22)
    leaf.lineTo(1.16, -0.42)
    leaf.quadraticCurveTo(1.48, -0.24, 1.3, 0.08)
    leaf.lineTo(0.34, 0.7)
    leaf.quadraticCurveTo(0.08, 0.65, 0, 0.38)
    leaf.closePath()
    const geometry = new THREE.ExtrudeGeometry(leaf, { depth: 0.18, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.045, bevelThickness: 0.04, curveSegments: 4 })
    const material = new THREE.MeshStandardMaterial({ color: colors.edge, metalness: 0.62, roughness: 0.26, emissive: colors.metal, emissiveIntensity: 0.16 })
    const mesh = new THREE.InstancedMesh(geometry, material, 12)
    mesh.frustumCulled = false
    room.add(mesh)
    irises.push({ mesh, at, size, count: 12 })
  }
  roomEnds.forEach((end, index) => {
    const start = index ? roomEnds[index - 1] : 14
    const room = new THREE.Group()
    group.add(room)
    rooms.push({ group: room, start, end })
    const b = buildBay(room, palettes[index], mobile, finishMaps)
    if (index === 0) {
      // Copper lamellae form a helical local journal. The feed and its duplicate
      // spiral around the viewer, then straighten into the distributed event log.
      b.hull(start, end, 4.8, 20)
      for (let row = 0; row < 9; row++) {
        const s = start + row * 2.22
        for (let i = 0; i < 3; i++) {
          const a = (i * TAU) / 3 + row * 0.14
          b.band(s, 4.45, 0.65, 0.28, a, a + 1.77, 'metal', 0.94)
          b.arc(s - 0.04, 4.34, a + 0.03, a + 1.72, 0.035, 'edge', 0.94)
        }
      }
      for (let i = 0; i < 3; i++) {
        const angle = (i * TAU) / 3
        const helix = sample(mobile ? 64 : 94, (p) => radial(start - 1 + p * 24, angle + p * TAU * 1.48, 3.2 + p * 0.47, 0.88))
        b.tube(helix, 0.14, 'edge')
        const trace = sample(mobile ? 64 : 94, (p) => radial(start - 1 + p * 24, angle + p * TAU * 1.48, 2.999 + p * 0.47, 0.88))
        b.tube(trace, 0.034, 'light')
        addStream(trace, index, 4, 0.14, 0.055, i === 1)
      }
      b.band(start + 0.3, 4.6, 0.48, 0.64, 0, TAU, 'edge')
      addIris(room, start + 2, 2.65, palettes[index])
      label(room, start + 16.5, 1.7, 2.2, 'SQLite / local', palettes[index].light)
    } else if (index === 1) {
      // Three long log partitions. Uprights mark ordered offsets on the rails;
      // independent event trains show simultaneous readers at different offsets.
      b.hull(start, end, 6, 8, 0.83)
      for (let lane = 0; lane < 3; lane++) {
        const laneAngle = (lane * TAU) / 3 - 0.45
        const spine = (p: number, offset: number) => radial(start - 2 + p * (end - start + 4), laneAngle + 0.38 * Math.sin(p * Math.PI) + 0.24 * p + offset, 3.35 + 0.44 * Math.sin(Math.PI * p), 0.83)
        const left = sample(26, (p) => spine(p, -0.18)),
          right = sample(26, (p) => spine(p, 0.18))
        for (let i = 0; i < left.length - 1; i++) b.quad('metal', left[i], left[i + 1], right[i + 1], right[i])
        b.tube(left, 0.085, 'edge')
        b.tube(right, 0.065, 'light')
        for (let mark = 0; mark < 16; mark++) {
          const p = mark / 15
          b.tube([spine(p, -0.18), spine(p, 0.18)], mark % 4 === 0 ? 0.1 : 0.045, mark % 4 === 0 ? 'edge' : 'metal')
          if (mark % 3 === 0) {
            const fixture = radial(start - 2 + p * (end - start + 4) + 0.8, laneAngle + 0.38 * Math.sin(p * Math.PI) + 0.24 * p, 5.55, 0.83)
            b.tube([spine(p, -0.16), fixture, spine(p, 0.16)], 0.095, 'metal')
          }
        }
        const traffic = sample(44, (p) => spine(p, 0.02))
        addStream(traffic, index, 7, 0.145, 0.075 + lane * 0.017, lane === 1)
        const fork = sample(18, (p) => radial(start + 7 + p * 15, laneAngle + 0.16 + p * 0.43, 3.5 + p * 2.1, 0.85))
        b.tube(fork, 0.105, 'metal')
        addStream(fork, index, 3, 0.12, 0.095, true)
      }
      for (let rib = 0; rib < 5; rib++) {
        const s = start + rib * 6.3
        const loop = sample(8, (p) => radial(s, p * TAU, 5.55, 0.83))
        b.tube(loop, 0.16, 'edge', 6)
      }
      label(room, start + 17, 2.85, -1.35, 'Partition 02', palettes[index].light)
    } else if (index === 2) {
      // An open triangular consumer mesh converges at a deduplication gate.
      // Twin submissions meet at the same physical channel before the storage drum.
      b.hull(start, end, 6, 12)
      for (let j = 0; j < 6; j++) {
        const s = start + j * 2.9
        const angle = j * 0.16 - 0.1
        const triangle = sample(3, (p) => radial(s, angle + p * TAU, 5.55, 0.95))
        b.tube(triangle, 0.2, 'metal', 6)
        for (let corner = 0; corner < 3; corner++) {
          const a = angle + (corner * TAU) / 3
          b.tube([radial(s, a, 5.55, 0.95), radial(s + 2.9, a + TAU / 3 + 0.16, 5.55, 0.95)], 0.075, 'edge', 5)
        }
      }
      for (const sign of [-1, 1]) {
        const flow = sample(34, (p) => position(start + p * 22, sign * (1 - smooth(0, 0.78, p)) * 2.55 - 0.7, -2.45 + Math.sin(p * Math.PI) * 0.42))
        b.tube(flow, 0.092, 'light')
        addStream(flow, index, 4, 0.16, 0.08, sign === 1)
      }
      addIris(room, start + 16, 2.72, palettes[index])
      for (let shelf = 0; shelf < 8; shelf++) {
        const s = start + 18 + shelf * 2.1
        const open = 0.68 + shelf * 0.075
        b.band(s, 5.4, 0.95, 0.55, open, open + TAU - 0.88, 'metal', 0.87)
        b.arc(s - 0.04, 4.57, open + 0.09, open + TAU - 0.99, 0.055, shelf % 2 ? 'light' : 'edge', 0.87)
      }
      const persisted = sample(36, (p) => radial(start + 17 + p * 20, -1.7 + p * 2.5, 3.8, 0.87))
      b.tube(persisted, 0.1, 'edge')
      addStream(persisted, index, 5, 0.14, 0.064, true)
      label(room, start + 14, -2.4, 1.7, 'Redis / check', palettes[index].light)
      label(room, start + 28, 2.35, 1.8, 'MongoDB / write', palettes[index].signal)
    } else if (index === 3) {
      // The work queue fans into a bank of parallel classifier waveguides. Each
      // branch traverses an independent chamber before the classified events return.
      b.hull(start, end, 6.2, 18)
      for (let branch = 0; branch < 5; branch++) {
        const a = (branch * TAU) / 5 + 0.18
        const arm = (p: number, lateral: number, depth = 0) => {
          const bend = a + 0.32 * Math.sin(p * Math.PI * 1.5)
          const r = 2.8 + 1.43 * Math.sin(p * Math.PI) + depth
          return radial(start - 2 + p * (end - start + 4), bend + lateral, r, 0.88)
        }
        const rail = sample(42, (p) => arm(p, 0)),
          outer = sample(42, (p) => arm(p, 0.085))
        b.tube(rail, 0.21, 'metal')
        b.tube(outer, 0.055, 'light')
        addStream(outer, index, 5, 0.14, 0.064 + branch * 0.013, branch % 2 === 0)
        for (let station = 0; station < 4; station++) {
          const p = 0.2 + station * 0.17
          const centre = arm(p, 0)
          const ring = sample(20, (t) => new THREE.Vector3(centre.x + Math.cos(t * TAU) * 0.64, centre.y + Math.sin(t * TAU) * 0.64, centre.z))
          b.tube(ring, 0.1, 'edge', 6)
          // Split metal housing around the optical core. Machined cooling ribs
          // and an open maintenance slot distinguish the independent workers.
          const along = (theta: number, radius: number, z: number) => new THREE.Vector3(centre.x + Math.cos(theta) * radius, centre.y + Math.sin(theta) * radius, centre.z + z)
          for (let facet = 0; facet < 12; facet++) {
            if ((facet + branch) % 5 === 0) continue
            const a = (facet * TAU) / 12,
              end = a + TAU / 12 - 0.02
            b.quad('metal', along(a, 0.61, -0.96), along(end, 0.61, -0.96), along(end, 0.73, -0.38), along(a, 0.73, -0.38))
            b.quad('metal', along(a, 0.73, -0.38), along(end, 0.73, -0.38), along(end, 0.65, -0.04), along(a, 0.65, -0.04))
          }
          b.tube(
            sample(16, (t) => along(t * TAU, 0.65, -0.78)),
            0.038,
            'edge'
          )
          b.tube(
            sample(16, (t) => along(t * TAU, 0.69, -0.57)),
            0.032,
            'metal'
          )
          if (station === 2 && (branch === 0 || branch === 2)) {
            const s = -44 - centre.z,
              base = position(s)
            label(room, s - 0.12, centre.x - base.x, centre.y - base.y - 0.59, `Worker 0${branch + 1}`, palettes[index].light)
          }
        }
        const feed = sample(23, (p) => arm(0.23 + 0.43 * p, -0.29 * (1 - p), 0.7 * (1 - p)))
        b.tube(feed, 0.055, 'signal')
      }
      for (let j = 0; j < 6; j++) {
        const s = start + 3 + j * 5
        for (let a = 0; a < 3; a++) b.band(s, 5.75, 0.42, 0.24, (a * TAU) / 3 + j * 0.14, (a * TAU) / 3 + j * 0.14 + 1.38, 'edge')
      }
    } else {
      // Reporting is a wider gallery. Series run in physical depth along both walls
      // and accumulate into an indexed display at the far end of the camera path.
      b.hull(start, end, 7, 12, 0.78)
      for (let r = 0; r < 7; r++) {
        const s = start + r * 5.9
        b.band(s, 6.75, 0.24, 0.34, -0.33, Math.PI + 0.33, 'edge', 0.78)
      }
      for (const side of [-1, 1]) {
        for (let row = 0; row < 3; row++) {
          const baseY = -2.9 + row * 1.65
          const x = side * (4.25 + row * 0.22)
          const series = sample(38, (p) => position(start + 1 + p * 40, x, baseY + 0.45 * Math.sin(p * TAU * (1.7 + row * 0.43) + row) + 0.31 * Math.cos(p * TAU * 4.3)))
          b.tube(series, row === 2 ? 0.105 : 0.075, row === 1 ? 'signal' : 'light')
          const base = sample(38, (p) => position(start + 1 + p * 40, x, baseY - 0.7))
          b.tube(base, 0.039, 'metal')
          for (let i = 0; i < series.length - 1; i++) {
            b.quad('metal', base[i], base[i + 1], series[i + 1], series[i])
            if (i % 4 === 0) b.tube([base[i], series[i]], 0.04, 'edge')
          }
          addStream(series, index, 4, 0.13, 0.083, side === 1 && row === 1)
        }
      }
      const terminal = 176.5
      for (let ring = 0; ring < 3; ring++) {
        for (let quadrant = 0; quadrant < 4; quadrant++) {
          const a = (quadrant * Math.PI) / 2 + 0.075 * ring
          b.band(terminal + ring * 0.42, 4.06 - ring * 0.18, 0.115, 0.18, a, a + 1.4, ring === 1 ? 'light' : 'edge')
        }
      }
      // Vertical time bands and connected curves are modelled in the room, so they
      // retain parallax all the way into the last frame.
      for (let i = 0; i < 15; i++) {
        const x = (i - 7) * 0.33,
          y = -1.65 + (0.5 + 0.5 * Math.sin(i * 0.53 - 0.5)) * 0.98 + 0.3 * Math.cos(i * 1.54)
        const s = terminal + 0.5 * Math.sin(i * 0.22)
        b.tube([position(s, x, -2.18), position(s, x, y)], 0.105, i % 4 === 0 ? 'signal' : 'metal', 8)
      }
      const output = sample(36, (p) => position(terminal - 0.18, -2.55 + p * 5.1, -0.77 + Math.sin(p * TAU * 1.25 - 0.8) * 0.28 + p * 0.56))
      b.tube(output, 0.075, 'signal')
      addStream(output, index, 4, 0.11, 0.09, true)
      for (let n = 0; n < 4; n++) b.tube([position(terminal + 0.8, -2.75, -2.1 + n * 0.62), position(terminal + 0.8, 2.75, -2.1 + n * 0.62)], 0.023, 'edge')
      display(room, terminal + 0.08, 0, 1.62, 5.35, 2.32, paintActivityReport)
    }
    b.finish()
  })

  const count = streams.reduce((n, stream) => n + stream.count, 0)
  const packetGeometry = new THREE.IcosahedronGeometry(1, mobile ? 0 : 1)
  const packetMaterial = new THREE.MeshBasicMaterial({ color: 'white', toneMapped: false })
  const packets = new THREE.InstancedMesh(packetGeometry, packetMaterial, count)
  packets.frustumCulled = false
  packets.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  group.add(packets)
  let slot = 0
  for (const stream of streams) for (let i = 0; i < stream.count; i++) packets.setColorAt(slot++, stream.color)
  const marker = new THREE.Object3D(),
    tangent = new THREE.Vector3(),
    localForward = new THREE.Vector3(0, 0, 1)
  const look = new THREE.Vector3()

  function update(progress: number, time: number, camera: THREE.PerspectiveCamera) {
    const p = THREE.MathUtils.clamp(progress, 0, 1)
    group.visible = p > 0
    if (!group.visible) return
    const edge = 0.042
    const eased = p < edge ? (p * p) / (2 * edge) : p > 1 - edge ? 1 - edge - ((1 - p) * (1 - p)) / (2 * edge) : p - edge * 0.5
    const distance = (eased / (1 - edge)) * 166
    updateActivityTrace(distance, camera.aspect)
    machines.update(distance, time)
    group.userData.sceneName = levels[p < limits[1] ? 0 : p < limits[2] ? 1 : p < limits[3] ? 2 : p < limits[4] ? 3 : 4]
    for (const room of rooms) room.group.visible = distance >= room.start - 49 && distance <= room.end + 5
    for (const iris of irises) {
      const opening = 1 - smooth(0, 9, Math.abs(distance - iris.at))
      for (let i = 0; i < iris.count; i++) {
        const a = (i * TAU) / iris.count
        position(iris.at, Math.cos(a) * (iris.size + 0.98 * opening), Math.sin(a) * (iris.size + 0.98 * opening), marker.position)
        marker.rotation.set(0, 0, a + Math.PI * 0.68 + opening * 0.58)
        marker.scale.set(1.15, 1.3, 1.2)
        marker.updateMatrix()
        iris.mesh.setMatrixAt(i, marker.matrix)
      }
      iris.mesh.instanceMatrix.needsUpdate = true
    }
    slot = 0
    for (const stream of streams) {
      for (let i = 0; i < stream.count; i++) {
        const phase = ((i / stream.count + stream.phase + p * 1.8 + time * stream.speed) % 1) * (stream.points.length - 1)
        const a = Math.floor(phase),
          b = Math.min(a + 1, stream.points.length - 1)
        marker.position.lerpVectors(stream.points[a], stream.points[b], phase - a)
        tangent.subVectors(stream.points[b], stream.points[a]).normalize()
        marker.quaternion.setFromUnitVectors(localForward, tangent)
        marker.scale.set(stream.radius, stream.radius, stream.radius * 2.15)
        marker.updateMatrix()
        packets.setMatrixAt(slot++, marker.matrix)
      }
    }
    packets.instanceMatrix.needsUpdate = true
    position(distance, 0, 0, camera.position)
    position(distance + 6, 0, 0, look)
    camera.lookAt(look)
    camera.rotateZ(0.043 * Math.sin(distance * 0.085) * smooth(3, 20, distance) * (1 - smooth(149, 166, distance)))
    camera.updateMatrixWorld()
  }
  // The enclosing flight owns GPU resources and disposes scene geometry/materials
  // in one pass, including this group's shared and instanced objects.
  return {
    group,
    update,
    dispose() {
      finishMaps.alloy.dispose()
      finishMaps.height.dispose()
      displayMaps.forEach((texture) => texture.dispose())
      machines.dispose()
    },
  }
}

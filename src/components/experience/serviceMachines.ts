import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type World = (depth: number, x: number, y: number, target: THREE.Vector3) => THREE.Vector3
type Kind = 'broker' | 'consumer' | 'dedupe' | 'bulk' | 'queue' | 'worker'
type Station = { kind: Kind; name: string; depth: number; x: number; y: number; offset: number }
type Point = [number, number, number]
type Part = { x: number; y: number; z: number; w: number; h: number; d: number; rx: number; ry: number; rz: number; color: string }
type Primitive = 'case' | 'lamp' | 'ring' | 'hub'

const stations: Station[] = [
  { kind: 'broker', name: 'KAFKA  /  BROKER', depth: 48, x: -0.74, y: 0.84, offset: 0.14 },
  { kind: 'consumer', name: 'NESTJS  /  CONSUMER', depth: 60, x: 1.02, y: 1.08, offset: 0.66 },
  { kind: 'dedupe', name: 'REDIS  /  DEDUPE', depth: 78, x: -0.78, y: 0.78, offset: 0.24 },
  { kind: 'bulk', name: 'MONGODB  /  WRITER', depth: 93, x: 0.96, y: 1.04, offset: 0.6 },
  { kind: 'queue', name: 'BULLMQ  /  QUEUE', depth: 109, x: -0.67, y: 1.07, offset: 0.15 },
  { kind: 'worker', name: 'FASTAPI  /  WORKER 01', depth: 115.5, x: -1.63, y: 1.64, offset: 0.04 },
  { kind: 'worker', name: 'FASTAPI  /  WORKER 02', depth: 121, x: 0.78, y: 0.82, offset: 0.42 },
  { kind: 'worker', name: 'FASTAPI  /  WORKER 03', depth: 121.8, x: -2.15, y: 1.8, offset: 0.81 },
  { kind: 'worker', name: 'FASTAPI  /  WORKER 04', depth: 131.5, x: 1.73, y: 1.74, offset: 0.27 },
  { kind: 'worker', name: 'FASTAPI  /  WORKER 05', depth: 132.5, x: -1.42, y: 0.87, offset: 0.69 },
]
const states: Record<Kind, string[]> = {
  broker: ['Partition 02 open', 'Appending 042', 'Log appended', 'Offset available'],
  consumer: ['Polling partition', 'Reading offset', 'Dispatching 042', 'Offset committed'],
  dedupe: ['Awaiting record', 'Checking key', 'Retry blocked', 'Original accepted'],
  bulk: ['Buffer open', 'Collecting batch', 'Writing batch', 'Batch saved'],
  queue: ['Queue ready', 'Job enqueued', 'Admitting job', 'Job dispatched'],
  worker: ['Available', 'Job admitted', 'Classifying', 'Result returned'],
}
const palette = { shell: '#526373', frame: '#191e32', silver: '#b6cbd0', idle: '#81b6c9', admit: '#ffbe68', run: '#f782c1', done: '#5ce7c4', reject: '#eb745a' }
const stateColor = [palette.idle, palette.admit, palette.run, palette.done]
// Phase at the instant Activity 042 occupies each selected reader. Other jobs
// continue in real time; the selected machine follows the scroll-driven record.
const recordPhase: Partial<Record<Kind, number>> = { broker: 0.48, consumer: 0.34, dedupe: 0.73, bulk: 0.73, queue: 0.5 }
const fraction = (v: number) => v - Math.floor(v)
const step = (n: number, a: number, b: number) => THREE.MathUtils.smoothstep(n, a, b)
const stop = (p: number) => (p < 0.18 ? 0 : p < 0.39 ? 1 : p < 0.72 ? 2 : 3)
const mix = THREE.MathUtils.lerp
const TAU = Math.PI * 2

function buildJobRoutes(parent: THREE.Group, world: World) {
  const group = new THREE.Group()
  parent.add(group)
  const tubes: THREE.BufferGeometry[] = []
  const routes: { track: THREE.CatmullRomCurve3; offset: number; result: boolean }[] = []
  const point = (s: number, x: number, y: number) => world(s, x, y, new THREE.Vector3())
  function link(anchors: THREE.Vector3[], offset: number, result: boolean) {
    const track = new THREE.CatmullRomCurve3(anchors)
    const pipe = new THREE.TubeGeometry(track, 28, result ? 0.058 : 0.073, 6, false)
    const tint = new THREE.Color(result ? '#538d86' : '#9b778e')
    const rgb = new Float32Array(pipe.getAttribute('position').count * 3)
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i)
    pipe.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    tubes.push(pipe)
    routes.push({ track, offset, result })
  }
  const outlet = point(111.6, 0.72, 1.21)
  const collector = point(139, 1.82, 1.45)
  for (let index = 5; index < stations.length; index++) {
    const pod = stations[index],
      side = Math.sign(pod.x),
      inletDepth = pod.depth - 2.7
    link([outlet, point(111.8, side * 1.72, 1.89), point((111.8 + inletDepth) * 0.5, side * 2.92, pod.y + 0.87), point(inletDepth, pod.x - 1.44, pod.y)], pod.offset, false)
    link([point(pod.depth + 3.1, pod.x + 1.17, pod.y), point(pod.depth + 4.4, side * 2.92, pod.y + 0.72), point((pod.depth + 143) * 0.5, side * 3.84, 2.45), collector], pod.offset, true)
  }
  link([collector, point(141.5, 3.11, 1.6), point(147, 4.63, 1.23), point(152, 4.71, 1.18)], 0.28, true)
  const merged = mergeGeometries(tubes)!
  for (const tube of tubes) tube.dispose()
  group.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.58, roughness: 0.34 })))
  const mail = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 1, 0.12), new THREE.MeshBasicMaterial({ toneMapped: false }), routes.length)
  mail.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mail.frustumCulled = false
  for (const [i, route] of routes.entries()) mail.setColorAt(i, new THREE.Color(route.result ? '#6ce1bd' : '#ffc57b'))
  const pen = new THREE.Object3D(),
    ahead = new THREE.Vector3()
  group.add(mail)
  return (distance: number, time: number) => {
    group.visible = distance > 71 && distance < 153
    if (!group.visible) return
    for (const [i, route] of routes.entries()) {
      const t = fraction(distance * 0.069 + time * 0.205 + route.offset + (route.result ? 0.06 : 0))
      route.track.getPoint(t, pen.position)
      pen.lookAt(route.track.getPoint(Math.min(0.99999, t + 0.002), ahead))
      pen.scale.set(0.15, 0.13, 0.27)
      pen.updateMatrix()
      mail.setMatrixAt(i, pen.matrix)
    }
    mail.instanceMatrix.needsUpdate = true
  }
}

// One atlas for all physical faceplates. The instrument changes a UV row only
// when its electrical state changes; no text gets painted in the render loop.
function stationAtlas() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 2048
  const ctx = c.getContext('2d')!
  const rowHeight = 100,
    colWidth = 512
  for (const [i, station] of stations.entries())
    for (let state = 0; state < 4; state++) {
      const cell = i * 4 + state,
        x = (cell % 2) * colWidth,
        y = Math.floor(cell / 2) * rowHeight
      ctx.fillStyle = '#102029'
      ctx.fillRect(x, y, colWidth, rowHeight)
      ctx.fillStyle = stateColor[state]
      ctx.fillRect(x + 7, y + 8, 8, rowHeight - 16)
      ctx.font = '500 23px Consolas,monospace'
      ctx.fillStyle = '#d5e3e6'
      ctx.fillText(station.name, x + 26, y + 34, 465)
      ctx.font = '600 43px Arial,sans-serif'
      ctx.fillStyle = stateColor[state]
      ctx.fillText(states[station.kind][state], x + 24, y + 82, 464)
    }
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** The camera travels past working machines, each fixed to an actual service bay.
 * Colour and position are instanced. The queue and workers all share the same
 * activity clock, with offset cycles to show simultaneous work and spare capacity. */
export function createServiceMachines(parent: THREE.Group, world: World) {
  const atlas = stationAtlas()
  const routeJobs = buildJobRoutes(parent, world)
  const metal = new THREE.MeshStandardMaterial({ color: 'white', metalness: 0.66, roughness: 0.32 })
  const luminous = new THREE.MeshBasicMaterial({ color: 'white', toneMapped: false })
  const display = new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false })
  const geometry: Record<Primitive, THREE.BufferGeometry> = {
    case: new RoundedBoxGeometry(1, 1, 1, 1, 0.075),
    lamp: new THREE.BoxGeometry(1, 1, 1),
    ring: new THREE.TorusGeometry(1, 0.115, 6, 24),
    hub: new THREE.CylinderGeometry(1, 1, 1, 12),
  }
  const obj = new THREE.Object3D(),
    color = new THREE.Color()
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    axis = new THREE.Vector3(0, 1, 0)
  const jobs = stations.map((spec, index) => {
    const group = new THREE.Group()
    group.name = spec.name
    world(spec.depth, spec.x, spec.y, group.position)
    parent.add(group)
    const lists: Record<Primitive, Part[]> = { case: [], lamp: [], ring: [], hub: [] }
    const moving: { kind: Primitive; index: number; part: Part }[] = []
    function part(kind: Primitive, x: number, y: number, z: number, w: number, h: number, d: number, shade: string, dynamic = false) {
      const item = { x, y, z, w, h, d, rx: 0, ry: 0, rz: 0, color: shade },
        index = lists[kind].push(item) - 1
      if (dynamic) moving.push({ kind, index, part: item })
      return item
    }
    function beam(from: Point, to: Point, thickness: number, shade: string) {
      a.set(...from)
      b.set(...to).sub(a)
      const p = part('case', from[0] + b.x / 2, from[1] + b.y / 2, from[2] + b.z / 2, thickness, b.length(), thickness, shade)
      obj.quaternion.setFromUnitVectors(axis, b.normalize())
      p.rx = obj.rotation.x
      p.ry = obj.rotation.y
      p.rz = obj.rotation.z
    }
    const dark = palette.frame,
      steel = palette.shell,
      silver = palette.silver
    const instruments: ((phase: number, state: number, tick: number, depth: number) => void)[] = []
    // Left-to-right infeed and return are also pitched along the camera's Z axis.
    // A unit can be viewed through its open jaws while the camera passes beside it.
    function belts(from: Point, to: Point) {
      for (const v of [-0.14, 0.14]) beam([from[0], from[1] - 0.17 + v * 0.15, from[2] + v], [to[0], to[1] - 0.17 + v * 0.15, to[2] + v], 0.085, steel)
    }
    const inlet: Point = [-1.44, 0, 2.7],
      throat: Point = [0, 0, 0],
      outlet: Point = [1.17, 0, -3.1]
    const size = spec.kind === 'worker' ? 1.55 : 2.25
    part('case', 0, 0.92, -0.06, size + 0.18, 0.49, 0.22, dark)
    part('case', 0, 1.19, -0.21, size + 0.1, 0.1, 0.32, steel)
    for (const x of [-0.69, 0.69]) {
      beam([x, 1.16, -0.22], [x * 1.52, 1.91, -1.6], 0.13, steel)
      part('hub', x, 0.97, 0.07, 0.043, 0.045, 0.043, silver).rx = Math.PI / 2
    }
    if (spec.kind === 'worker') {
      belts(inlet, throat)
      belts(throat, outlet)
      // A camera-facing cutaway: fixed yoke, reciprocating optical head and a
      // mechanical collet that locks the admitted job into the classification cell.
      for (const x of [-0.66, 0.66]) {
        part('case', x, 0.15, -0.18, 0.22, 0.94, 0.49, steel)
        part('case', x, 0.55, -0.18, 0.24, 0.15, 0.56, silver)
      }
      part('case', 0, 0.62, -0.24, 1.58, 0.19, 0.52, dark)
      for (let i = 0; i < 7; i++) part('case', (i - 3) * 0.17, 0.65, 0.05, 0.075, 0.2, 0.1, steel)
      const tool = part('case', 0, 0.32, 0.02, 0.67, 0.21, 0.39, silver, true)
      const scan = part('lamp', 0, 0.14, 0.13, 0.66, 0.024, 0.37, palette.run, true)
      const rotor = part('ring', 0, 0, -0.18, 0.43, 0.43, 0.63, silver, true)
      const spindle = part('case', 0, 0, -0.18, 0.8, 0.072, 0.1, steel, true)
      const jawL = part('case', -0.5, -0.03, 0.07, 0.19, 0.23, 0.37, steel, true),
        jawR = part('case', 0.5, -0.03, 0.07, 0.19, 0.23, 0.37, steel, true)
      const status = Array.from({ length: 6 }, (_, i) => part('lamp', -0.47 + i * 0.19, 0.48, 0.104, 0.135, 0.062, 0.075, palette.idle, true))
      const job = part('case', 0, 0, 0, 0.29, 0.24, 0.39, palette.admit, true)
      const tag = part('lamp', 0, 0, 0, 0.22, 0.034, 0.31, palette.admit, true)
      instruments.push((t, state, tick, distance) => {
        const clamp = step(t, 0.26, 0.43) * (1 - step(t, 0.66, 0.81)),
          work = step(t, 0.36, 0.44) * (1 - step(t, 0.66, 0.75))
        jawL.x = -0.5 + 0.22 * clamp
        jawR.x = 0.5 - 0.22 * clamp
        tool.y = 0.39 - 0.2 * clamp
        scan.y = 0.24 - 0.17 * clamp
        scan.x = Math.sin(tick * TAU * 3) * 0.14 * work
        scan.w = 0.1 + 0.53 * work
        scan.color = stateColor[state]
        rotor.rz = tick * 1.9
        spindle.rz = tick * 1.9
        const level = state === 0 ? 0 : state === 3 ? 6 : state === 1 ? 1 : 1 + Math.floor(step(t, 0.39, 0.72) * 5)
        status.forEach((lamp, i) => {
          lamp.color = i < level ? stateColor[state] : '#344152'
        })
        const enter = step(t, 0.06, 0.39),
          leave = step(t, 0.71, 0.99)
        job.x = mix(inlet[0], 0, enter) + outlet[0] * leave
        job.z = mix(inlet[2], 0, enter) + outlet[2] * leave
        // The followed record already has a unique gold mesh in this one cell.
        const primary = index === 6 && distance >= 109.5 && distance <= 116.2
        const scale = primary ? 0.001 : 0.26 * (0.3 + 0.7 * step(t, 0, 0.065)) * (1 - 0.75 * step(t, 0.97, 1))
        job.w = scale * 1.12
        job.h = scale * 0.84
        job.d = scale * 1.46
        job.color = state === 3 ? palette.done : palette.admit
        tag.x = job.x
        tag.y = job.y + job.h * 0.54
        tag.z = job.z
        tag.w = job.w * 0.8
        tag.d = job.d * 0.78
        tag.h = scale * 0.12
        tag.color = state === 3 ? palette.done : palette.admit
      })
    } else if (spec.kind === 'dedupe') {
      belts([-1.23, 0.37, 1.1], throat)
      belts([-1.23, -0.34, 1.3], throat)
      belts(throat, [1.32, 0.34, -1.75])
      belts(throat, [1.1, -0.4, 0.2])
      part('case', 0, -0.25, -0.17, 0.62, 0.23, 0.44, dark)
      part('ring', 0, 0, -0.19, 0.41, 0.41, 0.45, silver)
      const gate = part('case', 0.22, 0, 0.21, 0.6, 0.105, 0.14, silver, true)
      const key = part('lamp', 0, 0, -0.12, 0.115, 0.52, 0.12, palette.idle, true)
      const accepted = part('case', 0, 0, 0, 0.23, 0.19, 0.32, palette.admit, true)
      const duplicate = part('case', 0, 0, 0, 0.23, 0.19, 0.32, palette.admit, true)
      const badge = part('lamp', 0, 0, 0, 0.16, 0.033, 0.23, palette.admit, true)
      instruments.push((t, state) => {
        const inA = step(t, 0.05, 0.39),
          outA = step(t, 0.46, 0.88),
          inB = step(t, 0.15, 0.5),
          outB = step(t, 0.6, 0.92)
        accepted.x = -1.23 * (1 - inA) + 1.32 * outA
        accepted.y = 0.37 * (1 - inA) + 0.34 * outA
        accepted.z = 1.1 * (1 - inA) - 1.75 * outA
        accepted.color = outA > 0.03 ? palette.done : palette.admit
        duplicate.x = -1.23 * (1 - inB) + 1.1 * outB
        duplicate.y = -0.34 * (1 - inB) - 0.4 * outB
        duplicate.z = 1.3 * (1 - inB) + 0.2 * outB
        duplicate.color = outB > 0.02 ? palette.reject : palette.admit
        const disappear = 1 - step(t, 0.87, 0.99)
        duplicate.w = 0.23 * disappear
        duplicate.h = 0.19 * disappear
        duplicate.d = 0.32 * disappear
        badge.x = duplicate.x
        badge.y = duplicate.y + 0.106
        badge.z = duplicate.z
        badge.w = 0.16 * disappear
        badge.color = duplicate.color
        gate.rz = mix(0.36, -0.62, step(t, 0.43, 0.6)) + 0.94 * step(t, 0.84, 0.99)
        key.color = state === 2 ? palette.reject : stateColor[state]
      })
    } else {
      // Log offsets remain on their rack after the broker writes them. The
      // consumer carriage visibly selects a slot, reads it, then acknowledges it.
      const queue = spec.kind === 'queue',
        bulk = spec.kind === 'bulk'
      const slots = queue ? 4 : 3
      const records: Part[] = []
      for (let lane = 0; lane < slots; lane++) {
        const y = 0.46 - lane * 0.24
        part('case', -0.08, y - 0.085, -0.01, 1.78, 0.075, 0.61, steel)
        for (let j = 0; j < 5; j++) records.push(part('lamp', -0.79 + j * 0.267, y, 0.18, 0.19, 0.098, 0.14, palette.idle, true))
      }
      part('case', -0.98, 0.11, -0.13, 0.11, 1.08, 0.52, silver)
      part('case', 0.91, 0.11, -0.13, 0.11, 1.08, 0.52, silver)
      const reader = part('case', 0, 0.4, 0.23, 0.28, 0.22, 0.28, silver, true)
      const readerLight = part('lamp', 0, 0.4, 0.395, 0.26, 0.058, 0.065, palette.admit, true)
      const carrier = part('case', 0, 0.2, 0, 0.25, 0.2, 0.32, palette.admit, true)
      const pulse = part('lamp', 0, 0.41, 0, 0.19, 0.035, 0.26, palette.admit, true)
      belts([0.58, 0, 0.11], [1.39, 0.13, -2.6])
      instruments.push((t, state, tick) => {
        const selected = Math.floor(tick) % slots,
          level = Math.floor(step(t, 0.13, 0.67) * 5)
        reader.y = mix(0.46 - ((selected + slots - 1) % slots) * 0.24, 0.46 - selected * 0.24, step(t, 0.02, 0.2))
        reader.x = -0.77 + (bulk ? 0.95 : 1.26) * step(t, 0.17, 0.62)
        readerLight.y = reader.y
        readerLight.x = reader.x
        readerLight.color = stateColor[state]
        records.forEach((cell, i) => {
          cell.color = Math.floor(i / 5) === selected ? (i % 5 < level ? palette.done : palette.admit) : palette.idle
        })
        const release = step(t, 0.62, 0.98)
        carrier.x = reader.x + release * 0.88
        carrier.z = 0.24 - release * 2.58
        carrier.y = reader.y + release * (0.14 - reader.y)
        carrier.w = bulk ? 0.25 + level * 0.055 : 0.24
        carrier.color = state === 3 ? palette.done : palette.admit
        pulse.x = carrier.x
        pulse.y = carrier.y + 0.115
        pulse.z = carrier.z
        pulse.color = carrier.color
        pulse.w = carrier.w * 0.75
      })
    }
    function write(mesh: THREE.InstancedMesh, i: number, p: Part) {
      obj.position.set(p.x, p.y, p.z)
      obj.rotation.set(p.rx, p.ry, p.rz)
      obj.scale.set(p.w, p.h, p.d)
      obj.updateMatrix()
      mesh.setMatrixAt(i, obj.matrix)
      mesh.setColorAt(i, color.set(p.color))
    }
    const meshes: Partial<Record<Primitive, THREE.InstancedMesh>> = {}
    for (const kind of Object.keys(lists) as Primitive[]) {
      if (!lists[kind].length) continue
      const mesh = new THREE.InstancedMesh(geometry[kind], kind === 'lamp' ? luminous : metal, lists[kind].length)
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      lists[kind].forEach((p, i) => write(mesh, i, p))
      meshes[kind] = mesh
      group.add(mesh)
    }
    const displayGeo = new THREE.PlaneGeometry(size, 0.43)
    const screen = new THREE.Mesh(displayGeo, display)
    screen.position.set(0, 0.93, 0.099)
    group.add(screen)
    const uv = displayGeo.getAttribute('uv')
    let previous = -1
    return (distance: number, elapsed: number) => {
      group.visible = distance >= spec.depth - 34 && distance <= spec.depth + 0.9
      if (!group.visible) return
      // The selected trace physically occupies worker 02 from admission through
      // return. Anchor that actuation to its depth even when idle time is frozen.
      const tick = distance * 0.069 + elapsed * 0.205 + spec.offset
      let phase = fraction(tick)
      const anchor = index === 6 ? 0.53 : recordPhase[spec.kind]
      if (anchor !== undefined) {
        const relative = distance - (spec.depth - 8)
        const engage = 1 - step(Math.abs(relative), 3.9, 7.8)
        const fixed = fraction(anchor + relative / (index === 6 ? 8.8 : 10.5))
        const difference = fraction(fixed - phase + 0.5) - 0.5
        phase = fraction(phase + difference * engage)
      }
      const state = stop(phase)
      instruments.forEach((run) => run(phase, state, tick, distance))
      for (const slot of moving) write(meshes[slot.kind]!, slot.index, slot.part)
      for (const mesh of Object.values(meshes)) {
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
      if (previous === state) return
      previous = state
      const cell = index * 4 + state,
        left = (cell % 2) * 0.5,
        top = 1 - (Math.floor(cell / 2) * 100) / 2048,
        bottom = top - 100 / 2048
      uv.setXY(0, left, top)
      uv.setXY(1, left + 0.5, top)
      uv.setXY(2, left, bottom)
      uv.setXY(3, left + 0.5, bottom)
      uv.needsUpdate = true
    }
  })
  return {
    update: (depth: number, time: number) => {
      routeJobs(depth, time)
      for (const job of jobs) job(depth, time)
    },
    dispose: () => atlas.dispose(),
  }
}

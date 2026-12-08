import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const mix = THREE.MathUtils.lerp
const smooth = THREE.MathUtils.smoothstep
const clamp = THREE.MathUtils.clamp
const tau = Math.PI * 2

/** A softly rounded solid band, split into independent sculptural arcs. */
function sector(radius: number, breadth: number, depth: number, start: number, end: number, fillet: number) {
  const inner = radius - breadth / 2
  const outer = radius + breadth / 2
  const half = depth / 2
  const corner = Math.min(fillet, breadth * 0.49, depth * 0.49)
  const centres = [
    [outer - corner, half - corner],
    [inner + corner, half - corner],
    [inner + corner, -half + corner],
    [outer - corner, -half + corner],
  ]
  const profile = centres.flatMap(([r, z], side) =>
    Array.from({ length: 6 }, (_, step) => {
      const angle = ((side + step / 5) * Math.PI) / 2
      const nr = Math.cos(angle)
      const nz = Math.sin(angle)
      return { r: r + corner * nr, z: z + corner * nz, nr, nz }
    })
  )
  const vertices: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const sides = profile.length
  const steps = Math.max(5, Math.ceil((end - start) * 24))
  for (let i = 0; i <= steps; i++) {
    const angle = mix(start, end, i / steps)
    const x = Math.cos(angle)
    const y = Math.sin(angle)
    for (let j = 0; j < sides; j++) {
      const { r, z, nr, nz } = profile[j]
      vertices.push(r * x, r * y, z)
      normals.push(nr * x, nr * y, nz)
      uvs.push(angle * radius * 0.62, j / sides)
      if (i < steps) {
        const a = i * sides + j
        const b = i * sides + ((j + 1) % sides)
        indices.push(a, a + sides, b, b, a + sides, b + sides)
      }
    }
  }
  for (const [angle, sign] of [
    [start, -1],
    [end, 1],
  ]) {
    const x = Math.cos(angle)
    const y = Math.sin(angle)
    const base = vertices.length / 3
    vertices.push(x * radius, y * radius, 0)
    normals.push(-y * sign, x * sign, 0)
    uvs.push(0.5, 0.5)
    profile.forEach(({ r, z }, j) => {
      vertices.push(r * x, r * y, z)
      normals.push(-y * sign, x * sign, 0)
      uvs.push((r - radius) / breadth + 0.5, z / depth + 0.5)
      const next = (j + 1) % sides
      if (sign < 0) indices.push(base, base + 1 + j, base + 1 + next)
      else indices.push(base, base + 1 + next, base + 1 + j)
    })
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  return geometry
}

function brushedFinish() {
  const size = 128
  const pixels = new Uint8Array(size * size * 4)
  let seed = 1337
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let y = 0; y < size; y++) {
    const line = 214 + random() * 24
    for (let x = 0; x < size; x++) {
      const gray = Math.round(line + random() * 8)
      pixels.set([gray, gray, gray, 255], (y * size + x) * 4)
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

/** Broad studio lights reflected in the metal, using no downloaded environment map. */
function studioReflection(renderer: THREE.WebGLRenderer) {
  const width = 192
  const height = 96
  const pixels = new Uint16Array(width * height * 4)
  const softboxes = [
    [-0.8, 0.72, 0.68, 0.18, 6.0, 6.1, 6.4],
    [1.7, 0.14, 0.19, 0.74, 4.5, 5.3, 6.5],
    [-2.7, 0.05, 0.12, 0.65, 1.5, 2.15, 4.0],
    [2.9, -0.5, 0.85, 0.075, 2.6, 2.8, 3.2],
  ]
  for (let y = 0; y < height; y++) {
    const latitude = ((y + 0.5) / height - 0.5) * Math.PI
    for (let x = 0; x < width; x++) {
      const longitude = ((x + 0.5) / width - 0.5) * tau
      const ambient = 0.07 + 0.13 * Math.max(0, Math.sin(latitude))
      let red = ambient
      let green = ambient * 1.02
      let blue = ambient * 1.12
      for (const [azimuth, elevation, extentX, extentY, r, g, b] of softboxes) {
        const yaw = Math.atan2(Math.sin(longitude - azimuth), Math.cos(longitude - azimuth)) / extentX
        const pitch = (latitude - elevation) / extentY
        const light = 1 / (1 + yaw ** 6 + pitch ** 6)
        red += light * r
        green += light * g
        blue += light * b
      }
      const offset = (y * width + x) * 4
      pixels[offset] = THREE.DataUtils.toHalfFloat(red)
      pixels[offset + 1] = THREE.DataUtils.toHalfFloat(green)
      pixels[offset + 2] = THREE.DataUtils.toHalfFloat(blue)
      pixels[offset + 3] = THREE.DataUtils.toHalfFloat(1)
    }
  }
  const map = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
  map.mapping = THREE.EquirectangularReflectionMapping
  map.colorSpace = THREE.LinearSRGBColorSpace
  map.needsUpdate = true
  const pmrem = new THREE.PMREMGenerator(renderer)
  try {
    return pmrem.fromEquirectangular(map)
  } finally {
    map.dispose()
    pmrem.dispose()
  }
}

/** A single readable product system. The caller owns timing, visibility, and the renderer. */
export function createArchitectureWorld(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 70)
  const environment = studioReflection(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.86
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  renderer.setClearColor('#0d0f15', 1)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const backdropMaterial = new THREE.ShaderMaterial({
    uniforms: { aspect: { value: 1 } },
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `varying vec2 vUv; uniform float aspect;
      void main(){
        vec2 p=(vUv-vec2(.50,.52))*vec2(aspect,1.);
        float light=exp(-dot(p,p)*2.9);
        vec3 color=mix(vec3(.018,.021,.029),vec3(.068,.078,.105),light);
        gl_FragColor=vec4(color,1.);
      }`,
  })
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backdropMaterial)
  backdrop.frustumCulled = false
  backdrop.renderOrder = -10
  scene.add(backdrop)

  const key = new THREE.DirectionalLight('#f0f3ff', 3.3)
  key.position.set(-4, 9, 6)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.022
  key.shadow.bias = -0.0001
  key.shadow.intensity = 0.66
  const rim = new THREE.DirectionalLight('#cad8ff', 2.8)
  rim.position.set(4, 4, -6)
  const fill = new THREE.DirectionalLight('#9baee0', 0.75)
  fill.position.set(-7, 1, 2)
  scene.add(key, rim, fill, new THREE.AmbientLight('#d4def6', 0.32))

  const finish = brushedFinish()
  const silver = new THREE.MeshPhysicalMaterial({ color: '#c6cfde', metalness: 0.94, roughness: 0.25, roughnessMap: finish, clearcoat: 0.45, clearcoatRoughness: 0.16 })
  const ceramic = new THREE.MeshPhysicalMaterial({ color: '#e2e6ed', metalness: 0.12, roughness: 0.27, clearcoat: 0.7, clearcoatRoughness: 0.15 })
  const graphite = new THREE.MeshPhysicalMaterial({ color: '#252b35', metalness: 0.78, roughness: 0.25, clearcoat: 0.5 })
  const titanium = new THREE.MeshPhysicalMaterial({ color: '#67758b', metalness: 0.88, roughness: 0.29, roughnessMap: finish })
  const screen = new THREE.MeshPhysicalMaterial({ color: '#070c19', metalness: 0.15, roughness: 0.24, clearcoat: 0.6 })
  const ui = new THREE.MeshBasicMaterial({ color: '#b7c4de', toneMapped: false })
  const uiDim = new THREE.MeshBasicMaterial({ color: '#344059', toneMapped: false })
  const blue = new THREE.MeshPhysicalMaterial({ color: '#6276ed', emissive: '#536dee', emissiveIntensity: 0.48, metalness: 0.45, roughness: 0.25 })
  const signalMaterial = new THREE.MeshBasicMaterial({ color: '#d1ddff', toneMapped: false })
  const objects = new THREE.Group()
  scene.add(objects)

  // Shared geometries keep small details inexpensive and dispose exactly once.
  const boxes = new Map<string, THREE.BufferGeometry>()
  function box(parent: THREE.Object3D, width: number, height: number, depth: number, material: THREE.Material, x = 0, y = 0, z = 0, radius = 0.06) {
    const key = [width, height, depth, radius].join('/')
    let geometry = boxes.get(key)
    if (!geometry) {
      geometry = new RoundedBoxGeometry(width, height, depth, 3, Math.min(radius, width / 2, height / 2, depth / 2))
      boxes.set(key, geometry)
    }
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function cylinder(parent: THREE.Object3D, radius: number, height: number, material: THREE.Material, x = 0, y = 0, z = 0) {
    // Rounded lathed shoulders produce a solid machined end-cap instead of sharp discs.
    const fillet = Math.min(0.055, height * 0.24)
    const profile = [new THREE.Vector2(0, -height / 2), new THREE.Vector2(radius - fillet, -height / 2)]
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2)
      profile.push(new THREE.Vector2(radius - fillet + Math.cos(a) * fillet, -height / 2 + fillet + Math.sin(a) * fillet))
    }
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2)
      profile.push(new THREE.Vector2(radius - fillet + Math.cos(a) * fillet, height / 2 - fillet + Math.sin(a) * fillet))
    }
    profile.push(new THREE.Vector2(0, height / 2))
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), material)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  // Five independent machined stations replace the flat diorama board.
  const stationPositions = [new THREE.Vector3(-2.65, 0, 1.22), new THREE.Vector3(-2.38, 0, -1.32), new THREE.Vector3(0.08, 0, -1.52), new THREE.Vector3(2.68, 0, -0.78), new THREE.Vector3(1.48, 0, 1.42)]
  const stationMaterials = stationPositions.map(() => new THREE.MeshPhysicalMaterial({ color: '#6674a0', metalness: 0.6, roughness: 0.28, emissive: '#4669ff', emissiveIntensity: 0.12 }))
  const stations = stationPositions.map((position, index) => {
    const group = new THREE.Group()
    group.position.copy(position)
    objects.add(group)
    const baseWidth = index === 0 || index === 4 ? 2.22 : 1.82
    const baseDepth = index === 0 ? 1.58 : 1.46
    box(group, baseWidth, 0.065, baseDepth, stationMaterials[index], 0, -0.075, 0, 0.03)
    box(group, baseWidth - 0.04, 0.16, baseDepth - 0.04, graphite, 0, 0.02, 0, 0.075)
    box(group, baseWidth - 0.16, 0.08, baseDepth - 0.16, silver, 0, -0.15, 0, 0.035)
    box(group, baseWidth - 0.44, 0.15, baseDepth - 0.42, graphite, 0, -0.24, 0, 0.07)
    return group
  })

  // 01 / A familiar laptop. The activity record is one blue row in the screen.
  const laptop = stations[0]
  laptop.rotation.y = 0.15
  box(laptop, 2.05, 0.12, 1.34, silver, 0, 0.1, 0.02)
  box(laptop, 1.8, 0.035, 0.71, graphite, 0, 0.174, -0.2, 0.015)
  box(laptop, 0.5, 0.015, 0.27, titanium, 0, 0.169, 0.42, 0.007)
  const keyGeometry = new RoundedBoxGeometry(0.105, 0.024, 0.1, 1, 0.008)
  const keyboard = new THREE.InstancedMesh(keyGeometry, titanium, 52)
  const dummy = new THREE.Object3D()
  for (let i = 0; i < 52; i++) {
    dummy.position.set(((i % 13) - 6) * 0.125, 0.2, Math.floor(i / 13) * 0.125 - 0.42)
    dummy.updateMatrix()
    keyboard.setMatrixAt(i, dummy.matrix)
  }
  laptop.add(keyboard)
  const lid = new THREE.Group()
  lid.position.set(0, 0.17, -0.55)
  lid.rotation.x = -0.16
  laptop.add(lid)
  box(lid, 2.05, 1.35, 0.1, silver, 0, 0.67, 0, 0.05)
  box(lid, 1.88, 1.16, 0.018, screen, 0, 0.68, 0.058, 0.009)
  box(lid, 1.72, 0.028, 0.012, uiDim, 0, 1.14, 0.075, 0.006)
  box(lid, 0.39, 0.77, 0.013, uiDim, -0.61, 0.63, 0.075, 0.006)
  for (let i = 0; i < 4; i++) {
    box(lid, 0.84 - (i % 2) * 0.17, 0.055, 0.018, i === 1 ? blue : ui, 0.23, 0.9 - i * 0.17, 0.08, 0.009)
    box(lid, 0.06, 0.055, 0.018, i === 1 ? blue : uiDim, -0.29, 0.9 - i * 0.17, 0.08, 0.009)
  }

  // 02 / A gateway: one polished aperture, an ordered queue, a receiving core.
  const gateway = stations[1]
  box(gateway, 1.27, 0.16, 0.91, silver, 0, 0.15, 0, 0.07)
  box(gateway, 0.36, 1.14, 0.41, titanium, 0, 0.72, -0.17, 0.09)
  const gateRings = [0.73, 0.96].map((radius, level) => {
    const group = new THREE.Group()
    group.position.set(0, 1.2, 0.1)
    gateway.add(group)
    const arcs = [0, 1].map((side) => {
      const angle = side * Math.PI
      const arc = new THREE.Mesh(sector(radius, level ? 0.16 : 0.13, 0.15, angle + 0.1, angle + Math.PI - 0.1, 0.045), level ? silver : ceramic)
      arc.castShadow = arc.receiveShadow = true
      group.add(arc)
      return arc
    })
    const inlay = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.012, 8, 80, Math.PI * 1.75), blue)
    inlay.position.z = 0.086
    group.add(inlay)
    return { group, arcs, inlay }
  })
  const gateCore = box(gateway, 0.59, 0.59, 0.4, graphite, 0, 1.2, 0.1, 0.12)
  box(gateCore, 0.3, 0.3, 0.025, ceramic, 0, 0, 0.21, 0.012)
  box(gateCore, 0.13, 0.13, 0.03, blue, 0, 0, 0.23, 0.014)
  for (let i = 0; i < 3; i++) box(gateway, 0.32, 0.06, 0.34, i === 1 ? blue : titanium, -0.47 + i * 0.47, 0.27, 0.29, 0.025)

  // 03 / Durable storage, recognizable as a stack of machined database cylinders.
  const database = stations[2]
  const storageLayers = [0, 1, 2].map((index) => {
    const layer = new THREE.Group()
    layer.position.y = 0.34 + index * 0.43
    database.add(layer)
    cylinder(layer, 0.66, 0.32, index === 1 ? ceramic : silver)
    cylinder(layer, 0.62, 0.035, graphite, 0, -0.177, 0)
    const inlay = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.016, 8, 64), blue)
    inlay.rotation.x = Math.PI / 2
    inlay.position.y = -0.153
    layer.add(inlay)
    return layer
  })
  const storageLid = new THREE.Group()
  database.add(storageLid)
  cylinder(storageLid, 0.46, 0.04, titanium)
  cylinder(storageLid, 0.13, 0.05, blue, 0, 0.025, 0)
  const storageAxis = cylinder(database, 0.065, 1.7, titanium, 0, 0.83, 0)

  // 04 / One worker expands into a horizontal pool behind a shared queue.
  const workers = stations[3]
  const workerDeck = box(workers, 1.51, 0.13, 1.11, ceramic, 0, 0.16, 0, 0.06)
  box(workers, 0.22, 0.12, 0.16, blue, 0, 0.31, 0.67, 0.035)
  const workerSignals = [0, 1, 2].map(() => new THREE.MeshPhysicalMaterial({ color: '#8297ff', emissive: '#506dff', emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.24 }))
  const workerCores = [0, 1, 2].map((index) => {
    const core = new THREE.Group()
    core.position.set((index - 1) * 0.47, 0.61 + (index === 1 ? 0.18 : 0), 0)
    workers.add(core)
    box(core, 0.36, 0.78, 0.64, index === 1 ? silver : graphite, 0, 0, 0, 0.1)
    box(core, 0.24, 0.46, 0.025, screen, 0, 0.025, 0.33, 0.012)
    box(core, 0.16, 0.035, 0.03, workerSignals[index], 0, 0.13, 0.35, 0.015)
    box(core, 0.16, 0.025, 0.03, uiDim, 0, 0.035, 0.35, 0.012)
    box(core, 0.16, 0.025, 0.03, uiDim, 0, -0.06, 0.35, 0.012)
    box(core, 0.28, 0.025, 0.48, titanium, 0, 0.407, 0, 0.012)
    return core
  })

  // 05 / The same action comes back as a useful, readable product dashboard.
  const report = stations[4]
  report.rotation.y = -0.1
  box(report, 1.11, 0.1, 0.69, silver, 0, 0.14, 0.11, 0.05)
  box(report, 0.24, 0.62, 0.22, titanium, 0, 0.44, -0.09, 0.09)
  const monitor = new THREE.Group()
  monitor.position.set(0, 1.04, -0.1)
  report.add(monitor)
  box(monitor, 2.05, 1.34, 0.15, ceramic, 0, 0, 0, 0.07)
  box(monitor, 1.87, 1.14, 0.022, screen, 0, 0, 0.088, 0.01)
  box(monitor, 1.64, 0.045, 0.018, uiDim, 0, 0.43, 0.11, 0.009)
  const reportFace = box(monitor, 1.72, 0.035, 0.018, blue, 0, -0.565, 0.11, 0.009)
  const chartBars = [0.2, 0.43, 0.32, 0.62, 0.48, 0.72].map((height, index) => {
    const bar = box(monitor, 0.13, height, 0.028, index === 5 ? ui : blue, -0.56 + index * 0.225, -0.42 + height / 2, 0.12, 0.013)
    return { bar, height }
  })
  box(monitor, 1.48, 0.018, 0.016, uiDim, 0, -0.45, 0.11, 0.008)

  // Flexible signal rails remain connected as the five modules lift into their exploded views.
  const paths: THREE.CatmullRomCurve3[] = []
  const trackMaterials: THREE.MeshPhysicalMaterial[] = []
  const conduits: { path: THREE.CatmullRomCurve3; shell: THREE.Mesh<THREE.TubeGeometry>; inlay: THREE.Mesh<THREE.TubeGeometry> }[] = []
  const trackPoints = [
    [
      [-3.65, 0.9],
      [-3.94, 0.42],
      [-3.94, -1.04],
      [-3.29, -1.32],
    ],
    [
      [-1.43, -1.34],
      [-1.18, -1.4],
      [-0.83, -1.52],
    ],
    [
      [0.99, -1.52],
      [1.6, -2.04],
      [2.32, -2.04],
      [2.68, -1.49],
    ],
    [
      [3.59, -0.69],
      [3.93, -0.25],
      [3.84, 0.86],
      [3.3, 1.42],
      [2.59, 1.42],
    ],
  ]
  trackPoints.forEach((points) => {
    const path = new THREE.CatmullRomCurve3(
      points.map(([x, z]) => new THREE.Vector3(x, 0.07, z)),
      false,
      'catmullrom',
      0.35
    )
    paths.push(path)
    const conduit = new THREE.Mesh(new THREE.TubeGeometry(path, 32, 0.045, 8, false), titanium)
    conduit.castShadow = conduit.receiveShadow = true
    objects.add(conduit)
    const trackMaterial = new THREE.MeshPhysicalMaterial({ color: '#465eac', emissive: '#5477ff', emissiveIntensity: 0.22, roughness: 0.3, metalness: 0.4 })
    const track = new THREE.Mesh(new THREE.TubeGeometry(path, 32, 0.015, 6, false), trackMaterial)
    track.position.y = 0.043
    objects.add(track)
    trackMaterials.push(trackMaterial)
    conduit.frustumCulled = track.frustumCulled = false
    conduits.push({ path, shell: conduit, inlay: track })
  })
  const signalGeometry = new THREE.SphereGeometry(0.063, 16, 12)
  const signals = Array.from({ length: 3 }, (_, index) => {
    const signal = new THREE.Mesh(signalGeometry, index === 0 ? signalMaterial : blue)
    signal.scale.setScalar(1 - index * 0.18)
    objects.add(signal)
    return signal
  })
  const streamEvents = paths.flatMap((path, route) =>
    Array.from({ length: 3 }, (_, index) => {
      const mesh = new THREE.Mesh(signalGeometry, index === 0 ? signalMaterial : blue)
      mesh.scale.setScalar(index === 0 ? 0.7 : 0.45)
      objects.add(mesh)
      return { mesh, path, route, offset: index / 3 }
    })
  )
  const workerBranches = workerCores.map((core) => {
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.32, 0.67), new THREE.Vector3(0, 0.4, 0.48), new THREE.Vector3(core.position.x, 0.47, 0.35)])
    const rail = new THREE.Mesh(new THREE.TubeGeometry(path, 16, 0.013, 5, false), blue)
    const event = new THREE.Mesh(signalGeometry, signalMaterial)
    event.scale.setScalar(0.65)
    rail.frustumCulled = false
    workers.add(rail, event)
    return { path, rail, event }
  })

  const up = new THREE.Vector3(0, 1, 0)
  const point = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const binormal = new THREE.Vector3()
  function bendTube(geometry: THREE.TubeGeometry, path: THREE.CatmullRomCurve3, radius: number) {
    const segments = geometry.parameters.tubularSegments
    const sides = geometry.parameters.radialSegments
    const vertices = geometry.attributes.position
    const normals = geometry.attributes.normal
    for (let step = 0; step <= segments; step++) {
      const t = step / segments
      path.getPoint(t, point)
      path.getTangent(t, tangent)
      normal.crossVectors(tangent, up).normalize()
      binormal.crossVectors(tangent, normal).normalize()
      for (let side = 0; side <= sides; side++) {
        const angle = (side / sides) * tau
        const cosine = Math.cos(angle)
        const sine = Math.sin(angle)
        const nx = normal.x * cosine + binormal.x * sine
        const ny = normal.y * cosine + binormal.y * sine
        const nz = normal.z * cosine + binormal.z * sine
        const index = step * (sides + 1) + side
        vertices.setXYZ(index, point.x + radius * nx, point.y + radius * ny, point.z + radius * nz)
        normals.setXYZ(index, nx, ny, nz)
      }
    }
    vertices.needsUpdate = normals.needsUpdate = true
  }
  // Each station owns its finish, allowing the current subject to catch the studio light.
  const finishes = stations.map((station) => {
    const copies = new Map<THREE.Material, THREE.Material>()
    const colors: { material: THREE.MeshPhysicalMaterial | THREE.MeshBasicMaterial; original: THREE.Color }[] = []
    station.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      const material: THREE.Material | THREE.Material[] = object.material
      if (Array.isArray(material)) return
      let copy = copies.get(material)
      if (!copy) {
        copy = material.clone()
        copies.set(material, copy)
        if (copy instanceof THREE.MeshPhysicalMaterial || copy instanceof THREE.MeshBasicMaterial) colors.push({ material: copy, original: copy.color.clone() })
      }
      object.material = copy
    })
    return { colors, copies }
  })
  const liveStationMaterials = stationMaterials.map((material, index) => finishes[index].copies.get(material) as THREE.MeshPhysicalMaterial)
  const liveWorkerSignals = workerSignals.map((material) => finishes[3].copies.get(material) as THREE.MeshPhysicalMaterial)

  let aspect = 1
  let baseDistance = 16.8
  const look = new THREE.Vector3()
  const focus = new THREE.Vector3()
  const currentFocus = new THREE.Vector3()
  const previousFocus = new THREE.Vector3()
  const viewDirection = new THREE.Vector3()
  const center = new THREE.Vector3(0, 0.55, 0)
  const focusHeights = [0.5, 0.96, 1.25, 0.67, 0.82]
  const focusDistances = [5.25, 7.1, 8.1, 5.7, 5.9]
  const focusAzimuths = [-0.15, 0.2, 0.45, 0.15, -0.2]
  const weights = [0, 0, 0, 0, 0]
  const anchor = { x: 0.62, y: 0.4 }
  const anchorProjection = new THREE.Vector3()
  const anchorFeatures = [
    { object: lid, point: new THREE.Vector3(-0.82, 1.1, 0.08) },
    { object: gateCore, point: new THREE.Vector3(-0.24, 0.24, 0.23) },
    { object: storageLayers[2], point: new THREE.Vector3(-0.43, 0.16, 0.27) },
    { object: workerCores[1], point: new THREE.Vector3(-0.14, 0.34, 0.35) },
    { object: monitor, point: new THREE.Vector3(-0.79, 0.43, 0.11) },
  ]
  function resize(width: number, height: number) {
    aspect = Math.max(0.25, width / Math.max(height, 1))
    camera.aspect = aspect
    baseDistance = Math.max(13.2, 18.8 / aspect)
    camera.updateProjectionMatrix()
    backdropMaterial.uniforms.aspect.value = aspect
  }
  function render(progress: number, elapsed: number, pointerX = 0, pointerY = 0) {
    const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1)
    const time = Number.isFinite(elapsed) ? elapsed : 0
    const phase = Math.min(4, Math.floor(p * 5))
    const local = p * 5 - phase
    const previous = Math.max(0, phase - 1)
    const change = smooth(local, 0, 0.27)
    const entry = smooth(p, 0, 0.065)
    const overview = smooth(p, 0.91, 1)
    const focusAmount = entry * (1 - overview)

    stations.forEach((station, index) => {
      const current = phase === 0 ? Number(index === 0) : index === phase ? change : index === previous ? 1 - change : 0
      const weight = mix(current * entry, 0.32, overview)
      weights[index] = weight
      station.position.y = mix(-0.16, 0.64, weight) + Math.sin(time * 0.55 + index * 0.8) * 0.045
      station.scale.setScalar(mix(0.91, 1, weight))
      liveStationMaterials[index].emissiveIntensity = 0.18 + weight * (0.85 + Math.sin(time * 1.4) * 0.12)
      const brightness = mix(0.42, 1, Math.max(weight, 1 - focusAmount))
      finishes[index].colors.forEach(({ material, original }) => material.color.copy(original).multiplyScalar(brightness))
    })
    laptop.rotation.y = 0.12 + weights[0] * 0.13 * Math.sin(time * 0.36)
    lid.rotation.x = mix(-0.48, -0.12, weights[0]) + Math.sin(time * 0.7) * 0.012 * weights[0]
    gateCore.rotation.set(weights[1] * 0.18 * Math.sin(time * 0.5), weights[1] * (0.15 + Math.sin(time * 0.4) * 0.12), weights[1] * 0.1)
    gateRings.forEach(({ group, arcs, inlay }, index) => {
      const energy = weights[1]
      group.rotation.set(mix(0.05, index ? 0.72 : -0.5, energy), mix(0, index ? -0.45 : 0.55, energy), time * (index ? -0.21 : 0.27) + p * (index ? 1.6 : -1.2))
      group.position.y = 1.2 + energy * 0.2
      arcs.forEach((arc, side) => {
        const direction = side ? -1 : 1
        arc.position.y = direction * energy * (0.12 + index * 0.07)
        arc.position.z = direction * energy * 0.09
      })
      inlay.rotation.z = -time * 0.18
    })
    const storage = weights[2]
    storageLayers.forEach((layer, index) => {
      layer.position.y = 0.34 + index * (0.43 + storage * 0.46)
      layer.rotation.y = time * 0.12 * (index % 2 ? -1 : 1)
      layer.position.x = storage * Math.sin(time * 0.42 + index) * 0.055
    })
    storageLid.position.y = 1.37 + storage * 1.05
    storageAxis.scale.y = 1 + storage * 0.6
    storageAxis.position.y = 0.83 + storage * 0.44
    const replicas = smooth(p, 0.6, 0.73)
    workerDeck.scale.x = 1 + replicas * 0.38
    workerCores.forEach((core, index) => {
      const processing = weights[3]
      const join = index === 1 ? 1 : smooth(replicas, index === 0 ? 0 : 0.25, index === 0 ? 0.68 : 1)
      core.visible = join > 0.01
      core.scale.setScalar(Math.max(0.01, join))
      core.position.set((index - 1) * (0.47 + replicas * 0.34), 0.61 + (index === 1 ? 0.18 : 0) + processing * (0.28 + 0.15 * Math.sin(time * 1.25 - index * 1.3)), 0)
      core.rotation.y = processing * (index - 1) * 0.12
      liveWorkerSignals[index].emissiveIntensity = 0.5 + processing * (0.75 + Math.sin(time * 2.4 - index * 1.2) * 0.45)
      const branch = workerBranches[index]
      // The joining replica scales and turns, so its queue connection follows the
      // actual front indicator instead of a fixed point beside the growing chassis.
      const port = branch.path.points[2]
      port.set(0, 0.13, 0.37).multiply(core.scale).applyEuler(core.rotation).add(core.position)
      branch.path.points[1].set(port.x * 0.45, mix(0.32, port.y, 0.35), 0.53)
      branch.path.updateArcLengths()
      bendTube(branch.rail.geometry, branch.path, 0.013)
      branch.rail.visible = branch.event.visible = core.visible && p >= 0.6
      branch.path.getPointAt((time * 0.45 + index * 0.31 + p * 2) % 1, branch.event.position)
    })
    monitor.position.y = 1.04 + weights[4] * 0.22
    monitor.rotation.y = Math.sin(time * 0.38) * weights[4] * 0.07
    reportFace.scale.x = 0.3 + weights[4] * 0.7
    chartBars.forEach(({ bar, height }, index) => {
      const growth = smooth(p, 0.8 + index * 0.008, 0.87 + index * 0.008)
      const reporting = mix(0.18, 1, growth)
      bar.scale.y = reporting
      bar.position.y = -0.42 + (height * reporting) / 2
    })
    conduits.forEach(({ path, shell, inlay }, index) => {
      path.points.forEach((point, i) => {
        const t = i / (path.points.length - 1)
        point.y = mix(stations[index].position.y, stations[index + 1].position.y, t) - 0.075 - Math.sin(t * Math.PI) * 0.27
      })
      path.updateArcLengths()
      bendTube(shell.geometry, path, 0.045)
      bendTube(inlay.geometry, path, 0.015)
      trackMaterials[index].emissiveIntensity = index < phase ? 0.65 : index === phase ? 1.0 : 0.15
    })
    const route = Math.min(3, phase)
    const travel = phase === 4 ? 1 : smooth(local, 0.08, 0.9)
    signals.forEach((signal, index) => {
      signal.visible = phase < 4 && travel > index * 0.055
      paths[route].getPointAt(clamp(travel - index * 0.055, 0, 1), signal.position)
      signal.position.y += 0.05
    })
    streamEvents.forEach(({ mesh, path, route, offset }) => {
      mesh.visible = route <= phase
      path.getPointAt((time * 0.16 + offset + p * 0.7) % 1, mesh.position)
      mesh.position.y += 0.05
    })

    // Native scrolling drives the complete camera path: reversing a scroll reverses the shot.
    currentFocus.copy(stations[phase].position).addScaledVector(up, focusHeights[phase])
    previousFocus.copy(stations[previous].position).addScaledVector(up, focusHeights[previous])
    focus.lerpVectors(previousFocus, currentFocus, change)
    look.copy(center).lerp(focus, focusAmount)
    const orbit = mix(0.24, mix(focusAzimuths[previous], focusAzimuths[phase], change), focusAmount)
    const elevation = mix(0.57, 0.42, focusAmount)
    viewDirection.set(orbit + Math.sin(time * 0.22) * 0.018 * focusAmount, elevation, 1).normalize()
    const closeDistance = mix(focusDistances[previous], focusDistances[phase], change) * Math.max(1, 0.93 / aspect)
    // Open the shot before the worker replicas join: both the raised data store
    // and the lower shared queue stay visible during this vertical handoff.
    const scaleHandoff = smooth(p, 0.57, 0.6) * (1 - smooth(p, 0.61, 0.655))
    const distance = mix(baseDistance, closeDistance, focusAmount) + scaleHandoff * 3.8
    // The layout reserves a separate caption column; center each subject in its own canvas.
    camera.position.copy(look).addScaledVector(viewDirection, distance)
    camera.position.x += clamp(pointerX, -1, 1) * 0.14
    camera.position.y += clamp(pointerY, -1, 1) * 0.1
    camera.lookAt(look)
    renderer.render(scene, camera)
    // Caption connectors use the same camera and device transforms as the rendered frame.
    // These are normalized CSS-canvas coordinates, independent of the drawing buffer/DPR.
    camera.updateMatrixWorld()
    const feature = anchorFeatures[phase]
    feature.object.localToWorld(anchorProjection.copy(feature.point)).project(camera)
    const x = anchorProjection.x * 0.5 + 0.5
    const y = 0.5 - anchorProjection.y * 0.5
    if (Number.isFinite(x) && Number.isFinite(y)) {
      anchor.x = clamp(x, 0.08, 0.94)
      anchor.y = clamp(y, 0.08, 0.94)
    }
  }
  function getAnchor() {
    return { x: anchor.x, y: anchor.y }
  }
  function dispose() {
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        geometries.add(object.geometry)
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
        if (object instanceof THREE.InstancedMesh) object.dispose()
      }
    })
    geometries.forEach((geometry) => geometry.dispose())
    finishes.forEach(({ copies }) => copies.forEach((_, original) => materials.add(original)))
    materials.forEach((material) => material.dispose())
    key.shadow.dispose()
    finish.dispose()
    environment.dispose()
  }
  return { resize, render, getAnchor, dispose }
}

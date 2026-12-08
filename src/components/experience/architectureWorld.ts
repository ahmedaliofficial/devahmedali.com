import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const mix = THREE.MathUtils.lerp
const smooth = THREE.MathUtils.smoothstep
const clamp = THREE.MathUtils.clamp
const tau = Math.PI * 2
const fract = (value: number) => value - Math.floor(value)
/** Settles with a small overshoot, used when a new replica joins the pool. */
const settle = (t: number) => {
  const u = clamp(t, 0, 1) - 1
  return 1 + 2.6 * u * u * u + 1.6 * u * u
}

const CHAPTERS = 6
/** Layers follow the story: clients, edge, API pods, stream, state, realtime. */
const CLIENTS = 0
const EDGE = 1
const PODS = 2
const STREAM = 3
const STATE = 4
const LIVE = 5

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

type Flow = {
  curve: THREE.QuadraticBezierCurve3
  color: THREE.Color
  count: number
  speed: number
  size: number
  offset: number
  layers: number[]
  amount: number
}

type Label = {
  sprite: THREE.Sprite
  material: THREE.SpriteMaterial
  texture: THREE.CanvasTexture
  canvas: HTMLCanvasElement
  layer: number
  minor: boolean
  text: string
}

/**
 * A running system map: traffic grows, a load balancer spreads it, API pods scale out
 * horizontally, Kafka partitions rebalance across a consumer group, reads go cache-first,
 * writes replicate, and results stream back to every client in real time.
 *
 * Every frame is a pure function of (progress, elapsed), so scrolling back returns the
 * exact same pose and pausing holds the picture still.
 */
export function createArchitectureWorld(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 120)
  const environment = studioReflection(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.8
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
        vec2 p=(vUv-vec2(.52,.5))*vec2(aspect,1.);
        float light=exp(-dot(p,p)*2.2);
        vec3 color=mix(vec3(.018,.021,.029),vec3(.06,.07,.098),light);
        gl_FragColor=vec4(color,1.);
      }`,
  })
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backdropMaterial)
  backdrop.frustumCulled = false
  backdrop.renderOrder = -10
  scene.add(backdrop)

  const key = new THREE.DirectionalLight('#f0f3ff', 3.1)
  key.position.set(-6, 14, 9)
  key.target.position.set(0, 0, -1)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -13, right: 13, top: 10, bottom: -10, near: 1, far: 40 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.025
  key.shadow.bias = -0.0002
  key.shadow.intensity = 0.62
  const rim = new THREE.DirectionalLight('#cad8ff', 2.4)
  rim.position.set(5, 5, -8)
  const fill = new THREE.DirectionalLight('#9baee0', 0.7)
  fill.position.set(-9, 2, 3)
  scene.add(key, key.target, rim, fill, new THREE.AmbientLight('#d4def6', 0.3))

  // A quiet engineering grid gives the system a floor plan without competing with it.
  const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(48, 36), new THREE.ShadowMaterial({ color: '#000000', opacity: 0.42 }))
  shadowFloor.rotation.x = -Math.PI / 2
  shadowFloor.position.set(-0.5, -0.11, -1.2)
  shadowFloor.receiveShadow = true
  const gridMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vWorld; void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 vWorld;
      float lines(vec2 g, float size){vec2 c=g/size;vec2 a=abs(fract(c-.5)-.5)/fwidth(c);return 1.-min(min(a.x,a.y),1.);}
      void main(){
        vec2 g=vWorld.xz;
        vec2 d=g-vec2(-.5,-1.3);
        float fade=exp(-dot(d,d)*.0075);
        float v=(lines(g,.5)*.035+lines(g,2.5)*.085)*fade;
        gl_FragColor=vec4(vec3(.55,.63,1.)*v,1.);
      }`,
  })
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(48, 36), gridMaterial)
  grid.rotation.x = -Math.PI / 2
  grid.position.set(-0.5, -0.105, -1.2)
  scene.add(shadowFloor, grid)

  const finish = brushedFinish()
  const silver = new THREE.MeshPhysicalMaterial({ color: '#c6cfde', metalness: 0.94, roughness: 0.25, roughnessMap: finish, clearcoat: 0.45, clearcoatRoughness: 0.16 })
  const ceramic = new THREE.MeshPhysicalMaterial({ color: '#e2e6ed', metalness: 0.12, roughness: 0.27, clearcoat: 0.7, clearcoatRoughness: 0.15 })
  const graphite = new THREE.MeshPhysicalMaterial({ color: '#252b35', metalness: 0.78, roughness: 0.25, clearcoat: 0.5 })
  const titanium = new THREE.MeshPhysicalMaterial({ color: '#67758b', metalness: 0.88, roughness: 0.29, roughnessMap: finish })
  const screen = new THREE.MeshPhysicalMaterial({ color: '#070c19', metalness: 0.15, roughness: 0.24, clearcoat: 0.6 })
  const plate = new THREE.MeshPhysicalMaterial({ color: '#3a4566', metalness: 0.6, roughness: 0.3, emissive: '#3552d6', emissiveIntensity: 0.16 })
  const ui = new THREE.MeshBasicMaterial({ color: '#b7c4de', toneMapped: false })
  const uiDim = new THREE.MeshBasicMaterial({ color: '#344059', toneMapped: false })
  const blue = new THREE.MeshPhysicalMaterial({ color: '#6276ed', emissive: '#536dee', emissiveIntensity: 0.55, metalness: 0.45, roughness: 0.25 })
  const teal = new THREE.MeshPhysicalMaterial({ color: '#3fbfa8', emissive: '#2fd3b4', emissiveIntensity: 0.5, metalness: 0.4, roughness: 0.25 })
  const ember = new THREE.MeshPhysicalMaterial({ color: '#e0605a', emissive: '#ff4f45', emissiveIntensity: 0.45, metalness: 0.4, roughness: 0.25 })
  const violet = new THREE.MeshPhysicalMaterial({ color: '#cfd3ff', emissive: '#7a68ff', emissiveIntensity: 0.55, metalness: 0.2, roughness: 0.3 })
  const outlineMaterial = new THREE.LineDashedMaterial({ color: '#5a6cc0', dashSize: 0.16, gapSize: 0.12, transparent: true, opacity: 0.7 })

  const objects = new THREE.Group()
  scene.add(objects)
  const layers = Array.from({ length: CHAPTERS }, () => {
    const layer = new THREE.Group()
    objects.add(layer)
    return layer
  })

  // Shared geometries keep repeated details inexpensive and dispose exactly once.
  const geometries = new Map<string, THREE.BufferGeometry>()
  function shared(key: string, make: () => THREE.BufferGeometry) {
    let geometry = geometries.get(key)
    if (!geometry) {
      geometry = make()
      geometries.set(key, geometry)
    }
    return geometry
  }
  function box(parent: THREE.Object3D, width: number, height: number, depth: number, material: THREE.Material, x = 0, y = 0, z = 0, radius = 0.06) {
    const geometry = shared(['box', width, height, depth, radius].join('/'), () => new RoundedBoxGeometry(width, height, depth, 3, Math.min(radius, width / 2, height / 2, depth / 2)))
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function cylinder(parent: THREE.Object3D, radius: number, height: number, material: THREE.Material, x = 0, y = 0, z = 0) {
    const geometry = shared(['cyl', radius, height].join('/'), () => {
      // Rounded lathed shoulders read as a machined part instead of a sharp disc.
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
      return new THREE.LatheGeometry(profile, 56)
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function torus(parent: THREE.Object3D, radius: number, tube: number, material: THREE.Material, y = 0, flat = true) {
    const mesh = new THREE.Mesh(
      shared(['torus', radius, tube].join('/'), () => new THREE.TorusGeometry(radius, tube, 10, 72)),
      material
    )
    if (flat) mesh.rotation.x = Math.PI / 2
    mesh.position.y = y
    parent.add(mesh)
    return mesh
  }
  /** A dashed boundary, like a cluster or deployment drawn on a whiteboard. */
  function outline(parent: THREE.Object3D, x: number, z: number, width: number, depth: number) {
    const w = width / 2
    const d = depth / 2
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-w, 0, -d), new THREE.Vector3(w, 0, -d), new THREE.Vector3(w, 0, d), new THREE.Vector3(-w, 0, d), new THREE.Vector3(-w, 0, -d)])
    const line = new THREE.Line(geometry, outlineMaterial)
    line.computeLineDistances()
    line.position.set(x, -0.098, z)
    parent.add(line)
    return line
  }
  /** Materials animated per object; the layer dimming pass leaves these alone. */
  function live(color: THREE.ColorRepresentation, additive = false) {
    const material = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: additive, depthWrite: !additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending })
    material.userData.live = true
    return material
  }
  function spawnRing(parent: THREE.Object3D, x: number, z: number, radius: number) {
    const material = live('#9fb2ff', true)
    const ring = torus(parent, radius, 0.014, material, 0.04)
    ring.position.x = x
    ring.position.z = z
    ring.visible = false
    return { ring, material }
  }

  // ── 01 / Clients: web and mobile sessions. More arrive as traffic grows. ────────────
  const clientLayer = layers[CLIENTS]
  const clientColumns = [-7.7, -8.6, -9.5]
  const clientRows = [-0.55, 0.55, -1.65, 1.65]
  const clients = clientColumns.flatMap((x) => clientRows.map((z) => new THREE.Vector3(x, 0, z))).map((position, index) => {
    const node = new THREE.Group()
    node.position.copy(position)
    node.rotation.y = 0.32
    clientLayer.add(node)
    const glass = live('#0e1631')
    if (index % 3 === 1) {
      box(node, 0.34, 0.05, 0.26, titanium, 0, 0.025, 0.02, 0.02)
      const body = new THREE.Group()
      body.position.set(0, 0.05, -0.02)
      body.rotation.x = -0.28
      node.add(body)
      box(body, 0.27, 0.52, 0.04, silver, 0, 0.27, 0, 0.04)
      box(body, 0.23, 0.45, 0.01, glass, 0, 0.28, 0.022, 0.008)
    } else {
      box(node, 0.66, 0.045, 0.46, silver, 0, 0.022, 0, 0.02)
      box(node, 0.56, 0.008, 0.2, graphite, 0, 0.047, 0.05, 0.004)
      const lid = new THREE.Group()
      lid.position.set(0, 0.04, -0.21)
      lid.rotation.x = -0.26
      node.add(lid)
      box(lid, 0.66, 0.42, 0.03, silver, 0, 0.21, 0, 0.02)
      box(lid, 0.6, 0.36, 0.01, glass, 0, 0.21, 0.017, 0.006)
    }
    return { node, glass }
  })
  const clientAnchor = new THREE.Object3D()
  clientAnchor.position.set(-7.75, 0.55, 0.55)
  clientLayer.add(clientAnchor)

  // ── 02 / Load balancer: one entry point, a distributor ring, health-checked upstreams.
  const edgeLayer = layers[EDGE]
  const balancer = new THREE.Group()
  balancer.position.set(-5.5, 0, 0)
  edgeLayer.add(balancer)
  cylinder(balancer, 0.95, 0.14, graphite)
  cylinder(balancer, 0.86, 0.06, plate, 0, 0.09, 0)
  cylinder(balancer, 0.3, 0.86, titanium, 0, 0.5, 0)
  const balancerHead = box(balancer, 0.92, 0.38, 0.92, ceramic, 0, 1.08, 0, 0.14)
  box(balancerHead, 0.5, 0.06, 0.02, blue, 0, 0.06, 0.465, 0.01)
  box(balancerHead, 0.3, 0.04, 0.02, titanium, 0, -0.06, 0.465, 0.01)
  cylinder(balancer, 0.2, 0.06, blue, 0, 1.3, 0)
  const distributor = new THREE.Group()
  distributor.position.y = 0.5
  balancer.add(distributor)
  torus(distributor, 0.66, 0.045, silver)
  for (let i = 0; i < 4; i++) box(distributor, 0.14, 0.1, 0.14, blue, Math.cos((i / 4) * tau) * 0.66, 0, Math.sin((i / 4) * tau) * 0.66, 0.03)

  // ── 03 / API pods: a stateless deployment that scales out from two to eight replicas.
  const podLayer = layers[PODS]
  box(podLayer, 2.6, 0.1, 4.3, graphite, -2.3, -0.05, 0, 0.05)
  box(podLayer, 2.42, 0.03, 4.12, plate, -2.3, 0.015, 0, 0.015)
  outline(podLayer, -2.15, -0.1, 3.3, 4.9)
  const podSlots = [
    [-2.9, -0.5],
    [-1.7, 0.5],
    [-2.9, 0.5],
    [-1.7, -0.5],
    [-2.9, -1.5],
    [-1.7, 1.5],
    [-2.9, 1.5],
    [-1.7, -1.5],
  ]
  const pods = podSlots.map(([x, z]) => {
    const node = new THREE.Group()
    node.position.set(x, 0, z)
    podLayer.add(node)
    const body = new THREE.Group()
    node.add(body)
    box(body, 0.84, 0.46, 0.68, graphite, 0, 0.27, 0, 0.1)
    box(body, 0.76, 0.05, 0.6, silver, 0, 0.52, 0, 0.025)
    box(body, 0.62, 0.26, 0.012, screen, 0, 0.27, 0.343, 0.008)
    box(body, 0.3, 0.026, 0.014, ui, -0.1, 0.34, 0.35, 0.008)
    box(body, 0.44, 0.045, 0.01, uiDim, -0.04, 0.23, 0.347, 0.01)
    const barMaterial = live('#7d93ff')
    const bar = box(body, 0.44, 0.045, 0.014, barMaterial, -0.04, 0.23, 0.351, 0.01)
    const led = live('#7d93ff')
    box(body, 0.06, 0.06, 0.02, led, 0.24, 0.34, 0.35, 0.02)
    return { node, body, bar, barMaterial, led, ...spawnRing(podLayer, x, z, 0.5) }
  })
  // The autoscaler's view: average CPU across the deployment.
  const gauge = new THREE.Group()
  gauge.position.set(-0.75, 0, -1.85)
  podLayer.add(gauge)
  cylinder(gauge, 0.2, 0.08, titanium, 0, 0.04, 0)
  box(gauge, 0.26, 1.5, 0.06, titanium, 0, 0.8, -0.09, 0.03)
  const gaugeMaterial = live('#ffb454')
  const gaugeFill = box(gauge, 0.15, 1.36, 0.1, gaugeMaterial, 0, 0.8, 0, 0.04)
  box(gauge, 0.26, 0.02, 0.12, ui, 0, 0.08 + 1.36 * 0.7, 0, 0.01)

  // ── 04 / Event stream: a Kafka topic with four partitions and three brokers. ────────
  const streamLayer = layers[STREAM]
  box(streamLayer, 2.9, 0.14, 4.1, graphite, 1.7, 0, -0.3, 0.07)
  box(streamLayer, 2.78, 0.03, 3.98, plate, 1.7, 0.08, -0.3, 0.015)
  const laneZ = [-1.1, -0.37, 0.37, 1.1]
  const laneStart = 0.55
  const laneLength = 2.35
  laneZ.forEach((z) => {
    box(streamLayer, 2.4, 0.05, 0.46, screen, 1.7, 0.12, z, 0.02)
    box(streamLayer, 2.4, 0.012, 0.025, blue, 1.7, 0.15, z - 0.2, 0.006)
    box(streamLayer, 2.4, 0.012, 0.025, blue, 1.7, 0.15, z + 0.2, 0.006)
  })
  box(streamLayer, 0.16, 0.3, 2.8, ceramic, 0.38, 0.22, 0, 0.06)
  ;[0.85, 1.7, 2.55].forEach((x) => {
    box(streamLayer, 0.66, 0.92, 0.42, silver, x, 0.55, -1.95, 0.08)
    box(streamLayer, 0.42, 0.045, 0.02, blue, x, 0.78, -1.73, 0.01)
    box(streamLayer, 0.42, 0.03, 0.02, uiDim, x, 0.66, -1.73, 0.01)
    box(streamLayer, 0.42, 0.03, 0.02, uiDim, x, 0.58, -1.73, 0.01)
  })
  const messagesPerLane = 10
  const messages = new THREE.InstancedMesh(new RoundedBoxGeometry(0.17, 0.08, 0.28, 2, 0.03), violet, laneZ.length * messagesPerLane)
  messages.castShadow = true
  messages.frustumCulled = false
  streamLayer.add(messages)
  const streamAnchor = new THREE.Object3D()
  streamAnchor.position.set(0.55, 0.3, -0.37)
  streamLayer.add(streamAnchor)

  // Consumer group: one worker per partition at full scale.
  box(streamLayer, 1.3, 0.1, 4.4, graphite, 4.75, -0.05, 0, 0.05)
  box(streamLayer, 1.14, 0.03, 4.24, plate, 4.75, 0.015, 0, 0.015)
  outline(streamLayer, 4.75, 0, 1.7, 4.9)
  const workerZ = [-1.65, -0.55, 0.55, 1.65]
  const workerRank = [2, 0, 1, 3]
  const workers = workerZ.map((z) => {
    const node = new THREE.Group()
    node.position.set(4.75, 0, z)
    streamLayer.add(node)
    const body = new THREE.Group()
    node.add(body)
    box(body, 0.74, 0.12, 0.74, silver, 0, 0.06, 0, 0.04)
    box(body, 0.62, 0.56, 0.62, graphite, 0, 0.42, 0, 0.1)
    box(body, 0.44, 0.2, 0.012, screen, 0, 0.44, 0.316, 0.008)
    box(body, 0.24, 0.026, 0.014, ui, -0.05, 0.48, 0.322, 0.008)
    box(body, 0.18, 0.026, 0.014, uiDim, -0.08, 0.41, 0.322, 0.008)
    const led = live('#8ea2ff')
    box(body, 0.05, 0.05, 0.016, led, 0.15, 0.48, 0.322, 0.016)
    const spinner = new THREE.Group()
    spinner.position.y = 0.78
    body.add(spinner)
    torus(spinner, 0.2, 0.035, blue)
    box(spinner, 0.08, 0.06, 0.08, ceramic, 0.2, 0, 0, 0.02)
    box(spinner, 0.08, 0.06, 0.08, ceramic, -0.2, 0, 0, 0.02)
    return { node, body, led, spinner, ...spawnRing(streamLayer, 4.75, z, 0.45) }
  })

  // ── 05 / State: Redis in front, a Postgres primary, two read replicas. ─────────────
  const stateLayer = layers[STATE]
  const redis = new THREE.Group()
  redis.position.set(-2.3, 0, -4.5)
  stateLayer.add(redis)
  cylinder(redis, 0.8, 0.14, graphite)
  cylinder(redis, 0.64, 0.24, ceramic, 0, 0.22, 0)
  cylinder(redis, 0.64, 0.24, silver, 0, 0.48, 0)
  torus(redis, 0.6, 0.016, ember, 0.345)
  torus(redis, 0.6, 0.016, ember, 0.085)
  cylinder(redis, 0.28, 0.05, ember, 0, 0.625, 0)
  const redisRing = new THREE.Group()
  redisRing.position.y = 0.35
  redis.add(redisRing)
  torus(redisRing, 0.9, 0.028, titanium)
  for (let i = 0; i < 6; i++) box(redisRing, 0.09, 0.07, 0.09, ember, Math.cos((i / 6) * tau) * 0.9, 0, Math.sin((i / 6) * tau) * 0.9, 0.025)

  function database(x: number, z: number, levels: number, radius: number) {
    const group = new THREE.Group()
    group.position.set(x, 0, z)
    stateLayer.add(group)
    cylinder(group, radius + 0.2, 0.14, graphite)
    for (let i = 0; i < levels; i++) {
      const y = 0.24 + i * (radius * 0.6)
      cylinder(group, radius, radius * 0.5, i % 2 ? ceramic : silver, 0, y, 0)
      torus(group, radius - 0.03, 0.014, teal, y - radius * 0.22)
    }
    const top = 0.24 + (levels - 1) * radius * 0.6 + radius * 0.25
    cylinder(group, radius * 0.45, 0.05, teal, 0, top + 0.02, 0)
    return { group, top: top + 0.05 }
  }
  const primary = database(2.6, -4.6, 3, 0.56)
  const replicas = [database(0.4, -4.95, 2, 0.42), database(4.8, -4.95, 2, 0.42)]
  const stateAnchor = new THREE.Object3D()
  stateAnchor.position.set(-2.8, 0.55, -4.0)
  stateLayer.add(stateAnchor)

  // ── 06 / Realtime: a Socket.io hub broadcasts fresh results and a dashboard listens.
  const liveLayer = layers[LIVE]
  const hub = new THREE.Group()
  hub.position.set(7.5, 0, 0)
  liveLayer.add(hub)
  cylinder(hub, 0.9, 0.14, graphite)
  cylinder(hub, 0.78, 0.06, plate, 0, 0.09, 0)
  cylinder(hub, 0.24, 1.2, silver, 0, 0.7, 0)
  cylinder(hub, 0.36, 0.1, blue, 0, 1.33, 0)
  ;[0.5, 0.8, 1.1].forEach((y) => torus(hub, 0.42, 0.03, titanium, y))
  const waves = [0, 1, 2].map(() => {
    const material = live('#7fdcff', true)
    return { mesh: torus(hub, 0.6, 0.012, material, 0.14), material }
  })
  const dashboard = new THREE.Group()
  dashboard.position.set(8.1, 0, 2.5)
  dashboard.rotation.y = -0.38
  liveLayer.add(dashboard)
  box(dashboard, 0.9, 0.08, 0.5, silver, 0, 0.04, 0, 0.03)
  box(dashboard, 0.18, 0.62, 0.16, titanium, 0, 0.38, -0.1, 0.06)
  const monitor = new THREE.Group()
  monitor.position.set(0, 1.12, -0.08)
  dashboard.add(monitor)
  box(monitor, 1.76, 1.06, 0.12, ceramic, 0, 0, 0, 0.06)
  box(monitor, 1.62, 0.92, 0.02, screen, 0, 0, 0.07, 0.01)
  box(monitor, 1.3, 0.04, 0.016, uiDim, -0.08, 0.36, 0.085, 0.008)
  box(monitor, 0.14, 0.04, 0.016, blue, 0.6, 0.36, 0.085, 0.008)
  const chart = Array.from({ length: 8 }, (_, index) => box(monitor, 0.12, 0.6, 0.024, index === 7 ? ui : blue, -0.6 + index * 0.17, -0.1, 0.09, 0.012))
  const liveAnchor = new THREE.Object3D()
  liveAnchor.position.set(-0.25, 1.3, 0.2)
  hub.add(liveAnchor)

  // ── Labels name each part, drawn on canvas so the world stays self-contained. ──────
  const labelLayer = new THREE.Group()
  scene.add(labelLayer)
  const labels: Label[] = []
  function label(x: number, y: number, z: number, layer: number, minor = false) {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 150
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false })
    const sprite = new THREE.Sprite(material)
    sprite.center.set(0.5, 0)
    sprite.position.set(x, y, z)
    sprite.renderOrder = 20
    labelLayer.add(sprite)
    const entry = { sprite, material, texture, canvas, layer, minor, text: '' }
    labels.push(entry)
    return entry
  }
  function write(entry: Label, title: string, detail: string) {
    const text = title + '\n' + detail
    if (entry.text === text) return
    entry.text = text
    const context = entry.canvas.getContext('2d')
    if (!context) return
    const { width, height } = entry.canvas
    const titleFont = '600 44px Inter, "Helvetica Neue", Arial, sans-serif'
    const detailFont = '500 27px ui-monospace, "SF Mono", Menlo, monospace'
    context.clearRect(0, 0, width, height)
    context.font = titleFont
    const titleWidth = context.measureText(title).width
    context.font = detailFont
    const detailWidth = context.measureText(detail).width
    const w = Math.min(width - 4, Math.max(titleWidth, detailWidth) + 78)
    const x = (width - w) / 2
    context.fillStyle = 'rgba(12, 14, 22, 0.8)'
    context.strokeStyle = 'rgba(170, 185, 255, 0.24)'
    context.lineWidth = 2
    context.beginPath()
    if (context.roundRect) context.roundRect(x, 4, w, height - 8, 24)
    else context.rect(x, 4, w, height - 8)
    context.fill()
    context.stroke()
    context.fillStyle = '#8ea2ff'
    context.beginPath()
    context.arc(x + 31, 48, 6, 0, tau)
    context.fill()
    context.fillStyle = '#f1f3fa'
    context.font = titleFont
    context.fillText(title, x + 52, 64)
    context.fillStyle = '#9aa8d8'
    context.font = detailFont
    context.fillText(detail, x + 52, 112)
    entry.texture.needsUpdate = true
  }
  // The compute row is labelled in front, the state row behind, so the two never collide.
  const clientLabel = label(-8.6, 0.25, 2.55, CLIENTS)
  write(label(-5.5, 1.55, 0, EDGE), 'Load balancer', 'nginx · round-robin')
  const podLabel = label(-2.3, 0.3, 2.6, PODS)
  write(label(1.7, 0.3, 2.2, STREAM), 'Kafka topic', 'brokers ×3 · partitions ×4')
  const workerLabel = label(4.75, 0.3, 2.6, STREAM)
  write(label(-2.3, 1.15, -4.5, STATE), 'Redis', 'cache-first reads')
  write(label(2.6, primary.top + 0.45, -4.6, STATE), 'PostgreSQL', 'primary · writes')
  write(label(0.4, replicas[0].top + 0.25, -4.95, STATE, true), 'Read replica', 'async replication')
  write(label(4.8, replicas[1].top + 0.25, -4.95, STATE, true), 'Read replica', 'async replication')
  write(label(7.5, 1.65, 0, LIVE), 'Realtime', 'socket.io push')
  write(label(8.1, 2.0, 2.5, LIVE, true), 'Live dashboard', 'reporting api')

  // ── Flows: every connection is a curve with packets travelling along it. ──────────
  const palette = {
    request: new THREE.Color('#8ea2ff'),
    hot: new THREE.Color('#ffb454'),
    hit: new THREE.Color('#eef2ff'),
    event: new THREE.Color('#b4a6ff'),
    write: new THREE.Color('#5fe0c8'),
    live: new THREE.Color('#7fdcff'),
  }
  const flows: Flow[] = []
  function flow(color: THREE.Color, count: number, speed: number, size: number, ...owners: number[]) {
    const entry: Flow = {
      curve: new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()),
      color: color.clone(),
      count,
      speed,
      size,
      offset: fract(flows.length * 0.618034),
      layers: owners,
      amount: 0,
    }
    flows.push(entry)
    return entry
  }
  const requestFlows = clients.map(() => flow(palette.request, 3, 0.62, 1, CLIENTS, EDGE))
  const balanceFlows = pods.map(() => flow(palette.request, 3, 0.72, 1, EDGE, PODS))
  const produceFlows = pods.map(() => flow(palette.event, 2, 0.55, 0.9, PODS, STREAM))
  const consumeFlows = laneZ.map(() => flow(palette.event, 3, 0.6, 0.9, STREAM))
  const cacheReads = pods.map(() => flow(palette.request, 1, 0.5, 0.8, PODS, STATE))
  const cacheHits = pods.map(() => flow(palette.hit, 2, 0.95, 0.8, PODS, STATE))
  const cacheMiss = flow(palette.request, 2, 0.4, 0.8, STATE)
  const writeFlows = workers.map(() => flow(palette.write, 2, 0.5, 0.9, STREAM, STATE))
  const replicationFlows = replicas.map(() => flow(palette.write, 3, 0.45, 0.75, STATE))
  const notifyFlows = workers.map(() => flow(palette.live, 2, 0.6, 0.9, STREAM, LIVE))
  const dashboardFlow = flow(palette.live, 3, 0.55, 0.9, LIVE)
  const pushFlows = clients.map(() => flow(palette.live, 2, 0.3, 1.1, LIVE, CLIENTS))

  // All rails share one additive line buffer; all packets share two instanced meshes.
  const railSegments = 22
  const railPositions = new Float32Array(flows.length * railSegments * 6)
  const railColors = new Float32Array(flows.length * railSegments * 6)
  const railGeometry = new THREE.BufferGeometry()
  railGeometry.setAttribute('position', new THREE.BufferAttribute(railPositions, 3).setUsage(THREE.DynamicDrawUsage))
  railGeometry.setAttribute('color', new THREE.BufferAttribute(railColors, 3).setUsage(THREE.DynamicDrawUsage))
  const rails = new THREE.LineSegments(railGeometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))
  rails.frustumCulled = false
  scene.add(rails)
  const packetCapacity = flows.reduce((sum, entry) => sum + entry.count, 0)
  const packetGeometry = new THREE.SphereGeometry(0.052, 14, 10)
  const packets = new THREE.InstancedMesh(packetGeometry, new THREE.MeshBasicMaterial({ toneMapped: false }), packetCapacity)
  const halos = new THREE.InstancedMesh(packetGeometry, new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }), packetCapacity)
  packets.frustumCulled = halos.frustumCulled = false
  packets.setColorAt(0, palette.hit)
  halos.setColorAt(0, palette.hit)
  scene.add(packets, halos)

  // Each layer owns material copies so the subject of a chapter can catch the light
  // while the rest of the system recedes.
  const finishes = layers.map((layer) => {
    const copies = new Map<THREE.Material, THREE.Material>()
    const tints: { material: THREE.Material & { color: THREE.Color }; color: THREE.Color; emissive: number; clearcoat: number }[] = []
    layer.traverse((object) => {
      const target = object as THREE.Object3D & { material?: THREE.Material | THREE.Material[] }
      const material = target.material
      if (!material || Array.isArray(material) || material.userData.live) return
      let copy = copies.get(material)
      if (!copy) {
        copy = material.clone()
        copies.set(material, copy)
        if ('color' in copy && copy.color instanceof THREE.Color) {
          const physical = copy instanceof THREE.MeshPhysicalMaterial ? copy : null
          tints.push({ material: copy as THREE.Material & { color: THREE.Color }, color: copy.color.clone(), emissive: physical?.emissiveIntensity ?? 0, clearcoat: physical?.clearcoat ?? 0 })
        }
      }
      target.material = copy
    })
    return { copies, tints }
  })

  // ── Story: which layers each chapter highlights, and where the camera looks. ─────────
  const relevance = [
    [1, 0.75, 0, 0, 0, 0],
    [0.7, 1, 0.85, 0, 0, 0],
    [0, 0.7, 1, 0, 0, 0],
    [0, 0, 0.75, 1, 0, 0],
    [0, 0, 0.75, 0.6, 1, 0],
    [0.85, 0, 0, 0.7, 0, 1],
  ]
  const focusPoints = [
    new THREE.Vector3(-7.9, 0.45, 0.1),
    new THREE.Vector3(-4.6, 0.7, 0),
    new THREE.Vector3(-2.0, 0.55, -0.2),
    new THREE.Vector3(3.0, 0.5, -0.1),
    new THREE.Vector3(0.6, 0.6, -3.2),
    new THREE.Vector3(4.2, 1.5, 0.2),
  ]
  const focusDistances = [8.6, 10.2, 9.0, 10.6, 12.2, 15.5]
  const focusAzimuths = [0.18, 0.08, 0.04, -0.08, 0.05, -0.12]
  const focusElevations = [0.5, 0.52, 0.6, 0.58, 0.85, 0.48]
  const anchorTargets = [clientAnchor, balancerHead, pods[0].body, streamAnchor, stateAnchor, liveAnchor]
  const anchorOffsets = [new THREE.Vector3(), new THREE.Vector3(-0.3, 0.12, 0.46), new THREE.Vector3(-0.32, 0.4, 0.34), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const overviewLook = new THREE.Vector3(0.1, 0.2, -1.2)

  const weights = new Array<number>(CHAPTERS).fill(0)
  const brightness = new Array<number>(CHAPTERS).fill(1)
  const online = new Array<number>(CHAPTERS).fill(1)
  const podJoin = new Array<number>(pods.length).fill(0)
  const workerJoin = new Array<number>(workers.length).fill(0)
  const laneOwner = new Array<number>(laneZ.length).fill(0)
  const workerShare = new Array<number>(workers.length).fill(0)
  const anchor = { x: 0.62, y: 0.4 }

  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const look = new THREE.Vector3()
  const focus = new THREE.Vector3()
  const viewDirection = new THREE.Vector3()
  const projection = new THREE.Vector3()
  const matrix = new THREE.Matrix4()
  const rotation = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const tint = new THREE.Color()
  const coolLed = new THREE.Color('#7d93ff')
  const glassIdle = new THREE.Color('#121b3a')
  let aspect = 1
  let baseDistance = 20

  function arc(entry: Flow, from: THREE.Vector3, to: THREE.Vector3, lift: number, sideways = 0) {
    entry.curve.v0.copy(from)
    entry.curve.v2.copy(to)
    entry.curve.v1.lerpVectors(from, to, 0.5)
    entry.curve.v1.y = Math.max(from.y, to.y) + lift
    entry.curve.v1.z += sideways
  }
  function world(object: THREE.Object3D, x: number, y: number, z: number, target: THREE.Vector3) {
    return object.localToWorld(target.set(x, y, z))
  }

  function resize(width: number, height: number) {
    aspect = Math.max(0.25, width / Math.max(height, 1))
    camera.aspect = aspect
    baseDistance = Math.max(21, 38 / aspect)
    camera.updateProjectionMatrix()
    backdropMaterial.uniforms.aspect.value = aspect
    // Labels hold a steady on-screen size: about 54 CSS pixels tall.
    const labelHeight = 0.63 * clamp(54 / Math.max(height, 1), 0.05, 0.13)
    labels.forEach(({ sprite }) => sprite.scale.set(labelHeight * (640 / 150), labelHeight, 1))
  }

  function render(progress: number, elapsed: number, pointerX = 0, pointerY = 0) {
    const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1)
    const time = Number.isFinite(elapsed) ? elapsed : 0
    const phase = Math.min(CHAPTERS - 1, Math.floor(p * CHAPTERS))
    const local = p * CHAPTERS - phase
    const previous = Math.max(0, phase - 1)
    const change = smooth(local, 0, 0.27)
    const entry = smooth(p, 0, 0.05)
    const overview = smooth(p, 0.93, 1)
    const focusAmount = entry * (1 - overview)

    // ── The simulation: demand, capacity and the system's response. ───────────────────
    const traffic = smooth(p, 0.015, 0.14)
    const clientCount = mix(4, clients.length, traffic)
    const podCount = mix(2, pods.length, smooth(p, 0.355, 0.47))
    const load = clamp((0.45 + traffic * 3.4) / (podCount + 1.6), 0.18, 0.97)
    const hot = smooth(load, 0.55, 0.85)
    const workerCount = mix(1, workers.length, smooth(p, 0.525, 0.62))
    online[STREAM] = smooth(p, 0.47, 0.51)
    online[STATE] = smooth(p, 0.635, 0.675)
    online[LIVE] = smooth(p, 0.8, 0.84)

    for (let chapter = 0; chapter < CHAPTERS; chapter++) {
      const current = phase === 0 ? Number(chapter === 0) : chapter === phase ? change : chapter === previous ? 1 - change : 0
      weights[chapter] = current * entry
    }
    layers.forEach((layer, index) => {
      let highlight = 0
      for (let chapter = 0; chapter < CHAPTERS; chapter++) highlight = Math.max(highlight, weights[chapter] * relevance[chapter][index])
      brightness[index] = mix(0.34, 1, Math.max(highlight, 1 - focusAmount)) * mix(0.26, 1, online[index])
      // Parts of the system that are not built yet wait just below the floor plan.
      layer.position.y = (online[index] - 1) * 0.35
      // Colour alone does not dim polished parts: reflections and clearcoat follow too.
      finishes[index].tints.forEach(({ material, color, emissive, clearcoat }) => {
        material.color.copy(color).multiplyScalar(brightness[index])
        if (material instanceof THREE.MeshPhysicalMaterial) {
          material.emissiveIntensity = emissive * brightness[index]
          material.envMapIntensity = brightness[index] * brightness[index]
          material.clearcoat = clearcoat * brightness[index] * brightness[index]
        }
      })
    })

    // Clients: new sessions arrive; screens flash when a live update lands.
    clients.forEach(({ node, glass }, index) => {
      const join = index < 4 ? 1 : clamp(clientCount - index, 0, 1)
      node.visible = join > 0.01
      node.scale.setScalar(Math.max(0.001, settle(join)))
      const flash = online[LIVE] * Math.pow(0.5 + 0.5 * Math.sin(time * 2.1 + index * 1.7), 6)
      glass.color.copy(glassIdle).lerp(palette.live, flash * 0.65).multiplyScalar(mix(0.45, 1.2, brightness[CLIENTS]))
      requestFlows[index].amount = join * mix(0.34, 1, traffic)
      pushFlows[index].amount = join * online[LIVE]
    })

    distributor.rotation.y = time * (0.6 + traffic * 1.4)

    // API pods: the autoscaler adds replicas; average CPU falls back to a healthy level.
    tint.copy(coolLed).lerp(palette.hot, hot)
    pods.forEach(({ node, body, bar, barMaterial, led, ring, material }, index) => {
      const join = index < 2 ? 1 : clamp(podCount - index, 0, 1)
      podJoin[index] = join
      node.visible = join > 0.005
      body.scale.setScalar(Math.max(0.001, settle(join)))
      body.position.y = (1 - smooth(join, 0, 0.7)) * 1.5
      body.position.x = Math.sin(time * 31 + index * 2.3) * 0.01 * hot
      const cpu = clamp(load + Math.sin(time * 1.7 + index * 1.9) * 0.05, 0.08, 1)
      bar.scale.x = cpu
      bar.position.x = -0.26 + 0.22 * cpu
      barMaterial.color.copy(tint).multiplyScalar(brightness[PODS])
      led.color.copy(tint).multiplyScalar(brightness[PODS] * (hot > 0.4 ? 0.6 + 0.4 * Math.abs(Math.sin(time * 6 + index)) : 1))
      ring.visible = join > 0.02 && join < 0.98
      ring.scale.setScalar(0.6 + join * 1.2)
      material.opacity = (1 - join) * 0.9 * brightness[PODS]
      balanceFlows[index].amount = join
      balanceFlows[index].color.copy(palette.request).lerp(palette.hot, hot * 0.85)
      produceFlows[index].amount = join * online[STREAM]
      cacheReads[index].amount = join * online[STATE]
      cacheHits[index].amount = join * online[STATE]
    })
    gaugeFill.scale.y = load
    gaugeFill.position.y = 0.12 + (1.36 * load) / 2
    gaugeMaterial.color.copy(tint).multiplyScalar(brightness[PODS])

    // Consumer group: workers join and partitions rebalance to the nearest owner.
    workers.forEach((_, slot) => {
      workerJoin[slot] = workerRank[slot] === 0 ? 1 : clamp(workerCount - workerRank[slot], 0, 1)
      workerShare[slot] = 0
    })
    laneZ.forEach((_, lane) => {
      let owner = lane
      if (workerJoin[lane] < 0.55) {
        let best = Infinity
        workerZ.forEach((z, slot) => {
          const distance = Math.abs(z - workerZ[lane])
          if (slot !== lane && workerJoin[slot] >= 0.55 && distance < best) {
            best = distance
            owner = slot
          }
        })
      }
      laneOwner[lane] = owner
      workerShare[owner] += 1
    })
    workers.forEach(({ node, body, led, spinner, ring, material }, slot) => {
      const join = workerJoin[slot]
      node.visible = join > 0.005
      body.scale.setScalar(Math.max(0.001, settle(join)))
      body.position.y = (1 - smooth(join, 0, 0.7)) * 1.4
      spinner.rotation.y = time * (1.2 + workerShare[slot] * 0.9) * online[STREAM]
      led.color.copy(palette.request).multiplyScalar(brightness[STREAM] * (0.55 + 0.45 * Math.abs(Math.sin(time * (2 + workerShare[slot]) + slot))))
      ring.visible = join > 0.02 && join < 0.98
      ring.scale.setScalar(0.6 + join * 1.2)
      material.opacity = (1 - join) * 0.9 * brightness[STREAM]
      writeFlows[slot].amount = join * online[STATE]
      notifyFlows[slot].amount = join * online[LIVE]
    })

    // Kafka partitions: an append-only log per lane, backing up while a worker is shared.
    for (let lane = 0; lane < laneZ.length; lane++) {
      const share = workerShare[laneOwner[lane]] || 1
      const visible = Math.round(mix(5, messagesPerLane, (share - 1) / 3))
      const speed = 0.3 / Math.sqrt(share)
      for (let k = 0; k < messagesPerLane; k++) {
        const t = fract(time * speed + k / messagesPerLane + lane * 0.21)
        const fade = Math.min(1, t * 8, (1 - t) * 8)
        const shown = k < visible ? fade * online[STREAM] : 0
        scale.setScalar(Math.max(0.001, shown))
        matrix.compose(a.set(laneStart + t * laneLength, 0.19, laneZ[lane]), rotation.identity(), scale)
        messages.setMatrixAt(lane * messagesPerLane + k, matrix)
      }
      consumeFlows[lane].amount = online[STREAM]
    }
    messages.instanceMatrix.needsUpdate = true

    redisRing.rotation.y = time * 1.6
    cacheMiss.amount = online[STATE]
    replicationFlows.forEach((entry) => (entry.amount = online[STATE]))
    dashboardFlow.amount = online[LIVE]
    waves.forEach(({ mesh, material }, index) => {
      const t = fract(time * 0.42 + index / 3)
      mesh.scale.setScalar(0.6 + t * 2.2)
      material.opacity = (1 - t) * 0.75 * online[LIVE] * brightness[LIVE]
    })
    chart.forEach((bar, index) => {
      const height = mix(0.12, 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(time * 0.9 + index * 1.3)), online[LIVE])
      bar.scale.y = height / 0.6
      bar.position.y = -0.4 + height / 2
    })

    // Live readouts on the labels.
    const clientsShown = Math.round(clientCount)
    write(clientLabel, `Clients ×${clientsShown}`, 'web · mobile · requests')
    write(podLabel, `API pods ×${Math.max(2, Math.floor(podCount + 0.02))}`, `stateless · cpu ${Math.round(load * 100)}%`)
    const workersShown = workerJoin.filter((join) => join >= 0.55).length
    write(workerLabel, `Workers ×${workersShown}`, workersShown < workers.length ? `consumer group · lag ↑` : 'consumer group · lag 0')

    // ── Connections, recomputed from the animated parts each frame. ───────────────────
    objects.updateMatrixWorld(true)
    const balancerIn = world(balancer, -0.5, 1.05, 0, b)
    clients.forEach(({ node }, index) => {
      world(node, 0.1, 0.32, 0, a)
      arc(requestFlows[index], a, balancerIn, 0.55)
    })
    const balancerOut = world(balancer, 0.48, 1.05, 0, c)
    pods.forEach(({ body }, index) => {
      arc(balanceFlows[index], balancerOut, world(body, -0.42, 0.32, 0, a), 0.45)
    })
    pods.forEach(({ body }, index) => {
      world(body, 0.42, 0.3, 0, a)
      arc(produceFlows[index], a, world(streamLayer, laneStart, 0.22, laneZ[index % laneZ.length], b), 0.35)
      world(body, 0, 0.56, -0.2, a)
      world(redis, 0, 0.68, 0, b)
      arc(cacheReads[index], a, b, 0.9, 0.25)
      arc(cacheHits[index], b, a, 1.35, -0.25)
    })
    arc(cacheMiss, world(replicas[0].group, -0.2, replicas[0].top, 0, a), world(redis, 0.35, 0.6, 0, b), 0.55)
    laneZ.forEach((z, lane) => {
      const owner = laneOwner[lane]
      const target = world(workers[owner].body, -0.37, 0.42, 0, b)
      if (owner !== lane && workerJoin[lane] > 0) target.lerp(world(workers[lane].body, -0.37, 0.42, 0, c), smooth(workerJoin[lane], 0.2, 0.55))
      arc(consumeFlows[lane], world(streamLayer, laneStart + laneLength, 0.22, z, a), target, 0.25)
    })
    workers.forEach(({ body }, slot) => {
      world(body, 0, 0.82, -0.2, a)
      arc(writeFlows[slot], a, world(primary.group, 0, primary.top, 0, b), 1.3)
      world(body, 0.37, 0.42, 0, a)
      arc(notifyFlows[slot], a, world(hub, -0.25, 0.75, 0, b), 0.5)
    })
    world(primary.group, 0, primary.top, 0, a)
    replicas.forEach((replica, index) => arc(replicationFlows[index], a, world(replica.group, 0, replica.top, 0, b), 0.5))
    arc(dashboardFlow, world(hub, 0.2, 1.3, 0.2, a), world(monitor, -0.88, 0, 0.05, b), 0.5)
    const hubTop = world(hub, 0, 1.42, 0, c)
    clients.forEach(({ node }, index) => {
      world(node, 0, 0.55, 0, a)
      arc(pushFlows[index], hubTop, a, 3.4 + (index % 4) * 0.22, (index % 4) * 0.35 - 0.5)
    })

    // Rails and packets: density follows each flow's amount; colour follows its layers.
    let vertex = 0
    let packet = 0
    for (const entry of flows) {
      let intensity = 0
      for (const owner of entry.layers) intensity = Math.max(intensity, brightness[owner])
      const strength = entry.amount * intensity * 0.3
      entry.curve.getPoint(0, a)
      for (let step = 1; step <= railSegments; step++) {
        entry.curve.getPoint(step / railSegments, b)
        railPositions.set([a.x, a.y, a.z, b.x, b.y, b.z], vertex * 3)
        for (let end = 0; end < 2; end++) railColors.set([entry.color.r * strength, entry.color.g * strength, entry.color.b * strength], (vertex + end) * 3)
        vertex += 2
        a.copy(b)
      }
      if (entry.amount <= 0.01) continue
      tint.copy(entry.color).multiplyScalar(0.25 + 0.75 * intensity)
      for (let k = 0; k < entry.count; k++) {
        if ((k + 0.5) / entry.count > entry.amount + 0.001) continue
        const t = fract(time * entry.speed + k / entry.count + entry.offset)
        entry.curve.getPoint(t, a)
        scale.setScalar(entry.size * Math.min(1, Math.sin(Math.PI * t) * 4))
        matrix.compose(a, rotation.identity(), scale)
        packets.setMatrixAt(packet, matrix)
        packets.setColorAt(packet, tint)
        halos.setMatrixAt(packet, matrix.scale(scale.setScalar(2.8)))
        halos.setColorAt(packet, tint)
        packet++
      }
    }
    railGeometry.attributes.position.needsUpdate = true
    railGeometry.attributes.color.needsUpdate = true
    packets.count = halos.count = packet
    packets.instanceMatrix.needsUpdate = halos.instanceMatrix.needsUpdate = true
    if (packets.instanceColor) packets.instanceColor.needsUpdate = true
    if (halos.instanceColor) halos.instanceColor.needsUpdate = true

    labels.forEach(({ material, layer, minor }) => {
      let highlight = 0
      for (let chapter = 0; chapter < CHAPTERS; chapter++) highlight = Math.max(highlight, weights[chapter] * relevance[chapter][layer])
      // Secondary parts are named only while their layer is the subject.
      const presence = minor ? smooth(highlight, 0.6, 0.95) : mix(0.28, 1, Math.max(highlight, 1 - focusAmount))
      material.opacity = presence * mix(0.12, 1, online[layer])
    })

    // ── Camera: native scrolling drives the whole shot, so reversing reverses it. ─────
    focus.lerpVectors(focusPoints[previous], focusPoints[phase], change)
    look.copy(overviewLook).lerp(focus, focusAmount)
    const orbit = mix(0.02, mix(focusAzimuths[previous], focusAzimuths[phase], change), focusAmount)
    const elevation = mix(0.95, mix(focusElevations[previous], focusElevations[phase], change), focusAmount)
    viewDirection.set(orbit + Math.sin(time * 0.2) * 0.015 * focusAmount, elevation, 1).normalize()
    const closeDistance = mix(focusDistances[previous], focusDistances[phase], change) * Math.max(1, 1.45 / aspect)
    const distance = mix(baseDistance, closeDistance, focusAmount)
    camera.position.copy(look).addScaledVector(viewDirection, distance)
    camera.position.x += clamp(pointerX, -1, 1) * 0.25
    camera.position.y += clamp(pointerY, -1, 1) * 0.16
    camera.lookAt(look)
    renderer.render(scene, camera)

    // Caption connectors use the same camera as the rendered frame, in normalized CSS coordinates.
    camera.updateMatrixWorld()
    anchorTargets[phase].localToWorld(projection.copy(anchorOffsets[phase])).project(camera)
    const x = projection.x * 0.5 + 0.5
    const y = 0.5 - projection.y * 0.5
    if (Number.isFinite(x) && Number.isFinite(y)) {
      anchor.x = clamp(x, 0.08, 0.94)
      anchor.y = clamp(y, 0.08, 0.94)
    }
  }
  function getAnchor() {
    return { x: anchor.x, y: anchor.y }
  }
  function dispose() {
    const ownedGeometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    scene.traverse((object) => {
      const target = object as THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] }
      if (target.geometry) ownedGeometries.add(target.geometry)
      if (target.material) for (const material of Array.isArray(target.material) ? target.material : [target.material]) materials.add(material)
      if (object instanceof THREE.InstancedMesh) object.dispose()
    })
    ownedGeometries.forEach((geometry) => geometry.dispose())
    finishes.forEach(({ copies }) => copies.forEach((_, original) => materials.add(original)))
    materials.forEach((material) => material.dispose())
    labels.forEach(({ texture }) => texture.dispose())
    key.shadow.dispose()
    finish.dispose()
    environment.dispose()
  }
  return { resize, render, getAnchor, dispose }
}

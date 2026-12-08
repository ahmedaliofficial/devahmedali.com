import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const turn = Math.PI * 2
const smooth = THREE.MathUtils.smoothstep
const mix = THREE.MathUtils.lerp

/** A solid annular sector, with a fillet along the lips and flat machined ends. */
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
    Array.from({ length: 4 }, (_, step) => {
      const angle = ((side + step / 3) * Math.PI) / 2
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
  const steps = Math.max(5, Math.ceil((end - start) * 19))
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
    const line = 170 + random() * 64
    for (let x = 0; x < size; x++) {
      const gray = Math.round(line + random() * 20)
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

function studioReflection(renderer: THREE.WebGLRenderer) {
  const width = 192
  const height = 96
  const pixels = new Uint16Array(width * height * 4)
  // Rectangular softboxes give the rotating ceramic and metal different specular signatures.
  const boxes = [
    [-0.8, 0.72, 0.58, 0.16, 6.0, 5.1, 4.15],
    [1.7, 0.14, 0.19, 0.74, 4.5, 5.3, 6.5],
    [-2.7, 0.05, 0.19, 0.65, 4.2, 1.15, 0.45],
    [2.9, -0.5, 0.85, 0.075, 2.8, 2.3, 1.9],
  ]
  for (let y = 0; y < height; y++) {
    const latitude = ((y + 0.5) / height - 0.5) * Math.PI
    for (let x = 0; x < width; x++) {
      const longitude = ((x + 0.5) / width - 0.5) * turn
      const ambient = 0.05 + 0.14 * Math.max(0, Math.sin(latitude))
      let red = ambient,
        green = ambient * 0.89,
        blue = ambient * 0.84
      for (const [azimuth, elevation, extentX, extentY, r, g, b] of boxes) {
        const yaw = Math.atan2(Math.sin(longitude - azimuth), Math.cos(longitude - azimuth)) / extentX
        const pitch = (latitude - elevation) / extentY
        const value = 1 / (1 + yaw ** 6 + pitch ** 6)
        red += value * r
        green += value * g
        blue += value * b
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
    pmrem.dispose()
    map.dispose()
  }
}

/** The owner supplies time, normalized device pointer, scroll progress and tap impulse. */
export function createOrbitalWorld(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(40, 1, 0.055, 80)
  const environment = studioReflection(renderer)
  scene.environment = environment.texture
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.setClearColor(0x171419, 1)
  const main = new THREE.Group()
  scene.add(main)

  const backdrop = new THREE.ShaderMaterial({
    uniforms: { aspect: { value: 1 }, travel: { value: 0 } },
    depthWrite: false,
    depthTest: false,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy, 1.0, 1.0);}',
    fragmentShader: `
      varying vec2 vUv;
      uniform float aspect;
      uniform float travel;
      void main() {
        vec2 p = (vUv - vec2(.52,.53)) * vec2(aspect, 1.);
        float key = exp(-dot(p-vec2(-.12,.14),p-vec2(-.12,.14))*2.4);
        float rim = exp(-dot(p-vec2(.72,.17),p-vec2(.72,.17))*3.8);
        float day = smoothstep(.08,.50,travel);
        float dusk = smoothstep(.48,.95,travel);
        vec3 edge = mix(mix(vec3(.046,.048,.059),vec3(.103,.059,.102),day),vec3(.042,.055,.117),dusk);
        vec3 centre = mix(mix(vec3(.175,.121,.102),vec3(.35,.19,.24),day),vec3(.155,.18,.34),dusk);
        vec3 c = mix(edge,centre,key);
        c += rim * mix(vec3(.012,.036,.046),vec3(.06,.023,.082),day);
        gl_FragColor = vec4(c,1.);
      }`,
  })
  const background = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backdrop)
  background.frustumCulled = false
  background.renderOrder = -10
  scene.add(background)

  const key = new THREE.DirectionalLight('#fff0d9', 3.45)
  key.position.set(-3, 5, 7)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  key.castShadow = true
  key.shadow.mapSize.set(768, 768)
  Object.assign(key.shadow.camera, { left: -4.3, right: 4.3, top: 4.3, bottom: -4.3, near: 1, far: 21 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.012
  key.shadow.intensity = 0.74
  key.shadow.radius = 2.0
  const rim = new THREE.DirectionalLight('#cbe3ff', 2.6)
  rim.position.set(4, 1.8, -4)
  const bounce = new THREE.DirectionalLight('#ff7548', 1.1)
  bounce.position.set(-3, -2.8, 0)
  scene.add(key, rim, bounce, new THREE.AmbientLight('#e4c6aa', 0.26))

  const finish = brushedFinish()
  const copper = new THREE.MeshStandardMaterial({ color: '#ce4d2b', metalness: 0.68, roughness: 0.33, roughnessMap: finish, bumpMap: finish, bumpScale: 0.002 })
  const tangerine = new THREE.MeshStandardMaterial({ color: '#ff7d3a', metalness: 0.48, roughness: 0.25 })
  const porcelain = new THREE.MeshStandardMaterial({ color: '#ddcdb4', metalness: 0.15, roughness: 0.28 })
  const titanium = new THREE.MeshStandardMaterial({ color: '#4f555d', metalness: 0.91, roughness: 0.31, roughnessMap: finish })
  const champagne = new THREE.MeshStandardMaterial({ color: '#ceaa7b', metalness: 0.9, roughness: 0.32, roughnessMap: finish })
  const graphite = new THREE.MeshStandardMaterial({ color: '#22252a', metalness: 0.66, roughness: 0.32 })
  const ignition = new THREE.MeshStandardMaterial({ color: '#ffa14b', emissive: '#ff5726', emissiveIntensity: 0.5, metalness: 0.64, roughness: 0.25 })
  const paletteInputs: [THREE.Color, string, string, string][] = [
    [copper.color, '#ce4d2b', '#ed9965', '#716fce'],
    [porcelain.color, '#ddcdb4', '#f2d4bb', '#dad9ef'],
    [champagne.color, '#ceaa7b', '#dda179', '#a4b9dd'],
    [titanium.color, '#4f555d', '#716478', '#777cad'],
    [rim.color, '#cbe3ff', '#ffc0cb', '#abb8ff'],
    [bounce.color, '#ff7548', '#ff8b68', '#9a84ff'],
  ]
  const paletteStops = paletteInputs.map(([target, a, b, c]) => ({ target, warm: new THREE.Color(a), apricot: new THREE.Color(b), dusk: new THREE.Color(c) }))
  const settings = [
    { radius: 2.56, breadth: 0.46, depth: 0.53, count: 3, tiltX: 0.79, tiltY: -0.63, twist: -0.44, speed: 0.43, magnification: 2.55, faces: [copper, copper, porcelain] },
    { radius: 2.04, breadth: 0.31, depth: 0.43, count: 3, tiltX: -0.7, tiltY: 0.79, twist: 0.46, speed: -0.55, magnification: 2.0, faces: [porcelain, porcelain, titanium] },
    { radius: 1.57, breadth: 0.28, depth: 0.37, count: 2, tiltX: 0.44, tiltY: 1.15, twist: -0.15, speed: 0.74, magnification: 1.63, faces: [titanium, champagne] },
    { radius: 1.19, breadth: 0.22, depth: 0.26, count: 3, tiltX: -0.87, tiltY: -0.3, twist: -0.69, speed: -0.65, magnification: 1.4, faces: [copper, tangerine, graphite] },
  ]

  const rings = settings.map((spec, level) => {
    const group = new THREE.Group()
    main.add(group)
    const modules = Array.from({ length: spec.count }, (_, i) => {
      const piece = new THREE.Group()
      group.add(piece)
      const step = turn / spec.count
      const angle = step * i
      const halfSweep = step / 2 - (level === 0 ? 0.105 : 0.075)
      const start = angle - halfSweep
      const end = angle + halfSweep
      const body = sector(spec.radius, spec.breadth, spec.depth, start, end, spec.depth * 0.135)
      const casting = new THREE.Mesh(body, spec.faces[i])
      casting.castShadow = casting.receiveShadow = true
      piece.add(casting)
      // Fine ridges around the sidewall and the asymmetric index cuts make rotation readable.
      const ridges = [-0.17, 0.17].map((h) => sector(spec.radius + spec.breadth * 0.5, 0.016, 0.018, start + 0.025, end - 0.025, 0.004).translate(0, 0, spec.depth * h))
      const engraved = mergeGeometries(ridges)
      ridges.forEach((g) => g.dispose())
      piece.add(new THREE.Mesh(engraved, level === 0 ? champagne : graphite))

      const marks: THREE.BufferGeometry[] = Array.from({ length: level === 0 ? 11 : 7 }, (_, tick) => {
        const a = start + 0.12 + tick * (level === 0 ? 0.036 : 0.047)
        const length = spec.breadth * (tick % 5 === 0 ? 0.63 : 0.36)
        const r = spec.radius + (spec.breadth - length) * 0.27
        const geometry = new THREE.BoxGeometry(length, 0.018, 0.009)
        geometry.rotateZ(a).translate(Math.cos(a) * r, Math.sin(a) * r, spec.depth / 2 + 0.001)
        return geometry
      })
      const fasteners = [end - 0.14, end - 0.25].map((a) => {
        const radius = spec.breadth * 0.125
        const bolt = new THREE.CylinderGeometry(radius, radius * 0.8, 0.014, 16).rotateX(Math.PI / 2)
        return bolt.translate(Math.cos(a) * spec.radius, Math.sin(a) * spec.radius, spec.depth / 2 + 0.002)
      })
      marks.push(...fasteners)
      const etched = mergeGeometries(marks)
      marks.forEach((g) => g.dispose())
      piece.add(new THREE.Mesh(etched, spec.faces[i] === titanium || spec.faces[i] === graphite ? champagne : graphite))
      return { piece, x: Math.cos(angle), y: Math.sin(angle), phase: angle + level }
    })
    return { group, spec, modules }
  })

  // Nine lathed, stepped fins turn the hub into a fluted rotor when the gimbals expose it.
  const core = new THREE.Group()
  main.add(core)
  const coreRadius = 0.88
  const hub = new THREE.Mesh(new THREE.SphereGeometry(coreRadius * 0.92, 40, 24), graphite)
  hub.receiveShadow = true
  core.add(hub)
  const fins = 9
  for (let i = 0; i < fins; i++) {
    const y = mix(-0.78, 0.78, i / (fins - 1))
    const radiusAt = (height: number) => Math.sqrt(Math.max(0.02, coreRadius ** 2 - height ** 2))
    const half = 0.047
    const profile = [
      [radiusAt(y - half) * 0.89, y - half],
      [radiusAt(y - half) - 0.017, y - half],
      [radiusAt(y - half + 0.016), y - half + 0.016],
      [radiusAt(y + half - 0.016), y + half - 0.016],
      [radiusAt(y + half) - 0.017, y + half],
      [radiusAt(y + half) * 0.89, y + half],
    ].map(([r, h]) => new THREE.Vector2(r, h))
    const fin = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), i === 4 ? ignition : i === 0 || i === 8 ? champagne : tangerine)
    fin.castShadow = fin.receiveShadow = true
    core.add(fin)
  }
  // Initially stowed behind the rotor, these bearing races telescope out during the dolly.
  const races = [1.3, 1.16, 1.03].map((magnification, i) => {
    const group = new THREE.Group()
    const race = new THREE.Mesh(sector(1.26 - i * 0.11, 0.085, 0.11, 0, turn, 0.025), i % 2 ? copper : champagne)
    const sleeve = new THREE.Mesh(sector(1.33 - i * 0.11, 0.18, 0.25, 0, turn, 0.038), graphite)
    sleeve.position.z = -0.1
    group.add(race, sleeve)
    main.add(group)
    return { group, magnification }
  })
  let homeDistance = 10.1
  let aspect = 1
  function resize(width: number, height: number) {
    aspect = Math.max(0.15, width / Math.max(1, height))
    camera.aspect = aspect
    homeDistance = Math.max(10.1, 9.3 / aspect)
    camera.updateProjectionMatrix()
    backdrop.uniforms.aspect.value = aspect
  }

  function render(progress: number, elapsed: number, pointerX: number, pointerY: number, impulse: number) {
    const p = THREE.MathUtils.clamp(progress, 0, 1)
    const align = 0.18 * p + 0.82 * smooth(p, 0.02, 0.94)
    const expand = Math.sin(Math.PI * p)
    const dolly = 0.12 * p + 0.88 * smooth(p, 0.04, 1)
    const cameraZ = homeDistance * (1 - 0.38 * dolly)
    // Screen size varies inversely with camera distance. Interpolate the projected
    // scale so the near rim glides past the crop at the same pace in either direction.
    const planeDepth = (magnification: number) => cameraZ - homeDistance / mix(1, magnification, dolly)
    const breathing = 0.5 + 0.5 * Math.sin(elapsed * 1.05)
    const apricot = smooth(p, 0.08, 0.5)
    const dusk = smooth(p, 0.48, 0.95)
    for (const { target, warm, apricot: mid, dusk: night } of paletteStops) target.lerpColors(warm, mid, apricot).lerp(night, dusk)
    main.position.set(mix(0, aspect > 1 ? 0.2 : 0.08, dolly), 0, 0)
    main.rotation.set((-pointerY * 0.27 + 0.05 * Math.sin(elapsed * 0.52)) * (1 - align), pointerX * 0.39 * (1 - align), 0)
    rings.forEach(({ group, spec, modules }, level) => {
      const asymmetry = Math.sin(elapsed * 0.52 + level)
      const float = 0.15 * Math.sin(elapsed * 0.46 + level)
      group.position.set(expand * Math.cos(level * 2.3) * 0.2, expand * Math.sin(level * 2.3) * 0.14, planeDepth(spec.magnification))
      group.rotation.order = 'YXZ'
      group.rotation.set(
        mix(spec.tiltX + asymmetry * 0.24, 0.05 * Math.sin(level * 2), align) + impulse * (level % 2 ? 0.3 : -0.26),
        mix(spec.tiltY + float, 0.075 * Math.cos(level * 2), align),
        spec.twist + elapsed * spec.speed + p * (level % 2 ? -0.78 : 0.95) + impulse * (0.25 + level * 0.12)
      )
      group.scale.setScalar(1 + align * 0.035)
      modules.forEach(({ piece, x, y, phase }) => {
        const gap = expand * (0.46 - level * 0.07) + impulse * (0.68 - level * 0.095) + 0.055 * (1 - align) * breathing
        piece.position.set(x * gap, y * gap, Math.sin(phase + elapsed * 0.51) * 0.1 * expand)
        piece.rotation.z = expand * 0.1 * Math.sin(phase) + impulse * 0.18 * Math.cos(phase)
      })
    })
    core.position.set(-0.05 * expand, 0.04 * expand, planeDepth(1.02) - 0.26 * expand)
    core.rotation.set(0.22 + 0.37 * Math.sin(elapsed * 0.6) + p * 0.53 + pointerY * 0.25, elapsed * 0.4 + p * 0.65, 0.36 + elapsed * 0.3 + pointerX * 0.18)
    core.scale.setScalar(1 + impulse * 0.17 + dolly * 0.07)
    races.forEach(({ group, magnification }, i) => {
      group.visible = p > 0
      group.scale.setScalar(mix(0.18, 1, align))
      group.position.z = planeDepth(magnification) - 0.64 * (1 - align)
      group.rotation.set((1 - align) * 0.85, (1 - align) * (i - 1) * 0.26, 0)
    })
    camera.position.set(pointerX * 0.3 + expand * 0.13, pointerY * 0.21 + 0.12 + expand * 0.1, cameraZ)
    camera.lookAt(dolly * 0.04, 0, cameraZ - homeDistance)
    backdrop.uniforms.travel.value = p
    renderer.render(scene, camera)
  }

  function dispose() {
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        geometries.add(object.geometry)
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
      }
    })
    geometries.forEach((geometry) => geometry.dispose())
    materials.forEach((material) => material.dispose())
    finish.dispose()
    key.shadow.dispose()
    environment.dispose()
  }
  return { resize, render, dispose }
}

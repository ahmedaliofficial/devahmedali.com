import * as THREE from 'three'

const turn = Math.PI * 2
const smooth = THREE.MathUtils.smoothstep
const mix = THREE.MathUtils.lerp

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

function studioReflection(renderer: THREE.WebGLRenderer) {
  const width = 192
  const height = 96
  const pixels = new Uint16Array(width * height * 4)
  // Rectangular softboxes give the rotating ceramic and metal different specular signatures.
  const boxes = [
    [-0.8, 0.72, 0.68, 0.18, 6.0, 6.1, 6.4],
    [1.7, 0.14, 0.19, 0.74, 4.5, 5.3, 6.5],
    [-2.7, 0.05, 0.12, 0.65, 1.5, 2.15, 4.0],
    [2.9, -0.5, 0.85, 0.075, 2.6, 2.8, 3.2],
  ]
  for (let y = 0; y < height; y++) {
    const latitude = ((y + 0.5) / height - 0.5) * Math.PI
    for (let x = 0; x < width; x++) {
      const longitude = ((x + 0.5) / width - 0.5) * turn
      const ambient = 0.05 + 0.14 * Math.max(0, Math.sin(latitude))
      let red = ambient,
        green = ambient * 1.02,
        blue = ambient * 1.12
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
  renderer.toneMappingExposure = 1.08
  renderer.setClearColor(0x090a0d, 1)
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
        vec3 edge = mix(mix(vec3(.018,.020,.025),vec3(.021,.024,.031),day),vec3(.018,.022,.034),dusk);
        vec3 centre = mix(mix(vec3(.071,.078,.092),vec3(.082,.092,.112),day),vec3(.058,.071,.108),dusk);
        vec3 c = mix(edge,centre,key);
        c += rim * mix(vec3(.005,.009,.018),vec3(.008,.013,.029),day);
        gl_FragColor = vec4(c,1.);
      }`,
  })
  const background = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backdrop)
  background.frustumCulled = false
  background.renderOrder = -10
  scene.add(background)

  const key = new THREE.DirectionalLight('#f1f5ff', 3.45)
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
  const bounce = new THREE.DirectionalLight('#627cbd', 0.65)
  bounce.position.set(-3, -2.8, 0)
  scene.add(key, rim, bounce, new THREE.AmbientLight('#c5cfdf', 0.26))

  const finish = brushedFinish()
  const silver = new THREE.MeshPhysicalMaterial({ color: '#bdc5d0', metalness: 0.96, roughness: 0.2, roughnessMap: finish, clearcoat: 0.45, clearcoatRoughness: 0.16 })
  const porcelain = new THREE.MeshPhysicalMaterial({ color: '#e0e5ed', metalness: 0.12, roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.14 })
  const titanium = new THREE.MeshPhysicalMaterial({ color: '#626d80', metalness: 0.94, roughness: 0.25, roughnessMap: finish, clearcoat: 0.35 })
  const graphite = new THREE.MeshPhysicalMaterial({ color: '#20242d', metalness: 0.76, roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.12 })
  const accent = new THREE.MeshPhysicalMaterial({ color: '#5368df', emissive: '#3447ba', emissiveIntensity: 0.16, metalness: 0.62, roughness: 0.24, clearcoat: 0.6 })
  const paletteInputs: [THREE.Color, string, string, string][] = [
    [silver.color, '#bdc5d0', '#d1d8e2', '#a5b3cf'],
    [porcelain.color, '#e0e5ed', '#eef0f5', '#d2dbec'],
    [titanium.color, '#626d80', '#738096', '#657596'],
    [rim.color, '#cbe3ff', '#d8e4ff', '#a8baff'],
    [bounce.color, '#627cbd', '#718bc8', '#6479bf'],
  ]
  const paletteStops = paletteInputs.map(([target, a, b, c]) => ({ target, warm: new THREE.Color(a), apricot: new THREE.Color(b), dusk: new THREE.Color(c) }))
  const settings = [
    { radius: 2.48, breadth: 0.54, depth: 0.48, count: 2, tiltX: 0.79, tiltY: -0.63, twist: -0.44, speed: 0.31, magnification: 2.55, faces: [graphite, silver] },
    { radius: 1.85, breadth: 0.43, depth: 0.45, count: 2, tiltX: -0.7, tiltY: 0.79, twist: 0.46, speed: -0.39, magnification: 2.0, faces: [porcelain, silver] },
    { radius: 1.25, breadth: 0.32, depth: 0.34, count: 2, tiltX: 0.44, tiltY: 1.15, twist: -0.15, speed: 0.48, magnification: 1.63, faces: [titanium, graphite] },
  ]

  const rings = settings.map((spec, level) => {
    const group = new THREE.Group()
    main.add(group)
    const modules = Array.from({ length: spec.count }, (_, i) => {
      const piece = new THREE.Group()
      group.add(piece)
      const step = turn / spec.count
      const angle = step * i
      const halfSweep = step / 2 - 0.045
      const start = angle - halfSweep
      const end = angle + halfSweep
      const body = sector(spec.radius, spec.breadth, spec.depth, start, end, spec.depth * 0.34)
      const casting = new THREE.Mesh(body, spec.faces[i])
      casting.castShadow = casting.receiveShadow = true
      piece.add(casting)
      return { piece, x: Math.cos(angle), y: Math.sin(angle), phase: angle + level }
    })
    return { group, spec, modules }
  })

  // A continuous polished core and one blue inlay keep the silhouette calm.
  const core = new THREE.Group()
  main.add(core)
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.68, 48, 32), silver)
  hub.scale.set(0.94, 1.08, 0.94)
  hub.castShadow = hub.receiveShadow = true
  core.add(hub)
  const inlay = new THREE.Mesh(new THREE.TorusGeometry(0.652, 0.025, 12, 96), accent)
  inlay.rotation.x = Math.PI / 2
  core.add(inlay)
  // Two quiet inner bands unfold during the same scroll-driven dolly.
  const races = [1.3, 1.16].map((magnification, i) => {
    const group = new THREE.Group()
    const race = new THREE.Mesh(sector(0.96 - i * 0.13, 0.09, 0.12, 0, turn, 0.04), i ? accent : silver)
    group.add(race)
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

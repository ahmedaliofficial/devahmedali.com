import * as THREE from 'three'

export type AboutFieldVariant = 'about' | 'work' | 'services' | 'expertise' | 'writing' | 'contact'

export interface AboutFieldWorld {
  resize(width: number, height: number): void
  render(time: number, pointerX: number, pointerY: number, progress: number): void
  dispose(): void
}

const vertexShader = `
  attribute vec3 aCloud;
  attribute vec3 aGrid;
  attribute float aSize;
  attribute float aPhase;
  attribute float aTint;
  uniform float uTime;
  uniform float uProgress;
  uniform float uHeight;
  uniform float uPixelRatio;
  uniform vec2 uPointer;
  varying float vTint;
  varying float vDepth;
  varying float vSoftness;
  void main() {
    float assembly = smoothstep(0.12, 0.86, uProgress);
    vec3 p = mix(aCloud, aGrid, assembly);
    float breath = sin(uTime * 0.28 + aPhase * 0.35);
    p += vec3(sin(aPhase + uTime * 0.2), breath, cos(aPhase * 1.4 + uTime * 0.17))
      * (0.035 + (1.0 - assembly) * 0.035);
    p *= 1.0 + sin(uProgress * 3.14159265) * 0.08;
    vec2 away = p.xy - uPointer * vec2(2.8, -1.8);
    float influence = exp(-dot(away, away) * 0.7);
    p.xy += normalize(away + 0.001) * influence * 0.14;
    vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = clamp(aSize * uHeight * uPixelRatio * 1.4 / -viewPosition.z, 1.0, 42.0 * uPixelRatio);
    vTint = aTint;
    vDepth = -viewPosition.z;
    vSoftness = smoothstep(9.0, 14.0, vDepth) * 0.24;
  }
`

const fragmentShader = `
  varying float vTint;
  varying float vDepth;
  varying float vSoftness;
  void main() {
    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    float radius = dot(uv, uv);
    if (radius > 1.0) discard;
    vec3 normal = vec3(uv.x, -uv.y, sqrt(max(0.0, 1.0 - radius)));
    float diffuse = max(dot(normal, normalize(vec3(-0.55, 0.75, 1.2))), 0.0);
    float highlight = pow(max(dot(normal, normalize(vec3(-0.38, 0.52, 1.0))), 0.0), 20.0);
    vec3 silver = mix(vec3(0.30, 0.37, 0.46), vec3(0.85, 0.91, 0.98), vTint);
    vec3 surface = mix(silver, vec3(0.31, 0.40, 1.0), smoothstep(0.965, 1.0, vTint) * 0.65);
    vec3 color = surface * (0.22 + diffuse * 0.8) + highlight * 0.52;
    float fog = 1.0 - smoothstep(8.0, 15.0, vDepth) * 0.68;
    color *= fog;
    float edge = 1.0 - smoothstep(0.78 - vSoftness, 1.0, radius);
    gl_FragColor = vec4(color, edge * 0.94);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Procedural formations resolve into systems; no model or texture downloads. */
export function createAboutFieldWorld(canvas: HTMLCanvasElement, mobile: boolean, variant: AboutFieldVariant = 'about'): AboutFieldWorld {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' })
  const geometry = new THREE.BufferGeometry()
  let material: THREE.ShaderMaterial | undefined
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(39, 1, 0.1, 40)
  const group = new THREE.Group()
  let aspect = 1
  let disposed = false

  const dispose = () => {
    if (disposed) return
    disposed = true
    geometry.dispose()
    material?.dispose()
    scene.clear()
    renderer.dispose()
    renderer.forceContextLoss()
  }

  try {
    renderer.debug.onShaderError = () => {
      throw new Error('The particle shader could not compile.')
    }
    renderer.setClearColor(0x101116, 0)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.25
    const columns = mobile ? 20 : 30
    const rows = mobile ? 14 : 20
    const count = columns * rows * 3
    const cloud = new Float32Array(count * 3)
    const grid = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const phases = new Float32Array(count)
    const tints = new Float32Array(count)
    let seed = 7139
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < count; i++) {
      const t = random() * Math.PI * 2
      const around = random() * Math.PI * 2
      const radius = 0.18 + Math.pow(random(), 0.7) * 0.61
      const ring = 1.62 + Math.cos(t * 3) * 0.49
      cloud[i * 3] = ring * Math.cos(t * 2) + Math.cos(around) * radius
      cloud[i * 3 + 1] = ring * Math.sin(t * 2) * 0.94 + Math.sin(around) * radius
      cloud[i * 3 + 2] = Math.sin(t * 3) * 0.88 + (random() - 0.5) * 0.72
      const layer = Math.floor(i / (columns * rows)) - 1
      const col = i % columns
      const row = Math.floor(i / columns) % rows
      grid[i * 3] = (col / (columns - 1) - 0.5) * 4.9 + layer * 0.32
      grid[i * 3 + 1] = (row / (rows - 1) - 0.5) * 3.0 + layer * 0.32
      grid[i * 3 + 2] = layer * 1.12

      // Every page has its own silhouette. Both ends are calculated once so the
      // same inexpensive vertex shader can scrub between them while scrolling.
      const u = col / (columns - 1) - 0.5
      const v = row / (rows - 1) - 0.5
      const offset = i * 3
      if (variant === 'work') {
        // Three open product surfaces settle into one layered workspace.
        const angle = layer * 0.72
        const x = u * 2.7
        const z = Math.sin(v * Math.PI) * 0.4
        cloud[offset] = Math.cos(angle) * x + Math.sin(angle) * z + layer * 1.45
        cloud[offset + 1] = v * 3.7 + Math.sin(u * Math.PI) * layer * 0.3
        cloud[offset + 2] = -Math.sin(angle) * x + Math.cos(angle) * z + layer * 0.25
        grid[offset] = u * 4.8 + layer * 0.38
        grid[offset + 1] = v * 2.8 + layer * 0.28
        grid[offset + 2] = layer * 0.78
      } else if (variant === 'services') {
        // Separate disciplines gather into a precise set of six building blocks.
        const cluster = i % 6
        const azimuth = (cluster / 6) * Math.PI * 2
        const latitude = Math.acos(1 - 2 * ((Math.floor(i / 6) + 0.5) / Math.ceil(count / 6)))
        const localAngle = i * 2.399963
        const size = 0.5 + radius * 0.28
        const sphereX = Math.sin(latitude) * Math.cos(localAngle)
        const sphereY = Math.sin(latitude) * Math.sin(localAngle)
        const sphereZ = Math.cos(latitude)
        cloud[offset] = Math.cos(azimuth) * 1.85 + sphereX * size
        cloud[offset + 1] = Math.sin(azimuth) * 1.65 + sphereY * size
        cloud[offset + 2] = Math.sin(azimuth * 2) * 0.6 + sphereZ * size
        const surface = 0.64 / Math.max(Math.abs(sphereX), Math.abs(sphereY), Math.abs(sphereZ), 0.001)
        grid[offset] = ((cluster % 3) - 1) * 1.58 + sphereX * surface
        grid[offset + 1] = (Math.floor(cluster / 3) - 0.5) * 1.58 + sphereY * surface
        grid[offset + 2] = sphereZ * surface + (cluster % 2) * 0.18
      } else if (variant === 'expertise') {
        // Intersecting loops resolve into data, service and interface layers.
        const ringAngle = (i / count) * Math.PI * 6
        const twist = (layer * Math.PI) / 3
        const orbitX = Math.cos(ringAngle) * (1.8 + radius * 0.4)
        const orbitY = Math.sin(ringAngle) * (1.8 + radius * 0.4)
        cloud[offset] = orbitX
        cloud[offset + 1] = orbitY * Math.cos(twist) + Math.cos(around) * 0.22
        cloud[offset + 2] = orbitY * Math.sin(twist) + Math.sin(around) * 0.22
        grid[offset] = u * 4.6
        grid[offset + 1] = layer * 1.23 + Math.sin(u * Math.PI * 2) * 0.12
        grid[offset + 2] = v * 3.4
        // A few vertical strands visibly connect the three otherwise flat layers.
        if (col % 9 === 0) {
          grid[offset + 1] = v * 2.46
          grid[offset + 2] = layer * 1.35
        }
      } else if (variant === 'writing') {
        // Loose ribbons of thought flatten into an ordered stack of pages.
        const wave = Math.sin(u * Math.PI * 2 + layer * 0.65)
        cloud[offset] = u * 5.5
        cloud[offset + 1] = v * 1.1 + wave * 0.75 + layer * 0.82
        cloud[offset + 2] = Math.cos(u * Math.PI * 2 + layer * 0.65) * 0.75 + v * 0.45
        grid[offset] = u * 4.25 + layer * 0.28
        grid[offset + 1] = v * 3.1 + layer * 0.3
        grid[offset + 2] = layer * 0.38 + u * 0.35
      } else if (variant === 'contact') {
        // Two independent streams converge around a shared central form.
        const side = i % 2 === 0 ? -1 : 1
        const along = Math.floor(i / 2) / Math.ceil(count / 2)
        const spin = along * Math.PI * 7 + side * Math.PI
        const tube = 0.25 + radius * 0.4
        cloud[offset] = side * (0.85 + along * 1.8) + Math.cos(spin) * tube
        cloud[offset + 1] = (along - 0.5) * 3.7
        cloud[offset + 2] = Math.sin(spin) * tube + side * 0.3
        const phi = Math.acos(1 - (2 * (i + 0.5)) / count)
        const theta = i * 2.399963
        const ripple = 1.75 + Math.sin(phi * 4 + theta * 2) * 0.18
        grid[offset] = Math.sin(phi) * Math.cos(theta) * ripple
        grid[offset + 1] = Math.cos(phi) * ripple
        grid[offset + 2] = Math.sin(phi) * Math.sin(theta) * ripple
      }
      sizes[i] = 0.025 + Math.pow(random(), 2.1) * 0.073
      phases[i] = random() * Math.PI * 2
      tints[i] = 0.25 + random() * 0.75
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(cloud, 3))
    geometry.setAttribute('aCloud', new THREE.BufferAttribute(cloud, 3))
    geometry.setAttribute('aGrid', new THREE.BufferAttribute(grid, 3))
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
    geometry.setAttribute('aTint', new THREE.BufferAttribute(tints, 1))
    material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uHeight: { value: 1 },
        uPixelRatio: { value: 1 },
        uPointer: { value: new THREE.Vector2() },
      },
      transparent: true,
      depthWrite: true,
    })
    const particles = new THREE.Points(geometry, material)
    particles.frustumCulled = false
    group.add(particles)
    scene.add(group)

    return {
      resize(width, height) {
        if (disposed) return
        aspect = width / Math.max(1, height)
        const pixelRatio = Math.max(0.5, Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1_000_000 / Math.max(1, width * height))))
        renderer.setPixelRatio(pixelRatio)
        renderer.setSize(width, height, false)
        camera.aspect = aspect
        camera.updateProjectionMatrix()
        material!.uniforms.uHeight.value = height
        material!.uniforms.uPixelRatio.value = pixelRatio
      },
      render(time, pointerX, pointerY, progress) {
        if (disposed) return
        const p = THREE.MathUtils.clamp(progress, 0, 1)
        material!.uniforms.uTime.value = time
        material!.uniforms.uProgress.value = p
        material!.uniforms.uPointer.value.set(pointerX, pointerY)
        const compact = aspect < 0.9
        camera.position.set(0, 0.1, compact ? 11.8 : 9.6)
        camera.lookAt(0, 0, 0)
        const offsetX = variant === 'about' ? 0.48 : 0.8
        group.position.set(compact ? 0 : offsetX + p * 0.8, compact ? 0.25 : 0.08, 0)
        const inclination = variant === 'expertise' ? 0.42 : -0.12
        group.rotation.set(inclination + p * 0.2 + pointerY * 0.055, -0.24 + p * 0.55 + pointerX * 0.1 + Math.sin(time * 0.1) * 0.08, -0.14 + p * 0.13)
        renderer.render(scene, camera)
      },
      dispose,
    }
  } catch (error) {
    dispose()
    throw error
  }
}

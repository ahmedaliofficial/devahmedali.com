import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type PageSculptureVariant = 'work' | 'services' | 'about' | 'writing' | 'expertise' | 'contact'

export interface PageSculptureWorld {
  resize(width: number, height: number): void
  render(elapsed: number, pointerX: number, pointerY: number, progress: number): void
  dispose(): void
}

/** A small, asset-free studio scene shared by the inner-page illustrations. */
export function createPageSculptureWorld(canvas: HTMLCanvasElement, variant: PageSculptureVariant): PageSculptureWorld {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40)
  const sculpture = new THREE.Group()
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const motions: ((time: number, progress: number) => void)[] = []
  let cameraDistance = 7.2
  let environment: THREE.WebGLRenderTarget | undefined

  const dispose = () => {
    geometries.forEach((geometry) => geometry.dispose())
    materials.forEach((material) => material.dispose())
    environment?.dispose()
    scene.clear()
    renderer.dispose()
    renderer.forceContextLoss()
  }

  try {
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.25
    const room = new RoomEnvironment()
    const pmrem = new THREE.PMREMGenerator(renderer)
    try {
      environment = pmrem.fromScene(room, 0.04, 0.1, 100, { size: 128 })
      scene.environment = environment.texture
      scene.environmentIntensity = 0.85
    } finally {
      room.dispose()
      pmrem.dispose()
    }

    camera.position.set(0, 0.5, cameraDistance)
    camera.lookAt(0, 0, 0)
    scene.add(sculpture)
    scene.add(new THREE.HemisphereLight(0xf4f3ff, 0x717790, 2))
    const key = new THREE.DirectionalLight(0xffffff, 3.4)
    key.position.set(-3, 5, 4)
    scene.add(key)
    const rim = new THREE.DirectionalLight(0x9faeff, 2.5)
    rim.position.set(3, 1, -3)
    scene.add(rim)

    const material = (color: number, metalness = 0.25, roughness = 0.3) => {
      const result = new THREE.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat: 0.7, clearcoatRoughness: 0.22 })
      materials.add(result)
      return result
    }
    const blue = material(0x334dff, 0.5, 0.24)
    const ink = material(0x202332, 0.55, 0.28)
    const bone = material(0xf5f2e9, 0.08, 0.35)
    const silver = material(0xb6bfdc, 0.7, 0.24)
    const lilac = material(0xa4a9ec, 0.4, 0.3)
    const palette = [blue, bone, ink, lilac]
    const own = <T extends THREE.BufferGeometry>(geometry: T) => {
      geometries.add(geometry)
      return geometry
    }
    const mesh = (geometry: THREE.BufferGeometry, surface: THREE.Material, parent: THREE.Object3D = sculpture) => {
      const result = new THREE.Mesh(geometry, surface)
      parent.add(result)
      return result
    }
    const rounded = (width: number, height: number, depth: number, radius = 0.08) => own(new RoundedBoxGeometry(width, height, depth, 3, radius))
    const sphere = own(new THREE.SphereGeometry(1, 28, 20))
    const torus = (radius: number, thickness: number) => own(new THREE.TorusGeometry(radius, thickness, 16, 80))
    const bead = (radius: number, surface: THREE.Material, parent: THREE.Object3D = sculpture) => {
      const result = mesh(sphere, surface, parent)
      result.scale.setScalar(radius)
      return result
    }
    const line = (from: THREE.Vector3, to: THREE.Vector3, radius = 0.012, parent: THREE.Object3D = sculpture) => {
      const direction = to.clone().sub(from)
      const result = mesh(own(new THREE.CylinderGeometry(radius, radius, direction.length(), 8)), silver, parent)
      result.position.copy(from).add(to).multiplyScalar(0.5)
      result.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
      return result
    }

    if (variant === 'work') {
      // Three offset product windows, with just enough detail to read as interfaces.
      for (let i = 0; i < 3; i++) {
        const window = new THREE.Group()
        sculpture.add(window)
        window.position.set((i - 1) * 0.46, (i - 1) * 0.28, (i - 1) * 0.48)
        window.rotation.set(-0.13, -0.38, -0.08)
        mesh(rounded(2.45, 1.7, 0.14), i === 2 ? bone : palette[i], window)
        const screen = mesh(rounded(2.15, 1.21, 0.025, 0.035), i === 2 ? ink : silver, window)
        screen.position.set(0, -0.11, 0.085)
        for (let dot = 0; dot < 3; dot++) bead(0.035, i === 2 ? blue : bone, window).position.set(-0.97 + dot * 0.14, 0.65, 0.09)
        if (i === 2) {
          const tile = mesh(rounded(0.63, 0.93, 0.035, 0.05), blue, window)
          tile.position.set(-0.64, -0.12, 0.12)
          for (let row = 0; row < 3; row++) {
            const bar = mesh(rounded(0.95 - row * 0.16, 0.12, 0.035, 0.025), row === 0 ? bone : lilac, window)
            bar.position.set(0.33 - row * 0.08, 0.18 - row * 0.27, 0.12)
          }
        }
        motions.push((time, progress) => {
          const spread = Math.sin(progress * Math.PI) * 0.9
          window.position.set((i - 1) * (0.46 + spread * 0.8), (i - 1) * (0.28 + spread * 0.5) + Math.sin(time * 0.65 + i * 0.7) * 0.075, (i - 1) * (0.48 + spread * 0.65))
          window.rotation.y = -0.38 + progress * 0.55 + (i - 1) * spread * 0.2
          window.rotation.z = -0.08 + (i - 1) * spread * 0.1
        })
      }
    } else if (variant === 'services') {
      // An open, assembled structure; small separations make the motion legible.
      const block = rounded(0.78, 0.78, 0.78, 0.1)
      const positions = [
        [-1, -1, 0],
        [0, -1, 0],
        [1, -1, 0],
        [-1, 0, 0],
        [1, 0, 0],
        [-1, 1, 0],
        [0, 1, 0],
        [1, 1, 0],
        [0, 0, -1],
      ]
      positions.forEach(([x, y, z], i) => {
        const part = mesh(block, palette[i % palette.length])
        motions.push((time, progress) => {
          const spacing = 1.45 - progress * 0.57 + Math.sin(time * 0.55) * 0.025
          part.position.set(x * spacing, y * spacing, z * spacing + Math.sin(i * 2.4) * (1 - progress) * 0.65)
          part.rotation.set((1 - progress) * Math.sin(i) * 0.32, (1 - progress) * Math.cos(i) * 0.45 + Math.sin(time * 0.4 + i) * 0.035, 0)
        })
      })
      sculpture.rotation.set(0.22, -0.45, -0.08)
      bead(0.27, silver).position.set(0, 0, 0.4)
    } else if (variant === 'about') {
      const core = mesh(own(new THREE.IcosahedronGeometry(0.59, 2)), blue)
      for (let i = 0; i < 3; i++) {
        const orbit = new THREE.Group()
        sculpture.add(orbit)
        orbit.rotation.set(0.5 + i * 0.65, i * 0.8, i * 0.42)
        mesh(torus(1.12 + i * 0.13, i === 0 ? 0.095 : 0.035), i === 0 ? bone : silver, orbit)
        const satellite = bead(0.13 + i * 0.025, palette[i + 1], orbit)
        const radius = 1.12 + i * 0.13
        motions.push((time, progress) => {
          const angle = time * 0.22 + i * 2.1 + progress * Math.PI * 1.3
          satellite.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0)
          orbit.rotation.set(0.5 + i * 0.65 + progress * (i - 1) * 0.9, i * 0.8 + progress * 0.6, i * 0.42 + time * 0.035 + progress * 0.8)
          orbit.scale.setScalar(1 + Math.sin(progress * Math.PI) * 0.15)
        })
      }
      motions.push((time) => {
        core.rotation.set(time * 0.07, time * 0.12, 0.2)
      })
    } else if (variant === 'writing') {
      const sheet = rounded(1.8, 2.25, 0.09, 0.06)
      for (let i = 0; i < 4; i++) {
        const page = new THREE.Group()
        sculpture.add(page)
        mesh(sheet, i === 3 ? bone : palette[i], page)
        page.rotation.set(-0.2, -0.42, (i - 1.5) * -0.12)
        page.position.set((i - 1.5) * 0.22, (i - 1.5) * 0.12, (i - 1.5) * 0.25)
        if (i === 3) {
          const heading = mesh(rounded(1.24, 0.38, 0.025, 0.035), blue, page)
          heading.position.set(0, 0.64, 0.06)
          for (let row = 0; row < 5; row++) {
            const bar = mesh(rounded(row === 4 ? 0.78 : 1.24, 0.055, 0.025, 0.018), row < 2 ? ink : silver, page)
            bar.position.set(row === 4 ? -0.23 : 0, 0.17 - row * 0.2, 0.06)
          }
        }
        motions.push((time, progress) => {
          const fan = Math.sin(progress * Math.PI * 0.85)
          page.position.set((i - 1.5) * (0.22 + fan * 0.4), (i - 1.5) * (0.12 + fan * 0.22) + Math.sin(time * 0.6 + i * 0.6) * 0.06, (i - 1.5) * (0.25 + fan * 0.28))
          page.rotation.set(-0.2 + progress * 0.18, -0.42 + progress * 0.4, (i - 1.5) * (-0.12 - fan * 0.15))
        })
      }
    } else if (variant === 'expertise') {
      const nodes = [new THREE.Vector3(0, 1.35, 0), new THREE.Vector3(1.3, 0.2, 0.25), new THREE.Vector3(0.8, -1.05, 0.6), new THREE.Vector3(-0.8, -1.05, -0.3), new THREE.Vector3(-1.3, 0.2, 0.4), new THREE.Vector3(0, 0.2, -1.1)]
      const core = mesh(rounded(0.68, 0.68, 0.68, 0.12), blue)
      core.rotation.set(0.3, 0.45, 0.1)
      nodes.forEach((position, i) => {
        const node = bead(i % 2 ? 0.2 : 0.25, palette[i % palette.length])
        node.position.copy(position)
        const spoke = line(new THREE.Vector3(), position)
        const edge = line(position, nodes[(i + 1) % nodes.length], 0.008)
        const spokeOrigin = spoke.position.clone()
        const edgeOrigin = edge.position.clone()
        const signal = bead(0.045, blue)
        motions.push((time, progress) => {
          const expansion = 0.7 + progress * 0.55
          node.position.copy(position).multiplyScalar(expansion)
          spoke.position.copy(spokeOrigin).multiplyScalar(expansion)
          edge.position.copy(edgeOrigin).multiplyScalar(expansion)
          spoke.scale.y = edge.scale.y = expansion
          signal.position.copy(position).multiplyScalar(((time * 0.16 + progress * 1.8 + i / nodes.length) % 1) * expansion)
        })
      })
      sculpture.rotation.y = -0.25
    } else {
      const ring = torus(0.82, 0.18)
      const left = mesh(ring, blue)
      const right = mesh(ring, bone)
      left.position.x = -0.5
      right.position.x = 0.5
      left.rotation.set(0.25, -0.38, 0.2)
      right.rotation.set(-0.45, 0.5, -0.2)
      const satellite = bead(0.14, silver)
      motions.push((time, progress) => {
        left.position.x = -1.12 + progress * 0.65
        right.position.x = 1.12 - progress * 0.65
        left.rotation.y = -0.38 + Math.sin(time * 0.45) * 0.12 + progress * 0.35
        right.rotation.y = 0.5 + Math.sin(time * 0.45 + 0.8) * 0.12 - progress * 0.35
        satellite.position.set(Math.cos(time * 0.25 + progress * 3) * 1.6, Math.sin(time * 0.25 + progress * 3) * 0.8, -0.45)
      })
      sculpture.rotation.z = -0.22
    }

    const baseRotation = sculpture.rotation.clone()
    return {
      resize(width, height) {
        const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(750000 / (width * height)))
        renderer.setPixelRatio(ratio)
        renderer.setSize(width, height, false)
        camera.aspect = width / height
        // Fit the whole composition even in a narrow phone viewport.
        cameraDistance = camera.aspect < 1.15 ? 7.2 * (1.15 / camera.aspect) : 7.2
        camera.position.z = cameraDistance
        camera.updateProjectionMatrix()
      },
      render(elapsed, pointerX, pointerY, progress) {
        const p = progress * progress * (3 - 2 * progress)
        sculpture.rotation.x = baseRotation.x + Math.sin(elapsed * 0.2) * 0.045 + pointerY * 0.1 + p * 0.16
        sculpture.rotation.y = baseRotation.y + Math.sin(elapsed * 0.18) * 0.16 + pointerX * 0.2 + p * 0.8
        sculpture.rotation.z = baseRotation.z - Math.sin(p * Math.PI) * 0.1
        sculpture.position.y = Math.sin(elapsed * 0.65) * 0.065
        camera.position.z = cameraDistance * (1 - Math.sin(p * Math.PI) * 0.075)
        motions.forEach((motion) => motion(elapsed, p))
        renderer.render(scene, camera)
      },
      dispose,
    }
  } catch (error) {
    dispose()
    throw error
  }
}

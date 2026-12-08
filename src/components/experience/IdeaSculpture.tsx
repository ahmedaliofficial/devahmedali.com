'use client'

import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import type { BufferGeometry, Material, WebGLRenderer } from 'three'

type IdeaSculptureProps = { progress: RefObject<number>; interiorProgress?: RefObject<number>; paused: boolean; onUnavailable?: () => void; registerDraw?: (request: (() => void) | null) => void }

/** Original static composition, rendered on the server and retained if WebGL fails. */
function SculptureFallback() {
  const id = useId().replace(/:/g, '')
  const pieces = [
    [130, 150, 1.2, -25, 'bone'],
    [420, 120, 1.4, 25, 'graphite'],
    [740, 90, 1.2, -30, 'blue'],
    [1040, 230, 1.6, 22, 'blue'],
    [1340, 90, 1.2, -35, 'bone'],
    [1450, 480, 1.5, 45, 'blue'],
    [140, 610, 1.7, 32, 'blue'],
    [460, 430, 1.5, -35, 'bone'],
    [800, 570, 1.6, 28, 'graphite'],
    [1190, 690, 1.5, -18, 'bone'],
    [500, 830, 1.4, 38, 'blue'],
    [920, 870, 1.3, -30, 'blue'],
  ] as const
  return (
    <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" fill="none" style={{ width: '100%', height: '100%' }} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-blue`} x1="-100" y1="-140" x2="130" y2="140" gradientUnits="userSpaceOnUse">
          <stop stopColor="#657dff" />
          <stop offset=".25" stopColor="#173aff" />
          <stop offset=".7" stopColor="#0b22bb" />
          <stop offset="1" stopColor="#040a3c" />
        </linearGradient>
        <linearGradient id={`${id}-bone`} x1="-90" y1="-120" x2="130" y2="150" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fffef2" />
          <stop offset=".36" stopColor="#dcdedb" />
          <stop offset=".72" stopColor="#8b92a1" />
          <stop offset="1" stopColor="#31394e" />
        </linearGradient>
        <linearGradient id={`${id}-graphite`} x1="-140" y1="-120" x2="120" y2="120" gradientUnits="userSpaceOnUse">
          <stop stopColor="#626877" />
          <stop offset=".2" stopColor="#242734" />
          <stop offset=".7" stopColor="#070a12" />
          <stop offset="1" stopColor="#293887" />
        </linearGradient>
        <path id={`${id}-junction`} d="M-40-130Q-40-143-27-143H27Q40-143 40-130V-65Q40-40 65-40H130Q143-40 143-27V27Q143 40 130 40H65Q40 40 40 65V130Q40 143 27 143H-27Q-40 143-40 130V65Q-40 40-65 40H-130Q-143 40-143 27V-27Q-143-40-130-40H-65Q-40-40-40-65Z" />
      </defs>
      <path fill="#11131b" d="M0 0h1440v900H0z" />
      {pieces.map(([x, y, scale, rotation, material], index) => (
        <g key={index} transform={`translate(${x} ${y}) rotate(${rotation}) scale(${scale})`}>
          <use href={`#${id}-junction`} fill={`url(#${id}-${material})`} stroke={`url(#${id}-${material})`} strokeWidth="13" strokeLinejoin="round" />
          <ellipse cy="-122" rx="15" ry="9" fill="#03050d" />
          <ellipse cx="122" rx="9" ry="15" fill="#03050d" />
        </g>
      ))}
    </svg>
  )
}

/** Original modular world: close-up jacks → camera flight → assembling architectural portal. */
export default function IdeaSculpture({ progress, interiorProgress, paused, onUnavailable, registerDraw }: IdeaSculptureProps) {
  const host = useRef<HTMLDivElement>(null)
  const pausedRef = useRef(paused)
  const requestRender = useRef<(() => void) | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    pausedRef.current = paused
    requestRender.current?.()
  }, [paused])

  useEffect(() => {
    const container = host.current
    if (!container) return
    let cancelled = false
    let teardown: (() => void) | undefined
    async function build() {
      let renderer: WebGLRenderer | undefined
      try {
        const [THREE, { RoomEnvironment }, { RoundedBoxGeometry }, { createJunctionGeometry }, { mergeVertices }, { createServiceInterior }] = await Promise.all([
          import('three'),
          import('three/addons/environments/RoomEnvironment.js'),
          import('three/addons/geometries/RoundedBoxGeometry.js'),
          import('./junctionGeometry'),
          import('three/addons/utils/BufferGeometryUtils.js'),
          import('./serviceInterior'),
        ])
        if (cancelled || !container) return
        const mobile = window.matchMedia('(max-width: 767px)').matches
        const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
        // Probe the actual render canvas, avoiding Three's error log for an unsupported browser.
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('webgl2', {
          alpha: false,
          antialias: true,
          depth: true,
          stencil: false,
          premultipliedAlpha: true,
          preserveDrawingBuffer: false,
          powerPreference: 'high-performance',
          failIfMajorPerformanceCaveat: false,
        })
        if (!context) {
          onUnavailable?.()
          return
        }
        const geometry = await createJunctionGeometry(mobile, () => new Worker(new URL('./junctionGeometry.ts', import.meta.url), { type: 'module' }))
        if (cancelled) {
          geometry.dispose()
          context.getExtension('WEBGL_lose_context')?.loseContext()
          return
        }
        const gl = (renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: false, powerPreference: 'high-performance' }))
        gl.setClearColor('#11131b', 1)
        gl.outputColorSpace = THREE.SRGBColorSpace
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 0.85
        gl.domElement.style.cssText = 'display:block;width:100%;height:100%;position:absolute;inset:0;visibility:hidden;'
        gl.domElement.setAttribute('aria-hidden', 'true')
        container.appendChild(gl.domElement)
        const scene = new THREE.Scene()
        scene.background = new THREE.Color('#11131b')
        scene.fog = new THREE.Fog('#11131b', 21, 62)
        const camera = new THREE.PerspectiveCamera(48, 1, 0.12, 95)
        const room = new RoomEnvironment()
        const pmrem = new THREE.PMREMGenerator(gl)
        let environment = pmrem.fromScene(room, 0.035, 0.1, 100, { size: 128 })
        scene.environment = environment.texture
        scene.environmentIntensity = 0.6
        const key = new THREE.DirectionalLight('#fffdf2', 3.2)
        key.position.set(-5, 7, 8)
        const rim = new THREE.DirectionalLight('#788fff', 2.8)
        rim.position.set(6, 3, -9)
        const fill = new THREE.DirectionalLight('#e0e6ff', 0.6)
        fill.position.set(-7, -4, 1)
        const travellingLight = new THREE.PointLight('#d2d9ff', 50, 25, 2)
        const portalLight = new THREE.PointLight('#3456ff', 170, 35, 2)
        portalLight.position.set(0, 1, -35)
        scene.add(key, rim, fill, travellingLight, portalLight)

        const cobalt = new THREE.MeshPhysicalMaterial({ color: '#0113c1', metalness: 0.08, roughness: 0.4, clearcoat: 0.25, clearcoatRoughness: 0.3, envMapIntensity: 0.38, vertexColors: true })
        const bone = new THREE.MeshPhysicalMaterial({ color: '#c4c4bf', metalness: 0.02, roughness: 0.48, clearcoat: 0.1, clearcoatRoughness: 0.35, envMapIntensity: 0.45, vertexColors: true })
        const graphite = new THREE.MeshPhysicalMaterial({ color: '#050608', metalness: 0.45, roughness: 0.23, clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 0.7, vertexColors: true })
        const violet = new THREE.MeshPhysicalMaterial({ color: '#303b90', metalness: 0.12, roughness: 0.4, clearcoat: 0.3, vertexColors: true })
        const palette = [cobalt, bone, graphite, cobalt, bone, graphite, violet]
        const tunnel = new THREE.Group()
        scene.add(tunnel)
        const tunnelForms = Array.from({ length: mobile ? 17 : 28 }, (_, index) => {
          const mesh = new THREE.Mesh(geometry, palette[index % palette.length])
          mesh.scale.setScalar(0.8 + (Math.sin(index * 4.7) + 1) * 0.28)
          tunnel.add(mesh)
          return { mesh, phase: index * 2.399, radius: 4.5 + Math.sin(index * 6.1) * 0.5, z: -10 - index * (mobile ? 1.4 : 0.85), scale: mesh.scale.x }
        })

        // This environment is actual spatial architecture, so the camera crosses its planes.
        const lattice = new THREE.Group()
        scene.add(lattice)
        const latticeCount = mobile ? 16 : 26
        const latticeSides = 8
        const latticeEdges: [InstanceType<typeof THREE.Vector3>, InstanceType<typeof THREE.Vector3>][] = []
        const latticePoint = (ring: number, corner: number) => {
          const angle = (corner / latticeSides) * Math.PI * 2 + ring * 0.16
          return new THREE.Vector3(Math.cos(angle) * 4.1, Math.sin(angle) * 4.1, -15 - ring * (mobile ? 2.7 : 1.75))
        }
        for (let ring = 0; ring < latticeCount; ring++)
          for (let corner = 0; corner < latticeSides; corner++) {
            latticeEdges.push([latticePoint(ring, corner), latticePoint(ring, corner + 1)])
            if (ring < latticeCount - 1) {
              latticeEdges.push([latticePoint(ring, corner), latticePoint(ring + 1, corner)])
              latticeEdges.push([latticePoint(ring, corner), latticePoint(ring + 1, corner + 1)])
            }
          }
        const latticeMaterial = new THREE.MeshStandardMaterial({ color: '#637184', metalness: 0.85, roughness: 0.2, emissive: '#202d42', emissiveIntensity: 0.25 })
        const latticeBeamGeometry = new THREE.CylinderGeometry(0.043, 0.043, 1, mobile ? 5 : 7)
        const latticeBeams = new THREE.InstancedMesh(latticeBeamGeometry, latticeMaterial, latticeEdges.length)
        const latticeNeonMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
        const latticeNeonGeometry = new THREE.CylinderGeometry(0.026, 0.026, 1, 5)
        const neonBeams = new THREE.InstancedMesh(latticeNeonGeometry, latticeNeonMaterial, latticeEdges.length)
        const matrix = new THREE.Matrix4(),
          quaternion = new THREE.Quaternion(),
          midpoint = new THREE.Vector3(),
          direction = new THREE.Vector3(),
          beamScale = new THREE.Vector3(),
          up = new THREE.Vector3(0, 1, 0)
        latticeEdges.forEach(([a, b], index) => {
          direction.subVectors(b, a)
          const length = direction.length()
          direction.normalize()
          quaternion.setFromUnitVectors(up, direction)
          midpoint.copy(a).add(b).multiplyScalar(0.5)
          beamScale.set(1, length, 1)
          matrix.compose(midpoint, quaternion, beamScale)
          latticeBeams.setMatrixAt(index, matrix)
          neonBeams.setMatrixAt(index, matrix)
          neonBeams.setColorAt(index, new THREE.Color(index % 3 === 0 ? '#ff3eac' : '#27d9df'))
        })
        lattice.add(latticeBeams, neonBeams)
        const magentaLight = new THREE.PointLight('#ff188b', 85, 24, 2)
        magentaLight.position.set(-3, 2, -24)
        const cyanLight = new THREE.PointLight('#24dbe4', 100, 24, 2)
        cyanLight.position.set(3, -1, -30)
        // The light count is constant as the camera crosses environments, keeping the
        // same compiled GPU programs. Intensities reproduce the original light changes.
        const latticeLights = new THREE.Group()
        latticeLights.add(magentaLight, cyanLight)
        scene.add(latticeLights)

        const corridor = new THREE.Group()
        scene.add(corridor)
        const archShape = new THREE.Shape()
        archShape.moveTo(4.3, -4.3)
        archShape.lineTo(4.3, 0.1)
        archShape.absarc(0, 0.1, 4.3, 0, Math.PI, false)
        archShape.lineTo(-4.3, -4.3)
        archShape.lineTo(-3.55, -4.3)
        archShape.lineTo(-3.55, 0.1)
        archShape.absarc(0, 0.1, 3.55, Math.PI, 0, true)
        archShape.lineTo(3.55, -4.3)
        archShape.closePath()
        const rawArch = new THREE.ExtrudeGeometry(archShape, { depth: 0.48, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3, curveSegments: mobile ? 20 : 40 })
        rawArch.deleteAttribute('normal')
        rawArch.deleteAttribute('uv')
        const archGeometry = mergeVertices(rawArch, 0.0001)
        archGeometry.computeVertexNormals()
        rawArch.dispose()
        const whiteArch = new THREE.MeshStandardMaterial({ color: '#ebf0ff', metalness: 0.12, roughness: 0.25, emissive: '#8ea9ff', emissiveIntensity: 0.35 })
        const blueArch = new THREE.MeshStandardMaterial({ color: '#0629d8', metalness: 0.3, roughness: 0.23, emissive: '#0738ea', emissiveIntensity: 0.32 })
        for (let index = 0; index < 8; index++) {
          const arch = new THREE.Mesh(archGeometry, index % 2 ? blueArch : whiteArch)
          arch.position.z = -32 - index * 3.5
          corridor.add(arch)
        }
        const corridorWall = new THREE.MeshStandardMaterial({ color: '#041fa9', roughness: 0.35, metalness: 0.25, emissive: '#061b9a', emissiveIntensity: 0.3, side: THREE.DoubleSide })
        const wallGeometry = new THREE.PlaneGeometry(29, 9)
        for (const side of [-1, 1]) {
          const wall = new THREE.Mesh(wallGeometry, corridorWall)
          wall.rotation.y = Math.PI / 2
          wall.position.set(side * 4.6, 0, -44)
          corridor.add(wall)
        }
        const corridorLight = new THREE.PointLight('#bcd4ff', 160, 30, 2)
        corridorLight.position.set(0, 2, -42)
        scene.add(corridorLight)

        const portal = new THREE.Group()
        portal.position.z = -39
        scene.add(portal)
        const portalMaterial = new THREE.MeshPhysicalMaterial({ color: '#1230bc', metalness: 0.62, roughness: 0.2, clearcoat: 1, emissive: '#102ac7', emissiveIntensity: 0.22 })
        const beamGeometry = new RoundedBoxGeometry(8.5, 0.85, 1.1, mobile ? 2 : 4, 0.18)
        const frames: { mesh: InstanceType<typeof THREE.Mesh>; x: number; y: number; z: number; angle: number; layer: number }[] = []
        for (let layer = 0; layer < 3; layer++)
          for (let side = 0; side < 4; side++) {
            const scale = 1 - layer * 0.08
            const angle = (side * Math.PI) / 2
            const mesh = new THREE.Mesh(beamGeometry, layer === 1 ? graphite : portalMaterial)
            mesh.scale.setScalar(scale)
            portal.add(mesh)
            frames.push({ mesh, x: Math.sin(angle) * 3.85 * scale, y: Math.cos(angle) * 3.85 * scale, z: -layer * 4, angle: -angle, layer })
          }
        const neon = new THREE.MeshBasicMaterial({ color: '#799cff', toneMapped: false })
        const halo = new THREE.MeshBasicMaterial({ color: '#173cff', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending })
        const lightGeometry = new THREE.BoxGeometry(6.95, 0.035, 0.035)
        const haloGeometry = new THREE.BoxGeometry(6.95, 0.18, 0.15)
        const lights = new THREE.InstancedMesh(lightGeometry, neon, 24)
        const halos = new THREE.InstancedMesh(haloGeometry, halo, 24)
        const outline = new THREE.Object3D()
        for (let layer = 0; layer < 6; layer++) {
          const scale = 1 - Math.min(layer, 3) * 0.08
          for (let side = 0; side < 4; side++) {
            const angle = (side * Math.PI) / 2
            outline.position.set(Math.sin(angle) * 3.45 * scale, Math.cos(angle) * 3.45 * scale, -0.65 - layer * 4)
            outline.rotation.z = -angle
            outline.scale.setScalar(scale)
            outline.updateMatrix()
            lights.setMatrixAt(layer * 4 + side, outline.matrix)
            halos.setMatrixAt(layer * 4 + side, outline.matrix)
          }
        }
        portal.add(lights, halos)
        const destination = new THREE.Mesh(geometry, cobalt)
        destination.position.set(0, 0, -22)
        destination.scale.setScalar(0.9)
        scene.add(destination)

        // A finite, deterministic glass aperture: every shard returns when scrolling backwards.
        const aperture = new THREE.Group()
        aperture.position.z = -50
        scene.add(aperture)
        const shardMaterial = new THREE.MeshPhysicalMaterial({ color: '#91b4ef', metalness: 0.3, roughness: 0.08, transparent: true, opacity: 0.34, side: THREE.DoubleSide, clearcoat: 1, depthWrite: false })
        const shardEdgesMaterial = new THREE.LineBasicMaterial({ color: '#b6d4ff', transparent: true, opacity: 0.7 })
        const shards: { group: InstanceType<typeof THREE.Group>; x: number; y: number; phase: number }[] = []
        for (let row = 0; row < 3; row++)
          for (let column = 0; column < 4; column++)
            for (let half = 0; half < 2; half++) {
              const x = -6 + column * 3,
                y = -3.6 + row * 2.4
              const corners = half
                ? [
                    [x, y],
                    [x + 3, y + 2.4],
                    [x, y + 2.4],
                  ]
                : [
                    [x, y],
                    [x + 3, y],
                    [x + 3, y + 2.4],
                  ]
              const cx = corners.reduce((sum, point) => sum + point[0], 0) / 3,
                cy = corners.reduce((sum, point) => sum + point[1], 0) / 3
              const shardGeometry = new THREE.BufferGeometry()
              shardGeometry.setAttribute(
                'position',
                new THREE.Float32BufferAttribute(
                  corners.flatMap(([px, py]) => [px - cx, py - cy, 0]),
                  3
                )
              )
              shardGeometry.computeVertexNormals()
              const group = new THREE.Group()
              group.add(new THREE.Mesh(shardGeometry, shardMaterial), new THREE.LineSegments(new THREE.EdgesGeometry(shardGeometry), shardEdgesMaterial))
              aperture.add(group)
              shards.push({ group, x: cx, y: cy, phase: shards.length * 2.399 })
            }
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 80), new THREE.MeshStandardMaterial({ color: '#080b18', metalness: 0.7, roughness: 0.3 }))
        floor.rotation.x = -Math.PI / 2
        floor.position.set(0, -4.4, -46)
        scene.add(floor)
        const grid = new THREE.GridHelper(70, 22, '#3149a7', '#17244e')
        grid.position.set(0, -4.38, -45)
        const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material]
        gridMaterials.forEach((material) => {
          material.transparent = true
          material.opacity = 0.36
        })
        scene.add(grid)
        const interior = interiorProgress ? createServiceInterior(scene, mobile) : null
        const entranceReveal = { value: 0 }
        // Reveal opaque architecture beyond the last arch without changing the
        // old portal frame or introducing a second, blended rendering pass.
        interior?.group.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return
          const materials: Material[] = Array.isArray(object.material) ? object.material : [object.material]
          for (const material of materials) {
            material.onBeforeCompile = (shader) => {
              shader.uniforms.entranceReveal = entranceReveal
              shader.fragmentShader =
                'uniform float entranceReveal;\n' +
                shader.fragmentShader.replace(
                  '#include <alphatest_fragment>',
                  `#include <alphatest_fragment>
                if (entranceReveal < 1.0) {
                  float coverage = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
                  if (coverage >= entranceReveal) discard;
                }`
                )
            }
          }
        })

        let frame = 0,
          visible = false,
          painted = false,
          contextLost = false,
          elapsed = 0,
          lastTime = 0,
          aspect = 1
        const pointer = new THREE.Vector2(),
          pointerTarget = new THREE.Vector2(),
          resting = new THREE.Vector2()
        const lookTarget = new THREE.Vector3(),
          exitPosition = new THREE.Vector3(),
          exitRotation = new THREE.Quaternion()
        const darkAtmosphere = new THREE.Color('#11131b'),
          blueAtmosphere = new THREE.Color('#061987'),
          exitAtmosphere = new THREE.Color('#080d22'),
          interiorAtmosphere = new THREE.Color('#0c1523')
        const atmosphere = new THREE.Color()
        const smooth = (start: number, end: number, value: number) => THREE.MathUtils.smoothstep(value, start, end)
        const canAnimate = () => visible && !document.hidden && !contextLost && !pausedRef.current && !preference.matches
        function render(now: number) {
          frame = 0
          if (cancelled || contextLost || !visible || document.hidden) return
          const animated = canAnimate()
          const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.04) : 0
          lastTime = now
          if (animated) elapsed += dt
          const p = THREE.MathUtils.clamp(progress.current, 0.44, 1)
          const inside = p >= 1 && interior ? THREE.MathUtils.clamp(interiorProgress!.current, 0, 1) : 0
          const threshold = smooth(0, 0.16, inside)
          container!.dataset.sceneProgress = p.toFixed(3)
          container!.dataset.interiorProgress = inside.toFixed(4)
          container!.dataset.scenePhase = inside > 0 ? 'interior' : p < 0.68 ? 'flight' : 'portal'
          container!.dataset.sceneEnvironment = inside > 0 ? 'interior' : p < 0.46 ? 'junctions' : p < 0.68 ? 'lattice' : p < 0.86 ? 'arches' : 'aperture'
          pointer.lerp(preference.matches || pausedRef.current ? resting : pointerTarget, 0.065)
          const dive = smooth(0.1, 0.72, p),
            reveal = smooth(0.67, 1, p),
            corridorTravel = smooth(0.66, 0.9, p)
          const cameraZ = 10.6 - 36.6 * dive - 20 * corridorTravel + 2 * reveal + Math.max(0, 1 - aspect) * (1 - dive) * 1.6
          camera.position.set(Math.sin(p * Math.PI * 2) * 0.6 * (1 - reveal) + pointer.x * 0.22, Math.sin(p * Math.PI) * 0.35 + pointer.y * 0.15, cameraZ)
          lookTarget.set(pointer.x * 0.55, pointer.y * 0.35, cameraZ - 18)
          camera.lookAt(lookTarget)
          camera.rotation.z = Math.sin(p * Math.PI * 2) * 0.045 * (1 - reveal)
          camera.updateMatrixWorld()
          portalLight.intensity = 90 + reveal * 150
          scene.environmentIntensity = 0.6 - dive * 0.12 + reveal * 0.12
          atmosphere
            .copy(darkAtmosphere)
            .lerp(blueAtmosphere, smooth(0.67, 0.8, p))
            .lerp(exitAtmosphere, smooth(0.88, 1, p))
            .lerp(interiorAtmosphere, threshold)
          scene.background = atmosphere
          if (scene.fog instanceof THREE.Fog) {
            scene.fog.color.copy(atmosphere)
            scene.fog.near = 21 - 10 * threshold
            scene.fog.far = 62 - 18 * threshold
          }
          tunnel.visible = p < 0.68
          if (tunnel.visible)
            for (const form of tunnelForms) {
              const angle = form.phase + p * 0.8 + elapsed * 0.02
              const radius = form.radius + Math.sin(elapsed * 0.25 + form.phase) * 0.12
              form.mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, form.z)
              form.mesh.rotation.set(form.phase * 0.4 + p * 0.6, form.phase * 0.7 + elapsed * 0.025, angle + Math.PI / 4)
              form.mesh.scale.setScalar(form.scale * (1 - smooth(0.48, 0.67, p)))
            }
          lattice.visible = p > 0.25 && p < 0.83
          lattice.rotation.z = Math.sin(p * Math.PI) * 0.1
          latticeLights.rotation.z = lattice.rotation.z
          magentaLight.intensity = lattice.visible ? 85 : 0
          cyanLight.intensity = lattice.visible ? 100 : 0
          corridor.visible = p > 0.64
          corridorLight.intensity = corridor.visible ? 100 + corridorTravel * 130 : 0
          const assembly = smooth(0.59, 0.88, p)
          portal.visible = p > 0.64
          for (const beam of frames) {
            const expansion = (1 - assembly) * (4 + beam.layer)
            beam.mesh.position.set(beam.x * (1 + expansion * 0.2), beam.y * (1 + expansion * 0.2), beam.z - (1 - assembly) * 6)
            beam.mesh.rotation.set((1 - assembly) * 0.5, (1 - assembly) * (beam.layer % 2 ? -0.4 : 0.4), beam.angle + (1 - assembly) * 0.65)
          }
          portal.rotation.z = (1 - assembly) * 0.13
          destination.visible = p > 0.43 && p < 0.985
          destination.position.set(Math.sin(elapsed * 0.4) * 0.12, Math.cos(elapsed * 0.3) * 0.12, cameraZ - 12)
          destination.scale.setScalar(0.65 * (1 - smooth(0.91, 0.985, p)))
          destination.rotation.set(elapsed * 0.1 + p, elapsed * 0.15 + p * 2, 0.3)
          const fracture = smooth(0.855, 0.965, p)
          aperture.visible = p > 0.76 && p < 0.995
          shardMaterial.opacity = 0.48 * (1 - smooth(0.93, 0.995, p))
          shardEdgesMaterial.opacity = 0.7 * (1 - smooth(0.94, 0.995, p))
          for (const shard of shards) {
            const length = Math.hypot(shard.x, shard.y) || 1
            shard.group.position.set(shard.x + (shard.x / length) * fracture * 4, shard.y + (shard.y / length) * fracture * 3 + Math.sin(shard.phase) * fracture * 0.6, fracture * (4 + Math.cos(shard.phase)))
            shard.group.rotation.set(Math.sin(shard.phase) * fracture * 2.5, Math.cos(shard.phase) * fracture * 2.3, Math.sin(shard.phase * 2) * fracture)
          }
          floor.visible = p > 0.64
          grid.visible = p > 0.64
          if (interior) {
            interior.group.visible = inside > 0
            if (inside > 0) {
              exitPosition.copy(camera.position)
              exitRotation.copy(camera.quaternion)
              interior.update(inside, elapsed, camera)
              entranceReveal.value = smooth(0, 0.055, inside)
              const exitBlend = 1 - smooth(0, 0.045, inside)
              camera.position.lerp(exitPosition, exitBlend)
              camera.quaternion.slerp(exitRotation, exitBlend)
              camera.updateMatrixWorld()
            }
            container!.dataset.interiorScene = inside > 0 ? interior.group.userData.sceneName : 'aperture'
          }
          travellingLight.position.set(camera.position.x - 3, camera.position.y + 4, camera.position.z + 1)
          gl.render(scene, camera)
          if (!painted) {
            painted = true
            gl.domElement.style.visibility = 'visible'
            setReady(true)
          }
          if (animated) frame = requestAnimationFrame(render)
        }
        // The sticky viewport defines visibility. The animated clip on its child can
        // keep an intersection observer stale after a phone reload or a fast scroll.
        const viewport = container.closest('.film-viewport') ?? container
        const schedule = () => {
          if (cancelled || contextLost || document.hidden) return
          const rect = viewport.getBoundingClientRect()
          const inView = rect.bottom > -100 && rect.top < window.innerHeight + 100
          if (inView !== visible) lastTime = 0
          visible = inView
          if (visible && !frame) frame = requestAnimationFrame(render)
        }
        requestRender.current = schedule
        registerDraw?.(schedule)
        if (!registerDraw) window.addEventListener('scroll', schedule, { passive: true })
        const resize = () => {
          const { width, height } = container.getBoundingClientRect()
          if (!width || !height) return
          aspect = width / height
          const ratio = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5, Math.sqrt(1_800_000 / (width * height)))
          gl.setDrawingBufferSize(Math.round(width), Math.round(height), ratio)
          camera.aspect = aspect
          camera.fov = aspect < 0.8 ? 58 : 48
          camera.updateProjectionMatrix()
          schedule()
        }
        const resizeObserver = new ResizeObserver(resize)
        resizeObserver.observe(container)
        const positionPointer = (event: PointerEvent) => {
          const rect = container.getBoundingClientRect()
          pointerTarget.set(((event.clientX - rect.left) / rect.width - 0.5) * 2, -((event.clientY - rect.top) / rect.height - 0.5) * 2)
        }
        const onPointer = (event: PointerEvent) => {
          if (event.pointerType !== 'mouse' || preference.matches || pausedRef.current) return
          positionPointer(event)
        }
        const onLeave = () => {
          pointerTarget.set(0, 0)
        }
        const onVisibility = () => {
          if (document.hidden) {
            cancelAnimationFrame(frame)
            frame = 0
          } else {
            lastTime = 0
            schedule()
          }
        }
        const onLost = (event: Event) => {
          event.preventDefault()
          contextLost = true
          painted = false
          cancelAnimationFrame(frame)
          frame = 0
          gl.domElement.style.visibility = 'hidden'
          setReady(false)
          onUnavailable?.()
        }
        const onRestored = () => {
          if (cancelled) return
          environment.dispose()
          environment = pmrem.fromScene(room, 0.035, 0.1, 100, { size: 128 })
          scene.environment = environment.texture
          contextLost = false
          lastTime = 0
          schedule()
        }
        container.addEventListener('pointermove', onPointer, { passive: true })
        container.addEventListener('pointerleave', onLeave)
        document.addEventListener('visibilitychange', onVisibility)
        preference.addEventListener('change', schedule)
        gl.domElement.addEventListener('webglcontextlost', onLost)
        gl.domElement.addEventListener('webglcontextrestored', onRestored)
        teardown = () => {
          cancelAnimationFrame(frame)
          requestRender.current = null
          registerDraw?.(null)
          if (!registerDraw) window.removeEventListener('scroll', schedule)
          resizeObserver.disconnect()
          container.removeEventListener('pointermove', onPointer)
          container.removeEventListener('pointerleave', onLeave)
          document.removeEventListener('visibilitychange', onVisibility)
          preference.removeEventListener('change', schedule)
          gl.domElement.removeEventListener('webglcontextlost', onLost)
          gl.domElement.removeEventListener('webglcontextrestored', onRestored)
          const geometries = new Set<BufferGeometry>(),
            allMaterials = new Set<Material>(palette)
          scene.traverse((object) => {
            if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
              geometries.add(object.geometry)
              ;(Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => allMaterials.add(material))
            }
            if (object instanceof THREE.InstancedMesh) object.dispose()
          })
          geometries.forEach((item) => item.dispose())
          allMaterials.forEach((item) => item.dispose())
          interior?.dispose()
          environment.dispose()
          room.dispose()
          pmrem.dispose()
          gl.dispose()
          if (!context.isContextLost()) gl.forceContextLoss()
          gl.domElement.remove()
        }
        resize()
        // Start shader compilation on approach. A visible frame can draw as soon as
        // the scene is mounted, regardless of driver support for completion polling.
        if (!visible) gl.compile(scene, camera)
      } catch {
        teardown?.()
        renderer?.dispose()
        renderer?.domElement.remove()
        if (!cancelled) {
          setReady(false)
          onUnavailable?.()
        }
      }
    }
    void build()
    return () => {
      cancelled = true
      teardown?.()
    }
  }, [progress, interiorProgress, onUnavailable, registerDraw])

  return (
    <div ref={host} className="idea-sculpture" data-renderer={ready ? 'webgl' : 'fallback'} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'auto', touchAction: 'pan-y pinch-zoom', background: '#11131b' }}>
      <div style={{ position: 'absolute', inset: 0, opacity: ready ? 0 : 1, transition: 'opacity 250ms ease', pointerEvents: 'none' }}>
        <SculptureFallback />
      </div>
    </div>
  )
}

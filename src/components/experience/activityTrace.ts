import * as THREE from 'three'

type WorldPosition = (depth: number, x: number, y: number, out: THREE.Vector3) => THREE.Vector3

// One amber activity follows the camera from the local journal into the report.
// Each bend has a fixed place in the building, so rewinding retraces the same route.
const route = [
  [0, -0.25, 0.14],
  [18, 0.64, 0.78],
  [26, -0.85, 0.55],
  [36, 0.78, -0.1],
  [48, -0.74, 0.84],
  [60, 1.02, 1.08],
  [72, -0.25, 0.3],
  [78, -0.78, 0.78],
  [86, -0.25, 0.27],
  [93, 0.96, 1.04],
  [103, 0.64, 0.43],
  [109, -0.67, 1.07],
  [113, -0.92, 0.52],
  [118.3, -0.66, 0.82],
  [121, 0.78, 0.82],
  [124.1, 1.95, 0.82],
  [129, -0.86, 0.69],
  [142, -0.95, 0.16],
  [155, 1.1, 0.5],
  [167, 1.3, 0.63],
  [176.4, 1.23, -0.35],
] as const

const recordStates = [
  { depth: 0, label: 'Local write' },
  { depth: 34, label: 'Partition 02' },
  { depth: 60, label: 'Offset read' },
  { depth: 78, label: 'Accepted' },
  { depth: 93, label: 'Batch saved' },
  { depth: 105, label: 'Queued' },
  { depth: 118.1, label: 'Worker 02' },
  { depth: 124, label: 'Classified' },
  { depth: 144, label: 'Report entry' },
]

function makeRecordLabel() {
  const image = document.createElement('canvas')
  image.width = 512
  image.height = recordStates.length * 116
  const ctx = image.getContext('2d')
  if (!ctx) return
  for (const [index, state] of recordStates.entries()) {
    const y = index * 116
    ctx.fillStyle = '#161923'
    ctx.fillRect(0, y, 512, 116)
    ctx.fillStyle = '#ffbf72'
    ctx.fillRect(0, y, 9, 116)
    ctx.font = 'bold 28px Consolas, monospace'
    ctx.fillText('ACTIVITY 042', 28, y + 37)
    ctx.fillStyle = '#fff5df'
    ctx.font = '500 55px Arial, sans-serif'
    ctx.fillText(state.label, 24, y + 96)
  }
  const map = new THREE.CanvasTexture(image)
  map.colorSpace = THREE.SRGBColorSpace
  map.repeat.y = 1 / recordStates.length
  const material = new THREE.MeshBasicMaterial({ map, toneMapped: false })
  material.addEventListener('dispose', () => map.dispose())
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.48, (1.48 * 116) / 512), material)
  return { label, map }
}

export function createActivityTrace(parent: THREE.Group, world: WorldPosition) {
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color: '#fff5d7', toneMapped: false }))
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.206, 0.026, 6, 24), new THREE.MeshBasicMaterial({ color: '#ffab46', toneMapped: false }))
  head.add(collar)
  parent.add(head)
  const tag = makeRecordLabel()
  if (tag) parent.add(tag.label)

  const count = 16
  const trail = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ toneMapped: false }), count)
  trail.frustumCulled = false
  trail.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const ember = new THREE.Color('#a95826')
  const gold = new THREE.Color('#ffe094')
  for (let i = 0; i < count; i++) trail.setColorAt(i, ember.clone().lerp(gold, 1 - i / count))
  parent.add(trail)

  const transform = new THREE.Object3D()
  const ahead = new THREE.Vector3()
  function sample(depth: number, aspect: number, out: THREE.Vector3) {
    let i = 1
    while (i < route.length - 1 && depth > route[i][0]) i++
    const [start, x0, y0] = route[i - 1]
    const [end, x1, y1] = route[i]
    const t = THREE.MathUtils.smoothstep(depth, start, end)
    // Keep the trail in frame on narrow screens as the camera turns.
    const reader = THREE.MathUtils.smoothstep(depth, 35, 46) * (1 - THREE.MathUtils.smoothstep(depth, 125, 132))
    const fixture = Math.max(reader, THREE.MathUtils.smoothstep(depth, 154, 176))
    const spread = THREE.MathUtils.lerp(Math.min(1, aspect + 0.08), 1, fixture)
    return world(depth, THREE.MathUtils.lerp(x0, x1, t) * spread, THREE.MathUtils.lerp(y0, y1, t), out)
  }

  return (distance: number, aspect: number) => {
    const finish = THREE.MathUtils.smoothstep(distance, 145, 166)
    const depth = distance + THREE.MathUtils.lerp(8, 10.4, finish)
    sample(depth, aspect, head.position)
    head.lookAt(sample(depth + 0.12, aspect, ahead))
    head.rotateZ(distance * 0.085)
    if (tag) {
      tag.label.position.copy(head.position)
      tag.label.position.y -= 0.47
      tag.label.position.z += 0.04
      const index = recordStates.findLastIndex((state) => state.depth <= depth)
      tag.map.offset.y = (recordStates.length - 1 - index) / recordStates.length
      tag.label.scale.setScalar(1 - THREE.MathUtils.smoothstep(distance, 157, 165.8))
    }
    const tailLength = THREE.MathUtils.lerp(3.25, 0.32, finish)
    for (let i = 0; i < count; i++) {
      const t = (i + 1) / count
      sample(depth - t * tailLength, aspect, transform.position)
      transform.lookAt(sample(depth - t * tailLength + 0.12, aspect, ahead))
      const radius = 0.06 * (1 - t * 0.82)
      transform.scale.set(radius, radius, radius * 1.8)
      transform.updateMatrix()
      trail.setMatrixAt(i, transform.matrix)
    }
    trail.instanceMatrix.needsUpdate = true
  }
}

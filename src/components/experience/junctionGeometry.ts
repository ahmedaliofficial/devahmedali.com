import * as THREE from 'three'
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

export type JunctionBuffers = {
  position: Float32Array
  normal: Float32Array
  color: Float32Array
  index: Uint16Array | Uint32Array
  center: [number, number, number]
  radius: number
}

// CPU buffers survive scene disposal. Each caller gets its own disposable geometry and
// attributes, while immutable source arrays are reused when a scroll chapter remounts.
const cachedBuffers = new Map<boolean, Promise<JunctionBuffers>>()

function geometryFromBuffers(buffers: JunctionBuffers) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(buffers.position, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(buffers.normal, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(buffers.color, 3))
  geometry.setIndex(new THREE.BufferAttribute(buffers.index, 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(...buffers.center), buffers.radius)
  return geometry
}

/** Smooth-unioned industrial junction, with six genuinely hollow, bevelled sockets. */
function buildJunctionBuffers(mobile: boolean): JunctionBuffers {
  // These forms are viewed from the moving corridor camera. A medium-density surface
  // retains all six hollow bores and the analytical normals of the original SDF.
  const resolution = mobile ? 48 : 64
  const extent = 1.6
  const temporaryMaterial = new THREE.MeshBasicMaterial()
  const surface = new MarchingCubes(resolution, temporaryMaterial, false, false, 50000)
  surface.isolation = 0
  const smoothMin = (a: number, b: number, k: number) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k
    return Math.min(a, b) - h * h * k * 0.25
  }
  const cylinder = (axis: number, radial: number) => {
    const x = radial - 0.43
    const y = Math.abs(axis) - 1.17
    return Math.min(Math.max(x, y), 0) + Math.hypot(Math.max(x, 0), Math.max(y, 0)) - 0.065
  }
  const distanceAt = (px: number, py: number, pz: number) => {
    const yz = Math.hypot(py, pz),
      xz = Math.hypot(px, pz),
      xy = Math.hypot(px, py)
    const body = smoothMin(smoothMin(cylinder(px, yz), cylinder(py, xz), 0.27), cylinder(pz, xy), 0.27)
    const bore = Math.min(Math.max(yz - 0.175, 0.82 - Math.abs(px)), Math.max(xz - 0.175, 0.82 - Math.abs(py)), Math.max(xy - 0.175, 0.82 - Math.abs(pz)))
    return -smoothMin(-body, bore, 0.05)
  }
  for (let z = 0; z < resolution; z++) {
    const pz = ((z / resolution) * 2 - 1) * extent
    for (let y = 0; y < resolution; y++) {
      const py = ((y / resolution) * 2 - 1) * extent
      for (let x = 0; x < resolution; x++) {
        const px = ((x / resolution) * 2 - 1) * extent
        surface.field[x + y * resolution + z * resolution * resolution] = -distanceAt(px, py, pz)
      }
    }
  }
  surface.update()
  const rawGeometry = new THREE.BufferGeometry()
  rawGeometry.setAttribute('position', new THREE.BufferAttribute(surface.positionArray.slice(0, surface.count * 3), 3))
  rawGeometry.scale(extent, extent, extent)
  // Marching cubes repeats every triangle corner. Weld only identical positions before
  // computing the analytical normals, avoiding six repeated evaluations per shared vertex.
  const geometry = mergeVertices(rawGeometry, 0.0000001)
  rawGeometry.dispose()
  const positions = geometry.getAttribute('position')
  const normals = new Float32Array(positions.count * 3)
  const colours = new Float32Array(positions.count * 3)
  const epsilon = 0.001
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index),
      y = positions.getY(index),
      z = positions.getZ(index)
    const nx = distanceAt(x + epsilon, y, z) - distanceAt(x - epsilon, y, z)
    const ny = distanceAt(x, y + epsilon, z) - distanceAt(x, y - epsilon, z)
    const nz = distanceAt(x, y, z + epsilon) - distanceAt(x, y, z - epsilon)
    const length = Math.hypot(nx, ny, nz) || 1
    normals.set([nx / length, ny / length, nz / length], index * 3)
    const radial = Math.min(Math.hypot(y, z), Math.hypot(x, z), Math.hypot(x, y))
    const axial = Math.max(Math.abs(x), Math.abs(y), Math.abs(z))
    // Baked cavity occlusion keeps recessed sockets dark without costly real-time shadows.
    const cavity = radial < 0.205 && axial > 0.78 ? 0.16 + THREE.MathUtils.smoothstep(axial, 0.9, 1.24) * 0.84 : 1
    colours.set([cavity, cavity, cavity], index * 3)
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  geometry.computeBoundingSphere()
  const buffers = {
    position: positions.array as Float32Array,
    normal: normals,
    color: colours,
    index: geometry.getIndex()!.array as Uint16Array | Uint32Array,
    center: geometry.boundingSphere!.center.toArray() as [number, number, number],
    radius: geometry.boundingSphere!.radius,
  }
  surface.geometry.dispose()
  temporaryMaterial.dispose()
  geometry.dispose()
  return buffers
}

// Run the same generator directly when a browser's content policy blocks workers.
export async function createJunctionGeometry(mobile: boolean, openWorker: () => Worker) {
  let pending = cachedBuffers.get(mobile)
  if (!pending) {
    pending = new Promise<JunctionBuffers>((resolve, reject) => {
      const worker = openWorker()
      worker.onmessage = (event: MessageEvent<JunctionBuffers>) => {
        worker.terminate()
        resolve(event.data)
      }
      worker.onerror = () => {
        worker.terminate()
        reject(new Error('Geometry worker unavailable'))
      }
      worker.postMessage(mobile)
    }).catch(() => buildJunctionBuffers(mobile))
    cachedBuffers.set(mobile, pending)
  }
  return geometryFromBuffers(await pending)
}

if (typeof document === 'undefined' && typeof self !== 'undefined') {
  self.addEventListener('message', (event: MessageEvent<boolean>) => {
    const buffers = buildJunctionBuffers(event.data)
    self.postMessage(buffers, { transfer: [buffers.position.buffer, buffers.normal.buffer, buffers.color.buffer, buffers.index.buffer] })
  })
}

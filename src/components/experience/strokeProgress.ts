/** Find the length of a downward-running stroke at a given height in its SVG viewBox. */
export function strokeProgressAtHeight(path: SVGPathElement) {
  const samples = 96
  const length = path.getTotalLength()
  const heights = Array.from({ length: samples + 1 }, (_, i) => path.getPointAtLength((length * i) / samples).y)
  return (y: number) => {
    if (y <= heights[0]) return 0
    const next = heights.findIndex((height) => height >= y)
    if (next < 0) return 1
    const local = (y - heights[next - 1]) / Math.max(0.0001, heights[next] - heights[next - 1])
    return (next - 1 + local) / samples
  }
}

export const penViewportHeight = 0.77

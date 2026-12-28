import { canStand, type OfficeMap, type Point } from './map'

// A fixed order, so equally long paths come out the same every time.
const STEPS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]]

/**
 * The shortest walk for the map's footprint: every tile after `from`, up to and including `to`.
 * Empty when there is none, or when it is no distance at all.
 */
export function findPath(map: OfficeMap, from: Point, to: Point): Point[] {
  if (!canStand(map, from.x, from.y) || !canStand(map, to.x, to.y)) return []
  const index = ({ x, y }: Point) => y * map.columns + x
  const [first, last] = [index(from), index(to)]
  if (first === last) return []
  const cameFrom = new Map<number, number>([[first, first]])
  const queue: Point[] = [{ x: from.x, y: from.y }]
  for (const at of queue) {
    for (const [dx, dy] of STEPS) {
      const next = { x: at.x + dx, y: at.y + dy }
      const key = index(next)
      if (cameFrom.has(key) || !canStand(map, next.x, next.y)) continue
      cameFrom.set(key, index(at))
      if (key !== last) {
        queue.push(next)
        continue
      }
      const path: Point[] = []
      for (let tile = last; tile !== first; tile = cameFrom.get(tile)!) path.push({ x: tile % map.columns, y: Math.floor(tile / map.columns) })
      return path.reverse()
    }
  }
  return []
}

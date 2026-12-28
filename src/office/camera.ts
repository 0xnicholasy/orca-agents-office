// The part of the office on screen: a window over the map, centred on a point and kept inside the edges.
import type { OfficeMap, Point, Rect } from './map'

const start = (focus: number, size: number, whole: number) => Math.min(Math.max(0, focus - size / 2), whole - size)

/** A window of `columns` by `rows` tiles; an axis the map fits in shows all of it. */
export function viewFor(map: OfficeMap, columns: number, rows: number, focus: Point): Rect {
  const w = Math.min(map.columns, columns)
  const h = Math.min(map.rows, rows)
  return { x: start(focus.x, w, map.columns), y: start(focus.y, h, map.rows), w, h }
}

export const centreOf = (map: OfficeMap, at: Point): Point => ({ x: at.x + map.foot.w / 2, y: at.y + map.foot.h / 2 })

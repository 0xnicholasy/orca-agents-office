// The office cat. Pure: it walks between the shared rooms, one tile per tick, and rests in between.
import { CAT_FOOT, canStand, type OfficeMap, type Point } from './map'
import { findPath } from './path'

export type Cat = {
  x: number
  y: number
  facing: 'left' | 'right'
  path: Point[]
  restUntil: number
}
/** Answers a number from 0 up to 1. */
export type Random = () => number

const REST_MIN_MS = 5_000
const REST_MAX_MS = 15_000

/** The same office for a smaller body. */
const forCat = (map: OfficeMap): OfficeMap => ({ ...map, foot: CAT_FOOT })
const rest = (now: number, random: Random) => now + REST_MIN_MS + random() * (REST_MAX_MS - REST_MIN_MS)

/** By the feet of where people stand in the shared rooms. */
function spotsOf(map: OfficeMap): Point[] {
  const own = forCat(map)
  return map.rooms
    .filter((room) => room.kind !== 'team')
    .flatMap((room) => [room.doorStand, ...room.anchors])
    .map(({ x, y }) => ({ x: x + 1, y: y + map.foot.h - CAT_FOOT.h }))
    .filter(({ x, y }) => canStand(own, x, y))
}

const pick = (spots: readonly Point[], random: Random) => spots[Math.floor(random() * spots.length)]

export function spawnCat(map: OfficeMap, now: number, random: Random): Cat | null {
  const spot = pick(spotsOf(map), random)
  return spot ? { ...spot, facing: 'right', path: [], restUntil: rest(now, random) } : null
}

/** Where the cat likes to sit: beside the chair of somebody at their desk. */
export const besideOf = (map: OfficeMap, at: Point): Point => ({ x: at.x + map.foot.w + 1, y: at.y + map.foot.h - CAT_FOOT.h })

/** One tick. The same cat when it stays where it is. Half its walks go to `favourite`. */
export function stepCat(cat: Cat, map: OfficeMap, now: number, random: Random, favourite: Point | null = null): Cat {
  const [next, ...path] = cat.path
  if (next) {
    const facing = next.x < cat.x ? 'left' : next.x > cat.x ? 'right' : cat.facing
    return { ...next, facing, path, restUntil: path.length > 0 ? cat.restUntil : rest(now, random) }
  }
  if (now < cat.restUntil) return cat
  const liked = favourite && random() < 0.5 && canStand(forCat(map), favourite.x, favourite.y) ? favourite : null
  const to = liked ?? pick(spotsOf(map), random)
  const walk = to ? findPath(forCat(map), cat, to) : []
  return walk.length > 0 ? { ...cat, path: walk } : { ...cat, restUntil: rest(now, random) }
}

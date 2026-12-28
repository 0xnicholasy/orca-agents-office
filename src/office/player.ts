// The person looking at the office: walks with the keys or to a clicked spot. Pure.
import { canStand, roomAt, type OfficeMap, type Point, type Room } from './map'
import { findPath } from './path'
import type { Act, Facing } from './types'

export type Player = {
  x: number
  y: number
  facing: Facing
  /** Tiles still to walk; any movement key clears it. */
  path: Point[]
  act?: Act
}

const DELTA: Record<Facing, Point> = { up: { x: 0, y: -1 }, left: { x: -1, y: 0 }, down: { x: 0, y: 1 }, right: { x: 1, y: 0 } }
const FACINGS = Object.keys(DELTA) as Facing[]
/** Tiles are twice as tall as wide, so walking sideways takes two a tick to look as fast. */
const strideOf = (facing: Facing) => (facing === 'left' || facing === 'right' ? 2 : 1)

/** In the hall at the door of `room`, else inside the reception's: nobody sits there. */
export function spawnPlayer(map: OfficeMap, room: string): Player | null {
  const own = map.rooms.find(({ id }) => id === room) ?? map.rooms.find(({ id }) => id === 'reception')
  if (!own) return null
  const at = own.kind === 'team' ? { x: map.corridor.x + 1, y: own.doorStand.y } : own.doorStand
  return { ...at, facing: 'down', path: [] }
}

/** One tick: a held direction wins over a path. Walls stop the player, people do not. */
export function stepPlayer(player: Player, map: OfficeMap, held: Facing | null, room: string): Player {
  // The office was rebuilt under them.
  if (!canStand(map, player.x, player.y)) return spawnPlayer(map, room) ?? player
  if (held) {
    let { x, y } = player
    for (let left = strideOf(held); left > 0; left--) {
      const next = { x: x + DELTA[held].x, y: y + DELTA[held].y }
      if (!canStand(map, next.x, next.y)) break
      ;({ x, y } = next)
    }
    if (x === player.x && y === player.y && player.facing === held && player.path.length === 0) return player
    return moved({ ...player, x, y, facing: held, path: [] }, player)
  }
  let at = player
  for (let left = 2; left > 0; left--) {
    const [next, ...path] = at.path
    if (!next) break
    const facing = FACINGS.find((f) => at.x + DELTA[f].x === next.x && at.y + DELTA[f].y === next.y)
    // A path from before the office was rebuilt.
    if (!facing || !canStand(map, next.x, next.y)) return { ...at, path: [] }
    if (left === 1 && (strideOf(facing) === 1 || strideOf(at.facing) === 1)) break
    at = { ...at, ...next, facing, path }
  }
  return at === player ? player : moved(at, player)
}

/** Getting up ends sitting; a mug comes along. */
function moved(next: Player, before: Player): Player {
  if (before.act?.kind !== 'sit' || (next.x === before.x && next.y === before.y)) return next
  const { act: _act, ...rest } = next
  return rest
}

export function walkPlayer(player: Player, map: OfficeMap, to: Point): Player {
  return { ...player, path: findPath(map, player, to) }
}

/** The next or previous room, in map order, from the one the player is in or nearest to. */
export function jumpRoom(player: Player, map: OfficeMap, by: 1 | -1): Player {
  const here = roomAt(map, player.x, player.y)
  const far = (room: Room) => Math.abs(room.doorStand.x - player.x) + Math.abs(room.doorStand.y - player.y)
  const from = map.rooms.find(({ id }) => id === here) ?? [...map.rooms].sort((a, b) => far(a) - far(b))[0]
  if (!from) return player
  const room = map.rooms[(map.rooms.indexOf(from) + by + map.rooms.length) % map.rooms.length]!
  return walkPlayer(player, map, room.doorStand)
}

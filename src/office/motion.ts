// Where people head, one-tile steps, and which way to draw them. Pure: every call returns a new record, or the
// same one when nothing changed.
import { canStand, roomAt, type OfficeMap, type Room } from './map'
import { findPath } from './path'
import type { Facing, Motion, Point, Roster } from './types'

const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y
const targetOf = (entry: Motion[string]): Point => entry.path.at(-1) ?? entry
export const roomOf = (map: OfficeMap, id: string): Room | undefined => map.rooms.find((room) => room.id === id)

/**
 * The spot for one more person in `room`: its first free anchor, else the tile furthest from everybody
 * there, so a full room draws a crowd instead of people on top of each other.
 */
function spotIn(map: OfficeMap, room: Room, held: readonly Point[]): Point | undefined {
  const free = room.anchors.find((anchor) => !held.some((at) => same(at, anchor)))
  if (free) return free
  let best: Point | undefined
  let bestGap = -1
  for (let y = room.bounds.y; y <= room.bounds.y + room.bounds.h - map.foot.h; y++) {
    for (let x = room.bounds.x; x <= room.bounds.x + room.bounds.w - map.foot.w; x++) {
      const gap = Math.min(...held.map((at) => Math.abs(at.x - x) + Math.abs(at.y - y)))
      if (gap > bestGap && canStand(map, x, y)) {
        best = { x, y }
        bestGap = gap
      }
    }
  }
  return best ?? room.anchors[0]
}

/** Sends somebody to a tile. Unchanged when they are heading there already or cannot get there. */
export function walkTo(motion: Motion, map: OfficeMap, id: string, to: Point): Motion {
  const entry = motion[id]
  if (!entry || same(targetOf(entry), to)) return motion
  const path = findPath(map, entry, to)
  return path.length === 0 && !same(entry, to) ? motion : { ...motion, [id]: { ...entry, path } }
}

/** Sends somebody to their own spot in `room`. Whoever is there, or on the way, keeps their spot. */
export function assignTarget(motion: Motion, map: OfficeMap, id: string, roomId: string): Motion {
  const entry = motion[id]
  const room = roomOf(map, roomId)
  if (!entry || !room) return motion
  const target = targetOf(entry)
  if (roomAt(map, target.x, target.y) === roomId && !same(target, room.doorStand)) return motion
  const held = Object.entries(motion).flatMap(([other, at]) => (other === id ? [] : [targetOf(at)]))
  const spot = spotIn(map, room, held)
  return spot ? walkTo(motion, map, id, spot) : motion
}

/** Somebody new appears inside the Reception door. */
export function enter(motion: Motion, map: OfficeMap, id: string): Motion {
  const reception = roomOf(map, 'reception')
  return motion[id] || !reception ? motion : { ...motion, [id]: { ...reception.doorStand, path: [] } }
}

/** Seats everybody who has no place yet straight in their room, and forgets people who left. */
export function seat(motion: Motion, map: OfficeMap, roster: Roster): Motion {
  // Nobody came or went: the same record, so an office where nobody moves is not drawn again.
  if (Object.keys(motion).every((id) => roster[id]) && Object.keys(roster).every((id) => motion[id])) return motion
  const next: Motion = Object.fromEntries(Object.entries(motion).filter(([id]) => roster[id]))
  for (const { id, room: roomId } of Object.values(roster)) {
    const room = next[id] ? undefined : roomOf(map, roomId)
    const spot = room && spotIn(map, room, Object.values(next).map(targetOf))
    if (spot) next[id] = { ...spot, path: [] }
  }
  return next
}

/** Moves everybody who is walking one tile, or with `jump` all the way. */
export function step(motion: Motion, jump = false): Motion {
  if (Object.values(motion).every(({ path }) => path.length === 0)) return motion
  return Object.fromEntries(
    Object.entries(motion).map(([id, entry]) => {
      const to = jump ? targetOf(entry) : entry.path[0]
      return [id, to ? { x: to.x, y: to.y, path: jump ? [] : entry.path.slice(1) } : entry]
    })
  )
}

/** The way of the next step; somebody resting faces us. */
export function facingOf({ x, y, path: [next] }: Motion[string]): Facing {
  if (!next) return 'down'
  if (next.x !== x) return next.x > x ? 'right' : 'left'
  return next.y < y ? 'up' : 'down'
}

// Tile map of the office. Pure data and geometry. A person covers FOOT tiles whose top-left tile is their position.
//
//   top row      one team room per workspace, equal widths
//   corridor
//   bottom row   Reception | Conference | Kitchen | Test Lab | Booths
//
// Wider maps stretch the rooms; walls stay one tile.
import type { Point, Rect, RoomId, RoomKind, SharedRoom } from './types'

export type { Point, Rect } from './types'
export type TileKind = 'floor' | 'wall' | 'door'
export type Footprint = { w: number; h: number }
export type Room = {
  id: RoomId
  name: string
  kind: RoomKind
  /** Inside the walls. */
  bounds: Rect
  door: Point[]
  /** Where somebody stands just inside the door. */
  doorStand: Point
  /** Desks or standing places, left to right. */
  anchors: Point[]
}
export type OfficeMap = { columns: number; rows: number; tiles: TileKind[][]; rooms: Room[]; corridor: Rect; foot: Footprint }
export type TeamSpec = { id: `team:${string}`; label: string }

export const FOOT: Footprint = { w: 5, h: 5 }
export const CAT_FOOT: Footprint = { w: 3, h: 2 }
/** Seated people are wider than standing ones, so desks are laid out for this many tiles. */
export const SEAT_W = 8

const BAND_ROWS = 7
const CORRIDOR_ROWS = 5
export const ROWS = BAND_ROWS * 2 + CORRIDOR_ROWS + 4
export const DESK_PITCH = 9
const SHARED_PITCH = 6
const TEAM_MIN_WIDTH = 17
const SHARED_MIN_WIDTH = 13

const SHARED: readonly { id: SharedRoom; name: string }[] = [
  { id: 'reception', name: 'Reception' },
  { id: 'conference', name: 'Conference' },
  { id: 'kitchen', name: 'Kitchen' },
  { id: 'lab', name: 'Test Lab' },
  { id: 'booths', name: 'Booths' }
]
export const MIN_COLUMNS = SHARED.length * (SHARED_MIN_WIDTH + 1) + 1

/** Equal shares of `total`; what is left over goes to the first. */
const shares = (count: number, total: number): number[] => {
  const base = Math.floor(total / count)
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + total - base * count : base))
}

type Spec = { id: RoomId; name: string; kind: RoomKind }

function makeRoom(spec: Spec, x: number, width: number, top: number, doorBelow: boolean): Room {
  const span = spec.kind === 'team' ? SEAT_W : FOOT.w
  const pitch = spec.kind === 'team' ? DESK_PITCH : SHARED_PITCH
  const gap = pitch - span
  const count = Math.max(1, Math.floor((width + gap) / pitch))
  const offset = Math.floor((width - (pitch * count - gap)) / 2)
  // The first two rows stay free for the sign and the name plates.
  const all = Array.from({ length: count }, (_, i) => ({ x: x + offset + pitch * i, y: top + 2 }))
  // Doors are up to twice a person wide, so they read as openings. A top room's is centred, a bottom room's is at the right.
  const doorW = Math.max(FOOT.w, Math.min(FOOT.w * 2, width - 4))
  const stand = doorBelow ? { x: x + Math.floor((width - FOOT.w) / 2), y: top + BAND_ROWS - FOOT.h } : { x: x + width - FOOT.w, y: top }
  const doorX = doorBelow ? stand.x - Math.floor((doorW - FOOT.w) / 2) : stand.x + FOOT.w - doorW
  return {
    ...spec,
    bounds: { x, y: top, w: width, h: BAND_ROWS },
    door: Array.from({ length: doorW }, (_, i) => ({ x: doorX + i, y: doorBelow ? top + BAND_ROWS : top - 1 })),
    doorStand: stand,
    // Nobody works in a bottom room's doorway.
    anchors: doorBelow ? all : all.filter((a) => Math.abs(a.x - stand.x) >= FOOT.w || Math.abs(a.y - stand.y) >= FOOT.h)
  }
}

/** The office for these teams, at least `columns` wide and as wide as every room needs. */
export function buildOffice(columns: number, teams: readonly TeamSpec[]): OfficeMap {
  const width = Math.max(Math.floor(columns), MIN_COLUMNS, teams.length * (TEAM_MIN_WIDTH + 1) + 1)
  const corridor: Rect = { x: 1, y: BAND_ROWS + 2, w: width - 2, h: CORRIDOR_ROWS }
  const rooms: Room[] = []
  const row = (specs: readonly Spec[], top: number, doorBelow: boolean) => {
    let x = 1
    shares(specs.length, width - specs.length - 1).forEach((w, i) => {
      rooms.push(makeRoom(specs[i]!, x, w, top, doorBelow))
      x += w + 1
    })
  }
  if (teams.length > 0) row(teams.map(({ id, label }): Spec => ({ id, name: label, kind: 'team' })), 1, true)
  row(SHARED.map((spec): Spec => ({ ...spec, kind: spec.id })), corridor.y + corridor.h + 1, false)

  const tiles: TileKind[][] = Array.from({ length: ROWS }, () => Array<TileKind>(width).fill('wall'))
  const fill = (r: Rect) => {
    for (let y = r.y; y < r.y + r.h; y++) tiles[y]!.fill('floor', r.x, r.x + r.w)
  }
  fill(corridor)
  for (const room of rooms) {
    fill(room.bounds)
    for (const p of room.door) tiles[p.y]![p.x] = 'door'
  }
  return { columns: width, rows: ROWS, tiles, rooms, corridor, foot: FOOT }
}

/** True when somebody fits here: every tile under them is floor or door. */
export function canStand(map: OfficeMap, x: number, y: number): boolean {
  for (let dy = 0; dy < map.foot.h; dy++) {
    for (let dx = 0; dx < map.foot.w; dx++) {
      const kind = map.tiles[y + dy]?.[x + dx]
      if (kind !== 'floor' && kind !== 'door') return false
    }
  }
  return true
}

const holds = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h

/** The room a tile is in; undefined on walls, doors and in the corridor. */
export const roomAt = (map: OfficeMap, x: number, y: number): RoomId | undefined => map.rooms.find((room) => holds(room.bounds, x, y))?.id

/**
 * Where a place in one office is in the next: the same desk, else the same spot in the same room, else level with it
 * in the corridor. Null when nobody fits there.
 */
export function carry(from: OfficeMap, to: OfficeMap, { x, y }: Point, foot: Footprint = to.foot): Point | null {
  const body = { ...to, foot }
  const was = from.rooms.find(({ bounds }) => holds(bounds, x, y))
  const now = was && to.rooms.find(({ id }) => id === was.id)
  const spots: Point[] = []
  if (was && now) {
    const desk = now.anchors[was.anchors.findIndex((anchor) => anchor.x === x && anchor.y === y)]
    if (desk) spots.push(desk)
    const { bounds } = now
    const inside = bounds.x + Math.min(x - was.bounds.x, bounds.w - foot.w)
    // The second is for somebody in a doorway that moved.
    spots.push({ x: inside, y }, { x: inside, y: Math.min(y, bounds.y + bounds.h - foot.h) })
  }
  const { corridor } = to
  const along = Math.min(Math.round((x * to.columns) / from.columns), corridor.x + corridor.w - foot.w)
  spots.push({ x: Math.max(along, corridor.x), y }, { x: Math.max(along, corridor.x), y: corridor.y + corridor.h - foot.h })
  const spot = spots.find((at) => canStand(body, at.x, at.y))
  return spot ? { x: spot.x, y: spot.y } : null
}

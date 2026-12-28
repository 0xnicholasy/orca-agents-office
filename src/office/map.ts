// Tile map of the office. Pure data and geometry. A person covers FOOT tiles whose top-left tile is their position.
//
//   team  | h | team
//   team  | a | conference
//   kitch | l | lab
//   booths| l | reception
//
// It is as wide as the panel and grows downward. Each room goes to the shorter side, so a tall room has several small
// ones across the hall. When both sides are equally long, the reception takes the last row and the hall opens into it.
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
  door: Rect
  /** The wall it is in. */
  doorSide: 'left' | 'right' | 'top'
  /** Where somebody stands just inside the door. */
  doorStand: Point
  /** Desks or standing places, in the order they fill up. */
  anchors: Point[]
  /** A team room's colors: an index into TEAM_COLORS. */
  look: number
}
export type OfficeMap = { columns: number; rows: number; tiles: TileKind[][]; rooms: Room[]; corridor: Rect; foot: Footprint }
export type TeamSpec = { id: `team:${string}`; label: string; desks: number; look: number }

export const FOOT: Footprint = { w: 5, h: 5 }
export const CAT_FOOT: Footprint = { w: 3, h: 2 }
/** Seated people are wider than standing ones, so desks are laid out for this many tiles. */
export const SEAT_W = 8

/** A row of people, with a free row over it for the sign and the name plates. */
const ROOM_ROWS = 6
const HALL_WIDTH = 7
const DESK_PITCH = 9
const SHARED_PITCH = 6
/** Two desks side by side. */
const ROOM_WIDTH = DESK_PITCH * 2 - 1
/** Two rooms, the hall and four walls. */
export const MIN_COLUMNS = ROOM_WIDTH * 2 + HALL_WIDTH + 4

/** The reception comes last: it is by the way in. */
const SHARED: readonly { id: SharedRoom; name: string }[] = [
  { id: 'conference', name: 'Conference' },
  { id: 'kitchen', name: 'Kitchen' },
  { id: 'lab', name: 'Test Lab' },
  { id: 'booths', name: 'Booths' },
  { id: 'reception', name: 'Reception' }
]

type Spec = { id: RoomId; name: string; kind: RoomKind; desks: number; look: number }

const desksAcross = (width: number) => Math.max(1, Math.floor((width + 1) / DESK_PITCH))
/** A tall room is as high as small ones and the walls between them, so both sides of the hall line up. */
const rowsFor = ({ kind, desks }: Spec, width: number) => (kind === 'team' ? (ROOM_ROWS + 1) * Math.max(1, Math.ceil(desks / desksAcross(width))) - 1 : ROOM_ROWS)

function makeRoom({ desks, ...spec }: Spec, bounds: Rect, doorSide: Room['doorSide'], hall: { x: number; w: number }): Room {
  const { x, y, w } = bounds
  const doorStand = doorSide === 'top' ? { x: hall.x + Math.floor((hall.w - FOOT.w) / 2), y } : { x: doorSide === 'left' ? x : x + w - FOOT.w, y: y + 1 }
  const door = doorSide === 'top' ? { x: hall.x, y: y - 1, w: hall.w, h: 1 } : { x: doorSide === 'left' ? x - 1 : x + w, y: y + 1, w: 1, h: FOOT.h }
  let anchors: Point[]
  if (spec.kind === 'team') {
    // Desks stand at the wall across from the door; the rest of the room is for its furniture.
    const across = Math.min(desks, desksAcross(w))
    const spare = w - (DESK_PITCH * across - 1)
    const inset = Math.min(1, spare)
    const from = x + (doorSide === 'left' ? spare - inset : inset)
    anchors = Array.from({ length: desks }, (_, i) => ({ x: from + DESK_PITCH * (i % across), y: y + 1 + (ROOM_ROWS + 1) * Math.floor(i / across) }))
  } else {
    const count = Math.floor((w + 1) / SHARED_PITCH)
    const from = x + Math.floor((w - (SHARED_PITCH * count - 1)) / 2)
    const away = (at: Point) => Math.abs(at.x - doorStand.x)
    // Nobody stands in the doorway. In the back of the reception and the kitchen people would hide the furniture.
    anchors = Array.from({ length: count }, (_, i) => ({ x: from + SHARED_PITCH * i, y: y + 1 })).filter((at) => away(at) >= FOOT.w)
    anchors.sort((a, b) => (spec.kind === 'reception' || spec.kind === 'kitchen' ? away(a) - away(b) : away(b) - away(a)))
  }
  return { ...spec, bounds, door, doorSide, doorStand, anchors }
}

/** The office for these teams, `columns` wide, or as wide as two rooms and the hall need. */
export function buildOffice(columns: number, teams: readonly TeamSpec[]): OfficeMap {
  const width = Math.max(Math.floor(columns), MIN_COLUMNS)
  const side = Math.floor((width - HALL_WIDTH - 4) / 2)
  const hall = { x: side + 2, w: width - side * 2 - 4 }
  const specs: Spec[] = [
    ...teams.map(({ id, label, desks, look }): Spec => ({ id, name: label, kind: 'team', desks, look })),
    ...SHARED.map((spec): Spec => ({ ...spec, kind: spec.id, desks: 0, look: 0 }))
  ]
  const sides = [
    { x: 1, doorSide: 'right' },
    { x: hall.x + hall.w + 1, doorSide: 'left' }
  ] as const
  /** Where the next room on each side starts. */
  const ends = [1, 1]
  const rooms: Room[] = []
  let hallEnd = 0
  for (const spec of specs) {
    const at = ends[0]! <= ends[1]! ? 0 : 1
    const y = ends[at]!
    if (spec.kind === 'reception') {
      hallEnd = Math.max(...ends) - 1
      if (ends[0] === ends[1]) {
        rooms.push(makeRoom(spec, { x: 1, y, w: width - 2, h: ROOM_ROWS }, 'top', hall))
        ends.fill(y + ROOM_ROWS + 1)
        break
      }
    }
    const { x, doorSide } = sides[at]
    // The last room fills up its side.
    const h = spec.kind === 'reception' ? Math.max(ROOM_ROWS, hallEnd - y) : rowsFor(spec, side)
    rooms.push(makeRoom(spec, { x, y, w: side, h }, doorSide, hall))
    ends[at] = y + h + 1
  }
  const rows = ends[0]!
  const corridor: Rect = { ...hall, y: 1, h: hallEnd - 1 }
  const tiles: TileKind[][] = Array.from({ length: rows }, () => Array<TileKind>(width).fill('wall'))
  const fill = (r: Rect, kind: TileKind) => {
    for (let row = r.y; row < r.y + r.h; row++) tiles[row]!.fill(kind, r.x, r.x + r.w)
  }
  fill(corridor, 'floor')
  for (const room of rooms) {
    fill(room.bounds, 'floor')
    fill(room.door, 'door')
  }
  return { columns: width, rows, tiles, rooms, corridor, foot: FOOT }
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
 * Where a place in one office is in the next: the same desk, else the same spot in the same room, else as far down
 * the hall. Null when nobody fits there.
 */
export function carry(from: OfficeMap, to: OfficeMap, { x, y }: Point, foot: Footprint = to.foot): Point | null {
  const body = { ...to, foot }
  const spots: Point[] = []
  /** The same distance from the top left corner, moved in where the new place is smaller. */
  const within = (was: Rect, now: Rect) => ({ x: now.x + Math.max(0, Math.min(x - was.x, now.w - foot.w)), y: now.y + Math.max(0, Math.min(y - was.y, now.h - foot.h)) })
  const was = from.rooms.find(({ bounds }) => holds(bounds, x, y))
  const now = was && to.rooms.find(({ id }) => id === was.id)
  if (was && now) {
    const desk = now.anchors[was.anchors.findIndex((anchor) => anchor.x === x && anchor.y === y)]
    if (desk) spots.push(desk)
    spots.push(within(was.bounds, now.bounds))
  }
  const { corridor } = to
  spots.push(within({ ...from.corridor, y: y - Math.round(((y - from.corridor.y) * corridor.h) / from.corridor.h) }, corridor))
  const spot = spots.find((at) => canStand(body, at.x, at.y))
  return spot ? { x: spot.x, y: spot.y } : null
}

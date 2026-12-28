// What to draw, in world pixels: the rooms and furniture of a map, and everybody in it. Pure.
import { FLOORS, PLATES, SEAT, SPRITES, TEAM_COLORS, TILE, type SpriteLayer, type SpriteName } from './art'
import type { Cat } from './cat'
import { CAT_FOOT, SEAT_W, type OfficeMap, type Rect, type Room } from './map'
import { facingOf, roomOf } from './motion'
import type { Player } from './player'
import type { Facing, Motion, OfficeAgent, Roster, RoomKind } from './types'

export type SceneProp = { sprite: SpriteName; x: number; y: number; layer: SpriteLayer }
export type SceneBox = Rect & { color: string }
/** The parts that only change with the map. */
export type SceneSet = { w: number; h: number; floors: SceneBox[]; walls: (Rect & { front: boolean })[]; doors: Rect[]; signs: { x: number; y: number; w: number; text: string }[]; props: SceneProp[] }
/** Somebody drawn: x is their centre and y their foot line; `depth` orders them with the furniture. */
export type SceneFigure = {
  key: string
  kind: 'agent' | 'player' | 'cat'
  sprite: SpriteName
  facing: Facing
  mirror: boolean
  seated: boolean
  x: number
  y: number
  depth: number
  plate: string
  plateColor: string
  faded: boolean
  selected: boolean
  mug: boolean
  /** The plate only shows while the mouse is over them. */
  quiet: boolean
  cheer: boolean
  bubble?: string
  emote?: string
}

const px = (r: Rect): Rect => ({ x: r.x * TILE.w, y: r.y * TILE.h, w: r.w * TILE.w, h: r.h * TILE.h })

/** The walls, a row at a time. One with no wall below it shows its front. */
function wallsOf(map: OfficeMap): SceneSet['walls'] {
  const out: SceneSet['walls'] = []
  const kindAt = (x: number, y: number) => (map.tiles[y]?.[x] !== 'wall' ? null : map.tiles[y + 1]?.[x] === 'wall' ? 'top' : 'front')
  for (let y = 0; y < map.rows; y++) {
    let from = 0
    for (let x = 1; x <= map.columns; x++) {
      const kind = kindAt(from, y)
      if (kindAt(x, y) === kind && x < map.columns) continue
      if (kind) out.push({ ...px({ x: from, y, w: x - from, h: 1 }), front: kind === 'front' })
      from = x
    }
  }
  return out
}

// A shared room's furniture when its door is at the right: the sprite, then its centre and foot line as fractions of
// the room. With a door at the left it is mirrored. A back row stands behind a front row, and all of it fits the
// narrowest room.
const FURNITURE: Readonly<Record<Exclude<RoomKind, 'team'>, readonly (readonly [SpriteName, number, number])[]>> = {
  reception: [['reception-desk', 0.3, 0.52], ['sofa', 0.27, 1], ['plant-tall', 0.64, 0.55]],
  conference: [['whiteboard', 0.4, 0.5], ['conference-table', 0.4, 0.97], ['plant-small', 0.1, 1]],
  kitchen: [['fridge', 0.14, 0.64], ['kitchen-counter', 0.52, 0.6], ['coffee-machine', 0.2, 1], ['water-cooler', 0.86, 0.66]],
  lab: [['server-rack', 0.13, 0.62], ['server-rack', 0.39, 0.62], ['printer', 0.68, 0.6]],
  booths: [['wall-clock', 0.5, 0]]
}

/** A reception as wide as the office leaves the middle free, where people come in from the hall. */
const LOBBY: (typeof FURNITURE)['reception'] = [['plant-tall', 0.05, 1], ['sofa', 0.2, 1], ['reception-desk', 0.78, 0.75], ['plant-tall', 0.95, 1]]

/** What fills a team room next to its desks, one every `DECOR_PITCH` tiles. */
const DECOR: readonly SpriteName[] = ['whiteboard', 'plant-tall', 'armchair', 'printer', 'plant-small', 'water-cooler']
const DECOR_PITCH = 8

export function propsOf(map: OfficeMap): SceneProp[] {
  const props: SceneProp[] = []
  const add = (sprite: SpriteName, x: number, y: number) => void props.push({ sprite, x: Math.round(x), y: Math.round(y), layer: SPRITES[sprite].layer })
  for (const room of map.rooms) {
    const box = px(room.bounds)
    for (const { x, y } of room.anchors) {
      const foot = (y + map.foot.h) * TILE.h
      if (room.kind === 'team') {
        const centre = (x + SEAT_W / 2) * TILE.w
        add('desk-monitor', centre, y * TILE.h + SEAT.deskFootY)
        add('chair', centre, foot)
      } else if (room.kind === 'booths') {
        const centre = (x + map.foot.w / 2) * TILE.w
        add('armchair', centre, foot)
        add('phone', centre + TILE.w * 2, foot - TILE.h)
      }
    }
    if (room.kind === 'team') {
      const { x, w } = room.bounds
      const [from, to] = [Math.min(...room.anchors.map((at) => at.x)), Math.max(...room.anchors.map((at) => at.x)) + SEAT_W + 1]
      const [free, end] = room.doorSide === 'left' ? [x, from] : [to, x + w]
      const count = Math.floor((end - free) / DECOR_PITCH)
      // Every room starts at another piece, so they do not all look furnished by the same person.
      for (let i = 0; i < count; i++) add(DECOR[(i + room.look) % DECOR.length]!, (free + ((end - free) * (i + 0.5)) / count) * TILE.w, box.y + 3 * TILE.h)
    } else for (const [sprite, fx, fy] of room.doorSide === 'top' ? LOBBY : FURNITURE[room.kind]) add(sprite, box.x + box.w * (room.doorSide === 'left' ? 1 - fx : fx), box.y + box.h * fy)
  }
  const c = px(map.corridor)
  add('wall-clock', c.x + c.w / 2, c.y - TILE.h)
  return props
}

function teamFloor(room: Room): SceneBox[] {
  const { floor, rug } = TEAM_COLORS[room.look % TEAM_COLORS.length]!
  const xs = room.anchors.map(({ x }) => x)
  const under = px({ x: Math.min(...xs), y: room.bounds.y + 2, w: Math.max(...xs) + SEAT_W - Math.min(...xs), h: room.bounds.h - 2 })
  return [{ ...px(room.bounds), color: floor }, { ...under, h: under.h - 6, color: rug }]
}

export const setOf = (map: OfficeMap): SceneSet => ({
  w: map.columns * TILE.w,
  h: map.rows * TILE.h,
  floors: [{ ...px(map.corridor), color: FLOORS.corridor }, { ...px({ ...map.corridor, x: map.corridor.x + 1, w: map.corridor.w - 2 }), color: FLOORS.runner }, ...map.rooms.flatMap((room) => (room.kind === 'team' ? teamFloor(room) : [{ ...px(room.bounds), color: FLOORS[room.kind] }]))],
  walls: wallsOf(map),
  doors: map.rooms.map(({ door }) => px(door)),
  signs: map.rooms.map((room) => ({ x: room.bounds.x * TILE.w + 4, y: room.bounds.y * TILE.h - 15, w: room.bounds.w * TILE.w - 8, text: room.name })),
  props: propsOf(map)
})

const PLATE_CHARS = 32
const PLAYER_VARIANT = 1
/** How far from the sofa's middle somebody can sit. */
const SOFA_SLACK = 13

const person = (variant: number, facing: Facing) => `person${variant}-${facing}` as SpriteName
const short = (text: string) => {
  const letters = Array.from(text)
  return letters.length > PLATE_CHARS ? `${letters.slice(0, PLATE_CHARS - 1).join('').trimEnd()}…` : text
}

/** Desk work is drawn seated, when there is a chair where they stand. */
function isSeated(map: OfficeMap, agent: OfficeAgent, at: Motion[string]): boolean {
  if (at.path.length > 0 || (agent.pose !== 'type' && agent.pose !== 'read')) return false
  const room = roomOf(map, agent.room)
  return room?.kind === 'team' && room.anchors.some(({ x, y }) => x === at.x && y === at.y)
}

export type SceneInput = {
  map: OfficeMap
  props: readonly SceneProp[]
  roster: Roster
  motion: Motion
  player: Player | null
  cat: Cat | null
  /** The cat was just stroked. */
  purring: boolean
  selected: string | null
  now: number
}

/** Everybody, back to front. */
export function figuresOf({ map, props, roster, motion, player, cat, purring, selected, now }: SceneInput): SceneFigure[] {
  const figures: SceneFigure[] = []
  const plain = { mirror: false, seated: false, plate: '', plateColor: '', faded: false, selected: false, mug: false, quiet: false, cheer: false }
  if (cat) {
    const y = (cat.y + CAT_FOOT.h) * TILE.h
    figures.push({
      ...plain,
      key: 'cat',
      kind: 'cat',
      sprite: cat.path.length > 0 ? 'cat-orange-walk' : 'cat-orange-sit',
      facing: cat.facing,
      // It is drawn facing left.
      mirror: cat.facing === 'right',
      x: (cat.x + CAT_FOOT.w / 2) * TILE.w,
      y,
      depth: y,
      ...(purring ? { emote: '♥' } : {})
    })
  }
  for (const agent of Object.values(roster)) {
    const at = motion[agent.id]
    if (!at) continue
    const seated = isSeated(map, agent, at)
    const facing = seated ? 'up' : facingOf(at)
    const foot = (at.y + map.foot.h) * TILE.h
    figures.push({
      ...plain,
      key: agent.id,
      kind: 'agent',
      sprite: person(agent.variant, facing),
      facing,
      seated,
      x: (at.x + (seated ? SEAT_W : map.foot.w) / 2) * TILE.w,
      y: seated ? foot - SEAT.lift : foot,
      depth: foot,
      plate: short(agent.label),
      plateColor: PLATES[agent.tier],
      faded: agent.faded,
      selected: agent.id === selected,
      quiet: agent.id !== selected,
      cheer: !!agent.cheer,
      ...(agent.asleep && at.path.length === 0 ? { emote: 'zzz' } : {}),
      ...(agent.bubble ? { bubble: agent.bubble } : {})
    })
  }
  if (player) {
    const x = (player.x + map.foot.w / 2) * TILE.w
    const foot = (player.y + map.foot.h) * TILE.h
    const sofa = player.act?.kind === 'sit' ? props.find(({ sprite }) => sprite === 'sofa') : undefined
    figures.push({
      ...plain,
      key: 'player',
      kind: 'player',
      sprite: person(PLAYER_VARIANT, sofa ? 'down' : player.facing),
      facing: sofa ? 'down' : player.facing,
      seated: !!sofa,
      x: sofa ? Math.min(Math.max(x, sofa.x - SOFA_SLACK), sofa.x + SOFA_SLACK) : x,
      y: sofa ? sofa.y : foot,
      depth: sofa ? sofa.y : foot,
      plate: 'You',
      plateColor: '#ffffff',
      mug: !sofa && player.act?.kind === 'mug' && player.act.until > now
    })
  }
  // Sorting is stable: on one foot line the cat is behind the agents and the player in front.
  return figures.sort((a, b) => a.depth - b.depth)
}

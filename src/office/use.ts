// What the player can use from where they stand: a person, the cat, or a thing in the office. Pure.
import { TILE, type SpriteName } from './art'
import type { Cat } from './cat'
import { CAT_FOOT, type OfficeMap, type Rect } from './map'
import type { Player } from './player'
import type { SceneProp } from './scene'
import type { Motion } from './types'

export type Thing = 'coffee' | 'sofa' | 'cooler' | 'whiteboard' | 'rack'
export type Target = { kind: 'agent'; id: string } | { kind: 'cat' } | { kind: 'thing'; thing: Thing }

/** Each thing's sprite and its footprint in tiles. */
const THINGS: Readonly<Partial<Record<SpriteName, { thing: Thing; w: number; h: number }>>> = {
  whiteboard: { thing: 'whiteboard', w: 6, h: 2 },
  'coffee-machine': { thing: 'coffee', w: 3, h: 2 },
  sofa: { thing: 'sofa', w: 6, h: 2 },
  'water-cooler': { thing: 'cooler', w: 2, h: 2 },
  'server-rack': { thing: 'rack', w: 3, h: 2 }
}
export const THING_LABELS: Readonly<Record<Thing, string>> = {
  coffee: 'get a coffee',
  sofa: 'sit down',
  cooler: 'get some water',
  whiteboard: 'read the whiteboard',
  rack: 'check the servers'
}

/** People can be spoken to from two tiles away; everything else from one. */
const TALK_RANGE = 2
const USE_RANGE = 1

/** Free tiles between two rectangles; 0 when they touch or overlap. */
const gap = (a: Rect, b: Rect) => Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w)) + Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h))

/** The nearest one; on a tie a person comes before the cat, and the cat before a thing. */
export function targetOf({ map, props, player, motion, cat }: { map: OfficeMap; props: readonly SceneProp[]; player: Player; motion: Motion; cat: Cat | null }): Target | null {
  const body = { x: player.x, y: player.y, ...map.foot }
  let best: Target | null = null
  let nearest = Infinity
  const consider = (target: Target, rect: Rect, range: number) => {
    const distance = gap(body, rect)
    if (distance <= range && distance < nearest) {
      best = target
      nearest = distance
    }
  }
  for (const [id, { x, y }] of Object.entries(motion)) consider({ kind: 'agent', id }, { x, y, ...map.foot }, TALK_RANGE)
  if (cat) consider({ kind: 'cat' }, { x: cat.x, y: cat.y, ...CAT_FOOT }, USE_RANGE)
  for (const { sprite, x, y } of props) {
    const known = THINGS[sprite]
    if (known) consider({ kind: 'thing', thing: known.thing }, { x: x / TILE.w - known.w / 2, y: y / TILE.h - known.h, w: known.w, h: known.h }, USE_RANGE)
  }
  return best
}

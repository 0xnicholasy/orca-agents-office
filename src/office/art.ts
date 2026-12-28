// The sprites in panel/sprites, one PNG per name, with their size in pixels and how they are placed.
import type { RoomKind, Tier } from './types'

export type SpriteLayer = 'floor' | 'wall' | 'figure' | 'over'
/** A sprite is drawn `scale` times its size, centred on x, with its bottom (`foot`) or top edge at y. */
export type SpriteSpec = { w: number; h: number; scale: number; anchor: 'foot' | 'top'; layer: SpriteLayer }

export const SPRITES = {
  'armchair': { w: 26, h: 29, scale: 1.5, anchor: 'foot', layer: 'figure' },
  'cat-orange-sit': { w: 24, h: 24, scale: 2, anchor: 'foot', layer: 'figure' },
  'cat-orange-walk': { w: 31, h: 24, scale: 2, anchor: 'foot', layer: 'figure' },
  'chair': { w: 22, h: 31, scale: 2, anchor: 'foot', layer: 'figure' },
  'coffee-machine': { w: 36, h: 32, scale: 1.5, anchor: 'foot', layer: 'figure' },
  'conference-table': { w: 52, h: 35, scale: 1.5, anchor: 'foot', layer: 'figure' },
  'desk-monitor': { w: 43, h: 32, scale: 1.5, anchor: 'foot', layer: 'figure' },
  'fridge': { w: 21, h: 35, scale: 2, anchor: 'foot', layer: 'figure' },
  'kitchen-counter': { w: 49, h: 31, scale: 1.5, anchor: 'foot', layer: 'figure' },
  'mug': { w: 21, h: 21, scale: 0.8, anchor: 'foot', layer: 'over' },
  'person1-down': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person1-left': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person1-right': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person1-up': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person2-down': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person2-left': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person2-right': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person2-up': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person3-down': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person3-left': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person3-right': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person3-up': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person4-down': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person4-left': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person4-right': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person4-up': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person5-down': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person5-left': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person5-right': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person5-up': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person6-down': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person6-left': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person6-right': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person6-up': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person7-down': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person7-left': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person7-right': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person7-up': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person8-down': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person8-left': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person8-right': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'person8-up': { w: 24, h: 34, scale: 2, anchor: 'foot', layer: 'figure' },
  'phone': { w: 14, h: 26, scale: 1, anchor: 'foot', layer: 'over' },
  'plant-small': { w: 16, h: 21, scale: 2, anchor: 'foot', layer: 'figure' },
  'plant-tall': { w: 22, h: 35, scale: 1.5, anchor: 'foot', layer: 'figure' },
  'printer': { w: 29, h: 31, scale: 1.5, anchor: 'foot', layer: 'figure' },
  'reception-desk': { w: 67, h: 29, scale: 1.25, anchor: 'foot', layer: 'figure' },
  'server-rack': { w: 26, h: 38, scale: 1.5, anchor: 'foot', layer: 'figure' },
  'sofa': { w: 50, h: 30, scale: 1.5, anchor: 'foot', layer: 'figure' },
  'wall-clock': { w: 26, h: 26, scale: 1.5, anchor: 'top', layer: 'wall' },
  'water-cooler': { w: 15, h: 35, scale: 2, anchor: 'foot', layer: 'figure' },
  'whiteboard': { w: 41, h: 33, scale: 1.5, anchor: 'foot', layer: 'wall' }
} as const satisfies Record<string, SpriteSpec>

export type SpriteName = keyof typeof SPRITES

/** One map tile in pixels. */
export const TILE = { w: 8, h: 17 } as const
/**
 * Somebody seated is drawn from behind, `lift` above the chair's foot line so the chair shows under them; the desk's
 * foot line is `deskFootY` below the top of their footprint, so its monitor shows over their head.
 */
export const SEAT = { deskFootY: 34, lift: 12 } as const

export const FLOORS: Readonly<Record<RoomKind | 'corridor' | 'runner', string>> = {
  corridor: '#2b303b',
  runner: '#3d3442',
  team: '#2b303b',
  reception: '#3a3430',
  conference: '#2b3a3a',
  kitchen: '#3a3a2b',
  lab: '#2b2f45',
  booths: '#3a2b3a'
}

export const PLATES: Readonly<Record<Tier, string>> = { haiku: '#4fc3f7', sonnet: '#66bb6a', opus: '#ffb74d', fable: '#ba68c8', grey: '#9e9e9e' }

/** A workspace's room: its floor, and the rug under its desks. */
export const TEAM_COLORS: readonly { floor: string; rug: string }[] = [
  { floor: '#2b303b', rug: '#3b5678' },
  { floor: '#2c342f', rug: '#456b50' },
  { floor: '#332e39', rug: '#6b5080' },
  { floor: '#37312c', rug: '#7d6040' },
  { floor: '#2a3439', rug: '#38707a' },
  { floor: '#352f30', rug: '#7d4a54' }
]

/** The first of the eight drawn people is the player. */
export const LOOKS = [2, 3, 4, 5, 6, 7, 8] as const
/** A number that is always the same for the same id. */
export function hashOf(id: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193) >>> 0
  return hash
}

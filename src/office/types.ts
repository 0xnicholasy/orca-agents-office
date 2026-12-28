// Shapes shared by the office modules. Positions are map tiles; a person's is the top-left tile of its footprint.
export type Point = { x: number; y: number }
export type Rect = { x: number; y: number; w: number; h: number }

export type SharedRoom = 'reception' | 'conference' | 'kitchen' | 'lab' | 'booths'
export type RoomId = SharedRoom | `team:${string}`
export type RoomKind = 'team' | SharedRoom

export type Facing = 'down' | 'up' | 'left' | 'right'
export type Pose = 'idle' | 'walk' | 'read' | 'type' | 'run' | 'call' | 'talk'
/** The model family, which colors a name plate; grey when Orca does not say. */
export type Tier = 'haiku' | 'sonnet' | 'opus' | 'fable' | 'grey'

export type OfficeAgent = {
  id: string
  label: string
  tier: Tier
  room: RoomId
  pose: Pose
  /** Finished or on the way out: drawn faded. */
  faded: boolean
  /** Which of the drawn people they are. */
  variant: number
  /** Just finished well. */
  cheer?: boolean
  /** Finished long ago, and nobody has read it yet. */
  asleep?: boolean
  /** Stays over the person's head for as long as it holds. */
  bubble?: string
}
export type Roster = Record<string, OfficeAgent>
export type Motion = Record<string, { x: number; y: number; path: Point[] }>

/** What the player holds or does after using something: a mug until `until`, or sitting until a move. */
export type Act = { kind: 'mug'; until: number } | { kind: 'sit' }

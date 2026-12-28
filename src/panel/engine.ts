// The living office: who is where, what they are doing, and where everybody walks next. It draws nothing and
// keeps no clock of its own, so the tests can run it tick by tick.
import { centreOf } from '../office/camera'
import { hashOf, LOOKS, TEAM_COLORS, TILE } from '../office/art'
import { besideOf, spawnCat, stepCat, type Cat, type Random } from '../office/cat'
import { buildOffice, canStand, CAT_FOOT, carry, MIN_COLUMNS, roomAt, type OfficeMap, type Point, type TeamSpec } from '../office/map'
import { assignTarget, enter, roomOf, seat, step, walkTo } from '../office/motion'
import { findPath } from '../office/path'
import { jumpRoom, spawnPlayer, stepPlayer, walkPlayer, type Player } from '../office/player'
import { figuresOf, setOf, type SceneFigure, type SceneSet } from '../office/scene'
import type { Facing, Motion, Pose, RoomId, Roster } from '../office/types'
import { targetOf, THING_LABELS, type Target } from '../office/use'
import type { Office, Person, Team } from '../people'

export const TICK_MS = 100
/** Somebody stays in a room at least this long, so quick tool calls do not make them turn around half way. */
export const DWELL_MS = 4_000
/** How long somebody who just finished says so at the reception. */
export const REPORT_MS = 5_000
/** The signs keep their size on a small office, so those of the first rooms need this much more room, in pixels. */
export const headOf = (zoom: number) => Math.ceil(Math.max(0, SIGN - TILE.h * zoom))
const SIGN = 18
const CAPTION_MS = 5_000
const MUG_MS = 8_000
const PURR_MS = 3_000
/** Somebody who wanders stays this long where they got to, up to twice as long, and longer on the sofa. */
const LINGER_MS = 2_500
const SOFA_MS = 10_000
/** After you walked yourself, wandering waits this long. */
export const YIELD_MS = 8_000
/** Rooms grow for this many people; more than that crowd together. */
const MAX_DESKS = 8
/** How large the office can be drawn. At these sizes a pixel of the art covers whole pixels of a sharp screen, or nearly. */
const ZOOMS = [1, 0.75, 0.625, 0.5, 0.4] as const
/** Somebody whose result waits this long falls asleep over it. */
export const ASLEEP_MS = 30 * 60_000

const READS = new Set(['Read', 'Grep', 'Glob', 'NotebookRead', 'LSP'])
const RUNS = new Set(['Bash', 'BashOutput', 'KillShell', 'Monitor'])
const TALKS = new Set(['Agent', 'Task', 'TaskStop', 'SendMessage', 'AskUserQuestion'])

/** The room a tool is used in, and how that looks. */
export function placeFor(tool: string | null, home: RoomId): { room: RoomId; pose: Pose } {
  if (tool && RUNS.has(tool)) return { room: 'lab', pose: 'run' }
  if (tool === 'WebSearch' || tool === 'WebFetch' || (tool?.startsWith('mcp__') && /fetch|http|search|browser/i.test(tool))) return { room: 'booths', pose: 'call' }
  if (tool && TALKS.has(tool)) return { room: 'conference', pose: 'talk' }
  return { room: home, pose: tool && READS.has(tool) ? 'read' : 'type' }
}

const COOLER_LINES = ['Cold water. Nice.', 'The cooler gurgles.', 'Somebody refilled the jug. Not one of the agents.', 'The cooler has heard every rumour in this office.']

/** The one fewest others have, starting from the id's own: the same id looks the same whenever it can. */
function pickLook(id: string, looks: number, taken: Iterable<number>): number {
  const used = Array<number>(looks).fill(0)
  for (const look of taken) used[look]! += 1
  const start = hashOf(id) % looks
  const least = Math.min(...used)
  for (let i = 0; i < looks; i++) if (used[(start + i) % looks] === least) return (start + i) % looks
  return start
}
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function summaryOf(people: readonly Person[]): string {
  const chats = people.filter(({ chat }) => !chat)
  const of = (status: Person['status']) => chats.filter((person) => person.status === status).length
  const parts = [
    [of('needs-you'), of('needs-you') === 1 ? 'needs you' : 'need you'],
    [of('working'), 'working'],
    [of('failed'), 'stopped'],
    [of('done'), 'finished']
  ] as const
  return parts.flatMap(([n, word]) => (n > 0 ? [`${n} ${word}`] : [])).join(', ') || 'Nobody is working'
}

export type Engine = ReturnType<typeof createEngine>

export function createEngine({ random = Math.random, still = () => false }: { random?: Random; still?: () => boolean } = {}) {
  let office: Office = { teams: [], people: [], shown: null }
  /** The room there is for the office, in pixels, and how large it is drawn to fit. */
  let space = { w: 0, h: 0 }
  let zoom = 1
  let map: OfficeMap | null = null
  let mapKey = ''
  let set: SceneSet | null = null
  let roster: Roster = {}
  let motion: Motion = {}
  let player: Player | null = null
  let cat: Cat | null = null
  let selected: string | null = null
  /** Null follows the player; a string follows that person; a point is where the view was dragged to. */
  let follow: string | Point | null = null
  let held: Facing | null = null
  let caption: { text: string; until: number } | null = null
  let purring = 0
  let begun = false
  /** You wander about by yourself, from `leaveAt` on; `strolling` is a walk that you did not choose. */
  let wandering = false
  let strolling = false
  let leaveAt = 0
  /** When somebody last changed rooms, and when they finished, as seen here. */
  const movedAt = new Map<string, number>()
  const finishedAt = new Map<string, number>()
  const teamOf = new Map<string, string>()
  /** How people and rooms look, and the desks a room has had: none of it changes while they are here. */
  const personLook = new Map<string, number>()
  const teamLook = new Map<string, number>()
  const desksOf = new Map<string, number>()
  let finished = 0
  let teams: Team[] = []
  let version = 0

  const homeOf = (team: string): `team:${string}` => `team:${team}`
  const playerRoom = () => (office.shown === null ? 'reception' : homeOf(office.shown))
  const say = (text: string, now: number) => void (caption = { text, until: now + CAPTION_MS })

  /** Today's rooms, and those of teams whose last people are still on their way out. */
  function roomsNow(): Team[] {
    const here = new Set(office.people.map(({ id }) => id))
    const leaving = new Set(Object.keys(roster).flatMap((id) => (here.has(id) ? [] : [teamOf.get(id)])))
    const kept = teams.filter(({ id }) => leaving.has(id) && !office.teams.some((team) => team.id === id))
    return [...office.teams, ...kept].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  }

  /** The office at the largest size that shows all of it, else at the smallest. */
  function fitted(specs: readonly TeamSpec[]): { next: OfficeMap; size: number } {
    for (const size of ZOOMS) {
      const columns = Math.floor(space.w / TILE.w / size)
      const last = size === ZOOMS.at(-1)
      if (columns < MIN_COLUMNS && !last) continue
      const next = buildOffice(columns, specs)
      if (next.rows * TILE.h * size + headOf(size) <= space.h || last) return { next, size: space.w > 0 ? Math.min(size, space.w / (next.columns * TILE.w)) : size }
    }
    throw new Error('unreachable')
  }

  /** Builds the map again when its rooms or its width changed, and keeps everybody where they were in it. */
  function rebuild(now: number): void {
    teams = roomsNow()
    for (const known of [...teamLook.keys()]) {
      if (teams.some(({ id }) => id === known)) continue
      teamLook.delete(known)
      desksOf.delete(known)
    }
    for (const { id } of teams) {
      if (!teamLook.has(id)) teamLook.set(id, pickLook(id, TEAM_COLORS.length, teamLook.values()))
      // Two desks is the smallest room there is. Desks stay, or rooms would move each time a subagent finishes.
      desksOf.set(id, Math.min(MAX_DESKS, Math.max(2, desksOf.get(id) ?? 0, office.people.filter(({ team }) => team === id).length)))
    }
    // Without any workspace there are still desks.
    const specs: TeamSpec[] = teams.length > 0 ? teams.map(({ id, name }) => ({ id: homeOf(id), label: name, desks: desksOf.get(id)!, look: teamLook.get(id)! })) : [{ id: homeOf(''), label: 'Free desks', desks: 4, look: 0 }]
    const { next, size } = fitted(specs)
    zoom = size
    const key = JSON.stringify([next.columns, specs])
    if (key === mapKey) return
    const old = map
    map = next
    mapKey = key
    set = setOf(next)
    if (!old) {
      player = spawnPlayer(next, playerRoom())
      cat = spawnCat(next, now, random)
      return
    }
    const seats: Motion = {}
    for (const [id, at] of Object.entries(motion)) {
      // Somebody almost at their desk sits down at once: `seat` gives them a place.
      const arriving = at.path.length > 0 && roomAt(old, at.x, at.y) === roster[id]?.room && roster[id]?.room !== 'reception'
      const to = arriving ? null : carry(old, next, at)
      if (to && !Object.values(seats).some(({ x, y }) => x === to.x && y === to.y)) seats[id] = { ...to, path: [] }
    }
    motion = seats
    if (player) {
      const at = carry(old, next, player)
      const goal = player.path.at(-1)
      const to = goal && carry(old, next, goal)
      player = at ? { ...player, ...at, path: to ? findPath(next, at, to) : [] } : spawnPlayer(next, playerRoom())
    }
    const paws = cat && carry(old, next, cat, CAT_FOOT)
    cat = cat && paws ? { ...cat, ...paws, path: [] } : spawnCat(next, now, random)
    if (follow && typeof follow === 'object') follow = { x: (follow.x * next.columns) / old.columns, y: (follow.y * next.rows) / old.rows }
  }

  /** Where somebody belongs now, and how they look there. */
  function route(person: Person, now: number): void {
    const home = homeOf(person.team)
    teamOf.set(person.id, person.team)
    const before = roster[person.id]
    if (!personLook.has(person.id)) personLook.set(person.id, pickLook(person.id, LOOKS.length, personLook.values()))
    const base = { id: person.id, label: person.name, tier: person.tier, faded: false, variant: LOOKS[personLook.get(person.id)!]! }
    if (person.status === 'working') {
      finishedAt.delete(person.id)
      const to = placeFor(person.tool, home)
      const settled = before && before.room !== to.room && before.room !== 'reception' && before.room !== 'kitchen' && now - (movedAt.get(person.id) ?? 0) < DWELL_MS
      roster[person.id] = { ...base, ...(settled ? { room: before.room, pose: before.pose } : to) }
    } else if (person.status === 'needs-you') {
      finishedAt.delete(person.id)
      roster[person.id] = { ...base, room: 'reception', pose: 'talk', bubble: 'Psst!' }
    } else {
      // Only somebody seen working reports; whoever had finished before is already on a break.
      if (!finishedAt.has(person.id)) {
        const seen = !!before && !before.faded
        finishedAt.set(person.id, seen ? now : -Infinity)
        if (seen && person.status === 'done') finished += 1
      }
      const reports = now - finishedAt.get(person.id)! < REPORT_MS
      const word = person.status === 'failed' ? 'Stopped' : 'Done!'
      roster[person.id] = { ...base, faded: !reports, room: reports ? 'reception' : 'kitchen', pose: 'idle', ...(reports ? { bubble: word, cheer: person.status === 'done' } : { asleep: now - person.since > ASLEEP_MS }) }
    }
    if (before?.room !== roster[person.id]!.room) movedAt.set(person.id, now)
  }

  function forget(id: string): void {
    delete roster[id]
    movedAt.delete(id)
    finishedAt.delete(id)
    teamOf.delete(id)
    personLook.delete(id)
    if (follow === id) follow = null
  }

  /** Sends everybody to their room, and people who are not in the office any more out of the door. */
  function direct(now: number): void {
    if (!map) return
    const here = new Set(office.people.map(({ id }) => id))
    const exit = roomOf(map, 'reception')!.doorStand
    let left = false
    for (const person of office.people) route(person, now)
    for (const agent of Object.values(roster)) {
      if (here.has(agent.id)) {
        motion = assignTarget(motion, map, agent.id, agent.room)
        continue
      }
      const at = motion[agent.id]
      roster[agent.id] = { id: agent.id, label: agent.label, tier: agent.tier, variant: agent.variant, room: 'reception', pose: 'idle', faded: true }
      motion = walkTo(motion, map, agent.id, exit)
      if (at && (at.x !== exit.x || at.y !== exit.y)) continue
      forget(agent.id)
      left = true
    }
    motion = seat(motion, map, roster)
    if (!left) return
    // Their room may have been kept only for them.
    rebuild(now)
    motion = seat(motion, map, roster)
  }

  function changed<T>(run: () => T): T {
    version += 1
    return run()
  }

  /** Beside the desk of whoever has worked the longest, once they sit there. */
  function favourite(): Point | null {
    const longest = office.people.filter(({ chat, status }) => !chat && status === 'working').sort((a, b) => a.since - b.since)[0]
    const at = longest && motion[longest.id]
    return map && at && at.path.length === 0 && roster[longest.id]?.room === homeOf(longest.team) ? besideOf(map, at) : null
  }

  function reach(at = player): Target | null {
    return map && set && at ? targetOf({ map, props: set.props, player: at, motion, cat }) : null
  }

  /** Uses something the player stands next to. */
  function act(target: Exclude<Target, { kind: 'agent' }>, now: number): void {
    if (target.kind === 'cat') purring = now + PURR_MS
    else if (target.thing === 'coffee') player = { ...player!, act: { kind: 'mug', until: now + MUG_MS } }
    else if (target.thing === 'sofa') player = { ...player!, path: [], act: { kind: 'sit' } }
    else if (target.thing === 'cooler') say(COOLER_LINES[Math.floor(random() * COOLER_LINES.length)]!, now)
    else if (target.thing === 'whiteboard') say(`${summaryOf(office.people)}.${finished > 0 ? ` ${count(finished, 'chat')} finished while you watched.` : ''}`, now)
    else {
      const commands = office.people.reduce((sum, person) => sum + person.commands, 0)
      say(commands > 0 ? `${count(commands, 'command')} running in the background` : 'The servers are quiet', now)
    }
  }

  /** Somewhere in another room where nobody stands, more often than not next to something to use. */
  function somewhere(): Point | null {
    if (!map || !player) return null
    const here = roomAt(map, player.x, player.y)
    const rooms = map.rooms.filter(({ id }) => id !== here)
    const { bounds } = rooms[Math.floor(random() * rooms.length)]!
    const { foot } = map
    const free: Point[] = []
    for (let i = 0; i < 12; i++) {
      const at = { x: bounds.x + Math.floor(random() * (bounds.w - foot.w + 1)), y: bounds.y + Math.floor(random() * (bounds.h - foot.h + 1)) }
      if (canStand(map, at.x, at.y) && Object.values(motion).every(({ x, y }) => Math.abs(x - at.x) >= foot.w || Math.abs(y - at.y) >= foot.h)) free.push(at)
    }
    const useful = random() < 0.7 ? free.find((at) => (reach({ ...player!, ...at })?.kind ?? 'agent') !== 'agent') : undefined
    return useful ?? free[0] ?? null
  }

  /** One tick of wandering: a walk, a moment with what is there, and on to the next room. */
  function wander(now: number): void {
    if (!wandering || !map || !player || still()) return
    if (held || (player.path.length > 0 && !strolling)) {
      strolling = false
      leaveAt = now + YIELD_MS
    } else if (player.path.length === 0 && strolling) {
      strolling = false
      const target = reach()
      if (target && target.kind !== 'agent') act(target, now)
      leaveAt = now + (player.act?.kind === 'sit' ? SOFA_MS : LINGER_MS) * (1 + random())
    } else if (player.path.length === 0 && now >= leaveAt) {
      const to = somewhere()
      if (to) player = walkPlayer(player, map, to)
      strolling = player.path.length > 0
    }
  }

  const engine = {
    /** Goes up whenever there is something new to draw. */
    version: () => version,
    set: () => set,
    selected: () => selected,
    player: () => player,
    where: (id: string) => ({ ...roster[id], at: motion[id] }),

    update(next: Office, now: number): void {
      changed(() => {
        const known = begun
        office = next
        begun = true
        rebuild(now)
        if (known) for (const { id } of next.people) if (!roster[id] && map) motion = enter(motion, map, id)
        if (selected !== null && !next.people.some(({ id }) => id === selected)) selected = null
        direct(now)
      })
    },

    /** The pixels there are for the office. It is as wide as that, and as tall as its rooms need. */
    resize(w: number, h: number, now: number): void {
      if (w === space.w && h === space.h) return
      space = { w, h }
      if (begun)
        changed(() => {
          rebuild(now)
          direct(now)
        })
    },

    tick(now: number): void {
      if (!map) return
      const before = [motion, player, cat, caption, purring]
      direct(now)
      motion = step(motion, still())
      if (player) {
        player = stepPlayer(player, map, held, playerRoom())
        if (still() && player.path.length > 0) player = { ...player, ...player.path.at(-1)!, path: [] }
        if (player.act?.kind === 'mug' && player.act.until <= now) {
          const { act: _act, ...rest } = player
          player = rest
        }
        if (held) follow = null
        wander(now)
      }
      if (cat && !still()) cat = stepCat(cat, map, now, random, favourite())
      if (caption && caption.until <= now) caption = null
      if (purring && purring <= now) purring = 0
      if ([motion, player, cat, caption, purring].some((value, i) => value !== before[i])) version += 1
    },

    /** The direction whose key is down. */
    hold(direction: Facing | null): void {
      held = direction
    },
    jump(by: 1 | -1): void {
      if (map && player) {
        player = jumpRoom(player, map, by)
        strolling = false
        follow = null
        version += 1
      }
    },
    /** Lets you walk about by yourself. Walking with the keys or a click takes over for a while. */
    wander(on: boolean): void {
      wandering = on
      leaveAt = 0
      if (!on && strolling && player) player = { ...player, path: [] }
      strolling = false
      version += 1
    },
    /** Walks to a clicked tile: the player's feet end up there, or as near as the walls allow. */
    walk(to: Point): void {
      if (!map || !player) return
      const { foot } = map
      const [x, y] = [Math.floor(to.x - foot.w / 2), Math.floor(to.y - foot.h + 1)]
      for (let far = 0; far <= foot.h; far++) {
        for (const [dx, dy] of far === 0 ? [[0, 0]] : [[0, -far], [0, far], [-far, 0], [far, 0], [-far, -far], [far, -far], [-far, far], [far, far]]) {
          if (!canStand(map, x + dx!, y + dy!)) continue
          player = walkPlayer(player, map, { x: x + dx!, y: y + dy! })
          strolling = false
          follow = null
          version += 1
          return
        }
      }
    },

    select(id: string | null): void {
      changed(() => {
        selected = id
        follow = id
      })
    },
    drag(to: Point): void {
      changed(() => (follow = to))
    },
    focus(): Point {
      if (!map) return { x: 0, y: 0 }
      if (follow && typeof follow === 'object') return follow
      const at = (follow ? motion[follow] : null) ?? player
      return at ? centreOf(map, at) : { x: map.columns / 2, y: map.rows / 2 }
    },

    /** Uses what the player stands next to. Answers the person when it is one. */
    use(now: number): string | null {
      const target = reach()
      if (!target || !player) return null
      return changed(() => {
        if (target.kind === 'agent') return target.id
        act(target, now)
        // Time to read what it says.
        leaveAt = now + YIELD_MS
        return null
      })
    },

    /** The line under the office: what just happened, else what E does here. */
    caption(): string | null {
      if (caption) return caption.text
      const target = reach()
      if (!target || player?.act?.kind === 'sit') return null
      if (target.kind === 'agent') return target.id === selected ? 'E: open this chat' : `E: talk to ${roster[target.id]?.label ?? 'them'}`
      return `E: ${target.kind === 'cat' ? 'stroke the cat' : THING_LABELS[target.thing]}`
    },

    figures(now: number): SceneFigure[] {
      return map && set ? figuresOf({ map, props: set.props, roster, motion, player, cat, purring: purring > now, selected, now }) : []
    },
    map: () => map,
    /** How large the office is drawn to show all of it. */
    zoom: () => zoom
  }
  return engine
}

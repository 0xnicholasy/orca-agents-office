// Drives the built panel in a DOM and the office tick by tick. Plain Node runs this file (`npm test`):
// Orca's own test runner cannot load a DOM.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import type { Office, Person } from '../src/people.ts'
import { mountPanel } from '../src/ui/panel-harness.ts'

// The engine's own imports have no file endings, so Node cannot load it unbundled.
const { outputFiles } = await build({
  stdin: { contents: "export * from './src/panel/engine'; export { roomAt, canStand } from './src/office/map'; export { findPath } from './src/office/path'; export { TILE } from './src/office/art'; export { officeOf } from './src/people'; export { NOW, PLACES, WORKTREES } from './src/fixtures'", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true,
  format: 'esm',
  write: false
})
const { createEngine, YIELD_MS, headOf, findPath, TILE, placeFor, REPORT_MS, DWELL_MS, TICK_MS, roomAt, canStand, officeOf, NOW, PLACES, WORKTREES } = (await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0]!.contents).toString('base64')}`)) as typeof import('../src/panel/engine.ts') &
  Pick<typeof import('../src/office/map.ts'), 'roomAt' | 'canStand'> &
  Pick<typeof import('../src/office/path.ts'), 'findPath'> &
  Pick<typeof import('../src/office/art.ts'), 'TILE'> &
  Pick<typeof import('../src/people.ts'), 'officeOf'> &
  typeof import('../src/fixtures.ts')

const busy = officeOf({ worktrees: WORKTREES }, PLACES, 'identity:0', NOW)

const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, team: 't', status: 'working', tool: 'Edit', tier: 'grey', chat: null, since: 0, said: '', commands: 0, ...more })
const office = (...people: Person[]): Office => ({ teams: [{ id: 't', name: 'team' }], people, shown: 't' })

function run(first: Office) {
  const engine = createEngine({ random: () => 0.5 })
  let now = 1_000_000
  engine.resize(420, 600, now)
  engine.update(first, now)
  const view = {
    engine,
    now: () => now,
    update: (next: Office) => engine.update(next, now),
    pass(ms: number) {
      for (const end = now + ms; now < end; ) engine.tick((now += TICK_MS))
    },
    roomOf(id: string) {
      const at = engine.where(id).at
      return at && roomAt(engine.map()!, at.x, at.y)
    }
  }
  return view
}

test('people walk to the room of their tool, and stay a moment', () => {
  const view = run(office(person('a')))
  assert.equal(view.roomOf('a'), 'team:t')
  view.pass(DWELL_MS)
  view.update(office(person('a', { tool: 'Bash' })))
  view.pass(TICK_MS)
  view.update(office(person('a', { tool: 'Edit' })))
  assert.equal(view.engine.where('a').room, 'lab')
  view.pass(20_000)
  assert.equal(view.roomOf('a'), 'team:t')
  assert.equal(placeFor('WebFetch', 'team:t').room, 'booths')
  assert.equal(placeFor('mcp__browser__open', 'team:t').room, 'booths')
  assert.equal(placeFor('Agent', 'team:t').room, 'conference')
  assert.equal(placeFor(null, 'team:t').room, 'team:t')
})

test('somebody who needs you waits at the reception; somebody finished reports, then takes a break', () => {
  const view = run(office(person('a'), person('b')))
  view.update(office(person('a', { status: 'needs-you' }), person('b', { status: 'done' })))
  assert.equal(view.engine.where('a').bubble, 'Psst!')
  assert.equal(view.engine.where('b').bubble, 'Done!')
  view.pass(REPORT_MS + 20_000)
  assert.equal(view.roomOf('a'), 'reception')
  assert.equal(view.roomOf('b'), 'kitchen')
  assert.equal(view.engine.where('b').faded, true)
})

test('somebody new comes in at the reception, and somebody gone walks out', () => {
  const view = run(office(person('a')))
  view.update(office(person('a'), person('b')))
  assert.equal(view.roomOf('b'), 'reception')
  view.pass(20_000)
  assert.equal(view.roomOf('b'), 'team:t')
  view.update(office(person('a')))
  assert.ok(view.engine.where('b').at)
  view.pass(20_000)
  assert.equal(view.engine.where('b').at, undefined)
})

test('a new room moves nobody out of theirs', () => {
  const view = run(office(person('a')))
  view.engine.jump(-1)
  view.pass(15_000)
  const room = () => roomAt(view.engine.map()!, view.engine.player()!.x, view.engine.player()!.y)
  const before = room()
  assert.ok(before && before !== 'team:t')
  const two = { ...office(person('a'), person('b', { team: 'u' })), teams: [{ id: 't', name: 'team' }, { id: 'u', name: 'also' }] }
  view.update(two)
  assert.equal(view.engine.map()!.rooms.filter(({ kind }) => kind === 'team').length, 2)
  assert.equal(room(), before)
  assert.equal(view.roomOf('a'), 'team:t')
  assert.equal(view.roomOf('b'), 'reception')
})

test('the last person of a workspace walks out before its room goes', () => {
  const view = run({ ...office(person('a'), person('b', { team: 'u' })), teams: [{ id: 't', name: 'team' }, { id: 'u', name: 'also' }] })
  const rooms = () => view.engine.map()!.rooms.filter(({ kind }) => kind === 'team').map(({ id }) => id)
  view.update(office(person('a')))
  view.pass(TICK_MS)
  assert.ok(view.engine.where('b').at)
  assert.deepEqual(rooms(), ['team:u', 'team:t'])
  view.pass(20_000)
  assert.equal(view.engine.where('b').at, undefined)
  assert.deepEqual(rooms(), ['team:t'])
  assert.equal(view.roomOf('a'), 'team:t')
})

test('all of the office fits a side panel, and every room can be reached', () => {
  for (const [width, height] of [[300, 430], [340, 500], [422, 590], [600, 590]] as const) {
    for (const count of [0, 1, 2, 3, 7, 9]) {
      const engine = createEngine({ random: () => 0.5, still: () => true })
      const teams = Array.from({ length: count }, (_, i) => ({ id: `t${i}`, name: `team ${i}` }))
      // The second workspace is busy enough for more than one row of desks.
      const people = teams.flatMap(({ id }, i) => Array.from({ length: i === 1 ? 5 : 1 }, (_, n) => person(`${id}-${n}`, { team: id })))
      engine.resize(width, height, 0)
      engine.update({ teams, people, shown: null }, 0)
      const map = engine.map()!
      const size = `${width}x${height} with ${count} workspaces`
      assert.ok(map.columns * TILE.w * engine.zoom() <= width + 0.01, size)
      assert.ok(map.columns * TILE.w * engine.zoom() > width - TILE.w, size)
      // More than that in a small panel is cut off at the bottom, and the view follows you.
      if (count <= 7) assert.ok(map.rows * TILE.h * engine.zoom() + headOf(engine.zoom()) <= height, size)
      const from = map.rooms.find(({ id }) => id === 'reception')!.doorStand
      for (const room of map.rooms) for (const to of [room.doorStand, ...room.anchors]) assert.ok((to.x === from.x && to.y === from.y) || findPath(map, from, to).length > 0, `${size}: ${room.id}`)
    }
  }
})

test('one more subagent leaves the office as it is', () => {
  const view = run(office(person('a')))
  const map = view.engine.map()
  view.update(office(person('a'), person('a/1', { chat: 'a' })))
  assert.equal(view.engine.map(), map)
})

test('a crowd gets a place each, inside the walls', () => {
  const view = run(office(...Array.from({ length: 7 }, (_, i) => person(`p${i}`))))
  const places = Array.from({ length: 7 }, (_, i) => view.engine.where(`p${i}`).at!)
  assert.equal(new Set(places.map(({ x, y }) => `${x},${y}`)).size, 7)
  for (const { x, y } of places) assert.ok(canStand(view.engine.map()!, x, y))
})

test('the player walks, is stopped by walls and visits every room', () => {
  const view = run(office(person('a')))
  const map = view.engine.map()!
  view.engine.hold('left')
  view.pass(10_000)
  view.engine.hold(null)
  const at = view.engine.player()!
  assert.ok(canStand(map, at.x, at.y) && !canStand(map, at.x - 1, at.y))
  const seen = new Set<string | undefined>()
  for (let i = 0; i < map.rooms.length; i++) {
    view.engine.jump(1)
    view.pass(15_000)
    seen.add(roomAt(map, view.engine.player()!.x, view.engine.player()!.y))
  }
  assert.equal(seen.size, map.rooms.length)
})

test('wandering visits rooms by itself, gives way to you, and stops', () => {
  let seed = 1
  const engine = createEngine({ random: () => (seed = (seed * 16807) % 2147483647) / 2147483647 })
  engine.resize(420, 600, 0)
  engine.update(office(person('a')), 0)
  let now = 0
  const seen = new Set<string | undefined>()
  const pass = (ms: number) => {
    for (const end = now + ms; now < end; ) {
      engine.tick((now += TICK_MS))
      const { x, y } = engine.player()!
      assert.ok(canStand(engine.map()!, x, y))
      seen.add(roomAt(engine.map()!, x, y))
    }
  }
  const spot = () => `${engine.player()!.x},${engine.player()!.y}`
  engine.wander(true)
  pass(5 * 60_000)
  assert.equal([...seen].filter(Boolean).length, engine.map()!.rooms.length)
  engine.hold('up')
  pass(3_000)
  engine.hold(null)
  const yours = spot()
  pass(YIELD_MS - TICK_MS)
  assert.equal(spot(), yours)
  pass(10_000)
  assert.notEqual(spot(), yours)
  engine.wander(false)
  const last = spot()
  pass(60_000)
  assert.equal(spot(), last)
})

test('nothing changes in an office where nobody moves', () => {
  const view = run(office(person('a')))
  const engine = createEngine({ random: () => 0.5, still: () => true })
  engine.resize(420, 600, 0)
  engine.update(office(person('a')), 0)
  engine.tick(100)
  const version = engine.version()
  for (let now = 200; now < 60_000; now += 100) engine.tick(now)
  assert.equal(engine.version(), version)
  assert.ok(view.engine.version() > 0)
})

// jsdom has neither of these; the panel is loaded as soon as the window exists.
const windowOf = Object.getOwnPropertyDescriptor(JSDOM.prototype, 'window')!.get!
Object.defineProperty(JSDOM.prototype, 'window', {
  get() {
    const window = windowOf.call(this)
    window.matchMedia ??= () => ({ matches: true })
    window.ResizeObserver ??= class {
      observe() {}
      disconnect() {}
    }
    return window
  }
})

async function mount(answer: () => Office | Promise<Office>, open: { opened: boolean; reason?: string } = { opened: true }) {
  return mountPanel({ requests: { 'office.get': answer, 'office.open': () => open } })
}

test('lists who needs you first, and opens a chat', async () => {
  const view = await mount(() => busy)
  try {
    assert.deepEqual(view.rows(), ['rate', 'build', 'cart', 'gallery', 'gallery/review', 'gallery/search', 'guide'])
    assert.ok(view.text().includes('1 needs you, 2 working, 1 stopped, 1 finished'))
    await view.press(/Limit requests per key/, '.row-main')
    assert.ok(view.text().includes('Should the limit count failed requests too?'))
    await view.press('Open chat')
    assert.deepEqual(view.calls.filter(({ name }) => name === 'office.open').map(({ input }) => input), [{ id: 'rate' }])
    assert.deepEqual(view.problems, [])
  } finally {
    view.close()
  }
})

test('says why a chat did not open', async () => {
  const view = await mount(() => busy, { opened: false, reason: 'This chat is closed.' })
  try {
    await view.press(/Limit requests per key/, '.row-main')
    await view.press('Open chat')
    assert.ok(view.text().includes('This chat is closed.'))
  } finally {
    view.close()
  }
})

test('says what went wrong when Orca does not answer', async () => {
  const view = await mount(() => Promise.reject(new Error('Orca is not running')))
  try {
    assert.ok(view.text().includes('Orca is not running'))
    assert.ok(view.find('button', 'Try again'))
  } finally {
    view.close()
  }
})

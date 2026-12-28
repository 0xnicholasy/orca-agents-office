// Runs the worker on a mock host, with invented agents in place of Orca's own list.
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { CLI_GAP_MS, cliPaths, createListAgents } from './agents'
import { agent, NOW, PLACES, WORKTREES } from './fixtures'
import { officeOf, placeOf, statusOf } from './people'
import { createActivate } from './worker'

const WORKSPACES = {
  workspaces: PLACES.map((place) => ({ ...place, kind: 'worktree', name: 'main', projectId: 'p', branch: 'main' })),
  truncated: false
}

async function setup({ shown = 'identity:0', reveal }: { shown?: string; reveal?: () => Promise<{ settled: Promise<void> }> } = {}) {
  const revealed: string[] = []
  let lists = 0
  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write', 'agent:read', 'storage:own'],
    results: {
      'workspace.readContext': { workspaceId: shown, branch: 'main', displayName: 'main', terminals: [] },
      'workspace.list': WORKSPACES,
      'workspace.open': { opened: true }
    }
  })
  const activate = createActivate({
    list: async () => {
      lists += 1
      return { worktrees: WORKTREES }
    },
    reveal: async ({ sessionId }) => {
      revealed.push(sessionId)
      return reveal ? reveal() : { settled: Promise.resolve() }
    },
    clock: () => NOW
  })
  const worker = await mountWorker({ default: activate }, { host })
  return { worker, host, revealed, lists: () => lists }
}

test('lists the people of every busy workspace, with a room for the one on screen', async () => {
  const { worker, lists } = await setup({ shown: 'identity:3' })
  const office = await worker.request('office.get', {})
  assert.equal(office.shown, 'p-notes::/code/notes')
  assert.deepEqual(office.teams.map(({ name }) => name), ['docs', 'notes', 'rate-limit', 'storefront'])
  assert.deepEqual(
    office.people.map(({ id, status, tool }) => [id, status, tool]),
    [
      ['cart', 'working', 'Bash'],
      ['gallery', 'working', 'Edit'],
      ['gallery/review', 'working', 'Read'],
      ['gallery/search', 'working', 'WebSearch'],
      ['rate', 'needs-you', null],
      ['guide', 'done', null],
      ['build', 'failed', null]
    ]
  )
  assert.equal(office.people[0]!.commands, 1)
  assert.deepEqual(office.people.slice(1, 4).map(({ tier }) => tier), ['grey', 'opus', 'haiku'])
  await worker.request('office.get', {})
  assert.equal(lists(), 1)
})

test('a finished chat stays a minute when read, a day when unread', () => {
  const done = (age: number, unread: boolean) => statusOf(agent('a', 'A', { state: 'done', updatedAt: NOW - age, activity: { listed: true, status: 'done', unread } }), NOW)
  assert.equal(done(30_000, false), 'done')
  assert.equal(done(61_000, false), null)
  assert.equal(done(3_600_000, true), 'done')
  assert.equal(done(25 * 3_600_000, true), null)
})

test('opens the chat asked for, and the chat of a helper', async () => {
  const { worker, revealed } = await setup()
  assert.deepEqual(await worker.request('office.open', { id: 'cart' }), { opened: true })
  assert.deepEqual(await worker.request('office.open', { id: 'gallery/review' }), { opened: true })
  assert.deepEqual(revealed, ['cart', 'gallery'])
  const { opened, reason } = await worker.request('office.open', { id: 'closed-long-ago' })
  assert.equal(opened, false)
  assert.equal(reason, 'This chat is closed.')
})

test('still shows the workspace when the tab cannot be selected', async () => {
  const { worker } = await setup({ reveal: () => Promise.reject(new Error('no such call')) })
  assert.deepEqual(await worker.request('office.open', { id: 'cart' }), { opened: true })
})

test('folder workspaces that share a folder are never mixed up', () => {
  const places = [{ id: 'folder:a', path: '/code', hostId: null }, { id: 'folder:b', path: '/code', hostId: null }]
  assert.equal(placeOf({ worktreeId: 'folder:b', path: '/code' }, places)?.id, 'folder:b')
  assert.equal(placeOf({ worktreeId: 'folder:c', path: '/code' }, places), null)
  assert.equal(officeOf({}, places, 'folder:a', NOW).shown, null)
})

test('falls back to the CLI at most once per gap, and goes back to the client when it answers', async () => {
  let now = 0
  let broken = true
  let runs = 0
  const list = createListAgents({
    load: () => ({
      call: async () => {
        if (broken) throw new Error('gone')
        return { result: { worktrees: WORKTREES.slice(0, 1) } }
      }
    }),
    run: async () => {
      runs += 1
      return JSON.stringify({ ok: true, result: { worktrees: WORKTREES } })
    },
    clock: () => now,
    log: () => {}
  })
  assert.equal((await list()).worktrees!.length, WORKTREES.length)
  now = CLI_GAP_MS - 1
  await list()
  assert.equal(runs, 1)
  now = CLI_GAP_MS
  await list()
  assert.equal(runs, 2)
  broken = false
  assert.equal((await list()).worktrees!.length, 1)
  assert.equal(runs, 2)
})

test('never runs a bare command name on Windows', () => {
  assert.deepEqual(cliPaths('win32', 'C:\\Orca\\Orca.exe'), ['C:\\Orca\\resources\\bin\\orca.exe'])
})

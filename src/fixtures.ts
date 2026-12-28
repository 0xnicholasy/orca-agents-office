// Invented agents in the shape of `orca worktree ps`, for the tests and the preview page.
import type { PsAgent, PsChild, PsWorktree } from './people'

export const NOW = Date.UTC(2026, 11, 28, 4, 0, 0)

export const agent = (id: string, title: string, more: PsAgent = {}): PsAgent => ({
  orcaSessionId: id,
  paneKey: `structured-agent-session-${id}`,
  state: 'working',
  conversationName: title,
  toolName: null,
  stateStartedAt: NOW - 240_000,
  updatedAt: NOW - 1_000,
  mainAgent: {},
  activity: { listed: true, status: 'working', unread: false },
  children: [],
  ...more
})
const finished = (more: PsAgent = {}): PsAgent => ({ state: 'done', mainAgent: { outcome: 'success' }, activity: { listed: true, status: 'done', unread: true }, updatedAt: NOW - 600_000, ...more })
export const helper = (id: string, name: string, model: string, toolName: string | null): PsChild => ({ id, name, model, kind: 'agent', state: 'working', membership: 'live', firstObservedAt: NOW - 60_000, operation: { toolName } })

export const WORKTREES: PsWorktree[] = [
  {
    worktreeId: 'p-store::/code/storefront',
    path: '/code/storefront',
    repo: 'storefront',
    displayName: 'main',
    isMainWorktree: true,
    hostId: 'local',
    agents: [
      agent('cart', 'Keep the cart after sign in', { toolName: 'Bash', lastAssistantMessage: 'The failing test shows the cart is dropped when the session is renewed. Running the full suite with the fix now.', children: [{ id: 'dev', kind: 'command', state: 'working', membership: 'live' }] }),
      agent('gallery', 'Redesign the product gallery', { toolName: 'Edit', children: [helper('review', 'reviewer', 'claude-opus-5-6', 'Read'), helper('search', 'researcher', 'claude-haiku-5-5', 'WebSearch')] })
    ]
  },
  {
    worktreeId: 'p-api::/ws/rate-limit',
    path: '/ws/rate-limit',
    repo: 'api-server',
    displayName: 'rate-limit',
    hostId: 'local',
    agents: [agent('rate', 'Limit requests per key', { state: 'waiting', activity: { listed: true, status: 'waiting', unread: true }, lastAssistantMessage: 'Should the limit count failed requests too?' })]
  },
  {
    worktreeId: 'p-docs::/code/docs',
    path: '/code/docs',
    repo: 'docs',
    displayName: 'main',
    isMainWorktree: true,
    hostId: 'local',
    agents: [
      agent('guide', 'Write the upgrade guide', finished({ lastAssistantMessage: 'The guide is in docs/upgrade.md.' })),
      agent('old', 'Fix broken links', finished({ activity: { listed: true, status: 'done', unread: false } })),
      agent('build', 'Speed up the docs build', finished({ mainAgent: { outcome: 'interruption' } }))
    ]
  },
  { worktreeId: 'p-notes::/code/notes', path: '/code/notes', repo: 'notes', displayName: 'main', isMainWorktree: true, hostId: 'local', agents: [] }
]
/** The host's own list names a Git worktree by another id. */
export const PLACES = WORKTREES.map(({ path }, i) => ({ id: `identity:${i}`, path: path!, hostId: 'local' }))

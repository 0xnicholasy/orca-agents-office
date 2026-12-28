// Turns Orca's list of workspaces and their agents into the people in the office. Pure.
import type { Tier } from './office/types'

export type Status = 'working' | 'needs-you' | 'failed' | 'done'
export type Person = {
  /** The chat's session id; a helper's is `<chat>/<helper>`. */
  id: string
  name: string
  /** The workspace whose room they belong to. */
  team: string
  status: Status
  tool: string | null
  tier: Tier
  /** The chat a helper works for. */
  chat: string | null
  /** When the current status began. */
  since: number
  /** The chat's last reply, for the panel only. */
  said: string
  /** Shell commands running in the background. */
  commands: number
}
export type Team = { id: string; name: string }
export type Office = {
  teams: Team[]
  people: Person[]
  /** The workspace on screen, when it has a room. */
  shown: string | null
}

/** What `orca worktree ps` answers, as far as it is used here. */
export type PsChild = { id?: string; kind?: string; name?: string | null; description?: string | null; agentType?: string | null; model?: string | null; state?: string; membership?: string; firstObservedAt?: number; operation?: { toolName?: string | null } | null }
export type PsAgent = {
  orcaSessionId?: string | null
  paneKey?: string | null
  state?: string | null
  prompt?: string | null
  taskTitle?: string | null
  displayName?: string | null
  conversationName?: string | null
  lastAssistantMessage?: string | null
  toolName?: string | null
  stateStartedAt?: number | null
  updatedAt?: number | null
  mainAgent?: { outcome?: string | null } | null
  activity?: { listed?: boolean; status?: string | null; unread?: boolean } | null
  children?: PsChild[] | null
}
export type PsWorktree = { worktreeId?: string; path?: string; hostId?: string | null; repo?: string; displayName?: string | null; branch?: string | null; isArchived?: boolean; isMainWorktree?: boolean; agents?: PsAgent[] }
export type PsResult = { worktrees?: PsWorktree[] }

/** A workspace as the plugin host's `workspace.list` names it. */
export type Place = { id: string; path: string; hostId: string | null }

const NEEDS_YOU = new Set(['blocked', 'waiting', 'permission', 'needs-input', 'input'])
const WORKING = new Set(['working', 'monitoring', 'running'])
const FAILED = new Set(['failure', 'interruption'])
const TIERS = ['haiku', 'sonnet', 'opus', 'fable'] as const
/** A chat that finished stays this long even when it was read at once, so the office can show it finishing. */
export const FAREWELL_MS = 60_000
/** An unread result older than this no longer waits in the office. */
export const UNREAD_MS = 24 * 60 * 60_000
const SAID_CHARS = 600

const line = (text: string | null | undefined, max: number) => {
  const first = (text ?? '').split('\n').map((part) => part.replace(/^\s*(?:#{1,6}\s+|>\s?|[-*+]\s+)+|\*\*|`/g, '').trim()).find(Boolean) ?? ''
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first
}

const tierOf = (model: string | null | undefined): Tier => TIERS.find((tier) => model?.toLowerCase().includes(tier)) ?? 'grey'

/** Null for a chat that is not in the office: long finished, already read, or cleared from Orca's activity list. */
export function statusOf(agent: PsAgent, now: number): Status | null {
  const state = agent.state ?? ''
  const activity = agent.activity?.status ?? ''
  if (NEEDS_YOU.has(state) || NEEDS_YOU.has(activity)) return 'needs-you'
  if (WORKING.has(state) || WORKING.has(activity)) return 'working'
  const age = now - (agent.updatedAt ?? 0)
  const waits = agent.activity?.unread === true && agent.activity.listed !== false && age < UNREAD_MS
  if (!waits && age >= FAREWELL_MS) return null
  return activity === 'failed' || FAILED.has(agent.mainAgent?.outcome ?? '') ? 'failed' : 'done'
}

export const chatId = (agent: PsAgent): string => agent.orcaSessionId || agent.paneKey || ''

function peopleOf(agent: PsAgent, team: string, now: number): Person[] {
  const id = chatId(agent)
  const status = statusOf(agent, now)
  if (!id || !status) return []
  const live = (agent.children ?? []).filter((child) => child.state === 'working' && child.membership !== 'gone')
  const chat: Person = {
    id,
    name: line(agent.conversationName, 80) || line(agent.taskTitle, 80) || line(agent.displayName, 80) || line(agent.prompt, 80) || 'Untitled chat',
    team,
    status,
    tool: status === 'working' ? (agent.toolName ?? null) : null,
    // Orca does not say which model a chat runs on, only its helpers.
    tier: 'grey',
    chat: null,
    since: agent.stateStartedAt ?? agent.updatedAt ?? now,
    said: (agent.lastAssistantMessage ?? '').trim().slice(0, SAID_CHARS),
    commands: live.filter(({ kind }) => kind === 'command').length
  }
  const helpers = live
    .filter((child) => child.kind === 'agent' && child.id)
    .map((child): Person => ({
      id: `${id}/${child.id}`,
      name: line(child.name, 80) || line(child.description, 80) || child.agentType || 'Helper',
      team,
      status: 'working',
      tool: child.operation?.toolName ?? null,
      tier: tierOf(child.model),
      chat: id,
      since: child.firstObservedAt ?? now,
      said: '',
      commands: 0
    }))
  return [chat, ...helpers]
}

const trimmed = (path: string) => (path.length > 1 ? path.replace(/[\\/]+$/, '') : path)

/** The host's workspace for one in the list: by id, else the only one at its folder on its computer. */
export function placeOf(worktree: PsWorktree, places: readonly Place[]): Place | null {
  const id = worktree.worktreeId ?? ''
  const same = places.find((place) => place.id === id)
  // Several folder workspaces can share one folder, so their folder does not say which one it is.
  if (same || id.startsWith('folder:')) return same ?? null
  const at = trimmed(worktree.path ?? '')
  const found = places.filter((place) => !place.id.startsWith('folder:') && trimmed(place.path) === at && (!worktree.hostId || !place.hostId || place.hostId === worktree.hostId))
  return found.length === 1 ? found[0]! : null
}

function nameOf(worktree: PsWorktree): string {
  const repo = worktree.repo?.trim() || trimmed(worktree.path ?? '').split(/[\\/]/).at(-1) || 'Workspace'
  const own = worktree.displayName?.trim() || (worktree.branch ?? '').replace(/^refs\/heads\//, '')
  return worktree.isMainWorktree || !own ? repo : own
}

/** `shownId` is the host's id of the workspace on screen; it has a room even when nobody works there. */
export function officeOf(ps: PsResult, places: readonly Place[], shownId: string | null, now: number): Office {
  const teams: Team[] = []
  const people: Person[] = []
  let shown: string | null = null
  for (const worktree of ps.worktrees ?? []) {
    const id = worktree.worktreeId
    if (!id || worktree.isArchived) continue
    const here = (worktree.agents ?? []).flatMap((agent) => peopleOf(agent, id, now))
    const isShown = shownId !== null && placeOf(worktree, places)?.id === shownId
    if (isShown) shown = id
    if (here.length === 0 && !isShown) continue
    people.push(...here)
    teams.push({ id, name: nameOf(worktree) })
  }
  // The list comes sorted by activity; rooms must not swap places every time somebody works.
  teams.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  return { teams, people, shown }
}

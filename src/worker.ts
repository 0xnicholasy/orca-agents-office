// The worker: answers the panel with the people in the office and opens their chats. It has no timer, so
// nothing runs while the panel is hidden.
import type { OrcaWorkerApi } from 'orca/worker'
import { createListAgents, runCli, type ListAgents } from './agents'
import { defaultRevealChat, isNativeChat, loadClient, type RevealChat } from './chat-tab'
import { chatId, officeOf, placeOf, type Place } from './people'
import './protocol'

export type Deps = { list?: ListAgents; reveal?: RevealChat; clock?: () => number }

/** Two panels asking at once share an answer this fresh. */
const FRESH_MS = 500
/** Workspaces come and go rarely; their list is read again when an unknown one is on screen, or this often. */
const PLACES_MS = 60_000

const text = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function createActivate({ list, reveal = defaultRevealChat(), clock = Date.now }: Deps = {}) {
  return function activate(orca: OrcaWorkerApi): void {
    const listAgents = list ?? createListAgents({ load: loadClient, run: runCli, clock, log: (line) => orca.log(line) })
    let agents: { at: number; answer: ReturnType<ListAgents> } | null = null
    let places: { at: number; list: Place[] } | null = null
    let latest = 0

    function ps(): ReturnType<ListAgents> {
      if (!agents || clock() - agents.at >= FRESH_MS) agents = { at: clock(), answer: listAgents() }
      return agents.answer
    }

    async function readPlaces(): Promise<Place[]> {
      const { workspaces } = await orca.host.call('workspace.list')
      places = { at: clock(), list: workspaces }
      return workspaces
    }

    orca.panels.handle('office.get', async () => {
      const [answer, context] = await Promise.all([ps(), orca.host.call('workspace.readContext')])
      const shown = context?.workspaceId ?? null
      const known = places && clock() - places.at < PLACES_MS && (shown === null || places.list.some(({ id }) => id === shown))
      return officeOf(answer, known ? places!.list : await readPlaces(), shown, clock())
    })

    orca.panels.handle('office.open', async ({ id }) => {
      const turn = ++latest
      // A helper has no chat of its own.
      const key = id.split('/')[0]
      for (const worktree of (await ps()).worktrees ?? []) {
        const agent = worktree.agents?.find((one) => chatId(one) === key)
        if (!agent || !key) continue
        const place = placeOf(worktree, await readPlaces())
        if (!place) return { opened: false, reason: 'Orca no longer lists this workspace.' }
        if (!isNativeChat(agent.paneKey)) {
          try {
            const { agents: terminals } = await orca.host.call('agents.list', { workspaceId: place.id })
            const terminalId = terminals.find((one) => one.terminalId && one.stateStartedAt === agent.stateStartedAt)?.terminalId
            if (terminalId && (await orca.host.call('terminal.focus', { terminalId })).focused) return { opened: true }
          } catch (error) {
            orca.log(`could not focus the terminal: ${text(error)}`)
          }
        }
        await orca.host.call('workspace.open', { workspaceId: place.id })
        if (isNativeChat(agent.paneKey)) {
          try {
            const { settled } = await reveal({ sessionId: key, worktreeId: worktree.worktreeId ?? '' }, () => turn === latest)
            settled.catch((error) => orca.log(`the chat's tab did not stay selected: ${text(error)}`))
          } catch (error) {
            // The workspace is on screen, possibly with another of its chats.
            orca.log(`could not select the chat's tab: ${text(error)}`)
          }
        }
        return { opened: true }
      }
      return { opened: false, reason: 'This chat is closed.' }
    })
  }
}

export default createActivate()

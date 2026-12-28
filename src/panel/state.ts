// What the panel holds, and how it asks the worker who is in the office.
import type { Office } from '../people'
import '../protocol'
import { createStore, message } from '../ui/store'
import { createEngine } from './engine'

export type State = {
  office: Office | null
  problem: string | null
  selected: string | null
  /** Why a chat did not open. */
  refused: string | null
  caption: string | null
  /** Part of the office, drawn larger. */
  close: boolean
  /** You walk about by yourself. */
  wandering: boolean
}

export const store = createStore<State>({ office: null, problem: null, selected: null, refused: null, caption: null, close: false, wandering: false })
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const engine = createEngine({ still })

const POLL_MS = 2_000
let timer: ReturnType<typeof setTimeout> | null = null
let asking = false
let drawn = ''

export async function refresh(): Promise<void> {
  if (asking) return
  asking = true
  if (timer) clearTimeout(timer)
  try {
    const office = await orca.plugin.request('office.get', {})
    const text = JSON.stringify(office)
    if (text !== drawn) {
      drawn = text
      engine.update(office, Date.now())
      store.set({ office, selected: engine.selected() })
    }
    if (store.get().problem) store.set({ problem: null })
  } catch (reason) {
    store.set({ problem: message(reason) })
  } finally {
    asking = false
    if (document.visibilityState !== 'hidden') timer = setTimeout(() => void refresh(), POLL_MS)
  }
}

export function select(id: string | null): void {
  engine.select(id)
  store.set({ selected: id, refused: null })
}

export function wander(): void {
  const wandering = !store.get().wandering
  engine.wander(wandering)
  store.set({ wandering })
}

export async function open(id: string): Promise<void> {
  store.set({ refused: null })
  try {
    const { opened, reason } = await orca.plugin.request('office.open', { id })
    if (!opened) store.set({ refused: reason ?? 'Orca did not open the chat.' })
  } catch (reason) {
    store.set({ refused: message(reason) })
  }
}

export function showCaption(): void {
  const caption = engine.caption()
  if (caption !== store.get().caption) store.set({ caption })
}

export function start(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (timer) clearTimeout(timer)
    } else void refresh()
  })
  void refresh()
}

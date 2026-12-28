// The panel <-> worker contract, declared once: the panel and src/worker.ts both read it.
import type { Office } from './people'

export {}

declare module 'orca' {
  interface PluginRequests {
    'office.get': { input: Record<string, never>; output: Office }
    /** Shows a chat in Orca. `reason` says why not. */
    'office.open': { input: { id: string }; output: { opened: boolean; reason?: string } }
  }
}

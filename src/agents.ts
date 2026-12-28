// Asks Orca for its workspaces and their agents. The plugin host API lists terminal agents only, so this
// uses the client that ships with Orca's CLI (a few milliseconds a call), like chat-tab.ts does. That is not
// a documented interface: when it stops working, this runs the documented `orca worktree ps` instead, which
// starts a process every time, so at most one run per CLI_GAP_MS.
import { execFile } from 'node:child_process'
import type { RuntimeClient } from './chat-tab'
import type { PsResult } from './people'

export type ListAgents = () => Promise<PsResult>
export const CLI_GAP_MS = 15_000
/** Well above any real workspace count. */
const LIMIT = 2000

export type Run = (args: string[]) => Promise<string>

export function createListAgents({ load, run, clock, log }: { load: () => RuntimeClient; run: Run; clock: () => number; log: (text: string) => void }): ListAgents {
  let client: RuntimeClient | null = null
  let last: { at: number; answer: Promise<PsResult> } | null = null
  let said = false
  return async () => {
    try {
      client ??= load()
      const { result } = await client.call('worktree.ps', { limit: LIMIT })
      if (!Array.isArray((result as PsResult | undefined)?.worktrees)) throw new Error('the answer had no workspaces')
      said = false
      return result as PsResult
    } catch (error) {
      client = null
      if (!said) log(`Orca's client did not list the agents, using the CLI: ${error instanceof Error ? error.message : String(error)}`)
      said = true
    }
    if (!last || clock() - last.at >= CLI_GAP_MS) {
      last = {
        at: clock(),
        answer: run(['worktree', 'ps', '--limit', String(LIMIT), '--json']).then((text) => {
          const { ok, result, error } = JSON.parse(text) as { ok?: boolean; result?: PsResult; error?: { message?: string } }
          if (ok === false || !result) throw new Error(error?.message ?? 'Orca did not list its agents.')
          return result
        })
      }
    }
    return last.answer
  }
}

/** The CLI next to the running app: on Windows a bare `orca` could find the app itself, so it is never used there. */
export function cliPaths(platform: string, execPath: string): string[] {
  if (platform === 'win32') return [`${execPath.replace(/[^\\/]*$/, '')}resources\\bin\\orca.exe`]
  return ['/Applications/Orca.app/Contents/Resources/bin/orca', 'orca']
}

export const runCli: Run = async (args) => {
  for (const file of cliPaths(process.platform, process.execPath)) {
    try {
      return await new Promise<string>((resolve, reject) =>
        execFile(file, args, { timeout: 20_000, maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (error, stdout) => (error ? reject(error) : resolve(stdout)))
      )
    } catch (error) {
      if ((error as { code?: unknown }).code !== 'ENOENT') throw error
    }
  }
  throw new Error("Could not find Orca's command-line tool (orca). Install it from Orca's settings.")
}

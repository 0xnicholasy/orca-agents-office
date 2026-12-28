// `npm test`: the three checks do not depend on each other, so they run at the same time.
import { spawn } from 'node:child_process'

const CHECKS = [
  ['node', 'scripts/build.mjs', '--check'],
  ['node', '--test', 'tests/panel.ts'],
  ['orca', 'plugin', 'test', '.']
]

const run = ([command, ...args]) =>
  new Promise((resolve) => {
    let output = ''
    const child = spawn(command, args, { shell: process.platform === 'win32' })
    child.stdout.on('data', (part) => (output += part))
    child.stderr.on('data', (part) => (output += part))
    child.on('error', (error) => resolve({ code: 1, output: `${command}: ${error.message}` }))
    child.on('close', (code) => resolve({ code, output }))
  })

const results = await Promise.all(CHECKS.map(run))
for (const { output } of results) process.stdout.write(output)
if (results.some(({ code }) => code !== 0)) process.exit(1)

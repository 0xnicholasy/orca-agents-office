// The panel in a plain browser page on invented agents: `npm run preview`, then open the page it names.
// `?scenario=` picks one below, `?theme=` light, dark or dusk.
import { NOW, PLACES, WORKTREES } from './fixtures'
import { officeOf, type Office } from './people'
import { createFrameMock } from './ui/frame-mock'
import { applyTheme } from './ui/preview-themes'

const shift = Date.now() - NOW
const later = (office: Office): Office => ({ ...office, people: office.people.map((person) => ({ ...person, since: person.since + shift })) })
const busy = later(officeOf({ worktrees: WORKTREES }, PLACES, 'identity:0', NOW))
const first = busy.people[0]!

const SCENARIOS: Record<string, Office | null> = {
  busy,
  asleep: { ...busy, people: busy.people.map((person) => (person.status === 'done' ? { ...person, since: Date.now() - 3_600_000 } : person)) },
  crowd: { ...busy, people: Array.from({ length: 6 }, (_, i) => ({ ...first, id: `chat-${i}`, name: `Chat number ${i + 1}` })) },
  many: {
    ...busy,
    teams: Array.from({ length: 7 }, (_, i) => ({ id: `ws-${i}`, name: ['storefront', 'api-server', 'docs', 'mobile-app', 'billing', 'design-system', 'infrastructure'][i]! })),
    people: Array.from({ length: 8 }, (_, i) => ({ ...busy.people[i % busy.people.length]!, id: `chat-${i}`, chat: null, name: `Chat number ${i + 1}`, team: `ws-${i % 7}`, tool: ['Edit', 'Bash', 'Read', 'WebSearch', 'Edit', 'Agent', 'Edit', 'Bash'][i]! }))
  },
  two: { ...busy, teams: busy.teams.filter(({ id }) => id !== first.team), people: busy.people.filter(({ team }) => team !== first.team) },
  quiet: { ...busy, teams: busy.teams.filter(({ id }) => id === busy.shown), people: [] },
  nowhere: { teams: [], people: [], shown: null },
  loading: null
}

const params = new URLSearchParams(location.search)
let office = SCENARIOS[params.get('scenario') ?? 'busy'] ?? null
applyTheme(params.get('theme') ?? 'dark')
const mock = createFrameMock({
  requests: {
    'office.get': () => office ?? new Promise(() => {}),
    'office.open': () => ({ opened: true })
  }
})
Object.assign(window, { orca: mock.orca, mock, setOffice: (next: Office) => void (office = next) })

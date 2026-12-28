// The Agents Office panel: the office on top, and everybody in it as a list below.
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { LuCat, LuCircleAlert, LuCircleCheck, LuCircleHelp, LuFootprints, LuZoomIn, LuZoomOut } from 'react-icons/lu'
import type { Facing } from '../office/types'
import type { Office, Person, Status } from '../people'
import { Button, Callout, Empty, IconButton, LoadingRows, Row, Spinner, StateText, type Tone } from '../ui/controls'
import { useFocusKept, useListNav } from '../ui/list-nav'
import { useStore } from '../ui/store'
import { useNow } from '../ui/time'
import { TooltipLayer } from '../ui/tooltip'
import { summaryOf } from './engine'
import { createStage, type Stage } from './stage'
import { engine, open, refresh, select, showCaption, start, still, store, wander } from './state'
import '../ui/ui.css'
import './office.css'

const KEYS: Record<string, Facing> = { KeyW: 'up', ArrowUp: 'up', KeyA: 'left', ArrowLeft: 'left', KeyS: 'down', ArrowDown: 'down', KeyD: 'right', ArrowRight: 'right' }

function OfficeView({ office }: { office: Office }) {
  const { caption, close, selected, wandering } = useStore(store)
  const view = useRef<HTMLDivElement>(null)
  const stage = useRef<Stage | null>(null)
  const down = useRef<Facing[]>([])

  useEffect(() => {
    const made = (stage.current = createStage(view.current!, engine, { picked: select, opened: (id) => void open(id), ticked: showCaption }))
    return () => made.dispose()
  }, [])
  useEffect(() => stage.current?.sync(), [office, selected])

  useEffect(() => stage.current?.closer(close), [close])

  const hold = (keys: Facing[]) => {
    down.current = keys
    engine.hold(keys.at(-1) ?? null)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const direction = KEYS[event.code]
    if (direction) {
      if (!event.repeat) hold([...down.current.filter((key) => key !== direction), direction])
    } else if (event.key === ']' || event.key === '[') engine.jump(event.key === ']' ? 1 : -1)
    else if (event.code === 'KeyZ') store.set({ close: !close })
    else if (event.code === 'KeyR' && !still()) {
      if (!event.repeat) wander()
    } else if (event.code === 'KeyE' || event.key === 'Enter') {
      if (event.repeat) return
      const person = engine.use(Date.now())
      if (person && person === selected) void open(person)
      else if (person) select(person)
      showCaption()
    } else if (event.key === 'Escape' && selected) select(null)
    else return
    event.preventDefault()
  }
  return (
    <div className="office">
      {/* The list below says the same in words. */}
      <div
        ref={view}
        className="office-view"
        tabIndex={0}
        role="application"
        aria-label={`Office. ${summaryOf(office.people)}. Walk with the arrow keys, press E to use what is next to you.`}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => {
          const direction = KEYS[event.code]
          if (direction) hold(down.current.filter((key) => key !== direction))
        }}
        onBlur={() => hold([])}
      />
      <div className="office-foot">
        <p className="office-caption">
          {caption ? <span className="is-news">{caption}</span> : <span className="is-keys">Click to walk, E to use things, Z to zoom</span>}
        </p>
        {/* With reduced motion nobody walks. */}
        {still() ? null : <IconButton icon={LuFootprints} label={wandering ? 'Stop wandering' : 'Wander around'} active={wandering} onClick={wander} />}
        <IconButton icon={close ? LuZoomOut : LuZoomIn} label={close ? 'See the whole office' : 'Look closer'} onClick={() => store.set({ close: !close })} />
      </div>
    </div>
  )
}

const STATUS: Record<Exclude<Status, 'working'>, { label: string; tone: Tone; icon: typeof LuCircleCheck }> = {
  'needs-you': { label: 'Needs you', tone: 'question', icon: LuCircleHelp },
  failed: { label: 'Stopped', tone: 'bad', icon: LuCircleAlert },
  done: { label: 'Finished', tone: 'ok', icon: LuCircleCheck }
}
const ORDER: Status[] = ['needs-you', 'failed', 'working', 'done']

function PersonRow({ person, team, now }: { person: Person; team: string; now: number }) {
  const { selected, refused } = useStore(store)
  const current = selected === person.id
  const state = person.status === 'working' ? null : STATUS[person.status]
  const Icon = state?.icon
  const toolName = person.tool?.replace(/^mcp__(.+?)__/, '$1: ')
  return (
    <>
      <Row
        id={person.id}
        icon={Icon ? <Icon role="img" aria-label={state.label} className={`tone-${state.tone}`} /> : <Spinner label="Working" />}
        title={person.name}
        strong={person.status === 'needs-you'}
        at={person.since}
        now={now}
        current={current}
        onOpen={() => select(current ? null : person.id)}
      >
        <span className="row-line">
          <StateText tone={state?.tone ?? 'working'}>{state?.label ?? (toolName ? `Running ${toolName}` : 'Working')}</StateText>
          {team ? <span className="truncate">{team}</span> : null}
        </span>
      </Row>
      {current ? (
        <li className="person-more">
          {person.said ? <p className="person-said">{person.said}</p> : null}
          {refused ? <Callout tone="bad">{refused}</Callout> : null}
          <Button variant="primary" onClick={() => void open(person.id)}>{person.chat ? 'Open its chat' : 'Open chat'}</Button>
        </li>
      ) : null}
    </>
  )
}

function People({ office }: { office: Office }) {
  const now = useNow()
  const list = useRef<HTMLDivElement>(null)
  const { selected } = useStore(store)
  useListNav(list)
  useFocusKept(list)
  // Somebody picked in the office may be further down the list.
  useEffect(() => {
    if (selected) list.current?.querySelector(`[data-row="${CSS.escape(selected)}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [selected])
  const teams = new Map(office.teams.map(({ id, name }) => [id, name]))
  const chats = office.people.filter(({ chat }) => !chat).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || b.since - a.since)
  if (chats.length === 0) {
    return (
      <Empty icon={LuCat} title="Nobody is working">
        The cat is in charge. Start a chat and somebody walks in.
      </Empty>
    )
  }
  return (
    <div ref={list} className="scroll">
      <h2 className="people-title">{summaryOf(office.people)}</h2>
      <ul className="rows">
        {chats.map((chat) => (
          <li key={chat.id} className="person">
            <ul>
              <PersonRow person={chat} team={teams.get(chat.team) ?? ''} now={now} />
              {office.people
                .filter((person) => person.chat === chat.id)
                .map((helper) => (
                  <PersonRow key={helper.id} person={helper} team="" now={now} />
                ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Panel() {
  const { office, problem } = useStore(store)
  if (!office) return problem ? <Callout tone="bad" action={<Button onClick={() => void refresh()}>Try again</Button>}>{problem}</Callout> : <LoadingRows label="Loading the office" />
  return (
    <div className="panel">
      <OfficeView office={office} />
      {problem ? <Callout tone="bad">{problem}</Callout> : null}
      <People office={office} />
    </div>
  )
}

start()
createRoot(document.getElementById('app')!).render(
  <>
    <Panel />
    <TooltipLayer />
  </>
)

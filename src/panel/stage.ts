// Draws the office into one element and moves everybody smoothly between ticks. Nothing is redrawn while
// nothing moves, and nothing runs while the panel is hidden.
import { SPRITES, TILE, type SpriteName } from '../office/art'
import { viewFor } from '../office/camera'
import type { SceneFigure, SceneProp, SceneSet } from '../office/scene'
import type { Facing } from '../office/types'
import { headOf, TICK_MS, type Engine } from './engine'

const NIGHT_FROM = 20
const NIGHT_TO = 6
/** One pixel of a person's art on screen. */
const ART = 2
/** The part of a person's sprite that is legs. */
const LEGS = 30
const HAND_X: Record<Facing, number> = { left: -13, right: 13, down: 13, up: 13 }
const HAND_Y = 12
/** Somebody on the sofa sits a little higher, with its seat drawn over their legs. */
const SEAT_DROP = 6
/** The camera covers this share of what is left every 1/60 second. */
const EASE = 0.25
/** The office leaves at least this share of the panel to the list. */
const OFFICE_SHARE = 0.62
const MIN_HEIGHT = 200
/** A letter of a name plate, and its edges. */
const PLATE = { letter: 5.42, edges: 8 }
/** A press that moves less than this is a click. */
const DRAG_PX = 5

const depthOf = (y: number) => (100 + Math.round(y)) * 16
const LAYER = { floor: 3, wall: 4 }

type Box = { left: number; top: number; w: number; h: number }
type Drawn = {
  fig: SceneFigure
  body: HTMLImageElement
  legs: [HTMLImageElement, HTMLImageElement]
  extra: HTMLImageElement
  tag: HTMLElement
  tagText: string
  from: { x: number; y: number }
  at: { x: number; y: number }
  since: number
  strides: number
}

function boxOf(name: SpriteName, x: number, y: number): Box {
  const { w, h, scale, anchor } = SPRITES[name] as { w: number; h: number; scale: number; anchor: 'foot' | 'top' }
  return { left: x - (w * scale) / 2, top: anchor === 'top' ? y : y - h * scale, w: w * scale, h: h * scale }
}

function element(className: string, box?: Partial<Box>): HTMLElement {
  const made = document.createElement('div')
  made.className = className
  if (box) place(made, box)
  return made
}

function image(name?: SpriteName): HTMLImageElement {
  const made = document.createElement('img')
  made.className = 'sprite'
  made.alt = ''
  made.draggable = false
  if (name) made.src = `sprites/${name}.png`
  return made
}

function place(target: HTMLElement, { left, top, w, h }: Partial<Box>): void {
  if (left !== undefined) target.style.left = `${left}px`
  if (top !== undefined) target.style.top = `${top}px`
  if (w !== undefined) target.style.width = `${w}px`
  if (h !== undefined) target.style.height = `${h}px`
}

export type Stage = { sync(): void; closer(on: boolean): void; dispose(): void }

/** `picked` gets a clicked person; `opened` one clicked twice. */
export function createStage(view: HTMLElement, engine: Engine, { picked, opened, ticked }: { picked: (id: string | null) => void; opened: (id: string) => void; ticked: () => void }): Stage {
  const world = view.appendChild(element('office-world'))
  const night = view.appendChild(element('office-night'))
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const drawn = new Map<string, Drawn>()
  let set: SceneSet | null = null
  let version = -1
  let camera: { x: number; y: number } | null = null
  let frame = 0
  let lastFrame = 0
  let timer: ReturnType<typeof setInterval> | null = null
  let gone = false
  let zoom = 1
  let close = false
  const panel = view.closest<HTMLElement>('.panel') ?? view
  const room = () => Math.max(MIN_HEIGHT, Math.round(panel.clientHeight * OFFICE_SHARE))
  let hovered: string | null = null

  const tileW = () => TILE.w * zoom
  const tileH = () => TILE.h * zoom

  function build(next: SceneSet): void {
    set = next
    world.replaceChildren()
    drawn.clear()
    camera = null
    place(world, { w: next.w, h: next.h })
    for (const { x, y, w, h, color } of next.floors) {
      const floor = element('office-floor', { left: x, top: y, w, h })
      floor.style.backgroundColor = color
      world.append(floor)
    }
    for (const { x, y, w, h, front } of next.walls) world.append(element(front ? 'office-wall is-front' : 'office-wall', { left: x, top: y, w, h }))
    for (const { x, y, w, h } of next.doors) world.append(element('office-door', { left: x, top: y, w, h }))
    for (const { x, y, w, text } of next.signs) {
      const sign = element('office-sign', { left: x, top: y })
      sign.style.setProperty('--w', `${w}px`)
      sign.textContent = text
      world.append(sign)
    }
    for (const { sprite, x, y, layer } of next.props) {
      const prop = image(sprite)
      place(prop, boxOf(sprite, x, y))
      prop.style.zIndex = String(layer === 'floor' || layer === 'wall' ? LAYER[layer] : depthOf(y))
      world.append(prop)
    }
  }

  function drawTag(it: Drawn): void {
    const { plate, plateColor, bubble, emote, cheer, key, quiet } = it.fig
    it.tag.classList.toggle('is-quiet', quiet && hovered !== key)
    const text = JSON.stringify([plate, plateColor, bubble, emote, cheer])
    if (it.tagText === text) return
    it.tagText = text
    it.tag.replaceChildren()
    if (cheer) it.tag.append(element('office-cheer'))
    for (const [className, words] of [['office-bubble', bubble], ['office-emote', emote], ['office-plate', plate]] as const) {
      if (!words) continue
      const part = element(className)
      part.textContent = words
      if (words === 'zzz') part.classList.add('is-asleep')
      if (className === 'office-plate') part.style.backgroundColor = plateColor
      it.tag.append(part)
    }
  }

  function reconcile(now: number): void {
    const figures = engine.figures(Date.now())
    const keys = new Set(figures.map(({ key }) => key))
    for (const [key, it] of drawn) {
      if (keys.has(key)) continue
      for (const part of [it.body, ...it.legs, it.extra, it.tag]) part.remove()
      drawn.delete(key)
    }
    for (const fig of figures) {
      let it = drawn.get(fig.key)
      if (!it) {
        const at = { x: fig.x, y: fig.y }
        it = { fig, body: image(), legs: [image(), image()], extra: image(), tag: element('office-tag'), tagText: '', from: at, at, since: 0, strides: 0 }
        if (fig.kind === 'agent') it.body.dataset.person = fig.key
        world.append(it.body, ...it.legs, it.extra, it.tag)
        drawn.set(fig.key, it)
      } else if (fig.x !== it.fig.x || fig.y !== it.fig.y) {
        it.from = it.at
        it.since = now
        it.strides += 1
      }
      const src = `sprites/${fig.sprite}.png`
      for (const part of [it.body, ...it.legs]) {
        if (part.getAttribute('src') !== src) part.src = src
        part.classList.toggle('is-faded', fig.faded)
      }
      it.body.classList.toggle('is-selected', fig.selected)
      it.body.classList.toggle('is-person', fig.kind === 'agent')
      it.fig = fig
      drawTag(it)
    }
  }

  /** Something in the hand, or the sofa's seat over the legs of somebody sitting on it. */
  function drawExtra(it: Drawn, y: number, depth: number): void {
    const { fig, extra } = it
    const sofa = fig.kind === 'player' && fig.seated ? set?.props.filter(({ sprite }) => sprite === 'sofa').sort((a: SceneProp, b: SceneProp) => Math.abs(a.x - fig.x) - Math.abs(b.x - fig.x))[0] : undefined
    const sprite: SpriteName | null = fig.mug ? 'mug' : sofa ? 'sofa' : null
    extra.style.display = sprite ? '' : 'none'
    if (!sprite) return
    const src = `sprites/${sprite}.png`
    if (extra.getAttribute('src') !== src) extra.src = src
    place(extra, sofa ? boxOf('sofa', sofa.x, sofa.y) : boxOf('mug', it.at.x + HAND_X[fig.facing], y - HAND_Y))
    extra.style.clipPath = sofa ? 'inset(50% 0 0 0)' : ''
    extra.style.zIndex = String(depth + 1)
  }

  function drawFigures(now: number): boolean {
    let moving = false
    let order = 0
    for (const it of drawn.values()) {
      const { fig, body, legs, tag } = it
      const part = reduced.matches ? 1 : Math.min(1, (now - it.since) / TICK_MS)
      if (part < 1) moving = true
      it.at = { x: it.from.x + (fig.x - it.from.x) * part, y: it.from.y + (fig.y - it.from.y) * part }
      if (part === 1) it.from = it.at
      // A step is a stride, then the feet passing with the body one pixel up. Faded or outlined people only bob:
      // their legs are separate pictures, which would show the seam.
      const passing = part >= 0.5
      const strides = part < 1 && fig.kind !== 'cat' && !fig.seated && !fig.faded && !fig.selected && !fig.mug
      const bob = part < 1 && (strides ? passing : it.strides % 2 === 1) ? ART : 0
      const y = it.at.y - bob - (fig.kind === 'player' && fig.seated ? SEAT_DROP : 0)
      const box = boxOf(fig.sprite, it.at.x, y)
      const depth = depthOf(fig.depth) + (fig.seated ? 1 : 0) + Math.min(order++, 12)
      place(body, box)
      body.style.zIndex = String(depth)
      body.style.transform = fig.mirror ? 'scaleX(-1)' : ''
      body.style.clipPath = strides ? `inset(0 0 ${LEGS}% 0)` : ''
      legs.forEach((leg, side) => {
        leg.style.display = strides ? '' : 'none'
        if (!strides) return
        place(leg, box)
        leg.style.zIndex = String(depth)
        leg.style.clipPath = `inset(${100 - LEGS}% ${side === 0 ? '50% 0 0' : '0 0 50%'})`
        const odd = it.strides % 2 === 1
        const sideways = fig.facing === 'left' || fig.facing === 'right'
        const [dx, dy] = passing ? [0, 0] : sideways ? [((side === 0) === odd ? 2 : -2) * ART, 0] : [0, (side === 0) === odd ? -2 * ART : 0]
        leg.style.transform = `translate(${dx}px, ${dy}px)`
      })
      drawExtra(it, y, depth)
      // A name near an outer wall moves in, so all of it can be read.
      const half = Math.min((fig.plate.length * PLATE.letter + PLATE.edges) / 2 / zoom, set!.w / 2)
      place(tag, { left: Math.min(Math.max(it.at.x, half), set!.w - half), top: box.top - 2 })
    }
    return moving
  }

  function drawCamera(now: number): boolean {
    const map = engine.map()
    if (!map) return false
    const fit = engine.zoom()
    zoom = !close ? fit : fit < 1 ? 1 : 1.5
    // The view is as tall as the whole office, also while only a part of it is shown larger.
    const height = `${Math.min(room(), Math.round(map.rows * TILE.h * fit) + headOf(fit))}px`
    if (view.style.height !== height) view.style.height = height
    world.style.setProperty('--words', String(1 / zoom))
    const head = headOf(zoom)
    const target = viewFor(map, view.clientWidth / tileW(), (view.clientHeight - head) / tileH(), engine.focus())
    const to = { x: target.x * tileW(), y: target.y * tileH() }
    const left = camera ? Math.hypot(to.x - camera.x, to.y - camera.y) : 0
    if (!camera || left < 0.5 || reduced.matches || dragging) camera = to
    else {
      const share = 1 - Math.pow(1 - EASE, Math.min(100, now - lastFrame) / (1000 / 60))
      camera = { x: camera.x + (to.x - camera.x) * share, y: camera.y + (to.y - camera.y) * share }
    }
    // A view taller or wider than the office shows it in the middle.
    const spareX = Math.max(0, (view.clientWidth - map.columns * tileW()) / 2)
    const spareY = head + Math.max(0, (view.clientHeight - head - map.rows * tileH()) / 2)
    world.style.transform = `translate(${Math.round(spareX - camera.x)}px, ${Math.round(spareY - camera.y)}px) scale(${zoom})`
    return camera !== to
  }

  function draw(now: number): void {
    frame = 0
    if (gone || !engine.set()) return
    if (engine.set() !== set) build(engine.set()!)
    if (engine.version() !== version) {
      version = engine.version()
      reconcile(now)
    }
    const easing = drawCamera(now)
    const moving = drawFigures(now)
    lastFrame = now
    if (moving || easing) request()
  }

  function request(): void {
    if (frame || gone) return
    // The first frame after a rest starts the clock, or the camera would jump.
    if (performance.now() - lastFrame > 100) lastFrame = performance.now() - 16
    frame = requestAnimationFrame(draw)
  }

  function tick(): void {
    engine.tick(Date.now())
    if (engine.version() === version) return
    request()
    ticked()
  }

  function run(): void {
    const shown = document.visibilityState !== 'hidden'
    if (!shown) engine.hold(null)
    if (shown && timer === null && !gone) timer = setInterval(tick, TICK_MS)
    if (!shown && timer !== null) {
      clearInterval(timer)
      timer = null
    }
    const hour = new Date().getHours()
    night.hidden = hour < NIGHT_FROM && hour >= NIGHT_TO
  }

  // ---- the mouse: click a person or the floor, drag to look around

  let press: { x: number; y: number; focus: { x: number; y: number } } | null = null
  let dragging = false
  const personAt = (event: Event) => (event.target as HTMLElement).dataset?.person ?? null

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return
    const map = engine.map()
    if (!map) return
    const shown = viewFor(map, view.clientWidth / tileW(), view.clientHeight / tileH(), engine.focus())
    press = { x: event.clientX, y: event.clientY, focus: { x: shown.x + shown.w / 2, y: shown.y + shown.h / 2 } }
  }
  const move = (event: PointerEvent) => {
    if (!press) return
    const [dx, dy] = [event.clientX - press.x, event.clientY - press.y]
    if (!dragging && Math.hypot(dx, dy) < DRAG_PX) return
    if (!dragging) view.setPointerCapture?.(event.pointerId)
    dragging = true
    engine.drag({ x: press.focus.x - dx / tileW(), y: press.focus.y - dy / tileH() })
    request()
  }
  const up = () => {
    press = null
    // The click that follows a drag still has to see it.
    setTimeout(() => (dragging = false))
  }
  const click = (event: MouseEvent) => {
    if (dragging) return
    const id = personAt(event)
    if (id) return picked(id)
    const box = world.getBoundingClientRect()
    engine.walk({ x: (event.clientX - box.left) / tileW(), y: (event.clientY - box.top) / tileH() })
    picked(null)
  }
  const double = (event: MouseEvent) => {
    const id = personAt(event)
    if (id) opened(id)
  }
  const over = (event: Event) => {
    const id = personAt(event)
    if (id === hovered) return
    const before = hovered
    hovered = id
    for (const key of [before, id]) if (key && drawn.has(key)) drawTag(drawn.get(key)!)
  }
  view.addEventListener('mouseover', over)
  view.addEventListener('mouseleave', over)
  view.addEventListener('pointerdown', down)
  view.addEventListener('pointermove', move)
  view.addEventListener('pointerup', up)
  view.addEventListener('pointercancel', up)
  view.addEventListener('click', click)
  view.addEventListener('dblclick', double)
  document.addEventListener('visibilitychange', run)
  const sizes = new ResizeObserver(() => {
    engine.resize(view.clientWidth, room(), Date.now())
    request()
  })
  sizes.observe(view)
  sizes.observe(panel)
  const hourly = setInterval(run, 5 * 60_000)
  run()

  return {
    sync: request,
    closer(on) {
      close = on
      camera = null
      request()
    },
    dispose() {
      gone = true
      if (timer !== null) clearInterval(timer)
      clearInterval(hourly)
      cancelAnimationFrame(frame)
      sizes.disconnect()
      document.removeEventListener('visibilitychange', run)
      view.replaceChildren()
    }
  }
}

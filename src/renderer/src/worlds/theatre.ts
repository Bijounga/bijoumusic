import { audioEngine } from '../audio/AudioEngine'
import { clamp, rgbPalette, smooth, toRgb, type Rgb, type RgbPalette } from '../nowplaying/color'
import { LAND } from '../nowplaying/horizon'
import type { StageSong } from '../nowplaying/song'
import { openEar } from './ear'
import { createPainter, type Rect, type View } from './painter'
import type { Scene } from './scenes'

// Runs the Worlds theme's pictures: the wall of places, the one that fills the window, and the
// journeys between them. The app says what should be on screen (`set`); this works out how to get
// there, and only draws while something moves.

/** The parts of the page the pictures belong to. They sign up here when they appear. */
export const onStage = {
  tiles: new Map<string, HTMLElement>(),
  thumbs: new Map<string, HTMLCanvasElement>(),
  glass: new Set<HTMLCanvasElement>(),
  /** Something on stage appeared, moved or changed size. */
  changed: (): void => {}
}

export interface Room {
  home: boolean
  /** The place whose list is showing. */
  here: string
  /** What fills the window. */
  scene: Scene
  places: { id: string; scene: Scene }[]
  pointed: string | null
  /** A song is loaded, so its land and its cover are in the picture. */
  song: boolean
  /** The visuals are over it: only the edges of the window show. */
  covered: boolean
}

export interface Theatre {
  set: (room: Room) => void
  /** Something moved or changed size. */
  measure: () => void
  setSong: (song: StageSong) => void
  update: (facts: Partial<Pick<StageSong, 'bpm' | 'levels'>>) => void
  setLand: (land: Uint8Array<ArrayBuffer>, tint: Uint8Array<ArrayBuffer>) => void
  dispose: () => void
}

/** The small copy of the picture that shines through the glass. */
const SMALL = [192, 108] as const
/** The small pictures of the places, the same size: both are drawn in the same corner. */
const THUMB = SMALL
/** How many dots the window's picture may have; fewer on a computer that can't keep up. */
const BUDGET = [2.1e6, 1.4e6, 0.9e6, 0.5e6]
const TILE = { water: 0.24, unit: 0.62, round: 20, grow: 0.05 }

interface Layout {
  landOnly: boolean
  w: number
  h: number
  water: number
  unit: number
  /** The open sky next to the list: what the landmark has to fit into (left, top, width, height). */
  sky: Rect | null
  /** The words on the sky. */
  hush: Rect | undefined
  /** Top of the strip with the land, and of the part under the visuals. */
  land: number
}

interface Trip {
  kind: 'in' | 'out' | 'swap' | 'fade'
  t: number
  seconds: number
  /** The small picture it starts from or ends at. Without one (it's scrolled away, or less motion is
   *  wanted) the pictures just go over into each other. */
  spot: Rect | null
  spotScene: Scene
  spotRound: number
  from: { scene: Scene; layout: Layout; song: boolean }
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const lerpRect = (a: Rect, b: Rect, t: number): Rect => a.map((v, i) => lerp(v, b[i], t)) as Rect
/** Sets off gently, covers most of the way early and settles slowly. */
const travel = (t: number): number => 1 - (1 - t * t * (3 - 2 * t)) ** 2.1

function sheet(w: number, h: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')!
}

/** How light the panes get at most, as a gray. White text has to stay readable on them, and at the
 *  same gray a green is far brighter to the eye than a purple. */
function ceilingOf(colors: RgbPalette): string {
  const grays = [colors.main, colors.second].map(([r, g, b]) => {
    const gray = 0.3 * r + 0.59 * g + 0.11 * b
    const [x, y, z] = [r, g, b].map((v) => Math.max(0, 1 + (v / gray - 1) * 1.4) ** 2.2)
    return (0.12 / (0.2126 * x + 0.7152 * y + 0.0722 * z)) ** (1 / 2.2)
  })
  const v = Math.round(Math.min(...grays) * 255)
  return `rgb(${v} ${v} ${Math.round(v * 1.08)})`
}

interface Look {
  colors: RgbPalette
  light: Rgb
  ceiling: string
}

const looks = new Map<string, Look>()
function lookOf(scene: Scene): Look {
  let look = looks.get(scene.id)
  if (!look) {
    const colors = rgbPalette(scene.colors)
    looks.set(scene.id, (look = { colors, light: toRgb(scene.light), ceiling: ceilingOf(colors) }))
  }
  return look
}

export function createTheatre(canvas: HTMLCanvasElement, glow: HTMLCanvasElement, onLost: () => void): Theatre | null {
  const made = createPainter(canvas)
  if (!made) return null
  const painter = made
  const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const calm = (): boolean => lessMotion.matches
  const ear = openEar(calm)

  let room: Room | null = null
  let layout: Layout = { landOnly: false, w: 1, h: 1, water: 1, unit: 1, sky: null, hush: undefined, land: 1 }
  let tiles = new Map<string, Rect>()
  let thumbs = new Map<string, Rect>()
  let glass: { ctx: CanvasRenderingContext2D; part: Rect }[] = []
  let trip: Trip | null = null
  /** What's visible of the wall, when it is scrolled. */
  let wallPart: Rect | undefined
  let moved = false

  let clock = 20
  let spin = 0
  let coverLight: Rgb | null = null
  let quality = 0
  /** Seconds of life left when nothing plays: after a pause, and when a place has just come up. */
  let tail = 0
  /** Pictures to draw at least, even if nothing seems to move. */
  let owed = 2
  let all = true
  let turn = 0
  let glowLeft = 60
  /** Per place: how much its tile has grown, how far its picture has come in, and its own clock. */
  const grown = new Map<string, number>()
  const shown = new Map<string, number>()
  const extra = new Map<string, number>()
  /** The small pictures, drawn once per scene, and which one each part of the row holds. */
  const small = new Map<string, HTMLCanvasElement>()
  const thumbHolds = new WeakMap<HTMLCanvasElement, string>()

  /* ---------- what a picture looks like ---------- */

  /** Stands (or floats) in the middle of the open sky, as large as fits under the words. */
  function landmark(scene: Scene, l: Layout): [number, number, number] {
    const [x, y, size] = scene.mark
    // Under the wall and the visuals only the land shows, and a landmark would be cut off.
    if (l.landOnly) return [99, y, size]
    if (!l.sky) return [x, y, size]
    const [left, right, top, tall] = scene.span
    const horizon = l.h - l.water
    // The scenes scale with the height of the sky (kit.ts).
    const k = horizon / l.unit / 1.25
    const grow = k ** 0.75
    const roof = (horizon - l.sky[1]) / l.unit
    const room = tall ? roof - 0.4 : roof
    const fits = Math.min(1.25, (l.sky[2] * 0.96) / l.unit / (right - left) / grow, (room * 0.97) / (tall ?? top) / grow)
    const at = (l.sky[0] + l.sky[2] / 2 - l.w / 2) / l.unit - ((left + right) / 2) * fits * grow
    return [at / k, tall ? (0.4 + room / 2) / k : y * 0.8, fits]
  }

  function windowView(scene: Scene, l: Layout, song: boolean): View {
    const look = lookOf(scene)
    const light = song && coverLight ? (look.light.map((v, i) => lerp(v, coverLight![i], 0.35)) as Rgb) : look.light
    return {
      scene,
      box: [0, 0, l.w, l.h],
      water: l.water,
      unit: l.unit,
      mark: landmark(scene, l),
      hush: l.hush,
      colors: look.colors,
      light,
      clock,
      song
    }
  }

  function smallView(scene: Scene, box: Rect, round: number, at = clock): View {
    const look = lookOf(scene)
    return { scene, box, round, water: box[3] * TILE.water, unit: box[3] * TILE.unit, colors: look.colors, light: look.light, clock: at, song: false }
  }

  function tileView(id: string, scene: Scene): View {
    const [x, y, w, h] = tiles.get(id)!
    const g = (grown.get(id) ?? 0) * TILE.grow
    const box: Rect = [x - (w * g) / 2, y - (h * g) / 2, w * (1 + g), h * (1 + g)]
    return { ...smallView(scene, box, TILE.round * (1 + g), clock + (extra.get(id) ?? 0)), bounds: wallPart }
  }

  /** The picture on its way between a small one and the whole window: e = 0 small, 1 window. */
  function between(spot: Rect, spotScene: Scene, round: number, to: { scene: Scene; layout: Layout; song: boolean }, e: number, over: number): void {
    const small = smallView(spotScene, spot, round)
    const big = windowView(to.scene, to.layout, to.song)
    const shape = {
      box: lerpRect(small.box, big.box, e),
      round: lerp(round, 0, e),
      water: lerp(small.water, big.water, e),
      unit: lerp(small.unit, big.unit, e),
      mark: spotScene.mark.map((v, i) => lerp(v, landmark(spotScene, to.layout)[i], e)) as [number, number, number],
      hush: e > 0.5 ? big.hush : undefined
    }
    painter.draw({ ...small, ...shape })
    if (to.song || to.scene !== spotScene) painter.draw({ ...big, ...shape, mark: big.mark, fade: over })
  }

  /** The next place inside a bubble that grows out of its small picture until it fills the window. */
  function bubble(spot: Rect, to: { scene: Scene; layout: Layout; song: boolean }, t: number): void {
    const { w, h } = to.layout
    const [x, y] = [spot[0] + spot[2] / 2, spot[1] + spot[3] / 2]
    const reach = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + 6
    const r = lerp(spot[3] * 0.4, reach, travel(t))
    painter.draw({ ...windowView(to.scene, to.layout, to.song), clip: [x - r, y - r, 2 * r, 2 * r], round: r, rim: 6 + r * 0.05 })
  }

  /* ---------- the light behind the glass ---------- */

  const soft = sheet(...SMALL)
  const lit = sheet(...SMALL)
  const broad = sheet(...SMALL)
  const glowing = glow.getContext('2d')!
  glow.width = SMALL[0]
  glow.height = SMALL[1]

  /** gently: the panes go over into the new light instead of taking it on at once. */
  function shineThrough(view: View, onGlow: boolean, gently = false): void {
    const [w, h] = SMALL
    painter.drawSmall(view, w, h)
    soft.globalCompositeOperation = 'copy'
    soft.filter = 'blur(3.5px) saturate(1.25)'
    soft.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h)
    // A ceiling on the brightness, so the panes stay readable over a bright sky. It grays what it
    // cuts off, so the color comes from the wider surroundings: a white cloud takes on the sky's.
    broad.globalCompositeOperation = 'copy'
    broad.filter = 'blur(14px) saturate(1.25)'
    broad.drawImage(soft.canvas, 0, 0)
    lit.globalCompositeOperation = 'copy'
    lit.drawImage(soft.canvas, 0, 0)
    lit.globalCompositeOperation = 'darken'
    lit.fillStyle = lookOf(view.scene).ceiling
    lit.fillRect(0, 0, w, h)
    lit.globalCompositeOperation = 'color'
    lit.drawImage(broad.canvas, 0, 0)
    for (const { ctx, part } of glass) {
      const [x, y, pw, ph] = part
      ctx.globalAlpha = gently ? 0.18 : 1
      ctx.drawImage(lit.canvas, x * w, y * h, pw * w, ph * h, 0, 0, ctx.canvas.width, ctx.canvas.height)
    }
    if (!onGlow) return
    // A little at a time, so one place's light goes over into the next one's.
    glowing.globalAlpha = glowLeft > 59 ? 1 : 0.13
    glowing.drawImage(lit.canvas, 0, 0)
  }

  /* ---------- measuring ---------- */

  function measure(): void {
    moved = false
    const [w, h] = [innerWidth, innerHeight]
    const rectOf = (el: Element): Rect => {
      const r = el.getBoundingClientRect()
      return [r.left, r.top, r.width, r.height]
    }
    const screen = document.querySelector('[data-screen]')
    const strip = screen ? rectOf(screen) : null
    const water = strip && strip[3] > 0 ? h - strip[1] - strip[3] * 0.87 : h * 0.17
    const unit = strip && strip[3] > 0 ? strip[3] : h * 0.34
    const skyEl = document.querySelector('[data-sky]')
    const card = skyEl?.firstElementChild
    const open = skyEl && !room?.home ? rectOf(skyEl) : null
    const words = card && open ? rectOf(card) : null
    const sky: Rect | null = open && (words ? [open[0], words[1] + words[3] + 14, open[2], 1] : open)
    // The darkest at the top of the window, gone a little below the words.
    const hush: Rect | undefined = words ? [words[0] + words[2] / 2, words[1], words[2] * 1.05, words[3] * 1.2] : undefined
    const wallEl = document.querySelector('[data-wall]')
    const wall = wallEl?.getBoundingClientRect()
    wallPart = wallEl && wall && wallEl.scrollHeight > wallEl.clientHeight + 2 ? rectOf(wallEl) : undefined
    layout = { landOnly: !!room && (room.home || room.covered), w, h, water, unit, sky, hush, land: strip ? (room?.home && wall ? wall.bottom + 1 : strip[1] - 30) : h }
    if (room?.home) tiles = new Map([...onStage.tiles].map(([id, el]) => [id, rectOf(el)]))
    else thumbs = new Map([...onStage.thumbs].map(([id, el]) => [id, rectOf(el)]))
    glass = [...onStage.glass].flatMap((el) => {
      const [x, y, gw, gh] = rectOf(el)
      if (gw < 2 || gh < 2) return []
      const part: Rect = [x / w, y / h, gw / w, gh / h]
      const [cw, ch] = [Math.max(2, Math.round(part[2] * SMALL[0])), Math.max(2, Math.round(part[3] * SMALL[1]))]
      if (el.width !== cw) el.width = cw
      if (el.height !== ch) el.height = ch
      return [{ ctx: el.getContext('2d')!, part }]
    })
    // On the wall the light is only drawn while something moves, and a new pane needs it too.
    if (glass.length > 0) glowLeft = Math.max(glowLeft, 4)
    fit()
    wake()
  }

  /** The wall is drawn dot for dot; the window's picture is large and soft enough for fewer. */
  function fit(): void {
    const { w, h } = layout
    const budget = room?.home || trip ? 4.2e6 : BUDGET[quality]
    painter.resize(w, h, Math.min(window.devicePixelRatio || 1, Math.sqrt(budget / (w * h))))
    all = true
  }

  /* ---------- drawing ---------- */

  const touch = (a: Rect, b: Rect): boolean => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]
  const around = ([x, y, w, h]: Rect, m: number): Rect => [x - m, y - m, w + 2 * m, h + 2 * m]

  /** Draws the wall's tiles: all of them, or only the ones that move and what those uncover. */
  function drawTiles(everything: boolean, moving: boolean, fade: number, wiped: Rect[]): void {
    const wall = room!.places.filter((p) => tiles.has(p.id))
    const large = (id: string): boolean => (grown.get(id) ?? 0) > 0 || (room!.pointed === id && !trip)
    let due = wall
    if (!everything) {
      due = wall.filter((p, i) => large(p.id) || (shown.get(p.id) ?? 0) < 1 || (moving && (i + turn) % 2 === 0))
      const parts = [...wiped]
      for (const p of due) {
        const part = around(tiles.get(p.id)!, large(p.id) ? tiles.get(p.id)![3] * TILE.grow + 2 : 1)
        painter.wipe(part)
        if (large(p.id)) parts.push(part)
      }
      for (const p of wall) {
        if (due.includes(p) || !parts.some((part) => touch(part, tiles.get(p.id)!))) continue
        painter.wipe(around(tiles.get(p.id)!, 1))
        due.push(p)
      }
    }
    // The one that is pointed at lies on top.
    for (const p of [...due].sort((a, b) => (grown.get(a.id) ?? 0) - (grown.get(b.id) ?? 0))) {
      const come = shown.get(p.id) ?? 0
      const view = tileView(p.id, p.scene)
      if (come < 1) painter.drawPlain({ ...view, fade })
      if (come > 0) painter.draw({ ...view, fade: fade * come })
    }
  }

  function drawWall(moving: boolean): void {
    const r = room!
    const pointed = r.places.find((p) => p.id === r.pointed)
    const behind = pointed?.scene ?? (r.song ? r.scene : (r.places[0]?.scene ?? r.scene))
    const wiped: Rect[] = []
    if (all) painter.clear()
    if ((glowLeft > 0 || moving) && (turn % 2 === 0 || all) && painter.ready(behind)) {
      shineThrough(windowView(behind, layout, false), true)
      if (!all) prepareSmall()
      if (glowLeft > 0) glowLeft--
      // Real pixels to page pixels.
      const k = layout.w / canvas.width
      const corner: Rect = [0, layout.h - SMALL[1] * k - 1, SMALL[0] * k + 1, SMALL[1] * k + 1]
      painter.wipe(corner)
      wiped.push(corner)
    }
    if (r.song) {
      const strip: Rect = [0, layout.land, layout.w, layout.h - layout.land]
      painter.wipe(strip)
      painter.draw({ ...windowView(r.scene, layout, true), clip: strip, melt: Math.min(60, layout.unit * 0.3) })
    }
    drawTiles(all, moving, 1, wiped)
    all = false
  }

  function drawSmall(scene: Scene, ctx: CanvasRenderingContext2D, at: number): void {
    const [w, h] = THUMB
    painter.drawSmall(smallView(scene, [0, 0, w, h], 0, at), w, h)
    ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h)
  }

  /** Draws one small picture that's still missing. Returns whether any are left. */
  function prepareSmall(): boolean {
    for (const { scene } of room!.places) {
      if (small.has(scene.id) || !painter.ready(scene)) continue
      const ctx = sheet(...THUMB)
      drawSmall(scene, ctx, 24)
      small.set(scene.id, ctx.canvas)
      return true
    }
    return room!.places.some((p) => !small.has(p.scene.id))
  }

  function drawThumbs(): boolean {
    const left = prepareSmall()
    for (const [id, el] of onStage.thumbs) {
      const place = room!.places.find((p) => p.id === id)
      if (!place) continue
      if (room!.pointed === id && painter.ready(place.scene)) {
        drawSmall(place.scene, el.getContext('2d')!, 24 + (extra.get(id) ?? 0))
        thumbHolds.set(el, '')
      } else if (small.has(place.scene.id) && thumbHolds.get(el) !== place.scene.id) {
        el.getContext('2d')!.drawImage(small.get(place.scene.id)!, 0, 0)
        thumbHolds.set(el, place.scene.id)
      }
    }
    return left
  }

  function drawPlace(): boolean {
    const r = room!
    const left = drawThumbs()
    const view = windowView(r.scene, layout, r.song)
    if (turn % 2 === 0 || owed > 0) shineThrough(view, false)
    if (r.covered) {
      const { w, h, land } = layout
      painter.draw({ ...view, clip: [0, 0, w, 64] })
      painter.draw({ ...view, clip: [0, land, w, h - land] })
    } else painter.draw(view)
    return left
  }

  function drawTrip(j: Trip): void {
    const r = room!
    drawThumbs()
    const to = { scene: r.scene, layout, song: r.song }
    const { t } = j
    // The light in the room goes along: at once when leaving a place, which filled the window.
    if (turn % 2 === 0 || j.kind === 'out') shineThrough(windowView(j.kind === 'out' ? j.from.scene : r.scene, layout, r.song), j.kind === 'out', j.kind === 'swap' || j.kind === 'fade')
    if (j.kind === 'in' || j.kind === 'out') {
      const wallFade = j.kind === 'in' ? 1 - smooth(0, 0.5, t) : smooth(0.4, 0.95, t)
      const wall = j.kind === 'in' ? j.from : to
      painter.clear()
      if (wallFade > 0) {
        if (wall.song) {
          const l = wall.layout
          painter.draw({ ...windowView(wall.scene, l, true), clip: [0, l.land, l.w, l.h - l.land], melt: Math.min(60, l.unit * 0.3), fade: wallFade })
        }
        drawTiles(true, false, wallFade, [])
      }
      const e = travel(t)
      if (!j.spot) {
        const view = j.kind === 'in' ? windowView(r.scene, layout, r.song) : windowView(j.from.scene, j.from.layout, j.from.song)
        painter.draw({ ...view, fade: j.kind === 'in' ? smooth(0, 0.9, t) : 1 - smooth(0, 0.7, t) })
      } else if (j.kind === 'in') between(j.spot, j.spotScene, j.spotRound, to, e, smooth(0.45, 0.95, t))
      else between(j.spot, j.spotScene, j.spotRound, j.from, 1 - e, 1 - smooth(0.05, 0.5, t))
      return
    }
    painter.draw(windowView(j.from.scene, layout, j.from.song))
    if (j.kind === 'swap' && j.spot) bubble(j.spot, to, t)
    else painter.draw({ ...windowView(r.scene, layout, r.song), fade: smooth(0, 1, t) })
  }

  /* ---------- the land of a new song grows out of the old one's ---------- */

  let landFrom = new Uint8Array(LAND * 4)
  let landTo = new Uint8Array(LAND * 4)
  const landNow = new Uint8Array(LAND * 4)
  let landTint = new Uint8Array(4).fill(255)
  let landAt = 1
  function growLand(dt: number): void {
    if (landAt >= 1) return
    landAt = Math.min(1, landAt + dt / 0.9)
    const e = smooth(0, 1, landAt)
    for (let i = 0; i < landNow.length; i++) landNow[i] = landFrom[i] + (landTo[i] - landFrom[i]) * e
    painter.setLand(landNow, landTint)
  }

  /* ---------- the loop ---------- */

  let frameId = 0
  let last = 0
  let timed = 0
  let slow = 0
  let broken = false

  /** Has the graphics card get the scenes ready, a few at a time, the ones that are needed first. */
  function prepare(): boolean {
    const r = room!
    const wanted = [r.scene, ...(r.pointed ? r.places.filter((p) => p.id === r.pointed).map((p) => p.scene) : []), ...r.places.map((p) => p.scene)]
    let busy = 0
    for (const scene of new Set(wanted)) {
      if (busy >= 4) return true
      if (!painter.ready(scene)) busy++
    }
    return busy > 0
  }

  function step(dt: number, gap: number): void {
    if (moved) measure()
    const r = room!
    turn++
    const playing = r.song && !audioEngine.isPaused()
    tail = playing ? Math.max(tail - gap, 1.6) : Math.max(0, tail - gap)
    const rest = playing ? 1 : clamp(tail / 1.6)
    const speed = calm() ? 0.3 : 1
    if (r.song) ear.hear(dt)
    clock += dt * speed * (0.55 + (r.song ? 0.55 * ear.now.rise + 0.35 * ear.now.mid : 0.2)) * rest
    spin -= dt * 1.05 * speed * (playing ? 1 : rest * rest * 0.6)
    ear.now.spin = spin
    painter.hear(ear.now)
    growLand(dt)

    let settling = prepare()
    for (const { id, scene } of r.places) {
      const goal = r.pointed === id ? 1 : 0
      const g = grown.get(id) ?? 0
      const next = Math.abs(goal - g) < 0.004 ? goal : g + (goal - g) * (1 - Math.exp(-dt * 15))
      if (next !== g) {
        settling = true
        grown.set(id, next)
        const el = onStage.tiles.get(id)?.firstElementChild as HTMLElement | null
        if (el) el.style.transform = next === 0 ? '' : `scale(${1 + next * TILE.grow})`
      }
      if (goal === 1 && !calm()) extra.set(id, (extra.get(id) ?? 0) + dt * (1 - 0.5 * rest))
      const come = shown.get(id) ?? 0
      if (come < 1 && painter.ready(scene)) shown.set(id, Math.min(1, come + dt / 0.5))
      if (r.home && come < 1) settling = true
    }

    if (trip) {
      trip.t = Math.min(1, trip.t + dt / trip.seconds)
      drawTrip(trip)
      if (trip.t >= 1) {
        trip = null
        owed = Math.max(owed, 2)
        fit()
        if (r.home) drawWall(false)
        else drawPlace()
      }
    } else if (r.home) {
      drawWall(rest > 0)
      if (small.size < r.places.length && !settling) glowLeft = Math.max(glowLeft, 4)
    }
    else if (painter.ready(r.scene) && drawPlace()) settling = true
    if (owed > 0) owed--

    watchSpeed(gap)
    if (!playing && rest <= 0 && !trip && owed <= 0 && landAt >= 1 && !settling && r.pointed === null && (!r.home || glowLeft <= 0)) stop()
  }

  function frame(now: number): void {
    frameId = requestAnimationFrame(frame)
    const gap = (now - last) / 1000
    // At most about 60 pictures a second, also on faster monitors, and half that while another
    // program is in front: that one may need the graphics card more.
    if (gap < (document.hasFocus() || trip ? 0.0155 : 0.031) || !room || broken) return
    last = now
    try {
      step(Math.min(0.05, gap), gap)
    } catch (error) {
      console.error('[worlds]', error)
      broken = true
      stop()
    }
  }

  /** Steps the picture size down when this computer can't keep up. */
  function watchSpeed(gap: number): void {
    if (gap > 0.25 || trip || room!.home || document.hidden || !document.hasFocus()) return
    timed += gap
    if (gap > 0.026) slow += gap
    if (timed < 4) return
    if (slow / timed > 0.6 && quality < BUDGET.length - 1) {
      quality++
      fit()
    }
    timed = slow = 0
  }

  function wake(pictures = 2): void {
    owed = Math.max(owed, pictures)
    if (frameId || broken) return
    last = performance.now() - 16
    frameId = requestAnimationFrame(frame)
  }
  function stop(): void {
    cancelAnimationFrame(frameId)
    frameId = 0
  }

  const changed = (): void => {
    moved = true
    wake()
  }
  onStage.changed = changed

  const unlisten = audioEngine.onPlayPauseChange(() => wake())
  // Jumping to another place in the song while paused.
  const unlistenTime = audioEngine.onTimeUpdate(() => {
    if (!audioEngine.isPaused()) return
    ear.jump()
    wake()
  })
  const lost = (event: Event): void => {
    event.preventDefault()
    stop()
    onLost()
  }
  canvas.addEventListener('webglcontextlost', lost)

  return {
    set(next) {
      const before = room
      const layoutBefore = layout
      room = next
      if (!before) {
        tail = 7
        measure()
        return
      }
      if (before.pointed !== next.pointed) glowLeft = Math.max(glowLeft, 46)
      const from = { scene: before.scene, layout: layoutBefore, song: before.song }
      const start = (kind: Trip['kind'], seconds: number, spot?: Rect, spotScene = next.scene, spotRound = TILE.round): void => {
        trip = { kind, t: 0, seconds: calm() ? 0.3 : seconds, spot: calm() ? null : (spot ?? null), spotScene, spotRound, from }
        tail = Math.max(tail, 7)
      }
      const sceneAt = (id: string): Scene => next.places.find((p) => p.id === id)?.scene ?? next.scene
      if (before.home !== next.home) {
        if (next.home) {
          measure()
          start('out', 0.8, tiles.get(before.here), sceneAt(before.here))
          glowLeft = 60
        } else {
          const spot = tiles.get(next.here)
          measure()
          start('in', 0.95, spot, sceneAt(next.here))
        }
        fit()
      } else if (!next.home && before.here !== next.here) {
        measure()
        start('swap', 0.9, thumbs.get(next.here), sceneAt(next.here), 9)
        fit()
      } else if (!next.home && before.scene !== next.scene) {
        start('fade', 1.1)
        fit()
      } else if (before.song !== next.song || before.covered !== next.covered) measure()
      else if (before.places !== next.places) {
        measure()
        all = true
      }
      wake()
    },
    measure,
    setSong(song) {
      ear.setSong(song)
      coverLight = toRgb([0.9, Math.min(0.12, song.palette.main[1] * 0.8), song.palette.main[2]])
      painter.setCover(song.cover as TexImageSource)
      wake()
    },
    update(facts) {
      ear.update(facts)
      wake()
    },
    setLand(land, tint) {
      landFrom = landNow.slice()
      landTo = land
      landTint = tint
      landAt = 0
      wake()
    },
    dispose() {
      stop()
      if (onStage.changed === changed) onStage.changed = () => {}
      unlisten()
      unlistenTime()
      ear.close()
      canvas.removeEventListener('webglcontextlost', lost)
      painter.dispose()
    }
  }
}

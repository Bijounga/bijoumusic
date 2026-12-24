import { waveformFillStyle } from '../lib/tagColors'
import { useThemeStore } from '../state/themeStore'
import { clamp, toRgb, type Palette } from './color'

// For the themes that take their colors from what is playing (Limelight, Worlds).

/** The two hues, each with how colorful it is. */
const HUES = ['--h', '--c', '--h2', '--c2']
const asText = (value: number, i: number): string => value.toFixed(i % 2 ? 3 : 1)
/** What the stylesheet has for them right now. */
let now: number[] | null = null
let easing = 0

/** Goes over into the next colors a little at a time. Not with a CSS transition: that needs @property,
 *  and the engine (Chromium 130) crashes if it re-reads the stylesheets while one is running, which
 *  resizing the window can cause. */
function easeTo(goal: number[]): void {
  const { style } = document.documentElement
  const put = (values: number[]): void => {
    now = values
    for (const [i, name] of HUES.entries()) style.setProperty(name, asText(values[i], i))
  }
  cancelAnimationFrame(easing)
  const from = now
  if (!from || document.hidden) return put(goal)
  const start = performance.now()
  let last = 0
  const step = (time: number): void => {
    const t = clamp((time - start) / 900)
    if (t < 1) easing = requestAnimationFrame(step)
    // Every step restyles the whole window, and 30 a second are plenty for a color.
    if (t < 1 && time - last < 30) return
    last = time
    put(from.map((v, i) => v + (goal[i] - v) * t * t * (3 - 2 * t)))
  }
  easing = requestAnimationFrame(step)
}

let hues = [250, 300]
let painted: Record<string, string> = {}
/** The colors as they are now, or will be in a moment, for the mini player's window. */
export const themeColors = (): Record<string, string> => painted

/** Their colors, for the stylesheet. The ones that get painted on canvases are ready-made, since a
 *  canvas can't work them out. */
export function paintTheme(p: Palette): void {
  // The short way around the color wheel, so a new song doesn't sweep through every color.
  const near = (to: number, from: number): number => from + ((((to - from) % 360) + 540) % 360) - 180
  hues = [near(p.main[2], hues[0]), near(p.second[2], hues[1])]
  const goal = [hues[0], Math.max(0.035, p.main[1]), hues[1], Math.max(0.035, p.second[1])]
  const ready = (l: number, c: number, h: number): string => toRgb([l, c, h]).map((v) => Math.round(v * 255)).join(', ')
  const live = {
    '--live-accent': ready(0.89, Math.max(0.05, p.main[1]) * 0.6, p.main[2]),
    '--live-screen': `rgb(${ready(0.965, Math.min(0.05, p.main[1] * 0.4), p.main[2])})`,
    '--live-ink': `rgb(${ready(0.27, Math.max(0.02, p.second[1] * 0.35), p.second[2])})`
  }
  for (const [name, value] of Object.entries(live)) document.documentElement.style.setProperty(name, value)
  painted = { ...live, ...Object.fromEntries(HUES.map((name, i) => [name, asText(goal[i], i)])) }
  easeTo(goal)
  useThemeStore.getState().retint()
}

/** The colors along the land: the song's own tag colors, as strong as the waveform's slider says. */
export function tintOf(tagColors: string[], strength: number, p: Palette): Uint8Array<ArrayBuffer> {
  const own = `rgb(${toRgb([0.93, 0.035, p.main[2]]).map((v) => Math.round(v * 255)).join(', ')})`
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 1
  const x = canvas.getContext('2d')!
  x.fillStyle = waveformFillStyle(x, 128, tagColors, own, Math.min(1, strength * 1.6))
  x.fillRect(0, 0, 128, 1)
  return new Uint8Array(x.getImageData(0, 0, 128, 1).data)
}

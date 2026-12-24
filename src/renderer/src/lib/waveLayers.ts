import { SLICES, levelBetween, type Levels } from '../audio/songLevels'
import { css, type Lch, type Palette } from '../nowplaying/color'
import { lightnessOf } from './tagColors'

// The colored waveform: one shape for how loud the song is, split into three that lie inside each
// other. The outside is the bass, the middle the mids and the bright core the highs, each as thick
// as its share of the sound.

/** Heights at every pixel, 0 to 1: the highs, highs and mids, and everything. */
export type Layers = [Float32Array, Float32Array, Float32Array]

/** Every pixel is averaged with this many on both sides, or loud songs come out hairy. */
const SOFT = 2.4
/** Straight up to near 1, then bending over, so the loudest songs keep some shape too. */
const knee = (x: number): number => x / (1 + x ** 5) ** 0.2
const heightOf = (level: number, tall = 1): number => 0.96 * knee(tall * (level / 0.6) ** 0.62)

/** `tall` stretches quiet songs more than loud ones, for places with little height. */
export function layersOf(levels: Levels, width: number, tall = 1): Layers {
  const steps = Math.max(1, Math.round(width))
  const layers = [0, 1, 2].map(() => new Float32Array(steps + 1)) as Layers
  for (let x = 0; x <= steps; x++) {
    const from = Math.max(0, ((x - SOFT) * SLICES) / steps)
    const to = Math.min(SLICES, Math.max(((x + SOFT) * SLICES) / steps, from + 0.5))
    const [low, mid, high] = levels.totals.map((total) => levelBetween(total, from, to))
    const height = heightOf(Math.hypot(low, mid, high), tall)
    // Highs sound much louder than their level says, bass quieter.
    const [h, m, l] = [high * 2.1, mid * 1.1, low].map((v) => v ** 1.4)
    const all = h + m + l || 1
    layers[0][x] = (height * h) / all
    layers[1][x] = (height * (h + m)) / all
    layers[2][x] = height
  }
  return layers
}

/** The same shape from the plain waveform, for a song that isn't measured yet: all of it one layer. */
export function outlineOf(peaks: Float32Array, width: number): Layers {
  const steps = Math.max(1, Math.round(width))
  const buckets = peaks.length / 2
  const outline = new Float32Array(steps + 1)
  for (let x = 0; x <= steps; x++) {
    const from = Math.max(0, Math.floor(((x - SOFT) * buckets) / steps))
    const to = Math.min(buckets, Math.max(from + 1, Math.ceil(((x + SOFT) * buckets) / steps)))
    let sum = 0
    for (let i = from; i < to; i++) sum += (peaks[i * 2 + 1] - peaks[i * 2]) / 2
    // Music is about this much quieter than its peaks.
    outline[x] = heightOf((sum / Math.max(1, to - from)) * 0.42)
  }
  return [new Float32Array(steps + 1), outline, outline]
}

/** Between two of them. */
export const between = (a: Layers, b: Layers, t: number): Layers =>
  a.map((layer, i) => layer.map((v, x) => v + (b[i][x] - v) * t)) as Layers

/** A layer's color at its top and bottom edge, and along the middle. */
type Paint = [edge: Lch, middle: Lch]

/** From the outside in. On a light background the order of lightness turns around, or the core
 *  would disappear in it. */
function paintsOf({ main, second, light }: Palette, onLight: boolean): Paint[] {
  if (onLight) {
    return [
      [[0.82, second[1] * 0.75, second[2]], [0.75, second[1] * 0.9, second[2]]],
      [[0.66, main[1] * 1.05, main[2]], [0.6, main[1] * 1.1, main[2]]],
      [[0.42, main[1] * 0.85, main[2]], [0.36, main[1] * 0.8, main[2]]]
    ]
  }
  return [
    [[second[0] - 0.08, second[1], second[2]], second],
    [[main[0] - 0.1, main[1], main[2] + 4], main],
    [[0.92, light[1] * 1.3, light[2]], light]
  ]
}

/** The part that hasn't played yet: closer to the background, not see-through, which made mud. */
function faded([l, c, h]: Lch, onLight: boolean, least: number): Lch {
  return onLight ? [l + (0.9 - l) * 0.55, c * 0.6, h] : [0.2 + (l - 0.2) * 0.5, Math.max(c * 0.78, least), h]
}

/** What the bass, the mids and the highs look like, for everything else that shows them. */
export const layerColors = (palette: Palette, onLight: boolean): string[] =>
  paintsOf(palette, onLight).map(([, middle]) => css(middle))

/** Every theme has a dim waveform color of its own, which is only dark on a light background. */
export const onLightBackground = (dimColor: string): boolean => lightnessOf(dimColor) < 0.6

export interface LayerLook {
  palette: Palette
  onLight: boolean
  /** The part that hasn't played yet. */
  dim?: boolean
}

/** Draws them around the middle of `height`. */
export function drawLayers(ctx: CanvasRenderingContext2D, height: number, layers: Layers, look: LayerLook): void {
  const middle = height / 2
  const least = Math.min(0.07, look.palette.main[1])
  paintsOf(look.palette, look.onLight).forEach((paint, i) => {
    const [edge, core] = paint.map((c) => css(look.dim ? faded(c, look.onLight, least) : c))
    const fill = ctx.createLinearGradient(0, 0, 0, height)
    fill.addColorStop(0, edge)
    fill.addColorStop(0.5, core)
    fill.addColorStop(1, edge)
    ctx.fillStyle = fill
    const layer = layers[2 - i]
    // Silence is still a thin line, so it reads as quiet and not as missing.
    const half = (x: number): number => Math.max(layer[x] * middle, i === 0 ? 0.75 : 0)
    ctx.beginPath()
    for (let x = 0; x < layer.length; x++) ctx.lineTo(x, middle - half(x))
    for (let x = layer.length - 1; x >= 0; x--) ctx.lineTo(x, middle + half(x))
    ctx.fill()
  })
}

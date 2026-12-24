// Colors for the Now Playing visuals. Everything is picked in OKLCH, where the same number for
// lightness really looks equally light in every hue, so any cover gives a readable set.

/** Lightness 0-1, chroma (how colorful), hue in degrees. */
export type Lch = [number, number, number]
export type Rgb = [number, number, number]

export type Role = 'deep' | 'main' | 'second' | 'light'
export const ROLES: Role[] = ['deep', 'main', 'second', 'light']
export type Palette = Record<Role, Lch>
export type RgbPalette = Record<Role, Rgb>

const RAD = Math.PI / 180

export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v))

/** 0 below a, 1 above b, easing in between. */
export function smooth(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export function toRgb([l, c, h]: Lch): Rgb {
  const a = c * Math.cos(h * RAD)
  const b = c * Math.sin(h * RAD)
  const p = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const q = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const t = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * p - 3.3077115913 * q + 0.2309699292 * t,
    -1.2684380046 * p + 2.6097574011 * q - 0.3413193965 * t,
    -0.0041960863 * p - 0.7034186147 * q + 1.707614701 * t
  ].map((v) => {
    const u = clamp(v)
    return u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055
  }) as Rgb
}

export const css = (c: Lch): string => `rgb(${toRgb(c).map((v) => Math.round(v * 255))})`

export function toLch(r: number, g: number, b: number): Lch {
  const [x, y, z] = [r, g, b].map((v) => {
    const u = v / 255
    return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4
  })
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z)
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z)
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z)
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    Math.hypot(A, B),
    (Math.atan2(B, A) / RAD + 360) % 360
  ]
}

const hueGap = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180)

/** What a cover's colors come down to. */
export interface Hues {
  /** Main and second hue, and how colorful each one is. */
  a: number
  b: number
  ca: number
  cb: number
}

// Songs without a cover get one of these pairs, always the same one for the same song.
const PAIRS: Hues[] = [
  { a: 72, b: 35, ca: 0.15, cb: 0.17 },
  { a: 200, b: 300, ca: 0.14, cb: 0.18 },
  { a: 170, b: 285, ca: 0.13, cb: 0.15 },
  { a: 330, b: 265, ca: 0.16, cb: 0.17 },
  { a: 55, b: 350, ca: 0.15, cb: 0.18 },
  { a: 230, b: 175, ca: 0.12, cb: 0.13 },
  { a: 300, b: 25, ca: 0.15, cb: 0.18 },
  { a: 90, b: 160, ca: 0.15, cb: 0.13 }
]

export function huesOf(image: CanvasImageSource): Hues {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 48
  const x = canvas.getContext('2d', { willReadFrequently: true })!
  x.drawImage(image, 0, 0, 48, 48)
  const d = x.getImageData(0, 0, 48, 48).data
  // Every dot votes for its hue, colorful ones most.
  const bins = Array.from({ length: 36 }, () => [0, 0, 0, 0])
  let sum = 0
  for (let i = 0; i < d.length; i += 4) {
    const [l, ch, h] = toLch(d[i], d[i + 1], d[i + 2])
    sum += ch
    const w = ch * ch * Math.min(1, l * 2.2)
    const b = bins[Math.floor(h / 10) % 36]
    b[0] += w
    b[1] += w * ch
    b[2] += w * Math.cos(h * RAD)
    b[3] += w * Math.sin(h * RAD)
  }
  // A black and white cover gets a cool, quiet set.
  if (sum / (48 * 48) < 0.022) return { a: 235, b: 200, ca: 0.055, cb: 0.04 }

  const votes = bins.map((b, i) => b[0] + 0.6 * (bins[(i + 35) % 36][0] + bins[(i + 1) % 36][0]))
  const pick = (not?: number): { h: number; c: number; w: number } => {
    let k = -1
    votes.forEach((v, i) => {
      if ((not === undefined || hueGap(i * 10 + 5, not) > 42) && (k < 0 || v > votes[k])) k = i
    })
    const b = bins[k]
    return {
      h: b[0] ? (Math.atan2(b[3], b[2]) / RAD + 360) % 360 : k * 10 + 5,
      c: b[0] ? b[1] / b[0] : 0,
      w: votes[k]
    }
  }
  const a = pick()
  const b = pick(a.h)
  if (b.w < a.w * 0.05) {
    b.h = (a.h + (a.h > 40 && a.h < 200 ? 45 : -45) + 360) % 360
    b.c = a.c
  }
  return { a: a.h, b: b.h, ca: clamp(a.c * 1.15, 0.1, 0.19), cb: clamp(b.c * 1.15, 0.1, 0.2) }
}

/** Four roles from a cover: deep, main, second and light. Hues come from the art, lightness from
 *  us. Without a cover the song's id picks one of a few ready-made pairs. */
export const palette = (image: CanvasImageSource | null, id: number): Palette =>
  paletteFrom(image ? huesOf(image) : null, id)

export function paletteFrom(found: Hues | null, id: number): Palette {
  const hues = { ...(found ?? PAIRS[Math.abs(id) % PAIRS.length]) }
  // Olive never looks good glowing.
  const nice = (h: number): number => (h > 92 && h < 140 ? 144 : h)
  const lift = (h: number): number => (h > 70 && h < 205 ? 0.07 : 0)
  hues.a = nice(hues.a)
  hues.b = nice(hues.b)
  return {
    deep: [0.3, hues.cb * 0.62, hues.b],
    main: [0.78 + lift(hues.a) * 0.6, hues.ca, hues.a],
    second: [0.6 + lift(hues.b), hues.cb, hues.b],
    light: [0.965, Math.min(0.045, hues.ca * 0.35), hues.a]
  }
}

export function rgbPalette(p: Palette): RgbPalette {
  return { deep: toRgb(p.deep), main: toRgb(p.main), second: toRgb(p.second), light: toRgb(p.light) }
}

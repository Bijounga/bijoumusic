import type { Track } from '@shared/types'
import { css, palette, toLch, clamp, type Palette } from './color'
import { isMood } from './visuals'

/** How many slices a song's measured levels are kept in. */
export const SLICES = 2000

/** The song's own bass, mids and highs from start to end. */
export interface Levels {
  /** Running totals of the squared level per band (low, mid, high), so any stretch is one subtraction. */
  totals: [Float64Array, Float64Array, Float64Array]
  /** How loud its loudest parts are. */
  top: number
}

/** Everything the visuals know about a song. */
export interface StageSong {
  id: number
  /** Short enough to print in big letters; the full name is shown on top of the picture. */
  title: string
  /** The folder it's in, in place of an artist. */
  sub: string
  duration: number
  /** Beats per minute, 0 without a steady beat. */
  bpm: number
  /** Mood tags first. */
  tags: string[]
  /** The song's own cover, when it has one. */
  image: HTMLImageElement | null
  /** Always a picture: the cover, or one drawn in the song's colors. */
  cover: CanvasImageSource & { width: number; height: number }
  palette: Palette
  /** Darkest and lightest tone of the cover (0-1). */
  tones: [number, number]
  /** The busiest spots of the cover, from -1 to 1 across and up. */
  spots: [number, number][]
  /** The cover as a 19 x 19 net of colors, for the Hologram. Null without a cover. */
  net: string[] | null
  levels: Levels | null
}

export const NET = 19

export const bpmText = (bpm: number): string => `${Math.round(bpm)} BPM`

export function clock(seconds: number): string {
  const t = Math.max(0, Math.floor(seconds))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

/** A file name without the ".mp3". */
export const withoutExtension = (filename: string): string => filename.replace(/\.[a-z0-9]{2,5}$/i, '')

const ALBUM_WORDS = /\b(ost|soundtrack|season|episodes?|chapters?|official|music video|full album)\b/i
const FITS = 32

/** What to print when the title is part of the picture. File names carry a lot more than the
 *  title ("Artist - Album OST - 68 Song (320kbps)"), and that would come out tiny. */
export function printTitle(filename: string): string {
  const full = withoutExtension(filename).replace(/_/g, ' ').replace(/\s+/g, ' ').trim()
  const bare = full
    .replace(/\s*[([【「][^)\]】」]*[)\]】」]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const name = bare.length >= 2 ? bare : full
  if (name.length <= FITS) return name || filename

  const all = name.split(/\s+[-–—|｜／]\s+/).filter(Boolean)
  const kept = all.filter((part) => !ALBUM_WORDS.test(part))
  const parts = kept.length > 0 ? kept : all
  const joined = parts.join(' - ')
  if (joined.length <= FITS) return joined
  // A part with a track number is the song itself; otherwise the shortest part reads best.
  const numbered = parts.find((part) => /^\d{1,3}[ .]+\D/.test(part))
  const best = numbered
    ? numbered.replace(/^\d{1,3}[ .]+/, '')
    : [...parts].sort((a, b) => a.length - b.length).find((part) => part.length > 2) ?? parts[0]
  if (best.length <= 40) return best
  const cut = best.slice(0, 40)
  const space = cut.lastIndexOf(' ')
  return space > 16 ? cut.slice(0, space) : cut
}

function loadImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null)
  const image = new Image()
  image.src = url
  // A broken cover counts as no cover.
  return image.decode().then(
    () => (image.naturalWidth > 0 ? image : null),
    () => null
  )
}

/** A simple cover in the song's own colors, so every visual has a picture to work with. */
function drawnCover(title: string, p: Palette): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const x = canvas.getContext('2d')!
  const sky = x.createLinearGradient(0, 0, 0, 512)
  sky.addColorStop(0, css(p.deep))
  sky.addColorStop(1, css(p.second))
  x.fillStyle = sky
  x.fillRect(0, 0, 512, 512)
  x.fillStyle = css(p.main)
  x.beginPath()
  x.arc(256, 250, 168, 0, 7)
  x.fill()
  x.fillStyle = css(p.deep)
  for (let i = 0; i < 6; i++) x.fillRect(0, 286 + i * 24, 512, 4 + i * 2.4)
  x.fillStyle = css(p.light)
  x.textAlign = 'center'
  x.font = '900 236px "Arial Black","Segoe UI Black",sans-serif'
  x.fillText(([...title].find((c) => /[\p{L}\p{N}]/u.test(c)) ?? '♪').toUpperCase(), 256, 340)
  return canvas
}

/** Finds the darkest and lightest tone of the cover, and its busiest spots. */
function study(cover: CanvasImageSource): Pick<StageSong, 'tones' | 'spots'> {
  const n = 48
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const x = canvas.getContext('2d', { willReadFrequently: true })!
  x.drawImage(cover, 0, 0, n, n)
  const d = x.getImageData(0, 0, n, n).data
  const gray = Float32Array.from(
    { length: n * n },
    (_, i) => (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255
  )
  const sorted = [...gray].sort((a, b) => a - b)
  const dark = sorted[Math.floor(n * n * 0.06)]
  const light = sorted[Math.floor(n * n * 0.94)]

  const edges: [number, number, number][] = []
  for (let j = 2; j < n - 2; j++) {
    for (let i = 2; i < n - 2; i++) {
      const k = j * n + i
      const edge =
        Math.abs(gray[k + 1] - gray[k - 1]) +
        Math.abs(gray[k + n] - gray[k - n]) +
        Math.abs(gray[k + n + 1] - gray[k - n - 1])
      edges.push([edge, i, j])
    }
  }
  edges.sort((a, b) => b[0] - a[0])
  const spots: [number, number][] = []
  for (const [, i, j] of edges) {
    if (spots.every(([a, b]) => Math.hypot(a - i, b - j) > 5.5)) spots.push([i, j])
    if (spots.length > 21) break
  }
  return {
    tones: [dark, Math.max(light, dark + 0.18)],
    spots: spots.map(([i, j]) => [((i + 0.5) / n) * 2 - 1, 1 - ((j + 0.5) / n) * 2])
  }
}

function netOf(image: HTMLImageElement): string[] {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = NET
  const x = canvas.getContext('2d', { willReadFrequently: true })!
  x.drawImage(image, 0, 0, NET, NET)
  const d = x.getImageData(0, 0, NET, NET).data
  return Array.from({ length: NET * NET }, (_, i) => {
    const [l, c, h] = toLch(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])
    return css([0.5 + 0.36 * l, clamp(c * 2, 0.09, 0.24), h])
  })
}

export async function buildSong(track: Track, tags: string[], bpm: number | null, art: string | null): Promise<StageSong> {
  const image = await loadImage(art)
  const title = printTitle(track.filename)
  const colors = palette(image, track.id)
  const cover = image ?? drawnCover(title, colors)
  return {
    id: track.id,
    title,
    sub: track.folderPath.split(/[\\/]/).filter(Boolean).pop() ?? '',
    duration: Math.max(0.1, track.durationSeconds ?? 0),
    bpm: bpm ?? 0,
    tags: [...tags].sort((a, b) => Number(isMood(b)) - Number(isMood(a))),
    image,
    cover,
    palette: colors,
    ...study(cover),
    net: image ? netOf(image) : null,
    levels: null
  }
}

/** The running total at a point between two slices. */
export function totalAt(total: Float64Array, slice: number): number {
  const p = clamp(slice, 0, SLICES)
  const i = Math.floor(p)
  return total[i] + (i < SLICES ? (total[i + 1] - total[i]) * (p - i) : 0)
}

/** Average level of one band between two slices. */
export function levelBetween(total: Float64Array, from: number, to: number): number {
  return Math.sqrt(Math.max(0, totalAt(total, to) - totalAt(total, from)) / Math.max(1e-6, to - from))
}

/** How loud the song is around a moment (seconds), all bands together. */
export function loudAt(levels: Levels, duration: number, seconds: number, half: number): number {
  const a = ((seconds - half) / duration) * SLICES
  const b = ((seconds + half) / duration) * SLICES
  const sum = levels.totals.reduce((s, total) => s + totalAt(total, b) - totalAt(total, a), 0)
  return Math.sqrt(sum / (b - a))
}

const RATE = 16000
const LONGEST_SECONDS = 600
const remembered = new Map<string, Levels>()

/** Splits the whole song into bass (up to 180 Hz), mids and highs (from 2,500 Hz) and measures how
 *  loud each is from start to end. The browser does the heavy part off the main thread. Songs over
 *  ten minutes are skipped (too much memory); the visuals then go by ear alone. */
export async function measureLevels(track: Track): Promise<Levels | null> {
  const known = remembered.get(track.contentHash)
  if (known) return known
  if (track.durationSeconds !== null && track.durationSeconds > LONGEST_SECONDS) return null

  const file = await (await fetch(`app-audio://t${track.id}`)).arrayBuffer()
  const audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(file)
  if (audio.duration > LONGEST_SECONDS) return null

  const context = new OfflineAudioContext(3, audio.length, RATE)
  const source = context.createBufferSource()
  source.buffer = audio
  const merger = context.createChannelMerger(3)
  const bands: [BiquadFilterType, number][][] = [[['lowpass', 180]], [['highpass', 180], ['lowpass', 2500]], [['highpass', 2500]]]
  bands.forEach((edges, band) => {
    let node: AudioNode = source
    for (const [type, frequency] of edges) {
      // Two in a row, for a steep edge.
      for (let i = 0; i < 2; i++) {
        const filter = context.createBiquadFilter()
        filter.type = type
        filter.frequency.value = frequency
        filter.Q.value = -3.01
        filter.channelCount = 1
        filter.channelCountMode = 'explicit'
        node.connect(filter)
        node = filter
      }
    }
    node.connect(merger, 0, band)
  })
  merger.connect(context.destination)
  source.start()
  const split = await context.startRendering()

  const totals = [0, 1, 2].map(() => new Float64Array(SLICES + 1)) as Levels['totals']
  for (let band = 0; band < 3; band++) {
    const samples = split.getChannelData(band)
    const total = totals[band]
    for (let i = 0; i < SLICES; i++) {
      const from = Math.floor((i * samples.length) / SLICES)
      const to = Math.max(from + 1, Math.floor(((i + 1) * samples.length) / SLICES))
      let sum = 0
      for (let j = from; j < to && j < samples.length; j++) sum += samples[j] * samples[j]
      total[i + 1] = total[i] + sum / (to - from)
    }
    // Lets the window answer clicks between bands.
    await new Promise((resolve) => setTimeout(resolve))
  }

  const levels: Levels = { totals, top: 0.1 }
  const parts = Array.from({ length: 60 }, (_, i) => loudAt(levels, audio.duration, (audio.duration * (i + 0.5)) / 60, 2))
  levels.top = parts.sort((a, b) => a - b)[55] || 0.1
  remembered.set(track.contentHash, levels)
  if (remembered.size > 100) remembered.delete(remembered.keys().next().value as string)
  return levels
}

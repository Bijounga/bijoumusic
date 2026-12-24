import type { Track } from '@shared/types'
import { clamp } from '../nowplaying/color'

/** How many slices a song's measured levels are kept in. */
export const SLICES = 2000

/** The song's own bass, mids and highs from start to end. */
export interface Levels {
  /** Running totals of the squared level per band (low, mid, high), so any stretch is one subtraction. */
  totals: [Float64Array, Float64Array, Float64Array]
  /** How loud its loudest parts are. */
  top: number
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

/** What gets stored for a song: a byte per slice, for the bass, then the mids, then the highs. */
export interface Bands {
  bytes: Uint8Array
  duration: number
}

/** Quiet levels keep more steps than loud ones, like the ear does. */
const toByte = (level: number): number => Math.round(255 * Math.sqrt(clamp(level)))
const fromByte = (byte: number): number => (byte / 255) ** 2

export function levelsOf({ bytes, duration }: Bands): Levels {
  const totals = [0, 1, 2].map((band) => {
    const total = new Float64Array(SLICES + 1)
    for (let i = 0; i < SLICES; i++) total[i + 1] = total[i] + fromByte(bytes[band * SLICES + i]) ** 2
    return total
  }) as Levels['totals']
  const levels: Levels = { totals, top: 0.1 }
  const parts = Array.from({ length: 60 }, (_, i) => loudAt(levels, duration, (duration * (i + 0.5)) / 60, 2))
  levels.top = parts.sort((a, b) => a - b)[55] || 0.1
  return levels
}

const RATE = 16000
const LONGEST_SECONDS = 3600
/** Filtered this much at a time, so a long mix doesn't need the memory three times over. */
const PART = 120 * RATE
/** The filters get this much of what comes before, to settle. */
const RUN_UP = RATE / 10
const FILTERS: [BiquadFilterType, number][][] = [
  [['lowpass', 180]],
  [['highpass', 180], ['lowpass', 2500]],
  [['highpass', 2500]]
]

/** One part of the song as three channels: bass (up to 180 Hz), mids, and highs (from 2,500 Hz).
 *  The browser does this off the main thread. */
function split(audio: AudioBuffer, at: number, length: number): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(3, length, RATE)
  const source = context.createBufferSource()
  source.buffer = audio
  const merger = context.createChannelMerger(3)
  FILTERS.forEach((edges, band) => {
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
  source.start(0, at / RATE)
  return context.startRendering()
}

/** Lets the window answer clicks and draw. Not with a timer: those run once a second in a window
 *  that's covered or minimized, and later once a minute. */
function breathe(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(null)
  })
}

/** Measures how loud the bass, mids and highs of a song are from start to end. Null for songs over
 *  an hour, which would take too much memory. */
export async function measureBands(track: Track): Promise<Bands | null> {
  if (track.durationSeconds !== null && track.durationSeconds > LONGEST_SECONDS) return null
  const file = await (await fetch(`app-audio://t${track.id}`)).arrayBuffer()
  const audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(file)
  if (audio.duration > LONGEST_SECONDS) return null

  const edge = (slice: number): number => Math.floor((slice * audio.length) / SLICES)
  const sums = new Float64Array(3 * SLICES)
  for (let at = 0; at < audio.length; at += PART) {
    const lead = Math.min(at, RUN_UP)
    const end = Math.min(at + PART, audio.length)
    const part = await split(audio, at - lead, lead + end - at)
    for (let band = 0; band < 3; band++) {
      const samples = part.getChannelData(band)
      for (let slice = Math.floor((at * SLICES) / audio.length); slice < SLICES && edge(slice) < end; slice++) {
        const from = Math.max(edge(slice), at)
        const to = Math.min(Math.max(edge(slice + 1), from + 1), end)
        let sum = 0
        for (let j = from; j < to; j++) sum += samples[j - at + lead] ** 2
        sums[band * SLICES + slice] += sum
        if (slice % 500 === 499) await breathe()
      }
    }
  }
  const bytes = Uint8Array.from(sums, (sum, i) => {
    const slice = i % SLICES
    return toByte(Math.sqrt(sum / Math.max(1, edge(slice + 1) - edge(slice))))
  })
  return { bytes, duration: audio.duration }
}

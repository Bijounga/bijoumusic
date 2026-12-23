import type { RgbPalette, Role } from './color'
import type { StageSong } from './song'

/** The state every visual draws from, updated once per frame (see stage.ts). */
export interface Live {
  song: StageSong
  /** Seconds into the song. */
  time: number
  /** The visuals' own clock: runs faster when the song opens up, and stops when it's paused. */
  T: number
  bass: number
  mid: number
  high: number
  /** 1 on a beat, then fades. */
  kick: number
  /** Seconds since the last beat. */
  kt: number
  /** How far the song has opened up, next to its own loudest parts (0-1). */
  rise: number
  /** How far the record has turned. */
  spin: number
  /** Beats so far. */
  bc: number
  /** Seconds since each of the last six beats. */
  ring: Float32Array
  /** Which part of the song we're in (8 beats, or 4 seconds without a steady beat) and how long for. */
  sn: number
  st: number
  /** The cover's colors, easing over when the song changes. */
  colors: RgbPalette
  /** Three rows of 256: the spectrum, the sound wave, and the spectrum's falling peaks (0-255). */
  sound: Uint8Array<ArrayBuffer>
  /** Set when the computer asks for less motion. */
  calm: boolean
}

export function rgba(live: Live, role: Role, alpha = 1): string {
  return `rgba(${live.colors[role].map((v) => Math.round(v * 255))},${alpha})`
}

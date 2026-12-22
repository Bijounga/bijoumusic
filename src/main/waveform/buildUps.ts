// Finds songs that build up, from loudness alone, using the peaks already cached for
// the waveform (so nothing has to be decoded again). Two different things count:
//
//   slow   — the whole song grows: it starts small and keeps climbing for most of its
//            length (In the Hall of the Mountain King).
//   moment — somewhere in the song there's a steady climb of 8-32 seconds that lands on
//            something loud and stays there (the ramp into a drop or a big chorus).
//
// The thresholds were tuned on a real library of ~3,400 songs. Neither of these is the
// same thing as the Music Tagger's "Build-Up" tag, which is a mood: measured against
// loudness, those songs are no more likely to build than any other.

/** Loudness is looked at in half-second steps. */
const STEP_SECONDS = 0.5
const MIN_SONG_SECONDS = 45
/** Past this the cached peaks are too coarse for half-second steps. */
const MAX_SONG_SECONDS = 900

export interface FoundBuild {
  startSeconds: number
  /** Where the climb arrives. */
  endSeconds: number
  riseDb: number
  /** Clear enough to suggest outright; the rest are offers. */
  confident: boolean
  score: number
}

export interface BuildUps {
  slow: FoundBuild | null
  moment: FoundBuild | null
}

const toDb = (energy: number): number => 10 * Math.log10(energy + 1e-10)

function mean(values: number[], from: number, to: number): number {
  let sum = 0
  for (let i = from; i < to; i++) sum += values[i]
  return sum / Math.max(1, to - from)
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  const at = ((sorted.length - 1) * p) / 100
  const low = Math.floor(at)
  const high = Math.min(sorted.length - 1, low + 1)
  return sorted[low] + (sorted[high] - sorted[low]) * (at - low)
}

/** How closely values follow a straight climb: 1 = perfectly. */
function climbCorrelation(values: number[], from: number, to: number): number {
  const n = to - from
  const midX = (n - 1) / 2
  const midY = mean(values, from, to)
  let xy = 0
  let xx = 0
  let yy = 0
  for (let i = 0; i < n; i++) {
    const dx = i - midX
    const dy = values[from + i] - midY
    xy += dx * dy
    xx += dx * dx
    yy += dy * dy
  }
  return yy < 1e-9 ? 0 : xy / Math.sqrt(xx * yy)
}

/** The furthest the values ever fall back below their highest point so far. */
function deepestDip(values: number[], from: number, to: number): number {
  let high = -Infinity
  let dip = 0
  for (let i = from; i < to; i++) {
    high = Math.max(high, values[i])
    dip = Math.max(dip, high - values[i])
  }
  return dip
}

/** Energy per half second, from min/max peak pairs spread evenly over the song. */
export function energySteps(peaks: Float32Array, durationSeconds: number): number[] {
  const buckets = peaks.length / 2
  const steps = Math.floor(durationSeconds / STEP_SECONDS)
  const out: number[] = []
  for (let s = 0; s < steps; s++) {
    const from = Math.floor((s / steps) * buckets)
    const to = Math.max(from + 1, Math.floor(((s + 1) / steps) * buckets))
    let sum = 0
    for (let b = from; b < to; b++) {
      const half = (peaks[b * 2 + 1] - peaks[b * 2]) / 2
      sum += half * half
    }
    out.push(sum / (to - from))
  }
  return out
}

function findSlowBuild(energy: number[], first: number, last: number): FoundBuild | null {
  const length = last - first
  const slice = Math.max(1, Math.floor(length / 24))
  const count = Math.floor(length / slice)
  let level: number[] = []
  for (let i = 0; i < count; i++) level.push(toDb(mean(energy, first + i * slice, first + (i + 1) * slice)))
  // Near-silence counts as quiet, not as endlessly quiet.
  const floor = percentile(level, 95) - 24
  level = level.map((v) => Math.max(v, floor))
  const loudest = Math.max(...level)

  let best: FoundBuild | null = null
  // The climb may stop short of the end (an outro, a fade), but has to be most of the song.
  for (let end = Math.floor(count * 0.6); end <= count; end++) {
    const q = Math.max(2, Math.floor(end / 5))
    const opening = mean(level, 0, q)
    const ending = mean(level, end - q, end)
    const riseDb = ending - opening
    if (riseDb < 6 || ending < loudest - 3) continue
    const midFrom = Math.floor(end / 2) - Math.floor(q / 2)
    const halfway = (mean(level, midFrom, midFrom + q) - opening) / riseDb
    // Already there by the middle, or nothing until the end: a step, not a build.
    if (halfway < 0.15 || halfway > 0.85) continue
    const fit = climbCorrelation(level, 0, end)
    if (fit < 0.8 || deepestDip(level, 0, end) > 4.5) continue
    const score = fit * riseDb
    if (!best || score > best.score) {
      best = {
        startSeconds: first * STEP_SECONDS,
        endSeconds: (first + end * slice) * STEP_SECONDS,
        riseDb,
        confident: riseDb >= 9 && fit >= 0.88,
        score
      }
    }
  }
  return best
}

function findBuildMoment(energy: number[], first: number, last: number): FoundBuild | null {
  // Two-second running loudness.
  const level = energy.map((_, i) => toDb(mean(energy, Math.max(0, i - 2), Math.min(energy.length, i + 2))))
  const loud = percentile(level, 90)
  const clamped = level.map((v) => Math.max(v, loud - 26))

  let best: FoundBuild | null = null
  for (const length of [16, 20, 24, 32, 40, 48, 64]) {
    for (let from = first; from < last - length - 16; from += 2) {
      const to = from + length
      // A short climb out of the very start is just a fade-in.
      if (from - first < 6 && length < 32) continue
      const riseDb = clamped[to] - clamped[from]
      if (riseDb < 8 || level[to] < loud - 3.5) continue
      if (percentile(level.slice(to, to + 16), 25) < loud - 4) continue // it has to stay loud
      const fit = climbCorrelation(clamped, from, to + 1)
      if (fit < 0.93 || deepestDip(clamped, from, to + 1) > 2) continue
      // One sudden jump isn't a climb.
      let jump = 0
      for (let i = from; i + 4 <= to; i++) jump = Math.max(jump, clamped[i + 4] - clamped[i])
      if (jump > Math.max(0.5 * riseDb, 4)) continue
      const score = fit * Math.min(riseDb, 18) * Math.sqrt(length)
      if (!best || score > best.score) {
        best = {
          startSeconds: from * STEP_SECONDS,
          endSeconds: to * STEP_SECONDS,
          riseDb,
          confident: riseDb >= 10 && length >= 24,
          score
        }
      }
    }
  }
  return best
}

export function findBuildUps(peaks: Float32Array, durationSeconds: number): BuildUps {
  if (durationSeconds < MIN_SONG_SECONDS || durationSeconds > MAX_SONG_SECONDS) return { slow: null, moment: null }
  const energy = energySteps(peaks, durationSeconds)
  const level = energy.map(toDb)
  // Leave out silence before and after the music.
  const audible = percentile(level, 95) - 45
  const first = level.findIndex((v) => v > audible)
  let last = level.length
  while (last > first && level[last - 1] <= audible) last--
  if (first < 0 || (last - first) * STEP_SECONDS < MIN_SONG_SECONDS) return { slow: null, moment: null }
  return { slow: findSlowBuild(energy, first, last), moment: findBuildMoment(energy, first, last) }
}

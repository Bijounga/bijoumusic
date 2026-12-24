import { audioEngine } from '../audio/AudioEngine'
import { clamp, smooth } from '../nowplaying/color'
import { PAST, PAST_ROWS, PAST_SECONDS } from '../nowplaying/horizon'
import { SLICES, levelBetween, loudAt } from '../audio/songLevels'
import type { StageSong } from '../nowplaying/song'
import type { Sound } from './painter'

// Listens to the playing song for the scenes: how loud the bass, mids and highs are next to the
// song's own usual, when the beats fall, how far it has opened up, and its last seconds of sound.

type Heard = Pick<StageSong, 'id' | 'duration' | 'bpm' | 'levels'>

export interface Ear {
  now: Sound
  setSong: (song: Heard | null) => void
  update: (facts: Partial<Heard>) => void
  /** The song jumped, so nothing should ease over from the old place. */
  jump: () => void
  hear: (dt: number) => void
  close: () => void
}

export function openEar(calm: () => boolean): Ear {
  const tap = audioEngine.openVisualTap()
  const spectrum = new Uint8Array(tap.analyser.frequencyBinCount)
  const wave = new Uint8Array(tap.analyser.fftSize)
  const hertz = tap.sampleRate / tap.analyser.fftSize
  const falling = new Float32Array(256)
  let song: Heard | null = null
  // The loudest each band has been lately: levels are read next to it, so quiet songs move too.
  let top = { bass: 0.3, mid: 0.3, high: 0.2 }
  let usualBass = 0
  let loudest = 0.2
  let loudNow = 0
  let jumped = true
  /** Something has been heard since the start. Before that a paused song still gets a lively
   *  picture, from its measured levels. */
  let heard = false
  let beatAt = 0
  let beatsCounted = 0
  let pastOwed = 0
  /** Comes up slowly after a jump, so the light in the sky never starts with a hard edge. */
  let pastGain = 0

  const now: Sound = {
    bass: 0,
    mid: 0,
    high: 0,
    kick: 0,
    kt: 9,
    rise: 0.5,
    spin: 0,
    beat: 0,
    prog: 0,
    ring: new Float32Array(6).fill(99),
    sound: new Uint8Array(256 * 3),
    past: new Uint8Array(PAST * PAST_ROWS),
    pastHead: 0
  }

  const band = (from: number, to: number): number => {
    let sum = 0
    let n = 0
    for (let i = Math.max(1, Math.round(from / hertz)); i <= to / hertz; i++) {
      sum += spectrum[i]
      n++
    }
    return sum / n / 255
  }

  function remember(dt: number): void {
    pastOwed += (dt * PAST) / PAST_SECONDS
    pastGain = Math.min(1, pastGain + dt / 1.6)
    while (pastOwed >= 1) {
      pastOwed--
      now.pastHead = (now.pastHead + 1) % PAST
      for (let j = 0; j < PAST_ROWS; j++) {
        now.past[j * PAST + now.pastHead] = now.sound[Math.floor((j * 256) / PAST_ROWS)] * pastGain * pastGain
      }
    }
  }

  function hear(dt: number): void {
    if (!song) return
    const s = song
    const { sound } = now
    const time = audioEngine.getCurrentTime()
    const playing = !audioEngine.isPaused()
    const duration = audioEngine.getDuration()
    if (duration > 0 && audioEngine.getCurrentTrackId() === s.id) s.duration = duration
    now.prog = s.duration > 0 ? clamp(time / s.duration) : 0
    let bass = 0
    let mid = 0
    let high = 0
    if (playing) {
      heard = true
      tap.analyser.getByteFrequencyData(spectrum)
      tap.analyser.getByteTimeDomainData(wave)
      bass = band(35, 150)
      mid = band(250, 2200)
      high = band(3500, 11000)
      for (let i = 0; i < 256; i++) {
        // 42 Hz to 12.6 kHz, evenly spaced to the ear.
        const at = (42 * Math.pow(300, i / 255)) / hertz
        const j = Math.floor(at)
        const v = (spectrum[j] * (1 - at + j) + spectrum[Math.min(spectrum.length - 1, j + 1)] * (at - j)) / 255
        sound[i] = 255 * clamp(Math.pow(v, 1.5) * (1.02 + (0.35 * i) / 255))
        sound[256 + i] = wave[i * 4]
      }
    } else {
      const shown = heard ? 0 : 1
      if (s.levels) {
        const at = clamp(Math.floor((time / s.duration) * SLICES), 0, SLICES - 1)
        const [l, m, h] = s.levels.totals.map((total) => levelBetween(total, at, at + 1))
        bass = clamp(l * 1.5) * shown
        mid = clamp(m * 2) * shown
        high = clamp(h * 5) * shown
      } else {
        bass = 0.45 * shown
        mid = 0.4 * shown
        high = 0.3 * shown
      }
      for (let i = 0; i < 256; i++) {
        const u = i / 255
        const v =
          (bass * Math.exp(-u * 5) +
            mid * 0.8 * Math.exp(-(((u - 0.45) / 0.25) ** 2)) +
            high * 0.6 * Math.exp(-(((u - 0.85) / 0.2) ** 2))) *
          (0.72 + 0.28 * Math.sin(i * 1.7) * Math.sin(i * 0.37))
        sound[i] = Math.max(heard ? sound[i] * 0.9 : 0, 255 * clamp(v))
        sound[256 + i] = 128
      }
    }
    for (let i = 0; i < 256; i++) {
      falling[i] = Math.max(sound[i], falling[i] - dt * 95)
      sound[512 + i] = falling[i]
    }

    const fade = Math.exp(-dt * 0.12)
    top = {
      bass: Math.max(bass, 0.12, top.bass * fade),
      mid: Math.max(mid, 0.12, top.mid * fade),
      high: Math.max(high, 0.12, top.high * fade)
    }
    const on = playing || !heard ? 1 : 0
    const nowBass = clamp(bass / top.bass) ** 1.6 * on
    const nowMid = clamp(mid / top.mid) ** 1.4 * on
    const nowHigh = clamp(high / top.high) ** 1.5 * on
    // Quick up, slow down.
    const follow = (from: number, to: number, up: number, down: number): number =>
      from + (to - from) * (1 - Math.exp(-dt * (to > from ? up : down)))
    now.bass = follow(now.bass, nowBass, 16, 5)
    now.mid = follow(now.mid, nowMid, 9, 3.5)
    now.high = follow(now.high, nowHigh, 14, 5)

    // A beat is a clear jump in the bass. When the bass never lets up there is no jump to hear, so
    // beats are counted on from the last heard one at the song's own tempo.
    now.kt += dt
    for (let i = 0; i < 6; i++) now.ring[i] += dt
    const beat = s.bpm ? 60 / s.bpm : 0
    const byEar = bass > usualBass * 1.13 + 0.02 && now.kt > 0.27
    if (playing && (byEar || time < beatAt)) {
      beatAt = time
      beatsCounted = 0
    }
    const nth = beat ? Math.floor((time - beatAt) / beat + 0.04) : 0
    const counted = !byEar && nowBass > 0.5 && nth > beatsCounted && now.kt > (beat * 0.6) / audioEngine.getPlaybackRate()
    if (nth > beatsCounted) beatsCounted = nth
    if (playing && !calm() && (byEar || counted)) {
      now.kick = 1
      now.kt = 0
      now.beat++
      now.ring.copyWithin(1, 0, 5)
      now.ring[0] = 0
    } else now.kick *= Math.exp(-dt * 5.5)
    usualBass += (bass - usualBass) * (1 - Math.exp(-dt * 6))

    // How far the song has opened up right now, next to its own loudest parts: from the measured
    // levels when they're there, by ear until then.
    let open: number
    if (s.levels) open = smooth(0.3, 0.92, loudAt(s.levels, s.duration, time + 0.6, 1.6) / s.levels.top)
    else {
      loudNow += (Math.hypot(bass, mid, high) - loudNow) * (1 - Math.exp(-dt * 2))
      loudest = Math.max(loudNow, loudest * Math.exp(-dt * 0.02), 0.2)
      open = smooth(0.45, 0.97, loudNow / loudest)
    }
    now.rise += (open - now.rise) * (1 - Math.exp(-dt * (jumped ? 60 : 0.9)))
    jumped = false
    if (playing) remember(dt)
  }

  return {
    now,
    setSong(next) {
      song = next ? { ...next } : null
      jumped = true
      top = { bass: 0.3, mid: 0.3, high: 0.2 }
      loudest = 0.2
      beatAt = 0
      beatsCounted = 0
    },
    update(facts) {
      if (song) Object.assign(song, facts)
    },
    jump() {
      jumped = true
    },
    hear,
    close: () => tap.close()
  }
}

// The Now Playing visuals, and which ones suit which song. No drawing code in here, so the store
// and the buttons can use it without loading the rest.

export const VISUALS = [
  'Daybreak',
  'Northern Lights',
  'Pond',
  'Butterfly',
  'Bars',
  'Orb',
  'Hologram',
  'Turntable',
  'Poster',
  'Symbols',
  'Marbles',
  'Radar',
  'Tunnel',
  'Donut',
  'Tiles',
  'Words',
  'Scan',
  'Pocket',
  'Dots'
] as const

/** What each visual does with the title on top of it: nothing (it's readable as it is), a dark
 *  chip behind it (busy pictures), or no title (the visual already shows it). */
export type HeadStyle = 'plain' | 'chip' | 'none'
const SHOWS_TITLE = new Set([6, 7, 8, 15, 16, 17])
const NEEDS_CHIP = new Set([9, 11, 13, 14, 18])
export function headStyle(visual: number): HeadStyle {
  return SHOWS_TITLE.has(visual) ? 'none' : NEEDS_CHIP.has(visual) ? 'chip' : 'plain'
}

// Each mood has a few visuals that suit it, best first. The names are the tags in the library
// (lowercase); a song can have several. Bars fits no mood: it only shows when it's picked.
const MOODS: Record<string, number[]> = {
  hopeful: [0, 10, 9],
  victory: [0, 10, 12],
  adventure: [0, 12, 9],
  goofy: [13, 17, 10],
  awkward: [17, 13, 11],
  beachy: [0, 18, 13],
  hype: [3, 14, 11, 18],
  epic: [5, 12, 10],
  bombastic: [5, 12, 14],
  'bombastic-heavy': [5, 12, 11],
  'build-up': [12, 0, 5],
  loss: [1, 16],
  melancholic: [1, 16, 2],
  ominous: [1, 15, 11],
  mysterious: [6, 15, 11],
  tension: [6, 11, 12, 15],
  serene: [2, 9],
  chill: [7, 17, 13],
  dreamy: [2, 9, 18],
  ambient: [2, 16],
  happy: [0, 13, 18],
  upbeat: [13, 18, 10],
  intense: [3, 11, 5],
  calm: [2, 7, 9],
  sad: [1, 16, 2]
}
const STRONG_BEAT = [8, 14, 11, 18]
const GENTLE = [2, 16, 9]

export const isMood = (tag: string): boolean => tag.toLowerCase() in MOODS

export interface SongFacts {
  tags: string[]
  /** null = not worked out yet, 0 = no steady beat. */
  bpm: number | null
  loudnessRms: number | null
  /** 1-5, when the user rated it. */
  energy: number | null
}

export interface Fit {
  /** Best first. */
  visuals: number[]
  why: string
}

/** The visuals that suit a song. Its mood tags decide; a visual that suits more of them comes
 *  first. A song without one goes by its energy rating, or else by whether it has a strong beat. */
export function fitsFor(song: SongFacts): Fit {
  const moods = song.tags.filter(isMood)
  if (moods.length > 0) {
    const score = new Map<number, number>()
    for (const mood of moods) {
      MOODS[mood.toLowerCase()].forEach((v, i) => score.set(v, (score.get(v) ?? 0) + 1 - i * 0.1))
    }
    const visuals = [...score].sort((a, b) => b[1] - a[1]).map(([v]) => v)
    return { visuals, why: `Matches ${listOf(moods)}` }
  }
  if (song.energy !== null && song.energy !== 3) {
    return song.energy > 3
      ? { visuals: STRONG_BEAT, why: 'No mood tag, so it follows your high energy rating' }
      : { visuals: GENTLE, why: 'No mood tag, so it follows your low energy rating' }
  }
  const beat = (song.bpm ?? 0) > 0 && (song.loudnessRms ?? 0.15) > 0.1
  return beat
    ? { visuals: STRONG_BEAT, why: 'No mood tag, so it follows the beat' }
    : { visuals: GENTLE, why: 'No mood tag, so it stays gentle' }
}

function listOf(names: string[]): string {
  if (names.length < 2) return names[0]
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

import type { Track } from '@shared/types'
import { useLibraryStore } from '../state/libraryStore'
import { usePlaybackStore } from '../state/playbackStore'
import { useTagStore } from '../state/tagStore'
import type { Place, Places } from './places'
import { useWorldsStore } from './worldsStore'

const HOPS = 13
/** Shorter files are sound effects. */
const SONG_SECONDS = 30

const pickOne = <T>(from: T[]): T => from[Math.floor(Math.random() * from.length)]
const isMood = (place: Place): boolean => typeof place.tagId === 'number'

function songsOf(place: Place): Track[] {
  const { trackTags } = useTagStore.getState()
  const all = useLibraryStore.getState().tracks.filter((t) => !isMood(place) || trackTags.get(t.id)?.has(place.tagId as number))
  const long = all.filter((t) => (t.durationSeconds ?? 0) >= SONG_SECONDS)
  return long.length > 0 ? long : all
}

let running = false

/** The light hops across the wall, slows down, and wherever it stops is where you go, with a song
 *  from there. A click on any place on the way takes over. */
export function surprise(places: Places): void {
  const all = places.byId.get('all')!
  if (all.count === 0 || running) return
  const open = places.list.filter((p) => isMood(p) && p.count > 0)
  const goal = open.length > 0 ? pickOne(open) : all
  const song = pickOne(songsOf(goal))
  const { point, go } = useWorldsStore.getState()
  const arrive = (): void => {
    running = false
    go(goal.tagId)
    setTimeout(() => void usePlaybackStore.getState().playTrack(song), 650)
  }
  if (open.length < 3 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return arrive()

  running = true
  let last = goal
  const hop = (n: number): void => {
    if (!useWorldsStore.getState().home) {
      running = false
      return
    }
    if (n === HOPS) return arrive()
    last = n === HOPS - 1 ? goal : pickOne(open.filter((p) => p !== last && p !== goal))
    point(last.id)
    setTimeout(() => hop(n + 1), n === HOPS - 1 ? 620 : 70 + 190 * (n / HOPS) ** 2.4)
  }
  hop(0)
}

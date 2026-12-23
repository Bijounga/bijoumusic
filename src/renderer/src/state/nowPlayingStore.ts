import { create } from 'zustand'
import { setSetting } from '../lib/settingsSync'
import { VISUALS, type Fit } from '../nowplaying/visuals'

const STORAGE_KEY = 'bijoumusic:now-playing'

interface Saved {
  visual: number
  matching: boolean
}

function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as { visual?: string; matching?: boolean }
    const visual = (VISUALS as readonly string[]).indexOf(raw.visual ?? '')
    return { visual: Math.max(0, visual), matching: raw.matching !== false || visual < 0 }
  } catch {
    return { visual: 0, matching: true }
  }
}

function save({ visual, matching }: Saved): void {
  try {
    // By name, so adding visuals later can't change which one was picked.
    setSetting(STORAGE_KEY, JSON.stringify({ visual: VISUALS[visual], matching }))
  } catch {
    // Non-fatal: worst case the choice doesn't survive a restart.
  }
}

interface NowPlayingState {
  /** The big picture covers the song list. */
  isOpen: boolean
  visual: number
  /** The song's mood chooses the visual, instead of the user. */
  matching: boolean
  toggle: () => void
  close: () => void
  pick: (visual: number) => void
  step: (direction: 1 | -1) => void
  /** While matching: a song came on, or what suits it changed. */
  follow: (trackId: number, fit: Fit) => void
  /** The "Match the mood" button: turns matching on, or moves to the next visual that fits. */
  match: (trackId: number, fit: Fit) => void
}

// Which of its visuals each song is on. A song that comes back gets the next one.
const turns = new Map<number, number>()
let lastTrackId = -1

export const useNowPlayingStore = create<NowPlayingState>((set, get) => ({
  isOpen: false,
  ...load(),

  toggle: () => set({ isOpen: !get().isOpen }),
  close: () => set({ isOpen: false }),

  pick: (visual) => {
    set({ visual, matching: false })
    save({ visual, matching: false })
  },

  step: (direction) => get().pick((get().visual + direction + VISUALS.length) % VISUALS.length),

  follow: (trackId, fit) => {
    const turn = turns.get(trackId)
    if (turn === undefined) turns.set(trackId, 0)
    else if (trackId !== lastTrackId) turns.set(trackId, turn + 1)
    lastTrackId = trackId
    const visual = fit.visuals[turns.get(trackId)! % fit.visuals.length]
    if (visual !== get().visual) set({ visual })
  },

  match: (trackId, fit) => {
    if (get().matching) turns.set(trackId, (turns.get(trackId) ?? 0) + 1)
    else save({ visual: get().visual, matching: true })
    lastTrackId = trackId
    set({ matching: true })
    get().follow(trackId, fit)
  }
}))

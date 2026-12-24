import { create } from 'zustand'
import { setSetting } from '../lib/settingsSync'
import { useFilterStore } from '../state/filterStore'
import { useThemeStore } from '../state/themeStore'

const STORAGE_KEY = 'bijoumusic:worlds'
const DRAWER_KEY = 'bijoumusic:worlds-drawer'

/** Which scene the user gave a tag, by the tag's name. */
type Picks = Record<string, string>

function load(): Picks {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Picks
  } catch {
    return {}
  }
}

/** Saved, and if that fails the choice just doesn't survive a restart. */
function save(key: string, value: string): void {
  try {
    setSetting(key, value)
  } catch {
    // Storage is full or blocked.
  }
}

function drawerWasOpen(): boolean {
  try {
    return localStorage.getItem(DRAWER_KEY) === 'open'
  } catch {
    return false
  }
}

interface WorldsState {
  /** The wall with every place is showing, instead of one of them. */
  home: boolean
  /** The place under the pointer, on the wall or in the row of small ones. */
  pointed: string | null
  /** The panel with folders, tags and the rest. It stays as it was left. */
  drawer: boolean
  picks: Picks
  /** To a place (null for all songs, 'none' for songs without a mood). */
  go: (tagId: number | 'none' | null) => void
  goHome: () => void
  /** From the wall to the list, with whatever is on it right now. */
  showList: () => void
  point: (id: string | null) => void
  setDrawer: (open: boolean) => void
  pick: (name: string, scene: string) => void
}

/** Set while this file itself changes the filters. */
let own = false

export const useWorldsStore = /* @__PURE__ */ create<WorldsState>((set, get) => ({
  home: true,
  pointed: null,
  drawer: drawerWasOpen(),
  picks: load(),
  go: (tagId) => {
    own = true
    useFilterStore.setState({
      activeView: 'library',
      selectedFolder: null,
      selectedProjectId: null,
      selectedTagIds: typeof tagId === 'number' ? [tagId] : [],
      withoutMood: tagId === 'none'
    })
    own = false
    set({ home: false, pointed: null })
  },
  goHome: () => {
    own = true
    useFilterStore.setState({
      activeView: 'library',
      selectedFolder: null,
      selectedProjectId: null,
      selectedTagIds: [],
      withoutMood: false,
      searchQuery: ''
    })
    own = false
    set({ home: true, pointed: null })
  },
  showList: () => {
    if (get().home && useThemeStore.getState().theme === 'worlds') set({ home: false, pointed: null })
  },
  point: (id) => {
    if (get().pointed !== id) set({ pointed: id })
  },
  setDrawer: (drawer) => {
    set({ drawer })
    save(DRAWER_KEY, drawer ? 'open' : 'closed')
  },
  pick: (name, scene) => {
    const picks = { ...get().picks, [name.toLowerCase()]: scene }
    set({ picks })
    save(STORAGE_KEY, JSON.stringify(picks))
  }
}))

const FILTERS = [
  'activeView', 'selectedFolder', 'selectedTagIds', 'selectedFavoriteLevel', 'selectedEnergyLevels',
  'searchQuery', 'minDurationSeconds', 'maxDurationSeconds', 'minBpm', 'maxBpm'
] as const
const isOff = (value: unknown): boolean =>
  value === null || value === 'library' || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && value.length === 0)

/** Searching or filtering from the wall opens the list with the results. */
export function followFilters(): () => void {
  return useFilterStore.subscribe((now, before) => {
    if (!own && FILTERS.some((name) => now[name] !== before[name] && !isOff(now[name]))) useWorldsStore.getState().showList()
  })
}

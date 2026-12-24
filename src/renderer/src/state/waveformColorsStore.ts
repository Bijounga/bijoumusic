import { create } from 'zustand'
import { setSetting } from '../lib/settingsSync'

const STORAGE_KEY = 'bijoumusic:waveformColors'

/** Where waveforms take their colors from: the song's cover, split into bass, mids and highs, or
 *  the plain waveform tinted by the song's tags. */
export type WaveformColors = 'cover' | 'tags'

function load(): WaveformColors {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'tags' ? 'tags' : 'cover'
  } catch {
    return 'cover'
  }
}

interface WaveformColorsState {
  colors: WaveformColors
  setColors: (colors: WaveformColors) => void
}

export const useWaveformColorsStore = create<WaveformColorsState>((set) => ({
  colors: load(),
  setColors: (colors) => {
    try {
      setSetting(STORAGE_KEY, colors)
    } catch {
      // Worst case the choice doesn't survive a restart.
    }
    set({ colors })
  }
}))

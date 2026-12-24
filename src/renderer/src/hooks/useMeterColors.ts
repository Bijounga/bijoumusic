import { useMemo } from 'react'
import type { Track } from '@shared/types'
import { useSongPalette } from '../audio/songLook'
import { cachedThemeColor } from '../lib/visualLoop'
import { layerColors, onLightBackground } from '../lib/waveLayers'
import { useThemeStore } from '../state/themeStore'
import { useWaveformColorsStore } from '../state/waveformColorsStore'
import { useTrackTagColors } from './useTrackTagColors'

export interface MeterColors {
  colors: string[]
  /** From bass to highs, instead of around in a circle. */
  ends: boolean
}

/** The colors for the meters next to the waveform, which are always the waveform's own: its bass,
 *  mids and highs, or the song's tags. `dimColor` is the theme color that tells if the meter is on
 *  something light. */
export function useMeterColors(track: Track | null, dimColor: '--waveform-dim' | '--row-waveform-dim'): MeterColors {
  const fromCover = useWaveformColorsStore((s) => s.colors === 'cover')
  const theme = useThemeStore((s) => s.theme)
  const palette = useSongPalette(fromCover ? track : null)
  const tagColors = useTrackTagColors(track?.id)
  return useMemo(
    () =>
      fromCover && palette
        ? { colors: layerColors(palette, onLightBackground(cachedThemeColor(dimColor))), ends: true }
        : { colors: fromCover ? [] : tagColors, ends: false },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fromCover, palette, tagColors, dimColor, theme]
  )
}

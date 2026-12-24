import { useEffect, useRef, type DependencyList, type RefObject } from 'react'
import type { Track } from '@shared/types'
import { levelsOf } from '../../audio/songLevels'
import { useRowLook, type SongLook } from '../../audio/songLook'
import { useCachedWaveformPeaks } from '../../audio/useCachedWaveformPeaks'
import { useTrackTagColors } from '../../hooks/useTrackTagColors'
import { waveformFillStyle } from '../../lib/tagColors'
import { drawLayers, layersOf, onLightBackground } from '../../lib/waveLayers'
import { paletteFrom } from '../../nowplaying/color'
import { useWaveformColorsStore } from '../../state/waveformColorsStore'
import { useWaveformIntensityStore } from '../../state/waveformIntensityStore'
import { useThemeStore } from '../../state/themeStore'
import styles from './TrackList.module.css'

const NO_TAGS: string[] = []
/** A row is so low that most songs would only be a thread in it. */
const TALL = 1.35

function themeColor(cssVar: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim()
}

type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void

/** A canvas that's drawn again whenever something in the picture changes, or the space it has. */
function useDrawing(draw: Draw | null, deps: DependencyList): RefObject<HTMLCanvasElement> {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !draw) return
    let drawn = 0
    const redraw = (): void => {
      const { clientWidth: width, clientHeight: height } = canvas
      if (width === drawn || height === 0) return
      drawn = width
      const dpr = window.devicePixelRatio || 1
      canvas.width = width * dpr
      canvas.height = height * dpr
      ctx.scale(dpr, dpr)
      draw(ctx, width, height)
    }
    redraw()
    const observer = new ResizeObserver(redraw)
    observer.observe(canvas)
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return canvasRef
}

/** The song's bass, mids and highs in the colors of its cover. */
function Colored({ track, look }: { track: Track; look: SongLook }): React.JSX.Element {
  const theme = useThemeStore((s) => s.theme)
  const canvasRef = useDrawing(
    (ctx, width, height) =>
      drawLayers(ctx, height, layersOf(levelsOf(look), width, TALL), {
        palette: paletteFrom(look.hues ?? null, track.id),
        onLight: onLightBackground(themeColor('--row-waveform-dim'))
      }),
    [look, track.id, theme]
  )

  return <canvas ref={canvasRef} className={styles.rowWaveformCanvas} />
}

/** One color, tinted by the song's tags where those are what colors the waveforms. */
function Plain({ track, tagged }: { track: Track; tagged: boolean }): React.JSX.Element {
  const peaks = useCachedWaveformPeaks(track)
  const allTagColors = useTrackTagColors(track.id)
  const tagColors = tagged ? allTagColors : NO_TAGS
  const intensity = useWaveformIntensityStore((s) => s.intensity)
  const theme = useThemeStore((s) => s.theme + s.tint)

  const canvasRef = useDrawing(peaks && ((ctx, width, height) => {
    ctx.fillStyle = waveformFillStyle(ctx, width, tagColors, themeColor('--row-waveform-dim'), intensity)

    // Downsample the full-resolution peaks to however many bars actually fit.
    const targetBars = Math.max(1, Math.floor(width / 2))
    const sourceBuckets = peaks.length / 2
    const step = sourceBuckets / targetBars
    const midY = height / 2

    for (let i = 0; i < targetBars; i++) {
      const start = Math.floor(i * step)
      const end = Math.max(start + 1, Math.floor((i + 1) * step))
      let min = 0
      let max = 0
      for (let j = start; j < end && j < sourceBuckets; j++) {
        const bMin = peaks[j * 2]
        const bMax = peaks[j * 2 + 1]
        if (bMin < min) min = bMin
        if (bMax > max) max = bMax
      }
      const barHeight = Math.max((max - min) * height * 0.5, 1)
      ctx.fillRect(i * 2, midY - barHeight / 2, 1, barHeight)
    }
  }), [peaks, tagColors, intensity, theme])

  if (!peaks) return <div className={styles.rowWaveformEmpty} />

  return <canvas ref={canvasRef} className={styles.rowWaveformCanvas} />
}

function RowWaveform({ track }: { track: Track }): React.JSX.Element {
  const fromCover = useWaveformColorsStore((s) => s.colors === 'cover')
  return fromCover ? <FromCover track={track} /> : <Plain track={track} tagged />
}

function FromCover({ track }: { track: Track }): React.JSX.Element {
  const placeRef = useRef<HTMLDivElement>(null)
  const look = useRowLook(track, placeRef)
  if (look) return <Colored track={track} look={look} />
  return (
    <div ref={placeRef} className={styles.rowWaveformEmpty}>
      {look === null && <Plain track={track} tagged={false} />}
    </div>
  )
}

export default RowWaveform

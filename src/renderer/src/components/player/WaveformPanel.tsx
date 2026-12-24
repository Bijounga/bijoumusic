import { useEffect, useMemo, useRef, useState } from 'react'
import { usePlaybackStore } from '../../state/playbackStore'
import { useWaveformPeaks } from '../../audio/useWaveformPeaks'
import { useWaveLook } from '../../audio/songLook'
import { usePreviewClipStore } from '../../state/previewClipStore'
import { useLibraryStore } from '../../state/libraryStore'
import { useTrackTagColors } from '../../hooks/useTrackTagColors'
import { mixColor, waveformFillStyle } from '../../lib/tagColors'
import { between, drawLayers, layerColors, layersOf, onLightBackground, outlineOf, type Layers } from '../../lib/waveLayers'
import type { Palette } from '../../nowplaying/color'
import { useWaveformColorsStore } from '../../state/waveformColorsStore'
import { useWaveformIntensityStore } from '../../state/waveformIntensityStore'
import { useThemeStore } from '../../state/themeStore'
import { useBookmarkStore } from '../../state/bookmarkStore'
import type { TrackBookmark } from '@shared/types'
import { audioEngine } from '../../audio/AudioEngine'
import { startVisualLoop } from '../../lib/visualLoop'
import { formatDuration } from '../../lib/format'
import styles from './WaveformPanel.module.css'

// Below this fraction of the timeline, a drag while drawing a range is treated as
// an accidental click rather than a deliberate (if tiny) selection.
const MIN_RANGE_DRAG_FRACTION = 0.005

const MIN_BAR_HEIGHT = 2
// While dragging, the visual playhead tracks the pointer every move, but the actual
// audio seek is throttled to this interval — seeking on literally every pointermove
// thrashes decode/output faster than audio can catch up and just produces silence;
// spacing seeks out this much gives the browser time to actually output a few
// frames each time, which is what makes the scrub audible.
const SCRUB_SEEK_THROTTLE_MS = 100
/** How long the outline of a new song takes to open up into its three layers. */
const OPEN_MS = 500

/** Reads live theme tokens rather than hardcoding colors, so a theme change (e.g.
 *  adjusting --accent) propagates here automatically without touching this file. */
function themeColor(cssVar: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim()
}

/** The same color with its alpha replaced; anything unparseable becomes fully
 *  transparent, which makes the gloss pass below a no-op. */
function withAlpha(color: string, alpha: number): string {
  const m = color.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i)
  return m ? `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alpha})` : 'rgba(0, 0, 0, 0)'
}

/** Aero glass-pill lighting painted onto the already-drawn bars only
 *  (source-atop): a bright sheen over the top half ending in a crisp edge just
 *  above the midline, a darker shade through the lower half, and a soft glow of
 *  reflected light along the very bottom. Every stop is a theme token, and flat
 *  themes set them all transparent. */
function applyGloss(ctx: CanvasRenderingContext2D, widthPx: number, heightPx: number): void {
  const top = themeColor('--waveform-gloss-top')
  const mid = themeColor('--waveform-gloss-mid')
  const shade = themeColor('--waveform-gloss-shade')
  const glow = themeColor('--waveform-gloss-glow')
  if ([top, mid, shade, glow].every((c) => c === 'transparent')) return

  const gradient = ctx.createLinearGradient(0, 0, 0, heightPx)
  gradient.addColorStop(0, top)
  gradient.addColorStop(0.47, mid)
  gradient.addColorStop(0.475, withAlpha(shade, 0))
  gradient.addColorStop(0.8, shade)
  gradient.addColorStop(1, glow)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-atop'
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, widthPx, heightPx)
  ctx.globalCompositeOperation = 'source-over'
}

function drawWaveform(
  canvas: HTMLCanvasElement,
  widthPx: number,
  heightPx: number,
  peaks: Float32Array,
  tagColors: string[],
  fallbackColor: string,
  alpha: number,
  tagIntensity: number,
  glossy = false
): void {
  const dpr = window.devicePixelRatio || 1
  canvas.width = widthPx * dpr
  canvas.height = heightPx * dpr
  canvas.style.width = `${widthPx}px`
  canvas.style.height = `${heightPx}px`

  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, widthPx, heightPx)
  ctx.globalAlpha = alpha
  ctx.fillStyle = waveformFillStyle(ctx, widthPx, tagColors, fallbackColor, tagIntensity)

  const bucketCount = peaks.length / 2
  if (themeColor('--waveform-shape') === 'skyline') {
    // Rounded bars standing on the bottom edge, so a picture above them stays in view.
    // Tag colors are lifted toward white, or the darker ones would sink into the picture.
    const lifted = tagColors.map((c) => mixColor(c, '#ffffff', 0.45))
    ctx.fillStyle = waveformFillStyle(ctx, widthPx, lifted, fallbackColor, tagIntensity)
    ctx.globalAlpha = alpha === 1 ? 1 : 0.9
    const count = Math.floor(widthPx / 5)
    const tallest = heightPx * 0.42
    ctx.beginPath()
    for (let i = 0; i < count; i++) {
      let peak = 0
      for (let j = Math.floor((i * bucketCount) / count); j < ((i + 1) * bucketCount) / count; j++) {
        peak = Math.max(peak, (peaks[j * 2 + 1] - peaks[j * 2]) / 2)
      }
      const tall = Math.max(4, peak ** 1.25 * tallest)
      ctx.roundRect(i * 5 + 1, heightPx - 8 - tall, 3, tall, 1.5)
    }
    ctx.fill()
    return
  }
  const barWidth = widthPx / bucketCount
  const midY = heightPx / 2

  for (let i = 0; i < bucketCount; i++) {
    const min = peaks[i * 2]
    const max = peaks[i * 2 + 1]
    // Guaranteed minimum visible height even in silence, so quiet sections read as
    // "quiet audio" rather than "no data".
    const barHeight = Math.max((max - min) * heightPx * 0.5, MIN_BAR_HEIGHT)
    const x = i * barWidth
    ctx.fillRect(x, midY - barHeight / 2, Math.max(barWidth - 1, 1), barHeight)
  }

  if (glossy) applyGloss(ctx, widthPx, heightPx)
}

/** The colored waveform, in its cover's colors. */
function drawColored(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  layers: Layers,
  palette: Palette,
  onLight: boolean,
  dim: boolean
): void {
  const dpr = window.devicePixelRatio || 1
  canvas.width = width * dpr
  canvas.height = height * dpr
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(dpr, dpr)
  drawLayers(ctx, height, layers, { palette, onLight, dim })
  if (!dim) applyGloss(ctx, width, height)
}

const NO_BOOKMARKS: TrackBookmark[] = []

function WaveformPanel(): React.JSX.Element {
  const currentTrack = usePlaybackStore((s) => s.currentTrack)
  const isPlaying = usePlaybackStore((s) => s.isPlaying)
  const seek = usePlaybackStore((s) => s.seek)
  const duration = usePlaybackStore((s) => s.duration)
  const { peaks, isLoading, failed } = useWaveformPeaks(currentTrack)
  const tagColors = useTrackTagColors(currentTrack?.id)
  const tagIntensity = useWaveformIntensityStore((s) => s.intensity)
  const setTagIntensity = useWaveformIntensityStore((s) => s.setIntensity)
  const theme = useThemeStore((s) => s.theme + s.tint)
  const colors = useWaveformColorsStore((s) => s.colors)
  const setColors = useWaveformColorsStore((s) => s.setColors)
  const look = useWaveLook(colors === 'cover' ? currentTrack : null)
  // The song whose outline is showing while it's being measured.
  const outlinedRef = useRef<Palette | null>(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const onLight = useMemo(() => onLightBackground(themeColor('--waveform-dim')), [theme])
  const bookmarks = useBookmarkStore((s) => (currentTrack ? s.bookmarksByTrack.get(currentTrack.id) : undefined)) ?? NO_BOOKMARKS

  const containerRef = useRef<HTMLDivElement>(null)
  const dimCanvasRef = useRef<HTMLCanvasElement>(null)
  const brightCanvasRef = useRef<HTMLCanvasElement>(null)
  const progressWrapRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)
  const isDraggingRef = useRef(false)
  const [isDragging, setIsDragging] = useState(false)
  const wasPlayingBeforeDragRef = useRef(false)
  const lastAudibleSeekRef = useRef(0)
  const hoverLineRef = useRef<HTMLDivElement>(null)
  const hoverTimeRef = useRef<HTMLDivElement>(null)
  const [isHovering, setIsHovering] = useState(false)

  const isDrawingRange = usePreviewClipStore((s) => s.isDrawingRange)
  const setTrackPreviewRange = useLibraryStore((s) => s.setTrackPreviewRange)
  const liveTracks = useLibraryStore((s) => s.tracks)
  const rangeOverlayRef = useRef<HTMLDivElement>(null)
  const isDrawingDragRef = useRef(false)
  const drawAnchorFractionRef = useRef(0)
  const [isDrawingDrag, setIsDrawingDrag] = useState(false)

  // Shows the track's already-saved in/out range (if any) on the waveform even
  // when not actively dragging one, so a range set earlier — via the Preview
  // popover's buttons or a keybind — is visible here too, not just while drawing.
  function showSavedRange(): void {
    const liveTrack = currentTrack ? liveTracks.find((t) => t.id === currentTrack.id) : null
    if (!liveTrack || duration <= 0 || liveTrack.previewStartSeconds === null || liveTrack.previewEndSeconds === null) {
      if (rangeOverlayRef.current) rangeOverlayRef.current.style.visibility = 'hidden'
      return
    }
    updateRangeOverlayVisual(liveTrack.previewStartSeconds / duration, liveTrack.previewEndSeconds / duration)
  }

  useEffect(() => {
    if (!isDrawingDragRef.current) showSavedRange()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack, liveTracks, duration])

  // The last song's waveform doesn't stay under a new one that takes a while.
  const levels = look?.levels ?? null
  const nothingYet = currentTrack !== null && !levels && (isLoading || failed)
  useEffect(() => {
    if (!nothingYet) return
    const timer = setTimeout(() => {
      for (const { current: canvas } of [dimCanvasRef, brightCanvasRef]) if (canvas) canvas.width = 0
    }, 150)
    return () => clearTimeout(timer)
  }, [nothingYet])

  // Static waveform, redrawn only when peaks change or the panel resizes — not on
  // every frame, which is what keeps this cheap.
  useEffect(() => {
    const container = containerRef.current
    const dimCanvas = dimCanvasRef.current
    const brightCanvas = brightCanvasRef.current
    if (!container || !dimCanvas || !brightCanvas) return
    if (colors === 'cover' ? !look || !(levels || peaks) : !peaks) return

    let opened = 1
    const redraw = (): void => {
      const width = container.clientWidth
      const height = container.clientHeight
      if (width === 0 || height === 0) return
      if (look) {
        const whole = levels ? layersOf(levels, width) : outlineOf(peaks!, width)
        const layers = opened < 1 && peaks ? between(outlineOf(peaks, width), whole, opened) : whole
        drawColored(dimCanvas, width, height, layers, look.palette, onLight, true)
        drawColored(brightCanvas, width, height, layers, look.palette, onLight, false)
      } else if (peaks) {
        // With tag colors to work with, the dim layer becomes a faded version of the
        // same gradient (rather than a flat theme color) so the two layers read as
        // "the track's own colors, dimmed" vs "lit up" instead of two unrelated hues.
        const dimAlpha = tagColors.length > 0 ? 0.4 : 1
        drawWaveform(dimCanvas, width, height, peaks, tagColors, themeColor('--waveform-dim'), dimAlpha, tagIntensity)
        drawWaveform(brightCanvas, width, height, peaks, tagColors, themeColor('--screen-accent'), 1, tagIntensity, true)
      }
      // The playhead is positioned in pixels, so re-place it for the new width
      // (matters while paused, when no frame loop is running to do it).
      if (!isDraggingRef.current) {
        const duration = audioEngine.getDuration()
        updatePlayheadVisual(duration > 0 ? Math.min(1, audioEngine.getCurrentTime() / duration) : 0)
      }
    }

    // A song that was just measured opens up from its outline.
    let stopOpening = (): void => {}
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (look && levels && outlinedRef.current === look.palette && !calm) {
      const start = performance.now()
      opened = 0
      stopOpening = startVisualLoop(() => {
        const t = Math.min(1, (performance.now() - start) / OPEN_MS)
        opened = 1 - (1 - t) ** 3
        redraw()
        if (t === 1) stopOpening()
      })
    }
    outlinedRef.current = look && !levels ? look.palette : null

    redraw()
    const resizeObserver = new ResizeObserver(redraw)
    resizeObserver.observe(container)
    return () => {
      stopOpening()
      resizeObserver.disconnect()
    }
  }, [colors, look, levels, onLight, peaks, tagColors, tagIntensity, theme])

  // Playhead progress: updates the clip width every animation frame by reading the
  // audio engine directly, bypassing React state entirely — this is what keeps the
  // moving progress edge smooth instead of causing a re-render per frame. The frame
  // loop only runs while playing; when paused, the audio element's timeupdate
  // (which also fires on every seek) keeps the playhead right without burning a
  // 60fps loop on a picture that isn't changing.
  useEffect(() => {
    if (!currentTrack) return

    const syncPlayhead = (): void => {
      if (isDraggingRef.current) return
      const duration = audioEngine.getDuration()
      const fraction = duration > 0 ? audioEngine.getCurrentTime() / duration : 0
      updatePlayheadVisual(Math.min(1, Math.max(0, fraction)))
    }
    syncPlayhead()
    const unsubscribe = audioEngine.onTimeUpdate(syncPlayhead)
    if (!isPlaying) return unsubscribe

    const stopLoop = startVisualLoop(syncPlayhead)
    return () => {
      stopLoop()
      unsubscribe()
    }
  }, [currentTrack, isPlaying])

  // Moves the played/unplayed boundary with transforms only — the clip wrapper
  // slides left while the bright canvas inside it slides right by the same amount,
  // so the waveform stays put and only the clip edge moves. Unlike resizing the
  // wrapper (the old approach), this never repaints the full-width waveform; the
  // GPU just re-composites the existing layers each frame.
  function updatePlayheadVisual(fraction: number): void {
    const width = containerRef.current?.clientWidth ?? 0
    const x = fraction * width
    if (progressWrapRef.current) progressWrapRef.current.style.transform = `translateX(${x - width}px)`
    if (brightCanvasRef.current) brightCanvasRef.current.style.transform = `translateX(${width - x}px)`
    if (playheadRef.current) playheadRef.current.style.transform = `translateX(${x}px) translateX(-50%)`
  }

  function fractionFromClientX(clientX: number): number {
    const container = containerRef.current
    if (!container) return 0
    const rect = container.getBoundingClientRect()
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
  }

  function updateRangeOverlayVisual(fromFraction: number, toFraction: number): void {
    if (!rangeOverlayRef.current) return
    const start = Math.min(fromFraction, toFraction)
    const end = Math.max(fromFraction, toFraction)
    rangeOverlayRef.current.style.visibility = 'visible'
    rangeOverlayRef.current.style.left = `${start * 100}%`
    rangeOverlayRef.current.style.width = `${(end - start) * 100}%`
  }

  // Press-and-drag anywhere on the panel scrubs — not just the playhead handle.
  // While dragging, playback is forced on (temporarily, if it was paused) and
  // throttled so seeking actually produces audible sound instead of silence, then
  // restored to whatever state it was in before the drag started.
  //
  // Right-click-drag always draws a range, regardless of the isDrawingRange
  // toggle — a quicker path than switching modes first for a one-off range.
  // The toggle still exists so left-click can draw ranges repeatedly without
  // holding down the right button each time.
  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>): void {
    if (!currentTrack) return
    const duration = audioEngine.getDuration()
    if (!(duration > 0)) return

    const isRightClick = event.button === 2
    if (isDrawingRange || isRightClick) {
      isDrawingDragRef.current = true
      setIsDrawingDrag(true)
      const fraction = fractionFromClientX(event.clientX)
      drawAnchorFractionRef.current = fraction
      updateRangeOverlayVisual(fraction, fraction)
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }

    if (event.button !== 0) return

    isDraggingRef.current = true
    setIsDragging(true)
    wasPlayingBeforeDragRef.current = !audioEngine.isPaused()
    if (audioEngine.isPaused()) audioEngine.play()
    event.currentTarget.setPointerCapture(event.pointerId)

    const fraction = fractionFromClientX(event.clientX)
    updatePlayheadVisual(fraction)
    seek(fraction * duration)
    lastAudibleSeekRef.current = Date.now()
  }

  function updateHoverVisual(fraction: number, duration: number): void {
    if (hoverLineRef.current) hoverLineRef.current.style.left = `${fraction * 100}%`
    if (hoverTimeRef.current) {
      hoverTimeRef.current.textContent = formatDuration(fraction * duration)
      hoverTimeRef.current.style.left = `${fraction * 100}%`
      // Centered normally, but clamped inward near either edge so the label never
      // runs off the panel.
      const edgeOffset = fraction < 0.05 ? '0%' : fraction > 0.95 ? '-100%' : '-50%'
      hoverTimeRef.current.style.transform = `translateX(${edgeOffset})`
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>): void {
    if (!currentTrack) return
    const duration = audioEngine.getDuration()
    if (!(duration > 0)) return

    const fraction = fractionFromClientX(event.clientX)

    if (isDrawingDragRef.current) {
      updateRangeOverlayVisual(drawAnchorFractionRef.current, fraction)
      return
    }

    updateHoverVisual(fraction, duration)

    if (!isDraggingRef.current) return
    updatePlayheadVisual(fraction)

    const now = Date.now()
    if (now - lastAudibleSeekRef.current >= SCRUB_SEEK_THROTTLE_MS) {
      seek(fraction * duration)
      lastAudibleSeekRef.current = now
    }
  }

  function handlePointerEnter(): void {
    setIsHovering(true)
  }

  function handlePointerLeave(): void {
    setIsHovering(false)
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>): void {
    if (isDrawingDragRef.current) {
      isDrawingDragRef.current = false
      setIsDrawingDrag(false)
      event.currentTarget.releasePointerCapture(event.pointerId)

      const duration = audioEngine.getDuration()
      if (currentTrack && duration > 0) {
        const fraction = fractionFromClientX(event.clientX)
        const anchor = drawAnchorFractionRef.current
        if (Math.abs(fraction - anchor) >= MIN_RANGE_DRAG_FRACTION) {
          const start = Math.min(anchor, fraction) * duration
          const end = Math.max(anchor, fraction) * duration
          void window.api.updateTrackPreviewRange(currentTrack.id, start, end)
          setTrackPreviewRange(currentTrack.id, start, end)
        } else {
          // Just a click: put back whatever range was there.
          showSavedRange()
        }
      }
      return
    }

    if (!isDraggingRef.current) return
    isDraggingRef.current = false
    setIsDragging(false)
    event.currentTarget.releasePointerCapture(event.pointerId)

    const duration = audioEngine.getDuration()
    if (duration > 0) {
      // Final seek isn't throttled, so release always lands exactly where you let go.
      const fraction = fractionFromClientX(event.clientX)
      updatePlayheadVisual(fraction)
      seek(fraction * duration)
    }

    if (!wasPlayingBeforeDragRef.current) audioEngine.pause()
  }

  return (
    <div
      className={`${styles.panel} ${isDrawingRange ? styles.panelDrawing : ''}`}
      data-colored={look ? (onLight ? 'on light' : 'on dark') : undefined}
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onContextMenu={(event) => event.preventDefault()}
    >
      {!currentTrack && <div className={styles.hint}>Select a track to see its waveform</div>}
      {nothingYet && isLoading && <div className={styles.hint}>Generating waveform…</div>}
      {nothingYet && failed && <div className={styles.hint}>Couldn't load this file's audio</div>}
      <canvas ref={dimCanvasRef} className={styles.canvasLayer} />
      <div ref={progressWrapRef} className={styles.progressWrap}>
        <canvas ref={brightCanvasRef} className={styles.canvasLayer} />
      </div>
      {bookmarks.length > 0 &&
        duration > 0 &&
        bookmarks.map((b) => (
          <div key={b.id} className={styles.bookmark} style={{ left: `${Math.min(100, (b.positionSeconds / duration) * 100)}%` }}>
            {b.label && <span className={styles.bookmarkLabel}>{b.label}</span>}
          </div>
        ))}
      <div
        ref={rangeOverlayRef}
        className={`${styles.rangeOverlay} ${isDrawingDrag ? styles.rangeOverlayDrawing : ''}`}
      />
      {currentTrack && (
        <>
          <div
            ref={hoverLineRef}
            className={`${styles.hoverLine} ${isHovering && !isDragging ? styles.hoverVisible : ''}`}
          />
          <div
            ref={hoverTimeRef}
            className={`${styles.hoverTime} ${isHovering && !isDragging ? styles.hoverVisible : ''}`}
          />
        </>
      )}
      {currentTrack && (
        <div ref={playheadRef} className={`${styles.playhead} ${isDragging ? styles.playheadDragging : ''}`}>
          <div className={styles.playheadHandle} />
        </div>
      )}
      {currentTrack && (
        <div
          className={`${styles.colorControl} ${isHovering ? styles.colorControlVisible : ''}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.stopPropagation()}
        >
          {look && levels && (
            <span className={styles.legend}>
              {layerColors(look.palette, onLight).map((color, i) => (
                <span key={i}>
                  <i style={{ background: color }} />
                  {['Bass', 'Mids', 'Highs'][i]}
                </span>
              ))}
            </span>
          )}
          {colors === 'tags' && tagColors.length > 0 && (
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(tagIntensity * 100)}
              title={`Tag color strength: ${Math.round(tagIntensity * 100)}%`}
              onChange={(e) => setTagIntensity(Number(e.target.value) / 100)}
            />
          )}
          <span className={styles.colorChoice} role="group" aria-label="Waveform colors">
            <button
              aria-pressed={colors === 'cover'}
              title="Bass, mids and highs, in the colors of the song's cover"
              onClick={() => setColors('cover')}
            >
              Cover
            </button>
            <button
              aria-pressed={colors === 'tags'}
              title="The plain waveform, in the colors of the song's tags"
              onClick={() => setColors('tags')}
            >
              Tags
            </button>
          </span>
        </div>
      )}
    </div>
  )
}

export default WaveformPanel

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Track } from '@shared/types'
import type { Levels } from '../../audio/songLevels'
import { measuredLevels } from '../../audio/songLook'
import { loadAlbumArt } from '../../audio/useAlbumArt'
import { useWaveformPeaks } from '../../audio/useWaveformPeaks'
import { useTrackTagColors } from '../../hooks/useTrackTagColors'
import type { Palette } from '../../nowplaying/color'
import { landOf, sceneryFor, strataOf } from '../../nowplaying/horizon'
import { paintTheme, tintOf } from '../../nowplaying/litTheme'
import { buildSong } from '../../nowplaying/song'
import { HORIZON_SCENE, SMALL, createStage, type Stage } from '../../nowplaying/stage'
import { useLibraryStore } from '../../state/libraryStore'
import { useNowPlayingStore } from '../../state/nowPlayingStore'
import { usePlaybackStore } from '../../state/playbackStore'
import { useTagStore } from '../../state/tagStore'
import { useThemeStore } from '../../state/themeStore'
import { useWaveformColorsStore } from '../../state/waveformColorsStore'
import { useWaveformIntensityStore } from '../../state/waveformIntensityStore'
import styles from './LiveBackdrop.module.css'

function Backdrop({ track }: { track: Track }): React.JSX.Element {
  const covered = useNowPlayingStore((s) => s.isOpen)
  const current = useLibraryStore((s) => s.tracks.find((t) => t.id === track.id)) ?? track
  const { bpm } = current
  const allTags = useTagStore((s) => s.tags)
  const tagIds = useTagStore((s) => s.trackTags.get(track.id))
  const tags = useMemo(() => allTags.filter((t) => tagIds?.has(t.id)).map((t) => t.name), [allTags, tagIds])
  const tagColors = useTrackTagColors(track.id)
  const strength = useWaveformIntensityStore((s) => s.intensity)
  const fromCover = useWaveformColorsStore((s) => s.colors === 'cover')
  const { peaks } = useWaveformPeaks(track)
  const land = useMemo(() => (peaks ? landOf(peaks) : null), [peaks])

  const hostRef = useRef<HTMLDivElement>(null)
  const glowRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const lightRef = useRef<() => void>(() => {})
  const [colors, setColors] = useState<Palette | null>(null)
  const [heard, setHeard] = useState<{ id: number; levels: Levels } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const latest = useRef({ current, tags, bpm })
  latest.current = { current, tags, bpm }

  useEffect(() => {
    const { dataset } = document.documentElement
    dataset.scene = covered ? 'off' : 'on'
    if (covered) return
    const canvas = document.createElement('canvas')
    hostRef.current!.prepend(canvas)
    canvasRef.current = canvas
    // Without the scene, the waveform itself has to show.
    const without = (): void => {
      dataset.scene = 'none'
    }
    stageRef.current = createStage(canvas, {
      onLost: () => setAttempt((n) => n + 1),
      onBroken: without,
      onSmall: () => lightRef.current()
    })
    if (!stageRef.current) without()
    return () => {
      stageRef.current?.dispose()
      stageRef.current = null
      canvas.remove()
      delete dataset.scene
    }
  }, [attempt, covered])

  useEffect(() => {
    let wanted = true
    void (async () => {
      const { current: song, tags: t, bpm: b } = latest.current
      const art = await loadAlbumArt(song).catch(() => null)
      const built = await buildSong(song, t, b, art)
      if (!wanted) return
      paintTheme(built.palette)
      setColors(built.palette)
      if (built.levels) setHeard({ id: song.id, levels: built.levels })
      stageRef.current?.setSong(built)
    })()
    const timer = setTimeout(async () => {
      const levels = await measuredLevels(latest.current.current)
      if (!wanted || !levels) return
      setHeard((h) => (h?.id === track.id ? h : { id: track.id, levels }))
      stageRef.current?.update({ levels })
    }, 1200)
    return () => {
      wanted = false
      clearTimeout(timer)
    }
  }, [track.id, attempt, covered])

  const strata = useMemo(
    () => (fromCover && heard?.id === track.id ? strataOf(heard.levels) : null),
    [fromCover, heard, track.id]
  )
  useEffect(() => {
    if (!land || !colors) return
    stageRef.current?.setLand(land, tintOf(fromCover ? [] : tagColors, strength, colors), strata)
    stageRef.current?.setVisual(HORIZON_SCENE)
  }, [land, colors, fromCover, tagColors, strength, strata, attempt, covered])

  // Where the scene is. The sharp part starts under the panes and runs to the bottom of the window;
  // the small copy covers the whole window and is what shines through the panes.
  const scenery = sceneryFor(tags, track.id)
  useEffect(() => {
    if (covered) return
    const place = (): void => {
      const screen = document.querySelector('[data-screen]')!.getBoundingClientRect()
      const top = Math.max(0, Math.round(screen.top - 26))
      hostRef.current!.style.top = `${top}px`
      glowRef.current!.width = SMALL[0]
      glowRef.current!.height = SMALL[1]
      stageRef.current?.setHorizon({
        window: [innerWidth, innerHeight],
        part: [0, 0, innerWidth, innerHeight - top],
        water: Math.round(innerHeight - screen.bottom + screen.height * 0.13),
        unit: screen.height,
        scenery
      })
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(document.querySelector('[data-screen]')!)
    observer.observe(document.body)
    return () => observer.disconnect()
  }, [covered, attempt, scenery])

  useEffect(() => {
    const soft = document.createElement('canvas')
    soft.width = SMALL[0]
    soft.height = SMALL[1]
    const x = soft.getContext('2d')!
    lightRef.current = () => {
      const source = canvasRef.current
      const out = glowRef.current?.getContext('2d')
      if (!source || !out) return
      const [w, h] = SMALL
      x.globalCompositeOperation = 'copy'
      x.filter = 'blur(2.5px) saturate(1.25)'
      x.drawImage(source, 0, source.height - h, w, h, 0, 0, w, h)
      // A ceiling on the brightness, so the panes stay readable over a bright sky, and then the
      // sky's own color back on top of it, which the ceiling had grayed.
      const ceiling = out.createLinearGradient(0, 0, 0, h)
      ceiling.addColorStop(0, '#5a5a62')
      ceiling.addColorStop(0.7, '#80808a')
      out.globalCompositeOperation = 'copy'
      out.drawImage(soft, 0, 0)
      out.globalCompositeOperation = 'darken'
      out.fillStyle = ceiling
      out.fillRect(0, 0, w, h)
      out.globalCompositeOperation = 'color'
      out.drawImage(soft, 0, 0)
    }
  }, [])

  return (
    <div className={styles.room} hidden={covered} aria-hidden="true">
      <canvas ref={glowRef} className={styles.glow} />
      <div ref={hostRef} className={styles.stage} />
    </div>
  )
}

function LiveBackdrop(): React.JSX.Element | null {
  const live = useThemeStore((s) => s.theme === 'limelight')
  const track = usePlaybackStore((s) => s.currentTrack)
  return live && track ? <Backdrop track={track} /> : null
}
export default LiveBackdrop

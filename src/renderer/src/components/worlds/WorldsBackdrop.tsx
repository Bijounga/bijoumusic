import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Track } from '@shared/types'
import { measuredLevels } from '../../audio/songLook'
import { loadAlbumArt } from '../../audio/useAlbumArt'
import { useWaveformPeaks } from '../../audio/useWaveformPeaks'
import { useTrackTagColors } from '../../hooks/useTrackTagColors'
import { landOf } from '../../nowplaying/horizon'
import { paintTheme, tintOf } from '../../nowplaying/litTheme'
import { buildSong } from '../../nowplaying/song'
import { useLibraryStore } from '../../state/libraryStore'
import { useNowPlayingStore } from '../../state/nowPlayingStore'
import { usePlaybackStore } from '../../state/playbackStore'
import { useTagStore } from '../../state/tagStore'
import { useThemeStore } from '../../state/themeStore'
import { useWaveformIntensityStore } from '../../state/waveformIntensityStore'
import { placeOfTrack, useHere, usePlaces } from '../../worlds/places'
import type { Scene } from '../../worlds/scenes'
import { createTheatre, onStage, type Theatre } from '../../worlds/theatre'
import { useWorldsStore } from '../../worlds/worldsStore'
import styles from './Worlds.module.css'

/** Gives the theatre the playing song: its cover, its beat, and its waveform as land. */
function Song({ track, theatre, scene }: { track: Track; theatre: Theatre; scene: Scene }): null {
  const current = useLibraryStore((s) => s.tracks.find((t) => t.id === track.id)) ?? track
  const { bpm } = current
  const tagColors = useTrackTagColors(track.id)
  const strength = useWaveformIntensityStore((s) => s.intensity)
  const { peaks } = useWaveformPeaks(track)
  const land = useMemo(() => (peaks ? landOf(peaks) : null), [peaks])
  const latest = useRef({ current, bpm })
  latest.current = { current, bpm }

  useEffect(() => {
    let wanted = true
    void (async () => {
      const { current: song, bpm: b } = latest.current
      const art = await loadAlbumArt(song).catch(() => null)
      const built = await buildSong(song, [], b, art)
      if (wanted) theatre.setSong(built)
    })()
    const timer = setTimeout(() => {
      void measuredLevels(latest.current.current).then((levels) => wanted && levels && theatre.update({ levels }))
    }, 1200)
    return () => {
      wanted = false
      clearTimeout(timer)
    }
  }, [track.id, theatre])

  useEffect(() => {
    if (bpm) theatre.update({ bpm })
  }, [bpm, theatre])

  // The place's own light comes first here; the song's tags only color it a little.
  useEffect(() => {
    if (land) theatre.setLand(land, tintOf(tagColors, strength * 0.45, scene.colors))
  }, [land, tagColors, strength, scene, theatre])
  return null
}

function Backdrop(): React.JSX.Element {
  const places = usePlaces()
  const here = useHere(places)
  const home = useWorldsStore((s) => s.home)
  const pointed = useWorldsStore((s) => s.pointed)
  const drawer = useWorldsStore((s) => s.drawer)
  const track = usePlaybackStore((s) => s.currentTrack)
  const tagIds = useTagStore((s) => (track ? s.trackTags.get(track.id) : undefined))
  const covered = useNowPlayingStore((s) => s.isOpen) && track !== null
  // All songs together look like the mood of the one that plays; everywhere else the place decides.
  const lives = track ? placeOfTrack(places, tagIds) : null
  const scene = home || here.id === 'all' ? (lives?.scene ?? places.byId.get('all')!.scene) : here.scene

  const hostRef = useRef<HTMLDivElement>(null)
  const glowRef = useRef<HTMLCanvasElement>(null)
  const [theatre, setTheatre] = useState<Theatre | null>(null)
  const [attempt, setAttempt] = useState(0)

  useLayoutEffect(() => {
    const canvas = document.createElement('canvas')
    hostRef.current!.append(canvas)
    const made = createTheatre(canvas, glowRef.current!, () => setAttempt((n) => n + 1))
    document.documentElement.dataset.scene = made ? 'on' : 'none'
    setTheatre(made)
    return () => {
      made?.dispose()
      canvas.remove()
      delete document.documentElement.dataset.scene
    }
  }, [attempt])

  useLayoutEffect(() => {
    theatre?.set({ home, here: here.id, scene, places: places.list, pointed, song: track !== null, covered })
  }, [theatre, home, here.id, scene, places, pointed, track !== null, covered])

  useLayoutEffect(() => onStage.changed(), [drawer])

  useEffect(() => paintTheme(scene.colors), [scene])

  // The land and the open sky come and go, and change size with the window.
  useEffect(() => {
    if (!theatre) return
    const observer = new ResizeObserver(() => onStage.changed())
    observer.observe(document.body)
    for (const at of ['[data-screen]', '[data-sky]']) {
      const el = document.querySelector(at)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [theatre, home, covered, track !== null])

  return (
    <div className={styles.pictures} aria-hidden="true">
      <canvas ref={glowRef} className={styles.glow} />
      <div ref={hostRef} />
      {theatre && track && <Song track={track} theatre={theatre} scene={scene} />}
    </div>
  )
}

function WorldsBackdrop(): React.JSX.Element | null {
  return useThemeStore((s) => s.theme === 'worlds') ? <Backdrop /> : null
}

export default WorldsBackdrop

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Track } from '@shared/types'
import { measuredLevels } from '../../audio/songLook'
import { loadAlbumArt } from '../../audio/useAlbumArt'
import { useTransportControls } from '../../hooks/useTransportControls'
import { css } from '../../nowplaying/color'
import { buildSong, clock, withoutExtension } from '../../nowplaying/song'
import { createStage, type Stage } from '../../nowplaying/stage'
import { VISUALS, fitsFor, headStyle } from '../../nowplaying/visuals'
import { useKeybindStore } from '../../state/keybindStore'
import { useLibraryStore } from '../../state/libraryStore'
import { useNowPlayingStore } from '../../state/nowPlayingStore'
import { usePlaybackStore } from '../../state/playbackStore'
import { useRatingStore } from '../../state/ratingStore'
import { useTagStore } from '../../state/tagStore'
import { NextTrackIcon, PauseIcon, PlayIcon, PreviousTrackIcon } from '../player/TransportIcons'
import styles from './NowPlayingView.module.css'

/** The controls fade away after this long without the mouse moving. */
const REST_MS = 3000
/** Songs that are skipped right away aren't worth measuring. */
const MEASURE_AFTER_MS = 1200

interface Props {
  track: Track
  visibleTracks: Track[]
}

/** The visuals: a big picture over the song list that moves with whatever is playing. The player
 *  below stays as it is; in full screen, where it's covered, a small one takes its place. */
function NowPlayingView({ track, visibleTracks }: Props): React.JSX.Element {
  const { visual, matching, pick, step, follow, match, close } = useNowPlayingStore()
  const isPlaying = usePlaybackStore((s) => s.isPlaying)

  // The playing track is a copy from when it started; its tempo and tags may have changed since.
  const current = useLibraryStore((s) => s.tracks.find((t) => t.id === track.id)) ?? track
  const { bpm, loudnessRms } = current
  const allTags = useTagStore((s) => s.tags)
  const tagIds = useTagStore((s) => s.trackTags.get(track.id))
  const tags = useMemo(() => allTags.filter((t) => tagIds?.has(t.id)).map((t) => t.name), [allTags, tagIds])
  const energy = useRatingStore((s) => s.ratings.get(track.id)?.energyLevel ?? null)
  const fit = useMemo(() => fitsFor({ tags, bpm, loudnessRms, energy }), [tags, bpm, loudnessRms, energy])

  const fitKey = fit.visuals.join()
  useEffect(() => {
    if (matching) follow(track.id, fit)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id, matching, fitKey, follow])

  /* ---------- the picture ---------- */

  const rootRef = useRef<HTMLElement>(null)
  const pictureRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const shownSong = useRef(-1)
  // Bumped to start over after the graphics card was reset.
  const [attempt, setAttempt] = useState(0)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    const canvas = document.createElement('canvas')
    pictureRef.current!.append(canvas)
    const stage = createStage(canvas, {
      onLost: () => setAttempt((n) => n + 1),
      onBroken: (broken) => setProblem(`${VISUALS[broken]} can't be drawn on this computer. The others may still work.`)
    })
    stageRef.current = stage
    shownSong.current = -1
    if (!stage) setProblem("The visuals can't be drawn on this computer.")
    return () => {
      stage?.dispose()
      stageRef.current = null
      canvas.remove()
    }
  }, [attempt])

  const latest = useRef({ track: current, tags, bpm, visual })
  latest.current = { track: current, tags, bpm, visual }

  useEffect(() => {
    let wanted = true
    const show = async (): Promise<void> => {
      const { track: song, tags: songTags, bpm: tempo } = latest.current
      const art = await loadAlbumArt(song).catch(() => null)
      const built = await buildSong(song, songTags, tempo, art)
      if (!wanted || !stageRef.current) return
      const accent = built.palette.main
      rootRef.current?.style.setProperty('--np-accent', css([0.52, Math.max(0.1, accent[1]), accent[2]]))
      stageRef.current.setSong(built)
      shownSong.current = song.id
      stageRef.current.setVisual(latest.current.visual)
      stageRef.current.update({ tags: latest.current.tags, bpm: latest.current.bpm ?? 0 })
    }
    void show()
    const timer = setTimeout(() => {
      // Without them (an unreadable file), the visuals go by ear alone.
      void measuredLevels(latest.current.track).then((levels) => wanted && levels && stageRef.current?.update({ levels }))
    }, MEASURE_AFTER_MS)
    return () => {
      wanted = false
      clearTimeout(timer)
    }
  }, [track.id, attempt])

  // A new song brings its visual along with it, above; this is for everything after that.
  useEffect(() => {
    setProblem(null)
    if (shownSong.current === track.id) stageRef.current?.setVisual(visual)
  }, [visual, track.id])
  useEffect(() => {
    if (shownSong.current === track.id) stageRef.current?.update({ tags, bpm: bpm ?? 0 })
  }, [tags, bpm, track.id])

  /* ---------- full screen, menu and keys ---------- */

  const [full, setFull] = useState(() => document.fullscreenElement !== null)
  const leftFullAt = useRef(0)
  useEffect(() => {
    const onChange = (): void => {
      if (!document.fullscreenElement) leftFullAt.current = performance.now()
      setFull(document.fullscreenElement !== null)
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      if (document.fullscreenElement) void document.exitFullscreen()
    }
  }, [])
  // The whole page, not just this view, so the quick search still opens on top.
  const toggleFull = useCallback((): void => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen().catch(() => {})
  }, [])

  const [menuOpen, setMenuOpen] = useState(false)
  const pickerRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!menuOpen) return
    pickerRef.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus()
    const onPointerDown = (event: PointerEvent): void => {
      if (!pickerRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [menuOpen])

  const keys = useRef<(event: KeyboardEvent) => void>(() => {})
  keys.current = (event) => {
    const { isCapturingKeybind, binds } = useKeybindStore.getState()
    const target = event.target as HTMLElement
    if (isCapturingKeybind || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return
    if (event.code === 'Escape') {
      if (menuOpen) {
        setMenuOpen(false)
        menuButtonRef.current?.focus()
      } else if (document.fullscreenElement) void document.exitFullscreen()
      // The same key press that left full screen shouldn't close the view as well, and neither
      // should one that is meant for a menu of the player below or a window on top.
      else if (performance.now() - leftFullAt.current > 400 && !document.querySelector('[class*="_popover_"], [class*="_overlay_"], [class*="_backdrop_"]')) close()
      return
    }
    if (event.ctrlKey || event.altKey || event.metaKey || binds.some((bind) => bind.key === event.code)) return
    if (event.code === 'KeyF') toggleFull()
    else if (event.code === 'KeyV') step(event.shiftKey ? -1 : 1)
    else if (event.code === 'KeyM') match(track.id, fit)
  }
  useEffect(() => {
    // Early, so an open menu elsewhere is still there to be seen.
    const onKeyDown = (event: KeyboardEvent): void => keys.current(event)
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  function onMenuKeyDown(event: React.KeyboardEvent): void {
    if (event.key === 'Escape') return
    // Arrows, Space and Enter belong to the menu here, not to the player.
    event.stopPropagation()
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=menuitemradio]')]
    const at = items.indexOf(document.activeElement as HTMLElement)
    const move = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (move === undefined || at < 0) return
    event.preventDefault()
    items[(at + move + items.length) % items.length].focus()
  }

  /* ---------- controls that get out of the way ---------- */

  const [resting, setResting] = useState(false)
  const restTimer = useRef<ReturnType<typeof setTimeout>>()
  const wake = useCallback((): void => {
    setResting(false)
    clearTimeout(restTimer.current)
    restTimer.current = setTimeout(() => setResting(true), REST_MS)
  }, [])
  useEffect(() => {
    wake()
    return () => clearTimeout(restTimer.current)
  }, [wake, visual, track.id, full])
  const hidden = resting && isPlaying && !menuOpen && !problem

  const head = headStyle(visual)
  const folder = current.folderPath.split(/[\\/]/).filter(Boolean).pop()

  return (
    <section
      ref={rootRef}
      className={`${styles.stage} ${full ? styles.full : ''} ${hidden ? styles.resting : ''}`}
      aria-label="Visuals"
      onMouseMove={wake}
      onMouseDown={wake}
      onFocus={wake}
    >
      <div ref={pictureRef} className={styles.picture} onDoubleClick={toggleFull} />
      {head !== 'none' && (
        <div className={`${styles.head} ${head === 'chip' ? styles.headChip : ''}`}>
          {folder && <span>{folder}</span>}
          <b>{withoutExtension(current.filename)}</b>
        </div>
      )}
      {problem && <p className={styles.problem}>{problem}</p>}

      <div className={styles.corner}>
        <button
          className={styles.round}
          onClick={toggleFull}
          aria-label={full ? 'Leave full screen' : 'Full screen'}
          title={full ? 'Leave full screen (F)' : 'Full screen (F, or double-click the picture)'}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d={full ? 'M7.5 3v4.5H3M12.5 3v4.5H17M7.5 17v-4.5H3M12.5 17v-4.5H17' : 'M3 7.5V3h4.5M17 7.5V3h-4.5M3 12.5V17h4.5M17 12.5V17h-4.5'} />
          </svg>
        </button>
        <button className={styles.round} onClick={close} aria-label="Back to the song list" title="Back to the song list (Esc)">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M4.5 4.5l11 11M15.5 4.5l-11 11" />
          </svg>
        </button>
      </div>

      <div className={styles.controls}>
        {full && <FullScreenPlayer visibleTracks={visibleTracks} />}
        <div ref={pickerRef} className={styles.picker}>
          <button className={styles.round} onClick={() => step(-1)} aria-label="Previous visual" title="Previous visual (Shift + V)">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M12 5l-5 5 5 5" />
            </svg>
          </button>
          <button
            ref={menuButtonRef}
            className={styles.name}
            onClick={() => setMenuOpen((open) => !open)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            title="Show all visuals"
          >
            <b>{VISUALS[visual]}</b>
            <span aria-live="polite">{matching ? fit.why : 'You picked this one'}</span>
          </button>
          <button className={styles.round} onClick={() => step(1)} aria-label="Next visual" title="Next visual (V)">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M8 5l5 5-5 5" />
            </svg>
          </button>
          {menuOpen && (
            <div className={styles.menu} role="menu" aria-label="Visuals" onKeyDown={onMenuKeyDown}>
              {VISUALS.map((name, i) => (
                <button
                  key={name}
                  role="menuitemradio"
                  aria-checked={i === visual}
                  onClick={() => {
                    pick(i)
                    setMenuOpen(false)
                  }}
                >
                  {name}
                  {fit.visuals.includes(i) && <i title="Suits this song">fits</i>}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          className={styles.match}
          aria-pressed={matching}
          onClick={() => match(track.id, fit)}
          title={
            matching
              ? 'On: each song gets a visual that suits its mood. Press for another one that fits (M)'
              : "Let each song's mood choose the visual (M)"
          }
        >
          Match the mood
        </button>
      </div>
    </section>
  )
}

/** Full screen covers the player, so the basics come along. */
function FullScreenPlayer({ visibleTracks }: { visibleTracks: Track[] }): React.JSX.Element {
  const isPlaying = usePlaybackStore((s) => s.isPlaying)
  const currentTime = usePlaybackStore((s) => s.currentTime)
  const duration = usePlaybackStore((s) => s.duration)
  const togglePlayPause = usePlaybackStore((s) => s.togglePlayPause)
  const seek = usePlaybackStore((s) => s.seek)
  const { next, previous, hasNext } = useTransportControls(visibleTracks)

  return (
    <div className={styles.player}>
      <button className={styles.round} onClick={previous} aria-label="Previous track" title="Previous track">
        <PreviousTrackIcon size={18} />
      </button>
      <button className={styles.round} onClick={togglePlayPause} aria-label={isPlaying ? 'Pause' : 'Play'} title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}>
        {isPlaying ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
      </button>
      <button className={styles.round} onClick={next} disabled={!hasNext} aria-label="Next track" title="Next track">
        <NextTrackIcon size={18} />
      </button>
      <span className={styles.time}>
        {clock(currentTime)} / {clock(duration)}
      </span>
      <div
        className={styles.progress}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          if (duration > 0) seek(((event.clientX - box.left) / box.width) * duration)
        }}
        title="Jump to a place in the song"
      >
        <span style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }} />
      </div>
    </div>
  )
}

export default NowPlayingView

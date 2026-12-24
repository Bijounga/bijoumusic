import { usePlaybackStore } from '../../state/playbackStore'
import { useVisibleTracks } from '../../state/useVisibleTracks'
import { useTransportControls } from '../../hooks/useTransportControls'
import { useAuditionStore } from '../../state/auditionStore'
import { useAutoplayStore } from '../../state/autoplayStore'
import { useShuffleStore } from '../../state/shuffleStore'
import { useNowPlayingStore } from '../../state/nowPlayingStore'
import { formatBpm, formatDuration } from '../../lib/format'
import { useLibraryStore } from '../../state/libraryStore'
import SongTools from './SongTools'
import VolumeControl from './VolumeControl'
import PlaybackSpeedControl from './PlaybackSpeedControl'
import AlbumArt from './AlbumArt'
import PlaybackProgressRing from './PlaybackProgressRing'
import ScrollingText from '../common/ScrollingText'
import { RepeatIcon, SkimIcon, VisualsIcon } from '../common/ActionIcons'
import { PlayIcon, PauseIcon, PreviousTrackIcon, NextTrackIcon, ShuffleIcon } from './TransportIcons'
import styles from './NowPlayingBar.module.css'

interface NowPlayingBarProps {
  /** False where the song's name, tags and tools are shown somewhere else (the Worlds theme). */
  tools?: boolean
}

function NowPlayingBar({ tools = true }: NowPlayingBarProps): React.JSX.Element {
  const currentTrack = usePlaybackStore((s) => s.currentTrack)
  // The playing track is a copy from when it started; the tempo may be worked out after that.
  const currentBpm = useLibraryStore((s) => (currentTrack ? (s.tracks.find((t) => t.id === currentTrack.id)?.bpm ?? null) : null))
  const isPlaying = usePlaybackStore((s) => s.isPlaying)
  const currentTime = usePlaybackStore((s) => s.currentTime)
  const duration = usePlaybackStore((s) => s.duration)
  const togglePlayPause = usePlaybackStore((s) => s.togglePlayPause)
  const visibleTracks = useVisibleTracks()
  const { next, previous, hasNext } = useTransportControls(visibleTracks)
  const auditionEnabled = useAuditionStore((s) => s.enabled)
  const toggleAudition = useAuditionStore((s) => s.toggle)
  const autoplayEnabled = useAutoplayStore((s) => s.enabled)
  const toggleAutoplay = useAutoplayStore((s) => s.toggle)
  const shuffleEnabled = useShuffleStore((s) => s.enabled)
  const toggleShuffle = useShuffleStore((s) => s.toggle)
  const visualsOpen = useNowPlayingStore((s) => s.isOpen)
  const toggleVisuals = useNowPlayingStore((s) => s.toggle)

  return (
    <div className={styles.bar} data-tools={tools}>
      <button
        className={styles.artBtn}
        disabled={!currentTrack}
        onClick={toggleVisuals}
        aria-label={visualsOpen ? 'Close the visuals' : 'Open the visuals'}
        title={visualsOpen ? 'Back to the song list' : 'Visuals: a big picture that moves with the song'}
      >
        <AlbumArt track={currentTrack} />
      </button>

      <div className={styles.transportCluster}>
        <button
          className={styles.transportBtn}
          disabled={!currentTrack}
          onClick={previous}
          aria-label="Previous track"
          title="Previous track (press twice quickly to go back a track)"
        >
          <PreviousTrackIcon size={22} />
        </button>
        <PlaybackProgressRing size={70}>
          <button
            className={styles.playButton}
            disabled={!currentTrack}
            onClick={() => togglePlayPause()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <PauseIcon size={26} /> : <PlayIcon size={26} />}
          </button>
        </PlaybackProgressRing>
        <button
          className={styles.transportBtn}
          disabled={!currentTrack || !hasNext}
          onClick={next}
          aria-label="Next track"
          title="Next track"
        >
          <NextTrackIcon size={22} />
        </button>
        <button
          className={`${styles.transportBtn} ${shuffleEnabled ? styles.transportBtnActive : ''}`}
          onClick={() => toggleShuffle()}
          aria-label="Shuffle"
          title={shuffleEnabled ? 'Shuffle on — Next picks a random track' : 'Shuffle off — Next steps in order'}
        >
          <ShuffleIcon size={21} />
        </button>
      </div>

      {currentTrack && (
        <span className={styles.time}>
          <span>
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </span>
          {currentBpm === null ? (
            <span className={styles.bpmPending}>BPM …</span>
          ) : (
            formatBpm(currentBpm) && <span className={styles.bpm}>{formatBpm(currentBpm)}</span>
          )}
        </span>
      )}

      <div className={styles.trackInfo}>
        {currentTrack ? (
          <ScrollingText text={currentTrack.filename} scroll className={styles.trackName} />
        ) : (
          <span className={`${styles.trackName} ${styles.trackNameEmpty}`}>Nothing playing</span>
        )}
        {currentTrack && (
          <span className={styles.trackFolder}>{currentTrack.folderPath || '(root)'}</span>
        )}
      </div>

      <button
        className={`${styles.auditionBtn} ${styles.visualsBtn} ${visualsOpen ? styles.visualsBtnOpen : ''}`}
        disabled={!currentTrack}
        onClick={toggleVisuals}
        aria-pressed={visualsOpen}
        title={visualsOpen ? 'Back to the song list (Esc)' : 'Visuals: a big picture that moves with the song'}
      >
        <VisualsIcon size={16} />
        Visuals
      </button>

      <div className={styles.controls}>
        {tools && <SongTools track={currentTrack} />}
        <button
          className={`${styles.auditionBtn} ${autoplayEnabled ? styles.auditionBtnActive : ''}`}
          onClick={() => toggleAutoplay()}
          aria-label="Keep playing"
          title={
            autoplayEnabled
              ? 'Keep playing is on — the next track starts automatically when one ends'
              : 'Keep playing — automatically start the next track when one ends'
          }
        >
          <RepeatIcon />
        </button>
        <button
          className={`${styles.auditionBtn} ${auditionEnabled ? styles.auditionBtnActive : ''}`}
          onClick={() => toggleAudition()}
          aria-label="Audition"
          title={
            auditionEnabled
              ? 'Audition on — each track auto-advances after 10s'
              : 'Audition: skim the list quickly, auto-advancing every 10s'
          }
        >
          <SkimIcon />
        </button>
        <PlaybackSpeedControl />
        <VolumeControl />
      </div>
    </div>
  )
}

export default NowPlayingBar

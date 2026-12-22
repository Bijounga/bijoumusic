import { useEffect, useMemo, useState } from 'react'
import type { BuildUpApplyItem, BuildUpKind, BuildUpResult, BuildUpScan, BuildUpSpan } from '@shared/types'
import { usePlaybackStore } from '../../state/playbackStore'
import { useLibraryStore } from '../../state/libraryStore'
import { useTagStore } from '../../state/tagStore'
import { useBookmarkStore } from '../../state/bookmarkStore'
import { formatDuration } from '../../lib/format'
import styles from './BuildUpsModal.module.css'

const KINDS: { kind: BuildUpKind; label: string; hint: string }[] = [
  { kind: 'slow', label: 'Slow Build', hint: 'The whole song grows, from small to big.' },
  { kind: 'moment', label: 'Build Moment', hint: 'A climb into something big, somewhere in the song.' }
]

const LEAD_IN_SECONDS = 2

const spanOf = (r: BuildUpResult, kind: BuildUpKind): BuildUpSpan | null => (kind === 'slow' ? r.slow : r.moment)
const isTagged = (r: BuildUpResult, kind: BuildUpKind): boolean => (kind === 'slow' ? r.hasSlowTag : r.hasMomentTag)
const keyOf = (r: BuildUpResult, kind: BuildUpKind): string => `${kind}:${r.trackIds[0]}`

/** The song's loudness as a small filled shape, with the build picked out. Click to play from there. */
function LoudnessShape({
  result,
  span,
  onPlayFrom
}: {
  result: BuildUpResult
  span: BuildUpSpan
  onPlayFrom: (seconds: number) => void
}): React.JSX.Element {
  const last = result.curve.length - 1
  const path = `M0,100 ${result.curve.map((v, i) => `L${(i / last) * 100},${100 - v * 96}`).join(' ')} L100,100 Z`
  const left = (span.startSeconds / result.durationSeconds) * 100
  const width = ((span.endSeconds - span.startSeconds) / result.durationSeconds) * 100
  return (
    <svg
      className={styles.shape}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        onPlayFrom(((e.clientX - rect.left) / rect.width) * result.durationSeconds)
      }}
    >
      <rect className={styles.shapeSpan} x={left} y={0} width={width} height={100} />
      <path className={styles.shapeFill} d={path} />
    </svg>
  )
}

/** "Find builds": looks through the library's loudness shapes for songs that build up,
 *  shows what it found to listen to and tick, and tags only what's ticked. */
function BuildUpsModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  const [scan, setScan] = useState<BuildUpScan | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [kind, setKind] = useState<BuildUpKind>('slow')
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [addBookmarks, setAddBookmarks] = useState(true)
  const [applying, setApplying] = useState(false)
  const [doneNote, setDoneNote] = useState<string | null>(null)

  const currentTrackId = usePlaybackStore((s) => s.currentTrack?.id ?? null)
  const isPlaying = usePlaybackStore((s) => s.isPlaying)

  useEffect(() => {
    let cancelled = false
    const stopProgress = window.api.onBuildUpsProgress((done, total) => setProgress({ done, total }))
    window.api
      .findBuildUps()
      .then((found) => {
        if (cancelled) return
        setScan(found)
        const sure = new Set<string>()
        for (const r of found.results) {
          for (const { kind: k } of KINDS) if (spanOf(r, k)?.confident && !isTagged(r, k)) sure.add(keyOf(r, k))
        }
        setTicked(sure)
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : String(err)))
    return () => {
      cancelled = true
      stopProgress()
    }
  }, [])

  useEffect(() => {
    function handleEscape(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  const byKind = useMemo(() => {
    const lists: Record<BuildUpKind, BuildUpResult[]> = { slow: [], moment: [] }
    for (const { kind: k } of KINDS) {
      lists[k] = (scan?.results ?? [])
        .filter((r) => spanOf(r, k) !== null)
        .sort((a, b) => {
          const x = spanOf(a, k)!
          const y = spanOf(b, k)!
          return Number(y.confident) - Number(x.confident) || y.score - x.score
        })
    }
    return lists
  }, [scan])

  const list = byKind[kind]
  const untagged = list.filter((r) => !isTagged(r, kind))

  function setAll(which: 'all' | 'sure' | 'none'): void {
    const next = new Set(ticked)
    for (const r of untagged) {
      if (which === 'all' || (which === 'sure' && spanOf(r, kind)!.confident)) next.add(keyOf(r, kind))
      else next.delete(keyOf(r, kind))
    }
    setTicked(next)
  }

  function toggle(key: string): void {
    const next = new Set(ticked)
    if (!next.delete(key)) next.add(key)
    setTicked(next)
  }

  function playFrom(r: BuildUpResult, seconds: number): void {
    const track = useLibraryStore.getState().tracks.find((t) => t.id === r.trackIds[0])
    if (!track) return
    const player = usePlaybackStore.getState()
    if (player.currentTrack?.id !== track.id) player.playTrack(track)
    else if (!player.isPlaying) player.togglePlayPause()
    player.seek(seconds)
  }

  async function apply(): Promise<void> {
    const items: BuildUpApplyItem[] = []
    for (const r of scan?.results ?? []) {
      for (const { kind: k } of KINDS) {
        const span = spanOf(r, k)
        if (!span || isTagged(r, k) || !ticked.has(keyOf(r, k))) continue
        const bookmark = k === 'moment' && addBookmarks ? { startSeconds: span.startSeconds, endSeconds: span.endSeconds } : null
        items.push({ trackIds: r.trackIds, kind: k, bookmark })
      }
    }
    setApplying(true)
    try {
      await window.api.applyBuildUps(items)
      await Promise.all([useTagStore.getState().loadAll(), useBookmarkStore.getState().loadAll()])
      const count = (k: BuildUpKind): number => items.filter((i) => i.kind === k).length
      setDoneNote(`Tagged ${count('slow')} as Slow Build and ${count('moment')} as Build Moment.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setApplying(false)
    }
  }

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.panel} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h2 className={styles.title}>Find builds</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {error && <p className={styles.error}>⚠ {error}</p>}

        {!scan && !error && (
          <p className={styles.note}>
            Looking at how loud each song gets…{' '}
            {progress ? `${progress.done.toLocaleString()} of ${progress.total.toLocaleString()}` : ''}
          </p>
        )}

        {doneNote && (
          <>
            <p className={styles.done}>✓ {doneNote}</p>
            <p className={styles.note}>Both tags are in the Shape section of your tags, so you can filter by them.</p>
            <button className={styles.applyBtn} onClick={onClose}>
              Close
            </button>
          </>
        )}

        {scan && !doneNote && (
          <>
            <div className={styles.tabs}>
              {KINDS.map(({ kind: k, label }) => (
                <button key={k} className={`${styles.tab} ${k === kind ? styles.tabOn : ''}`} onClick={() => setKind(k)}>
                  {label} ({byKind[k].length})
                </button>
              ))}
            </div>
            <div className={styles.toolbar}>
              <span className={styles.note}>{KINDS.find((k) => k.kind === kind)!.hint} The clearest ones are ticked.</span>
              <span className={styles.ticks}>
                Tick
                <button className={styles.link} onClick={() => setAll('sure')}>
                  clearest
                </button>
                <button className={styles.link} onClick={() => setAll('all')}>
                  all
                </button>
                <button className={styles.link} onClick={() => setAll('none')}>
                  none
                </button>
              </span>
            </div>

            <div className={styles.list}>
              {list.length === 0 && <p className={styles.note}>None found.</p>}
              {list.map((r) => {
                const span = spanOf(r, kind)!
                const key = keyOf(r, kind)
                const tagged = isTagged(r, kind)
                const playing = isPlaying && currentTrackId !== null && r.trackIds.includes(currentTrackId)
                return (
                  <div key={key} className={styles.row}>
                    <input
                      type="checkbox"
                      checked={tagged || ticked.has(key)}
                      disabled={tagged}
                      onChange={() => toggle(key)}
                      aria-label={`Tag ${r.filename}`}
                    />
                    <button
                      className={styles.play}
                      title={playing ? 'Pause' : 'Play the build'}
                      aria-label={playing ? 'Pause' : 'Play the build'}
                      onClick={() =>
                        playing
                          ? usePlaybackStore.getState().togglePlayPause()
                          : playFrom(r, Math.max(0, span.startSeconds - LEAD_IN_SECONDS))
                      }
                    >
                      {playing ? '❚❚' : '▶'}
                    </button>
                    <div className={styles.names} onClick={() => !tagged && toggle(key)}>
                      <span className={styles.name} title={r.filename}>
                        {r.filename}
                      </span>
                      <span className={styles.folder}>
                        {r.folderPath || '(root)'}
                        {tagged && ' · already tagged'}
                      </span>
                    </div>
                    <LoudnessShape result={r} span={span} onPlayFrom={(seconds) => playFrom(r, seconds)} />
                    <span className={styles.times}>
                      {formatDuration(span.startSeconds)} → {formatDuration(span.endSeconds)}
                    </span>
                  </div>
                )
              })}
            </div>

            <div className={styles.footer}>
              <div>
                <label className={styles.checkboxRow}>
                  <input type="checkbox" checked={addBookmarks} onChange={(e) => setAddBookmarks(e.target.checked)} />
                  Bookmark where each Build Moment starts and peaks
                </label>
                <p className={styles.small}>
                  {scan.checked.toLocaleString()} songs checked.
                  {scan.noWaveform > 0 &&
                    ` ${scan.noWaveform.toLocaleString()} don't have a waveform yet, so they weren't. Try again later to include them.`}
                </p>
              </div>
              <button className={styles.applyBtn} disabled={ticked.size === 0 || applying} onClick={() => void apply()}>
                {applying ? 'Tagging…' : `Add ${ticked.size} tag${ticked.size === 1 ? '' : 's'}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default BuildUpsModal

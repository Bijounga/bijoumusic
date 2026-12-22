import { ipcMain } from 'electron'
import { IpcChannels } from '@shared/ipcChannels'
import type { BuildUpApplyItem, BuildUpKind, BuildUpResult, BuildUpScan } from '@shared/types'
import { listTracks, updateTrackDuration, type TrackRow } from '../db/repositories/tracksRepo'
import { listLibraryRoots } from '../db/repositories/libraryRootsRepo'
import { addTrackTag, createTag, findTagByName, listAllTrackTagAssignments } from '../db/repositories/tagsRepo'
import { createTagGroup, listTagGroups } from '../db/repositories/tagGroupsRepo'
import { addBookmark, listAllBookmarks } from '../db/repositories/bookmarksRepo'
import { getDb } from '../db/database'
import { disabledFolderCheck } from '../disabledFolders'
import { readDurationSeconds } from '../audioDuration'
import { readCachedPeaks } from '../waveform/waveformCache'
import { energySteps, findBuildUps, type FoundBuild } from '../waveform/buildUps'
import { requestSync } from '../sync/syncService'

// "Find build-ups": looks through the stored waveforms for songs that build, and applies
// the ones the user ticked. Two tags of their own, deliberately not the tagger's
// "Build-Up" tag — that one is a mood and says nothing about loudness (see buildUps.ts).

const TAG_NAMES: Record<BuildUpKind, string> = { slow: 'Slow Build', moment: 'Build Moment' }
const TAG_GROUP = 'Shape'
const MOMENT_START_LABEL = 'Build starts'
const MOMENT_PEAK_LABEL = 'Build peaks'

/** A bookmark up to this long before a build still belongs to it. */
const SAME_BUILD_SECONDS = 8
const READ_AT_ONCE = 24
const CURVE_POINTS = 90

/** Sound effect folders are left out: a riser or a whoosh "builds" by definition. */
const isSfxPath = (rootName: string, folderPath: string): boolean =>
  [rootName, ...folderPath.split(/[\\/]/)].some((part) => /^(sfx|sound ?effects?|sfxs)$/i.test(part.trim()))

function toCurve(peaks: Float32Array, durationSeconds: number): number[] {
  const energy = energySteps(peaks, durationSeconds)
  const curve: number[] = []
  for (let i = 0; i < CURVE_POINTS; i++) {
    const from = Math.floor((i / CURVE_POINTS) * energy.length)
    const to = Math.max(from + 1, Math.floor(((i + 1) / CURVE_POINTS) * energy.length))
    const part = energy.slice(from, to)
    curve.push(Math.sqrt(part.reduce((a, b) => a + b, 0) / Math.max(1, part.length)))
  }
  const max = Math.max(...curve, 1e-6)
  return curve.map((v) => Math.round((v / max) * 100) / 100)
}

const strip = ({ startSeconds, endSeconds, riseDb, confident, score }: FoundBuild): FoundBuild => ({
  startSeconds,
  endSeconds,
  riseDb: Math.round(riseDb),
  confident,
  score
})

async function scanForBuildUps(onProgress: (done: number, total: number) => void): Promise<BuildUpScan> {
  const isOff = disabledFolderCheck()
  const rootNames = new Map(listLibraryRoots().map((r) => [r.id, r.name]))

  // The same audio filed in two folders is one result that tags both copies.
  const byHash = new Map<string, TrackRow[]>()
  for (const row of listTracks()) {
    if (isOff(row.library_root_id, row.folder_path)) continue
    if (isSfxPath(rootNames.get(row.library_root_id) ?? '', row.folder_path)) continue
    byHash.set(row.content_hash, [...(byHash.get(row.content_hash) ?? []), row])
  }

  const tagged: Record<BuildUpKind, Set<number>> = { slow: new Set(), moment: new Set() }
  const assignments = listAllTrackTagAssignments()
  for (const kind of ['slow', 'moment'] as const) {
    const tagId = findTagByName(TAG_NAMES[kind])?.id
    for (const a of assignments) if (a.tag_id === tagId) tagged[kind].add(a.track_id)
  }

  const bookmarkedStarts = new Map<number, number[]>()
  for (const b of listAllBookmarks()) {
    if (b.label === MOMENT_START_LABEL) bookmarkedStarts.set(b.track_id, [...(bookmarkedStarts.get(b.track_id) ?? []), b.position_seconds])
  }
  // A tagged song can still have a build that wasn't found (or wasn't ticked) last time.
  // If its builds were bookmarked, the bookmarks say which ones are dealt with.
  const isMomentDone = (trackIds: number[], { startSeconds, endSeconds }: FoundBuild): boolean =>
    trackIds.every((id) => {
      if (!tagged.moment.has(id)) return false
      const starts = bookmarkedStarts.get(id)
      return !starts || starts.some((s) => s > startSeconds - SAME_BUILD_SECONDS && s < endSeconds)
    })

  const songs = [...byHash.values()]
  const results: BuildUpResult[] = []
  let checked = 0
  let noWaveform = 0
  let done = 0

  async function look(copies: TrackRow[]): Promise<void> {
    const row = copies[0]
    const peaks = await readCachedPeaks(row.content_hash)
    if (!peaks) {
      noWaveform++
      return
    }
    let duration = copies.find((c) => c.duration_seconds !== null)?.duration_seconds ?? null
    if (duration === null) {
      duration = await readDurationSeconds(row.current_path)
      if (duration === null) return
      for (const copy of copies) updateTrackDuration(copy.id, duration)
    }
    checked++
    const { slow, moments } = findBuildUps(peaks, duration)
    if (!slow && moments.length === 0) return
    const trackIds = copies.map((c) => c.id)
    results.push({
      trackIds,
      filename: row.filename,
      folderPath: row.folder_path,
      durationSeconds: duration,
      curve: toCurve(peaks, duration),
      slow: slow && strip(slow),
      moments: moments.map((m) => ({ ...strip(m), intro: m.intro, done: isMomentDone(trackIds, m) })),
      hasSlowTag: trackIds.every((id) => tagged.slow.has(id))
    })
  }

  for (let i = 0; i < songs.length; i += READ_AT_ONCE) {
    const batch = songs.slice(i, i + READ_AT_ONCE)
    await Promise.all(batch.map(look))
    done += batch.length
    onProgress(done, songs.length)
  }
  return { results, checked, noWaveform }
}

function tagIdFor(kind: BuildUpKind): number {
  const existing = findTagByName(TAG_NAMES[kind])
  if (existing) return existing.id
  const group = listTagGroups().find((g) => g.name.toLowerCase() === TAG_GROUP.toLowerCase()) ?? createTagGroup(TAG_GROUP)
  return createTag(TAG_NAMES[kind], group.id).id
}

export function registerBuildUpsIpc(): void {
  ipcMain.handle(IpcChannels.findBuildUps, (event): Promise<BuildUpScan> => {
    return scanForBuildUps((done, total) => {
      if (!event.sender.isDestroyed()) event.sender.send(IpcChannels.buildUpsProgress, done, total)
    })
  })

  ipcMain.handle(IpcChannels.applyBuildUps, (_event, items: BuildUpApplyItem[]): void => {
    getDb().transaction(() => {
      const bookmarks = listAllBookmarks()
      const addOnce = (trackId: number, seconds: number, label: string): void => {
        if (bookmarks.some((b) => b.track_id === trackId && b.label === label && Math.abs(b.position_seconds - seconds) < 1)) return
        addBookmark(trackId, seconds, label)
      }
      for (const item of items) {
        const tagId = tagIdFor(item.kind)
        for (const trackId of item.trackIds) {
          addTrackTag(trackId, tagId)
          if (item.bookmark) {
            addOnce(trackId, item.bookmark.startSeconds, MOMENT_START_LABEL)
            addOnce(trackId, item.bookmark.endSeconds, MOMENT_PEAK_LABEL)
          }
        }
      }
    })()
    requestSync('scan')
  })
}

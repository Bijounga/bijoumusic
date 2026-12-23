import type { Stats } from 'fs'
import { readdir, stat, access } from 'fs/promises'
import { join, relative, extname, basename, dirname } from 'path'
import { getDb } from '../db/database'
import { computePartialHash } from './fileIdentity'
import {
  findTrackByPath,
  findTracksByHash,
  insertTrack,
  listTrackFileInfo,
  touchTrackSeen,
  moveTrack,
  updateTrackContent,
  markMissingExcept,
  markMissingExceptInFolder,
  type NewTrack
} from '../db/repositories/tracksRepo'
import { importExternalTags } from './externalTagsImporter'
import { disabledFolderCheck, trackIdsInDisabledFolders } from '../disabledFolders'

const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg'])

// Looking a file up is mostly waiting (on the disk, or on Google Drive), so several are
// asked about at once.
const STAT_BATCH = 24
// Every progress message makes the window redraw its "Scanning…" text; a few a second
// is all anyone can read.
const PROGRESS_EVERY_MS = 150

export interface ScanProgress {
  scanned: number
  total: number
  currentFile: string
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

async function walk(dir: string, isOff: (dir: string) => boolean, out: string[] = []): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!isOff(full)) await walk(full, isOff, out)
    } else if (AUDIO_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
      out.push(full)
    }
  }
  return out
}

type PendingWrite =
  | { kind: 'touch'; id: number }
  | { kind: 'update'; id: number; contentHash: string; size: number; mtime: number }
  | { kind: 'move'; id: number; filePath: string; folderPath: string; filename: string }
  | { kind: 'insert'; track: NewTrack }

export interface ScanOutcome {
  added: number
  moved: number
  updated: number
  unchanged: number
  missing: number
  externalTagsApplied: number
  externalTagsCreated: number
  /** Ids of tracks freshly inserted by this scan (not touched/updated/moved) —
   *  lets a caller that just dropped exactly one known-new file into a folder
   *  (e.g. right after a download) identify its resulting track without any
   *  string-matching against a path from an external source. That matters
   *  because a path round-tripped through a spawned process's stdout (as a
   *  downloader's reported output path is) isn't guaranteed to reproduce
   *  non-ASCII characters identically to how Node's own fs calls encode them —
   *  concretely, yt-dlp sanitizes ":"/"|" etc. in titles into Unicode fullwidth
   *  lookalikes, and that exact byte sequence didn't survive its trip through
   *  stdout, so a filename-string match against it silently found nothing. */
  insertedTrackIds: number[]
}

interface ScannedFiles {
  pending: PendingWrite[]
  /** Songs found exactly as the library already has them: nothing to write. */
  unchangedIds: number[]
  added: number
  moved: number
  updated: number
  unchanged: number
}

/** The actual per-file identity/diff logic — shared between a full-root scan and
 *  a single-folder scan, which differ only in which files get walked and how the
 *  resulting "everything else is missing" pass is scoped. */
async function scanFiles(
  files: string[],
  rootPath: string,
  libraryRootId: number,
  onProgress?: (progress: ScanProgress) => void
): Promise<ScannedFiles> {
  let added = 0
  let moved = 0
  let updated = 0
  let unchanged = 0

  // The file-system walk (stat, hashing) is unavoidably async and dominates wall
  // clock time regardless, but the actual database writes were each committing
  // individually — fine for a few hundred files, ruinous for a library that just
  // grew by several thousand small SFX clips (every insert was its own disk
  // commit). So writes are only *decided* here; they're collected and applied in
  // one transaction below instead of as they're found.
  const pending: PendingWrite[] = []
  const unchangedIds: number[] = []

  // Read in one go: asking the database about each file separately is what made a
  // rescan of a big library keep the app busy for many seconds.
  const knownByPath = new Map(listTrackFileInfo(libraryRootId).map((row) => [row.current_path, row]))
  let batch: Stats[] = []
  let lastProgressAt = 0

  for (let i = 0; i < files.length; i++) {
    const filePath = files[i]
    const now = Date.now()
    if (now - lastProgressAt >= PROGRESS_EVERY_MS || i === files.length - 1) {
      lastProgressAt = now
      onProgress?.({ scanned: i + 1, total: files.length, currentFile: filePath })
    }

    if (i % STAT_BATCH === 0) batch = await Promise.all(files.slice(i, i + STAT_BATCH).map((file) => stat(file)))
    const stats = batch[i % STAT_BATCH]
    const known = knownByPath.get(filePath)
    if (known && known.is_missing === 0 && known.file_size_bytes === stats.size && known.file_mtime === stats.mtimeMs) {
      unchangedIds.push(known.id)
      unchanged++
      continue
    }

    const folderPath = relative(rootPath, dirname(filePath))
    const filename = basename(filePath)
    const extension = extname(filePath).toLowerCase()

    // A row already owns this exact path — either it's unchanged, or its content
    // was edited in place. Either way we update that row rather than touching
    // current_path, so we never risk colliding with the path's own UNIQUE constraint.
    // (Not in the list above: it may still belong to a different library folder.)
    const existingByPath = known ?? findTrackByPath(filePath)
    if (existingByPath) {
      if (existingByPath.file_size_bytes === stats.size && existingByPath.file_mtime === stats.mtimeMs) {
        pending.push({ kind: 'touch', id: existingByPath.id })
        unchanged++
      } else {
        const contentHash = await computePartialHash(filePath, stats.size)
        pending.push({ kind: 'update', id: existingByPath.id, contentHash, size: stats.size, mtime: stats.mtimeMs })
        updated++
      }
      continue
    }

    // No row at this path yet — see whether this content is a known track that moved
    // here. A hash match alone isn't enough: if every row sharing this hash still has
    // its own path present on disk, this is a genuine second copy (the user keeps the
    // same track filed under two folders), not a move — it needs its own row rather
    // than stealing an existing one, or the earlier copy would silently disappear.
    // Checked against the real filesystem (not just this scan's own file list) so this
    // holds even when the two copies fall under different roots or separate scans.
    const contentHash = await computePartialHash(filePath, stats.size)
    const candidates = findTracksByHash(contentHash)
    let orphan: (typeof candidates)[number] | undefined
    for (const candidate of candidates) {
      if (!(await pathExists(candidate.current_path))) {
        orphan = candidate
        break
      }
    }

    if (orphan) {
      pending.push({ kind: 'move', id: orphan.id, filePath, folderPath, filename })
      moved++
      continue
    }

    pending.push({
      kind: 'insert',
      track: {
        library_root_id: libraryRootId,
        content_hash: contentHash,
        current_path: filePath,
        filename,
        folder_path: folderPath,
        extension,
        duration_seconds: null,
        file_size_bytes: stats.size,
        file_mtime: stats.mtimeMs
      }
    })
    added++
  }

  return { pending, unchangedIds, added, moved, updated, unchanged }
}

interface CommitResult {
  /** Every track seen this scan (touched, updated, moved, or inserted). */
  ids: number[]
  /** Just the ones that are genuinely new rows. */
  insertedIds: number[]
}

/** Commits the writes scanFiles decided on — the caller applies whichever
 *  "everything else is missing" scope actually matches what it walked. */
function commitScannedFiles({ pending, unchangedIds }: ScannedFiles): CommitResult {
  if (pending.length === 0) return { ids: unchangedIds, insertedIds: [] }
  return getDb().transaction((writes: PendingWrite[]) => {
    const ids: number[] = [...unchangedIds]
    const insertedIds: number[] = []
    for (const write of writes) {
      switch (write.kind) {
        case 'touch':
          touchTrackSeen(write.id)
          ids.push(write.id)
          break
        case 'update':
          updateTrackContent(write.id, write.contentHash, write.size, write.mtime)
          ids.push(write.id)
          break
        case 'move':
          moveTrack(write.id, write.filePath, write.folderPath, write.filename)
          ids.push(write.id)
          break
        case 'insert': {
          const id = insertTrack(write.track)
          ids.push(id)
          insertedIds.push(id)
          break
        }
      }
    }
    return { ids, insertedIds }
  })(pending)
}

function countMissing(libraryRootId: number): number {
  const row = getDb()
    .prepare('SELECT COUNT(*) as c FROM tracks WHERE library_root_id = ? AND is_missing = 1')
    .get(libraryRootId) as { c: number }
  return row.c
}

/** Says whether a folder (by its full path) has been turned off by the user. */
function folderOffCheck(libraryRootId: number, rootPath: string): (dir: string) => boolean {
  const isOff = disabledFolderCheck()
  return (dir) => isOff(libraryRootId, relative(rootPath, dir))
}

/** What scanning a turned-off folder comes to: nothing looked at, nothing changed. */
const NOTHING_SCANNED: ScanOutcome = {
  added: 0,
  moved: 0,
  updated: 0,
  unchanged: 0,
  missing: 0,
  externalTagsApplied: 0,
  externalTagsCreated: 0,
  insertedTrackIds: []
}

export async function scanLibraryRoot(
  libraryRootId: number,
  rootPath: string,
  onProgress?: (progress: ScanProgress) => void
): Promise<ScanOutcome> {
  const isOff = folderOffCheck(libraryRootId, rootPath)
  if (isOff(rootPath)) return NOTHING_SCANNED

  const files = await walk(rootPath, isOff)
  const scanned = await scanFiles(files, rootPath, libraryRootId, onProgress)
  const { ids, insertedIds } = commitScannedFiles(scanned)
  // Songs in turned-off folders weren't looked for, which is not the same as gone.
  markMissingExcept(libraryRootId, [...ids, ...trackIdsInDisabledFolders(libraryRootId)])

  // After the track rows exist (inserts above are committed), so a track newly
  // added by this very scan can still pick up its sidecar tags in the same pass
  // rather than needing a second scan.
  const externalTags = await importExternalTags(rootPath, isOff)

  return {
    added: scanned.added,
    moved: scanned.moved,
    updated: scanned.updated,
    unchanged: scanned.unchanged,
    missing: countMissing(libraryRootId),
    externalTagsApplied: externalTags.tagAssignmentsAdded,
    externalTagsCreated: externalTags.tagsCreated,
    insertedTrackIds: insertedIds
  }
}

/** Scans just one folder (and its subfolders) instead of the whole root — much
 *  cheaper when only one file changed, e.g. right after a single download, or
 *  a manual "rescan this folder" from the sidebar. relativePath === '' means
 *  "the root itself", which is just the full scan (walking the root already
 *  covers everything, and scoping is-missing to the whole root is correct). */
export async function scanFolder(
  libraryRootId: number,
  rootPath: string,
  relativePath: string,
  onProgress?: (progress: ScanProgress) => void
): Promise<ScanOutcome> {
  if (!relativePath) return scanLibraryRoot(libraryRootId, rootPath, onProgress)

  const targetDir = join(rootPath, relativePath)
  const isOff = folderOffCheck(libraryRootId, rootPath)
  if (isOff(targetDir)) return NOTHING_SCANNED

  const files = await walk(targetDir, isOff)
  const scanned = await scanFiles(files, rootPath, libraryRootId, onProgress)
  const { ids, insertedIds } = commitScannedFiles(scanned)
  markMissingExceptInFolder(libraryRootId, relativePath, [...ids, ...trackIdsInDisabledFolders(libraryRootId)])

  const externalTags = await importExternalTags(targetDir, isOff)

  return {
    added: scanned.added,
    moved: scanned.moved,
    updated: scanned.updated,
    unchanged: scanned.unchanged,
    missing: countMissing(libraryRootId),
    externalTagsApplied: externalTags.tagAssignmentsAdded,
    externalTagsCreated: externalTags.tagsCreated,
    insertedTrackIds: insertedIds
  }
}

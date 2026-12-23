import { getDb } from '../database'

export interface TrackRow {
  id: number
  library_root_id: number
  content_hash: string
  current_path: string
  filename: string
  folder_path: string
  extension: string
  duration_seconds: number | null
  file_size_bytes: number
  file_mtime: number
  added_at: number
  last_seen_at: number
  is_missing: number
  preview_start_seconds: number | null
  preview_end_seconds: number | null
  loudness_rms: number | null
  bpm: number | null
}

/** Every present song, optionally leaving out whole library folders (by id). */
export function listTracks(exceptRootIds: number[] = []): TrackRow[] {
  const except = exceptRootIds.length > 0 ? `AND library_root_id NOT IN (${exceptRootIds.map(() => '?').join(',')})` : ''
  return getDb()
    .prepare(`SELECT * FROM tracks WHERE is_missing = 0 ${except} ORDER BY folder_path, filename`)
    .all(...exceptRootIds) as TrackRow[]
}

export function findTrackByPath(path: string): TrackRow | undefined {
  return getDb().prepare('SELECT * FROM tracks WHERE current_path = ?').get(path) as TrackRow | undefined
}

/** Looser than findTrackByPath — matches on folder + filename rather than the
 *  exact full path string. Used right after a download, where the path came
 *  from yt-dlp's own stdout rather than this scanner's own directory walk, and
 *  the two aren't guaranteed to format the same absolute path identically. */
export function findTrackByFolderAndFilename(
  libraryRootId: number,
  folderPath: string,
  filename: string
): TrackRow | undefined {
  return getDb()
    .prepare(
      'SELECT * FROM tracks WHERE library_root_id = ? AND folder_path = ? AND filename = ? ORDER BY added_at DESC LIMIT 1'
    )
    .get(libraryRootId, folderPath, filename) as TrackRow | undefined
}

export interface TrackFileInfo {
  id: number
  current_path: string
  file_size_bytes: number
  file_mtime: number
  is_missing: number
}

/** What a scan needs to know about every song of a library folder, in one read. */
export function listTrackFileInfo(libraryRootId: number): TrackFileInfo[] {
  return getDb()
    .prepare('SELECT id, current_path, file_size_bytes, file_mtime, is_missing FROM tracks WHERE library_root_id = ?')
    .all(libraryRootId) as TrackFileInfo[]
}

export function findTrackById(id: number): TrackRow | undefined {
  return getDb().prepare('SELECT * FROM tracks WHERE id = ?').get(id) as TrackRow | undefined
}

export function findTracksByHash(hash: string): TrackRow[] {
  return getDb().prepare('SELECT * FROM tracks WHERE content_hash = ?').all(hash) as TrackRow[]
}

/** Groups of tracks sharing a content hash, both still present on disk — the same
 *  audio scanned from two different files rather than a move/rename. */
export function findDuplicateGroups(): TrackRow[][] {
  const hashes = getDb()
    .prepare(
      'SELECT content_hash FROM tracks WHERE is_missing = 0 GROUP BY content_hash HAVING COUNT(*) > 1'
    )
    .all() as { content_hash: string }[]
  return hashes.map((h) => findTracksByHash(h.content_hash).filter((t) => t.is_missing === 0))
}

export interface NewTrack {
  library_root_id: number
  content_hash: string
  current_path: string
  filename: string
  folder_path: string
  extension: string
  duration_seconds: number | null
  file_size_bytes: number
  file_mtime: number
}

export function insertTrack(track: NewTrack): number {
  const now = Date.now()
  const result = getDb()
    .prepare(
      `INSERT INTO tracks
        (library_root_id, content_hash, current_path, filename, folder_path, extension,
         duration_seconds, file_size_bytes, file_mtime, added_at, last_seen_at, is_missing)
       VALUES (@library_root_id, @content_hash, @current_path, @filename, @folder_path, @extension,
         @duration_seconds, @file_size_bytes, @file_mtime, @added_at, @last_seen_at, 0)`
    )
    .run({ ...track, added_at: now, last_seen_at: now })
  return Number(result.lastInsertRowid)
}

export function touchTrackSeen(id: number): void {
  getDb().prepare('UPDATE tracks SET last_seen_at = ?, is_missing = 0 WHERE id = ?').run(Date.now(), id)
}

export function updateTrackContent(
  id: number,
  contentHash: string,
  fileSizeBytes: number,
  fileMtime: number
): void {
  getDb()
    .prepare(
      'UPDATE tracks SET content_hash = ?, file_size_bytes = ?, file_mtime = ?, last_seen_at = ?, is_missing = 0 WHERE id = ?'
    )
    .run(contentHash, fileSizeBytes, fileMtime, Date.now(), id)
}

export function updateTrackDuration(id: number, durationSeconds: number): void {
  getDb().prepare('UPDATE tracks SET duration_seconds = ? WHERE id = ?').run(durationSeconds, id)
}

export function updateTrackLoudness(id: number, loudnessRms: number): void {
  getDb().prepare('UPDATE tracks SET loudness_rms = ? WHERE id = ?').run(loudnessRms, id)
}

export function updateTrackBpm(id: number, bpm: number): void {
  getDb().prepare('UPDATE tracks SET bpm = ? WHERE id = ?').run(bpm, id)
}

export function updateTrackPreviewRange(id: number, startSeconds: number | null, endSeconds: number | null): void {
  getDb()
    .prepare('UPDATE tracks SET preview_start_seconds = ?, preview_end_seconds = ? WHERE id = ?')
    .run(startSeconds, endSeconds, id)
}

export function moveTrack(id: number, newPath: string, folderPath: string, filename: string): void {
  getDb()
    .prepare(
      'UPDATE tracks SET current_path = ?, folder_path = ?, filename = ?, last_seen_at = ?, is_missing = 0 WHERE id = ?'
    )
    .run(newPath, folderPath, filename, Date.now(), id)
}

export function markTrackMissing(id: number): void {
  getDb().prepare('UPDATE tracks SET is_missing = 1 WHERE id = ?').run(id)
}

/** Marks the given library folder's songs missing, apart from the ones just seen. Works
 *  out which ones those are first, so a scan that finds everything writes nothing. */
function markMissing(libraryRootId: number, seenIds: Iterable<number>, inScope: (folderPath: string) => boolean): void {
  const db = getDb()
  const seen = new Set(seenIds)
  const gone = (
    db.prepare('SELECT id, folder_path FROM tracks WHERE library_root_id = ? AND is_missing = 0').all(libraryRootId) as {
      id: number
      folder_path: string
    }[]
  ).filter((row) => !seen.has(row.id) && inScope(row.folder_path))
  if (gone.length === 0) return
  const mark = db.prepare('UPDATE tracks SET is_missing = 1 WHERE id = ?')
  db.transaction(() => {
    for (const row of gone) mark.run(row.id)
  })()
}

export function markMissingExcept(libraryRootId: number, seenIds: Iterable<number>): void {
  markMissing(libraryRootId, seenIds, () => true)
}

/** Same as markMissingExcept, but scoped to one folder (and its subfolders) rather
 *  than the whole root — a folder-only rescan must never touch is_missing for
 *  tracks outside the folder it actually walked, or everything else in the
 *  library would falsely get marked missing. */
export function markMissingExceptInFolder(libraryRootId: number, folderPath: string, seenIds: Iterable<number>): void {
  // Either separator: folders are stored the way the computer writes them.
  markMissing(
    libraryRootId,
    seenIds,
    (folder) => folder === folderPath || folder.startsWith(folderPath + '\\') || folder.startsWith(folderPath + '/')
  )
}

/** Ids of the library songs at these exact paths (paths the library doesn't know are skipped). */
export function listTrackIdsByPaths(paths: string[]): number[] {
  const find = getDb().prepare('SELECT id FROM tracks WHERE current_path = ?')
  const ids: number[] = []
  for (const path of paths) {
    const row = find.get(path) as { id: number } | undefined
    if (row) ids.push(row.id)
  }
  return ids
}

/** Ids of every present song in a library folder and all folders under it ('' = the whole library folder). */
export function listTrackIdsInFolder(libraryRootId: number, relativePath: string): number[] {
  const rows =
    relativePath === ''
      ? (getDb().prepare('SELECT id FROM tracks WHERE library_root_id = ? AND is_missing = 0').all(libraryRootId) as { id: number }[])
      : (getDb()
          .prepare(
            "SELECT id FROM tracks WHERE library_root_id = ? AND is_missing = 0 AND (folder_path = ? OR folder_path LIKE ? ESCAPE '!')"
          )
          .all(
            libraryRootId,
            relativePath,
            // The folder's own name followed by either kind of separator, with LIKE's wildcards made literal.
            relativePath.replace(/[!%_]/g, '!$&') + '_%'
          ) as { id: number }[])
  return rows.map((r) => r.id)
}

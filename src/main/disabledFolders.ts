import type { DisabledFolder } from '@shared/types'
import { getDb } from './db/database'
import { getAllSettings, setSetting } from './db/repositories/settingsRepo'

// Folders the user has turned off: a whole library folder ("SFX") or any folder inside
// one. They aren't scanned and their songs don't show anywhere, but nothing about the
// songs is touched — their rows, tags and ratings stay in the database exactly as they
// were (and stay in the sync snapshot, so another machine never reads this as "deleted").
// Turning a folder back on simply brings them back.
//
// Kept per machine: library folder ids mean nothing on another one.

const SETTING_KEY = 'library.disabledFolders'

type FolderRef = Pick<DisabledFolder, 'libraryRootId' | 'relativePath'>

const normalize = (path: string): string => path.replace(/\\/g, '/').replace(/\/+$/, '')

function readFolders(): FolderRef[] {
  try {
    const parsed: unknown = JSON.parse(getAllSettings()[SETTING_KEY] ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (f): f is FolderRef => typeof f?.libraryRootId === 'number' && typeof f?.relativePath === 'string'
    )
  } catch {
    return []
  }
}

/** Says whether a folder of this library folder is off, itself or through a parent.
 *  Reads the setting once, so it can be asked about thousands of songs. */
export function disabledFolderCheck(): (libraryRootId: number, folderPath: string) => boolean {
  const byRoot = new Map<number, string[]>()
  for (const f of readFolders()) {
    byRoot.set(f.libraryRootId, [...(byRoot.get(f.libraryRootId) ?? []), normalize(f.relativePath)])
  }
  return (libraryRootId, folderPath) => {
    const off = byRoot.get(libraryRootId)
    if (!off) return false
    const folder = normalize(folderPath)
    return off.some((path) => path === '' || folder === path || folder.startsWith(path + '/'))
  }
}

/** Library folders that are off as a whole, so their songs needn't even be read. */
export function disabledRootIds(): number[] {
  return readFolders()
    .filter((f) => normalize(f.relativePath) === '')
    .map((f) => f.libraryRootId)
}

/** Ids of every song in this library folder that sits in a turned-off folder. */
export function trackIdsInDisabledFolders(libraryRootId: number): number[] {
  const isOff = disabledFolderCheck()
  const rows = getDb()
    .prepare('SELECT id, folder_path FROM tracks WHERE library_root_id = ? AND is_missing = 0')
    .all(libraryRootId) as { id: number; folder_path: string }[]
  return rows.filter((r) => isOff(libraryRootId, r.folder_path)).map((r) => r.id)
}

export function listDisabledFolders(): DisabledFolder[] {
  const folders = readFolders()
  if (folders.length === 0) return []
  // Grouped by folder: a few hundred rows to go through instead of every song.
  const rows = getDb()
    .prepare('SELECT library_root_id, folder_path, COUNT(*) AS songs FROM tracks WHERE is_missing = 0 GROUP BY library_root_id, folder_path')
    .all() as { library_root_id: number; folder_path: string; songs: number }[]
  return folders.map((f) => {
    const path = normalize(f.relativePath)
    let songCount = 0
    for (const r of rows) {
      if (r.library_root_id !== f.libraryRootId) continue
      const folder = normalize(r.folder_path)
      if (path === '' || folder === path || folder.startsWith(path + '/')) songCount += r.songs
    }
    return { ...f, songCount }
  })
}

export function setFolderDisabled(libraryRootId: number, relativePath: string, disabled: boolean): void {
  const others = readFolders().filter(
    (f) => f.libraryRootId !== libraryRootId || normalize(f.relativePath) !== normalize(relativePath)
  )
  setSetting(SETTING_KEY, JSON.stringify(disabled ? [...others, { libraryRootId, relativePath }] : others))
}

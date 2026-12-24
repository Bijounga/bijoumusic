import { withoutExtension } from '../nowplaying/song'

/** The file's name as a title: all of it, only without what downloading left in it. */
export function titleOf(filename: string): string {
  const name = withoutExtension(filename).replace(/\s*[([]\s*\d{2,3}\s*kbps\s*[)\]]/gi, '')
  const spaced = /\s/.test(name) ? name.replace(/_(?=['!?\s])/g, '') : name.replace(/_/g, ' ')
  // A dash stays at the end of a line rather than starting the next one.
  return spaced.replace(/\s+/g, ' ').replace(/ ([-–—|]) /g, '\u00a0$1 ').trim() || filename
}

import { useEffect, useState, type RefObject } from 'react'
import type { Track } from '@shared/types'
import { LruCache } from '../lib/lruCache'
import { loadImage } from '../lib/loadImage'
import { huesOf, paletteFrom, type Hues, type Palette } from '../nowplaying/color'
import { SLICES, levelsOf, measureBands, type Bands, type Levels } from './songLevels'
import { loadAlbumArt } from './useAlbumArt'

/** What a song's colored waveform is drawn from. Measured once, then kept next to its waveform. */
export interface SongLook extends Bands {
  /** The colors of its cover: null without a cover, undefined while nobody has looked yet. */
  hues: Hues | null | undefined
}

const VERSION = 1
const HEAD = 24
const UNKNOWN = 0
const FOUND = 1
const NO_COVER = 2

function pack({ bytes, duration, hues }: SongLook): Uint8Array {
  const file = new Uint8Array(HEAD + bytes.length)
  const head = new DataView(file.buffer)
  head.setUint8(0, VERSION)
  head.setUint8(1, hues === undefined ? UNKNOWN : hues ? FOUND : NO_COVER)
  head.setFloat32(4, duration)
  if (hues) [hues.a, hues.b, hues.ca, hues.cb].forEach((v, i) => head.setFloat32(8 + i * 4, v))
  file.set(bytes, HEAD)
  return file
}

/** Null for a file from another version, which is then measured again. */
function unpack(file: Uint8Array): SongLook | null {
  if (file.length !== HEAD + 3 * SLICES || file[0] !== VERSION) return null
  const head = new DataView(file.buffer, file.byteOffset)
  const [a, b, ca, cb] = [8, 12, 16, 20].map((at) => head.getFloat32(at))
  return {
    bytes: file.slice(HEAD),
    duration: head.getFloat32(4),
    hues: file[1] === FOUND ? { a, b, ca, cb } : file[1] === NO_COVER ? null : undefined
  }
}

// By content hash, like the files.
const known = new LruCache<string, SongLook>(600)
const measuring = new Map<string, Promise<SongLook | null>>()
/** Songs that couldn't be measured, so their rows don't keep asking. */
const failed = new Set<string>()
/** Covers that were looked at before their song was measured. */
const covers = new LruCache<string, Hues | null>(200)
const watchers = new Map<string, Set<() => void>>()

/** Songs in the list's rows that aren't measured yet. */
const wanted = new Map<string, { track: Track; row: RefObject<HTMLElement> }>()

function isSeen(row: HTMLElement | null): boolean {
  const list = row?.closest('[data-pane="list"]')?.getBoundingClientRect()
  if (!row || !list) return false
  const { top, bottom } = row.getBoundingClientRect()
  return bottom > list.top && top < list.bottom
}

/** What the background pass should measure next: rows that can be seen, then the ones the list
 *  keeps ready around them. */
export function nextWanted(): Track | undefined {
  const rows = [...wanted.values()]
  return (rows.find(({ row }) => isSeen(row.current)) ?? rows[0])?.track
}

function keep(track: Track, look: SongLook): SongLook {
  known.set(track.contentHash, look)
  void window.api.saveSongLook(track.contentHash, pack(look))
  watchers.get(track.contentHash)?.forEach((changed) => changed())
  return look
}

/** What's known about a song so far, without measuring anything. */
export async function savedLook(track: Track): Promise<SongLook | null> {
  const here = known.get(track.contentHash)
  if (here) return here
  const file = await window.api.getSongLook(track.contentHash)
  const look = file && unpack(file)
  if (look) known.set(track.contentHash, look)
  return look
}

/** The song's bass, mids and highs, measured now if they never were. Null if that can't be done. */
export function measuredLook(track: Track): Promise<SongLook | null> {
  const { contentHash } = track
  let running = measuring.get(contentHash)
  if (!running) {
    running = (async () => {
      const saved = await savedLook(track)
      if (saved) return saved
      const bands = await measureBands(track).catch(() => null)
      if (!bands) {
        failed.add(contentHash)
        return null
      }
      return keep(track, { ...bands, hues: covers.get(contentHash) })
    })().finally(() => {
      measuring.delete(contentHash)
      wanted.delete(contentHash)
    })
    measuring.set(contentHash, running)
  }
  return running
}

/** The levels alone, for the visuals. */
export async function measuredLevels(track: Track): Promise<Levels | null> {
  const look = await measuredLook(track)
  return look && levelsOf(look)
}

/** The colors of a song's cover, null without one. */
async function coverHues(track: Track): Promise<Hues | null> {
  const here = covers.get(track.contentHash)
  if (here !== undefined) return here
  const image = await loadImage(await loadAlbumArt(track).catch(() => null))
  const hues = image && huesOf(image)
  covers.set(track.contentHash, hues)
  return hues
}

/** Looks at the cover of a song that's only been measured so far. */
async function withHues(track: Track, look: SongLook): Promise<SongLook> {
  return look.hues === undefined ? keep(track, { ...look, hues: await coverHues(track) }) : look
}

async function paletteOf(track: Track): Promise<Palette> {
  const saved = await savedLook(track)
  return paletteFrom((saved ? (await withHues(track, saved)).hues : await coverHues(track)) ?? null, track.id)
}

/** The colors of a song. Until a new one's are there, the last one's stay. */
export function useSongPalette(track: Track | null): Palette | null {
  const [palette, setPalette] = useState<Palette | null>(null)
  useEffect(() => {
    if (!track) return
    let here = true
    void paletteOf(track).then((found) => here && setPalette(found))
    return () => {
      here = false
    }
  }, [track])
  return palette
}

export interface WaveLook {
  /** Null until they're measured. */
  levels: Levels | null
  palette: Palette
}

/** For the player. A song that was measured before comes up right away; a new one has its colors
 *  first, and its levels a second or two later. */
export function useWaveLook(track: Track | null): WaveLook | null {
  const [look, setLook] = useState<{ track: Track; wave: WaveLook } | null>(null)

  useEffect(() => {
    if (!track) return
    let here = true
    let timer = 0
    void (async () => {
      const [saved, palette] = await Promise.all([savedLook(track), paletteOf(track)])
      if (!here) return
      setLook({ track, wave: { levels: saved && levelsOf(saved), palette } })
      if (saved) return
      // Not for songs that are only skipped past.
      timer = window.setTimeout(async () => {
        const measured = await measuredLook(track)
        if (here && measured) setLook({ track, wave: { levels: levelsOf(measured), palette } })
      }, 300)
    })()
    return () => {
      here = false
      clearTimeout(timer)
    }
  }, [track])

  return look && look.track === track ? look.wave : null
}

/** For a row in the list: undefined while looking, null while the song isn't measured yet. */
export function useRowLook(track: Track, row: RefObject<HTMLElement>): SongLook | null | undefined {
  const [found, setFound] = useState<{ hash: string; look: SongLook | null } | null>(null)
  const { contentHash } = track

  useEffect(() => {
    let here = true
    const look = async (): Promise<void> => {
      const saved = await savedLook(track)
      if (!here) return
      if (!saved && !failed.has(contentHash)) wanted.set(contentHash, { track, row })
      const whole = saved && (await withHues(track, saved))
      if (here) setFound({ hash: contentHash, look: whole })
    }
    void look()
    const mine = watchers.get(contentHash) ?? new Set()
    watchers.set(contentHash, mine.add(look))
    return () => {
      here = false
      wanted.delete(contentHash)
      mine.delete(look)
      if (mine.size === 0) watchers.delete(contentHash)
    }
    // The hash is what counts: a rating or a tag makes a new track object with the same sound.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentHash])

  if (found?.hash === contentHash) return found.look
  const here = known.get(contentHash)
  return here?.hues !== undefined ? here : undefined
}

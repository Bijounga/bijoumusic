import { useEffect, useState } from 'react'
import type { Track } from '@shared/types'
import { LruCache } from '../lib/lruCache'

// Shared with useWaveformPeaks' cache would be ideal, but this hook intentionally
// never generates — it's used per visible row, and generation (full audio decode)
// for every track scrolled past would be a real perf problem. Rows only ever show a
// waveform once it's been generated some other way (selecting the track), and this
// cache just avoids re-fetching from disk on every scroll-into-view.
const memoryCache = new LruCache<string, Float32Array>(500)
/** Rows on screen whose waveform may still have to be made. */
const waiting = new Map<string, Set<(peaks: Float32Array) => void>>()

/** Saves a waveform that was just made, and hands it to the rows waiting for it, so a song that was
 *  only just added doesn't stay blank until the next start. */
export function savePeaks(contentHash: string, peaks: Float32Array): void {
  void window.api.saveWaveformPeaks(contentHash, peaks)
  const rows = waiting.get(contentHash)
  if (!rows) return
  memoryCache.set(contentHash, peaks)
  rows.forEach((show) => show(peaks))
}

export function useCachedWaveformPeaks(track: Track): Float32Array | null {
  const [peaks, setPeaks] = useState<Float32Array | null>(() => memoryCache.get(track.contentHash) ?? null)

  useEffect(() => {
    const { contentHash } = track
    const cached = memoryCache.get(contentHash)
    setPeaks(cached ?? null)
    if (cached) return

    let cancelled = false
    const rows = waiting.get(contentHash) ?? new Set()
    waiting.set(contentHash, rows.add(setPeaks))
    window.api.getWaveformPeaks(contentHash).then((result) => {
      if (cancelled || !result) return
      memoryCache.set(contentHash, result)
      setPeaks(result)
    })

    return () => {
      cancelled = true
      rows.delete(setPeaks)
      if (rows.size === 0) waiting.delete(contentHash)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.contentHash])

  return peaks
}

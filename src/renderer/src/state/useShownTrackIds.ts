import { useMemo } from 'react'
import { useLibraryStore } from './libraryStore'

/** Ids of every song currently in the library list — not the ones in folders that are
 *  turned off, whose tags and ratings are still loaded but shouldn't be counted. */
export function useShownTrackIds(): Set<number> {
  const trackCount = useLibraryStore((s) => s.tracks.length)
  // Keyed on the count, not the array: that's replaced for every duration or tempo the
  // background pass fills in, which never changes which songs there are.
  return useMemo(() => {
    void trackCount
    return new Set(useLibraryStore.getState().tracks.map((t) => t.id))
  }, [trackCount])
}

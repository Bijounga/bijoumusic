import { ipcMain } from 'electron'
import { IpcChannels } from '@shared/ipcChannels'
import { isDatabaseOpen } from '../db/database'
import { listCachedHashes, readCachedLook, readCachedPeaks, writeCachedLook, writeCachedPeaks } from '../waveform/waveformCache'
import { findSimilarByFingerprint, type SimilarityCandidate } from '../waveform/similarity'
import { updateTrackDuration } from '../db/repositories/tracksRepo'

export function registerWaveformIpc(): void {
  ipcMain.handle(IpcChannels.getWaveformPeaks, async (_event, contentHash: string): Promise<Float32Array | null> => {
    return readCachedPeaks(contentHash)
  })

  ipcMain.handle(IpcChannels.listWaveformHashes, (): Promise<string[]> => listCachedHashes('peaks'))

  ipcMain.handle(
    IpcChannels.saveWaveformPeaks,
    async (_event, contentHash: string, peaks: Float32Array): Promise<void> => {
      await writeCachedPeaks(contentHash, peaks)
    }
  )

  ipcMain.handle(IpcChannels.getSongLook, (_event, contentHash: string): Promise<Uint8Array | null> => readCachedLook(contentHash))
  ipcMain.handle(IpcChannels.listSongLooks, (): Promise<string[]> => listCachedHashes('look'))
  ipcMain.handle(
    IpcChannels.saveSongLook,
    (_event, contentHash: string, look: Uint8Array): Promise<void> => writeCachedLook(contentHash, look)
  )

  ipcMain.handle(
    IpcChannels.updateTrackDuration,
    (_event, trackId: number, durationSeconds: number): void => {
      if (!isDatabaseOpen()) return
      updateTrackDuration(trackId, durationSeconds)
    }
  )

  ipcMain.handle(
    IpcChannels.findSimilarTracks,
    async (
      _event,
      targetContentHash: string,
      candidates: SimilarityCandidate[]
    ): Promise<{ trackId: number; distance: number }[]> => {
      return findSimilarByFingerprint(targetContentHash, candidates)
    }
  )
}

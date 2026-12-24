import { app } from 'electron'
import { join } from 'path'
import { readdir, readFile, writeFile, mkdir } from 'fs/promises'

function cacheDir(): string {
  return join(app.getPath('userData'), 'waveform-cache')
}

/** `peaks` is a song's waveform. `look` is what the colored one is drawn from: its bass, mids and
 *  highs, and its cover's colors (made and read by the renderer's audio/songLook.ts). */
type Kind = 'peaks' | 'look'

// Cached by content hash (not track id/path) so a moved or renamed file still hits
// its cache — only genuinely changed bytes invalidate it.
function cachePath(contentHash: string, kind: Kind): string {
  return join(cacheDir(), `${contentHash}.${kind}`)
}

export async function readCachedPeaks(contentHash: string): Promise<Float32Array | null> {
  try {
    const buf = await readFile(cachePath(contentHash, 'peaks'))
    return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / Float32Array.BYTES_PER_ELEMENT)
  } catch {
    return null
  }
}

export async function readCachedLook(contentHash: string): Promise<Uint8Array | null> {
  try {
    return await readFile(cachePath(contentHash, 'look'))
  } catch {
    return null
  }
}

/** The content hash of every song that already has a file of this kind. */
export async function listCachedHashes(kind: Kind): Promise<string[]> {
  try {
    return (await readdir(cacheDir())).filter((f) => f.endsWith(`.${kind}`)).map((f) => f.slice(0, -kind.length - 1))
  } catch {
    return []
  }
}

export async function writeCachedPeaks(contentHash: string, peaks: Float32Array): Promise<void> {
  await mkdir(cacheDir(), { recursive: true })
  await writeFile(cachePath(contentHash, 'peaks'), Buffer.from(peaks.buffer, peaks.byteOffset, peaks.byteLength))
}

export async function writeCachedLook(contentHash: string, look: Uint8Array): Promise<void> {
  await mkdir(cacheDir(), { recursive: true })
  await writeFile(cachePath(contentHash, 'look'), look)
}

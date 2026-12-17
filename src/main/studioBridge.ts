import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { findTrackById } from './db/repositories/tracksRepo'

export async function sendToStudio(trackId: number): Promise<void> {
  const track = findTrackById(trackId)
  if (!track) throw new Error('Track no longer in the library.')
  const start = track.preview_start_seconds
  const end = track.preview_end_seconds
  let response: Response
  try {
    const { port, token } = JSON.parse(await readFile(join(homedir(), '.bijou-studio-music.json'), 'utf8'))
    if (!Number.isInteger(port) || port < 1 || port > 65535 || typeof token !== 'string') throw new Error()
    response = await fetch(`http://127.0.0.1:${port}/music`, {
      method: 'POST',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: track.current_path, start, end }),
      signal: AbortSignal.timeout(35000)
    })
  } catch (err) {
    if (err instanceof Error && err.name === 'TimeoutError') throw new Error('Check the Studio timeline before trying again. The send timed out.')
    throw new Error('Open Bijou Studio with an editing timeline and try again.')
  }
  if (!response.ok) throw new Error((await response.text()) || 'Studio could not place this track.')
}

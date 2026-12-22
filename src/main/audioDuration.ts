/** A song's length in seconds, read from the file itself; null if it can't be read. */
export async function readDurationSeconds(filePath: string): Promise<number | null> {
  try {
    const mm = await import('music-metadata')
    const metadata = await mm.parseFile(filePath, { duration: true })
    const seconds = metadata.format.duration
    return typeof seconds === 'number' && seconds > 0 ? seconds : null
  } catch {
    return null
  }
}

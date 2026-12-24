import { useLayoutEffect, useRef, useState } from 'react'
import { useLibraryStore } from '../../state/libraryStore'
import type { Place, Places } from '../../worlds/places'
import { onStage } from '../../worlds/theatre'
import { useWorldsStore } from '../../worlds/worldsStore'
import Glass from './Glass'
import { Tile } from './PlacePictures'
import styles from './Worlds.module.css'

const GAP = 12
const LOWEST = 104

/** As many rows as bring the tiles closest to the shape of a widescreen picture. Every row fills the
 *  whole width; the ones with fewer, larger tiles come first. */
function rowsFor(places: Place[], w: number, h: number): { rows: Place[][]; height: number } {
  let best = { rows: 1, off: Infinity }
  for (let rows = 1; rows <= places.length; rows++) {
    const across = places.length / rows
    const tile = [(w - GAP * (across - 1)) / across, Math.max(LOWEST, (h - GAP * (rows - 1)) / rows)]
    const tall = rows * tile[1] + GAP * (rows - 1) > h + 1 ? 0.7 : 0
    const off = Math.abs(Math.log(tile[0] / tile[1] / 1.62)) + tall
    if (off < best.off) best = { rows, off }
  }
  const rows: Place[][] = []
  let from = 0
  for (let i = 0; i < best.rows; i++) {
    const to = from + Math.floor((places.length - from) / (best.rows - i))
    rows.push(places.slice(from, to))
    from = to
  }
  return { rows, height: Math.max(LOWEST, (h - GAP * (best.rows - 1)) / best.rows) }
}

/** What to do next, while there is only the one place. */
function Hint(): React.JSX.Element | null {
  const { tracks, disabledFolders, isLoadingInitial, isScanning, loadError, addFolder } = useLibraryStore()
  const { go, setDrawer } = useWorldsStore.getState()
  if (isLoadingInitial || isScanning || loadError) return null
  const [title, text, button, act] =
    tracks.length > 0
      ? [
          'Give your songs a mood',
          'Tag a few with Hopeful, Chill, Epic or any other mood, and each mood becomes a place of its own here.',
          'Show all songs',
          () => go(null)
        ]
      : disabledFolders.length > 0
        ? ['Every folder is turned off', 'Turn one back on to see its songs here.', 'Show folders', () => setDrawer(true)]
        : [
            'Bring in your music',
            'Pick the folder your songs are in. BijouMusic finds everything inside it, and every mood becomes a place here.',
            'Add a folder…',
            () => void addFolder()
          ]
  return (
    <section className={styles.hint}>
      <Glass />
      <h2>{title}</h2>
      <p>{text}</p>
      <button onClick={act}>{button}</button>
    </section>
  )
}

/** Every place side by side, each a live picture. */
function Wall({ places, lives }: { places: Places; lives: string | null }): React.JSX.Element {
  const go = useWorldsStore((s) => s.go)
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<[number, number]>([innerWidth - 32, innerHeight - 80])
  useLayoutEffect(() => {
    const el = ref.current!
    const observer = new ResizeObserver(() => {
      const box = getComputedStyle(el)
      setSize([el.clientWidth - parseFloat(box.paddingLeft) * 2, el.clientHeight - parseFloat(box.paddingTop) - parseFloat(box.paddingBottom)])
      onStage.changed()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const { rows, height } = rowsFor(places.list, ...size)
  useLayoutEffect(() => onStage.changed(), [rows.length, height, size, places])
  return (
    <div ref={ref} className={styles.wall} data-wall onScroll={() => onStage.changed()}>
      {rows.map((row) => (
        <div key={row[0].id} className={styles.row} style={{ height }}>
          {row.map((place) => (
            <Tile
              key={place.id}
              place={place}
              className={styles.tile}
              playing={place.id === lives}
              onPick={() => go(place.tagId)}
            />
          ))}
        </div>
      ))}
      {places.list.length === 1 && <Hint />}
    </div>
  )
}

export default Wall

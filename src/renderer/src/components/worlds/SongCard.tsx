import type { Track } from '@shared/types'
import { formatBpm, formatDuration } from '../../lib/format'
import { tagColorForId } from '../../lib/tagColors'
import { useFilterStore } from '../../state/filterStore'
import { useLibraryStore } from '../../state/libraryStore'
import { useTagStore } from '../../state/tagStore'
import type { Place, Places } from '../../worlds/places'
import { titleOf } from '../../worlds/titleOf'
import { useWorldsStore } from '../../worlds/worldsStore'
import SongTools from '../player/SongTools'
import styles from './Worlds.module.css'

/** The playing song, written on the open sky next to the list, with everything that can be done
 *  with it. */
function SongCard({ track, places, here, lives }: { track: Track; places: Places; here: Place; lives: Place | null }): React.JSX.Element {
  const current = useLibraryStore((s) => s.tracks.find((t) => t.id === track.id)) ?? track
  const tagIds = useTagStore((s) => s.trackTags.get(track.id))
  const allTags = useTagStore((s) => s.tags)
  const toggleTag = useFilterStore((s) => s.toggleTag)
  const go = useWorldsStore((s) => s.go)
  const tags = allTags.filter((t) => tagIds?.has(t.id))
  const title = titleOf(track.filename)
  const bpm = formatBpm(current.bpm)
  return (
    <section className={styles.card} aria-label="Playing now">
      <p className={styles.caption}>
        Playing now
        {lives && lives.id !== here.id && (
          <>
            {' from '}
            <button className={styles.link} onClick={() => go(lives.tagId)}>
              {lives.name}
            </button>
          </>
        )}
      </p>
      <h2 title={track.filename} data-long={title.length > 60 ? 2 : title.length > 26 ? 1 : 0}>
        {title}
      </h2>
      <p className={styles.facts}>
        {bpm && <b>{bpm}</b>}
        <b>{formatDuration(current.durationSeconds)}</b>
        <span title={track.folderPath}>{track.folderPath || '(root)'}</span>
      </p>
      {tags.length > 0 && (
        <div className={styles.pills}>
          {tags.map((tag) => {
            const place = places.byId.get(`t${tag.id}`)
            return (
              <button
                key={tag.id}
                className={styles.pill}
                style={{ '--pill-color': tagColorForId(tag.id) } as React.CSSProperties}
                title={place ? `Go to ${tag.name}` : `Only songs with ${tag.name}`}
                onClick={() => (place ? go(place.tagId) : toggleTag(tag.id))}
              >
                {tag.name}
              </button>
            )
          })}
        </div>
      )}
      <div className={styles.tools} data-song-tools>
        <SongTools track={track} labels />
      </div>
    </section>
  )
}

export default SongCard

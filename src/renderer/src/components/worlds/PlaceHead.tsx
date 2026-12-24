import { useMemo } from 'react'
import type { Track } from '@shared/types'
import { tagColorForId } from '../../lib/tagColors'
import { useDuplicateStore } from '../../state/duplicateStore'
import { useFilterStore } from '../../state/filterStore'
import { useProjectStore } from '../../state/projectStore'
import { useRecentActivityStore } from '../../state/recentActivityStore'
import { useSimilarityStore } from '../../state/similarityStore'
import { useTagStore } from '../../state/tagStore'
import type { Place } from '../../worlds/places'
import { SCENES } from '../../worlds/scenes'
import { titleOf } from '../../worlds/titleOf'
import { useWorldsStore } from '../../worlds/worldsStore'
import { songs } from './PlacePictures'
import styles from './Worlds.module.css'

const VIEWS = [
  ['library', 'Everything'],
  ['recentlyPlayed', 'Recently played'],
  ['mostUsed', 'Most used'],
  ['duplicates', 'Duplicates']
] as const

interface PlaceHeadProps {
  place: Place
  visibleTracks: Track[]
  /** All songs together look like the playing song's own place, so there's no scene to pick. */
  follows: boolean
}

/** Which list is showing, how many songs it has, and what else is on them: a click on another tag
 *  narrows the list to exactly the number next to it. */
function PlaceHead({ place, visibleTracks, follows }: PlaceHeadProps): React.JSX.Element {
  const view = useFilterStore((s) => s.activeView)
  const setView = useFilterStore((s) => s.setActiveView)
  const folder = useFilterStore((s) => s.selectedFolder)
  const setFolder = useFilterStore((s) => s.setSelectedFolder)
  const picked = useFilterStore((s) => s.selectedTagIds)
  const toggleTag = useFilterStore((s) => s.toggleTag)
  const search = useFilterStore((s) => s.searchQuery).trim()
  const loadRecentlyPlayed = useRecentActivityStore((s) => s.loadRecentlyPlayed)
  const loadMostUsed = useRecentActivityStore((s) => s.loadMostUsed)
  const loadDuplicates = useDuplicateStore((s) => s.loadDuplicates)
  const tags = useTagStore((s) => s.tags)
  const trackTags = useTagStore((s) => s.trackTags)
  const pick = useWorldsStore((s) => s.pick)
  const projectId = useFilterStore((s) => s.selectedProjectId)
  const project = useProjectStore((s) => s.projects.find((p) => p.id === projectId))
  const like = useSimilarityStore((s) => s.sourceTrack)
  const looking = useSimilarityStore((s) => s.isSearching)
  // A project and a search for similar songs aren't places, but they say what they are.
  const name = view === 'project' ? (project?.name ?? 'Project') : view === 'similar' ? 'Similar songs' : place.name

  const chips = useMemo(() => {
    if (view !== 'library') return []
    const counts = new Map<number, number>()
    for (const track of visibleTracks) for (const id of trackTags.get(track.id) ?? []) counts.set(id, (counts.get(id) ?? 0) + 1)
    return tags
      .filter((t) => t.id !== place.tagId && (picked.includes(t.id) || counts.has(t.id)))
      .map((t) => ({ tag: t, on: picked.includes(t.id), count: counts.get(t.id) ?? 0 }))
      .sort((a, b) => Number(b.on) - Number(a.on) || b.count - a.count)
  }, [view, visibleTracks, trackTags, tags, picked, place.tagId])

  const cycle = (by: number): void => {
    const at = SCENES.findIndex((s) => s.id === place.scene.id)
    const name = place.id === 'all' ? '*all' : place.id === 'none' ? '*none' : place.name
    pick(name, SCENES[(at + by + SCENES.length) % SCENES.length].id)
  }

  return (
    <div className={styles.head}>
      <div className={styles.headline}>
        <h1>{name}</h1>
        <span className={styles.count}>
          {view === 'similar' && looking ? 'Looking for them…' : songs(visibleTracks.length)}
          {view === 'project' && ' in this project'}
          {view === 'similar' && like && ` that sound like “${titleOf(like.filename)}”`}
          {search && ` with “${search}”`}
        </span>
        {folder && (
          <button className={styles.chip} data-on onClick={() => setFolder(null)} title="Look in every folder again">
            in {folder.relativePath.split(/[\\/]/).pop() || 'one library'} ×
          </button>
        )}
        {place.id === 'all' && (
          <div className={styles.views}>
            {VIEWS.map(([id, label]) => (
              <button
                key={id}
                aria-pressed={view === id}
                onClick={() => {
                  setView(id)
                  if (id === 'recentlyPlayed') void loadRecentlyPlayed()
                  if (id === 'mostUsed') void loadMostUsed()
                  if (id === 'duplicates') void loadDuplicates()
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {!follows && (
          <div className={styles.picker} title="Give this place another scene">
            <button aria-label="Previous scene" onClick={() => cycle(-1)}>
              ‹
            </button>
            <span>{place.scene.name}</span>
            <button aria-label="Next scene" onClick={() => cycle(1)}>
              ›
            </button>
          </div>
        )}
      </div>
      {chips.length > 0 && (
        <div className={styles.chips}>
          {chips.map(({ tag, on, count }) => (
            <button
              key={tag.id}
              className={styles.chip}
              data-on={on || undefined}
              style={{ '--pill-color': tagColorForId(tag.id) } as React.CSSProperties}
              title={on ? `Without ${tag.name}` : `Only the ${songs(count)} that also have ${tag.name}`}
              onClick={() => toggleTag(tag.id)}
            >
              {tag.name}
              {on ? ' ×' : <i>{count}</i>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default PlaceHead

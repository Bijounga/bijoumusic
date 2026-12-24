import { Suspense, useEffect, useRef, type ReactNode } from 'react'
import type { Track } from '@shared/types'
import { useMedia } from '../../hooks/useMedia'
import { useFilterStore } from '../../state/filterStore'
import { usePlaybackStore } from '../../state/playbackStore'
import { useTagStore } from '../../state/tagStore'
import { placeOfTrack, useHere, usePlaces } from '../../worlds/places'
import { surprise } from '../../worlds/surprise'
import { followFilters, useWorldsStore } from '../../worlds/worldsStore'
import ThemeSwitcher from '../layout/ThemeSwitcher'
import NowPlayingBar from '../player/NowPlayingBar'
import WaveformPanel from '../player/WaveformPanel'
import Glass from './Glass'
import PlaceHead from './PlaceHead'
import { Thumb } from './PlacePictures'
import SongCard from './SongCard'
import Wall from './Wall'
import styles from './Worlds.module.css'

interface WorldsShellProps {
  /** Everything the sidebar has in the other themes. */
  sidebar: ReactNode
  search: ReactNode
  filters: ReactNode
  status: ReactNode
  sort: ReactNode
  list: ReactNode
  visibleTracks: Track[]
  anyFilterActive: boolean
  onClearFilters: () => void
  /** The visuals, while they're open over everything but the player. */
  visuals: ReactNode
}

/** The row of small places fades out on the side where there are more of them. */
function fadeEnds(row: HTMLElement): void {
  const right = row.scrollWidth - row.clientWidth - row.scrollLeft
  row.style.setProperty('--more-left', `${Math.min(90, row.scrollLeft)}px`)
  row.style.setProperty('--more-right', `${Math.max(0, Math.min(90, right))}px`)
}

/** The Worlds theme's own arrangement: a wall with every mood as a place, and in a place its songs on
 *  the left, the open scene with the playing song on the right, and the player on the water. */
function WorldsShell(props: WorldsShellProps): React.JSX.Element {
  const { sidebar, search, filters, status, sort, list, visibleTracks, visuals } = props
  const places = usePlaces()
  const here = useHere(places)
  const home = useWorldsStore((s) => s.home)
  const drawer = useWorldsStore((s) => s.drawer)
  const setDrawer = useWorldsStore((s) => s.setDrawer)
  const go = useWorldsStore((s) => s.go)
  const goHome = useWorldsStore((s) => s.goHome)
  const toggleTag = useFilterStore((s) => s.toggleTag)
  const track = usePlaybackStore((s) => s.currentTrack)
  const tagIds = useTagStore((s) => (track ? s.trackTags.get(track.id) : undefined))
  const lives = track ? placeOfTrack(places, tagIds) : null
  // Being in a place isn't a filter; anything on top of that is.
  const onlyPlace = useFilterStore(
    (s) =>
      s.selectedTagIds.length <= (typeof here.tagId === 'number' ? 1 : 0) &&
      s.selectedFolder === null &&
      s.activeView === 'library' &&
      s.selectedFavoriteLevel === null &&
      s.selectedEnergyLevels.length === 0 &&
      s.searchQuery.trim() === '' &&
      s.minDurationSeconds === null &&
      s.maxDurationSeconds === null &&
      s.minBpm === null &&
      s.maxBpm === null
  )
  const roomy = useMedia('(min-width: 1360px) and (min-height: 760px)')
  const wide = useMedia('(min-width: 1240px)')
  const isMac = window.api.platform === 'darwin'
  const card = roomy && !home && !visuals && track !== null

  // Coming from another theme with filters on goes straight to the list, so they're not lost. The
  // other themes don't know "No mood yet" and couldn't show that it is on, so it stays here.
  useEffect(() => {
    if (props.anyFilterActive) useWorldsStore.getState().showList()
    return () => {
      useFilterStore.setState({ withoutMood: false })
      useWorldsStore.setState({ home: true, pointed: null })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(followFilters, [])

  useEffect(() => {
    window.api.windowTallBar(true)
    return () => window.api.windowTallBar(false)
  }, [])

  const row = useRef<HTMLElement>(null)
  const rowShown = !home && !visuals
  useEffect(() => {
    const el = row.current
    if (!el) return
    const observer = new ResizeObserver(() => fadeEnds(el))
    observer.observe(el)
    return () => observer.disconnect()
  }, [rowShown, places.list.length])

  return (
    <div
      className={styles.shell}
      data-app-shell
      data-home={home || undefined}
      data-visuals={visuals ? true : undefined}
      data-roomy={roomy || undefined}
      data-drawer={drawer || undefined}
    >
      <header className={styles.top} data-pane="header" data-mac={isMac || undefined}>
        <button className={styles.topButton} aria-pressed={drawer} onClick={() => setDrawer(!drawer)} title="Folders, tags, favorites, projects and more">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 4h12M2 8h12M2 12h12" />
          </svg>
          {wide && 'Filters'}
        </button>
        <button className={styles.topButton} aria-pressed={home} onClick={goHome} title="All places (Backspace)">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 2.5h5v4H2zM9 2.5h5v4H9zM2 9.5h5v4H2zM9 9.5h5v4H9z" />
          </svg>
          {wide && 'Places'}
        </button>
        {search}
        {filters}
        {home && places.byId.get('all')!.count > 0 && (
          <button className={styles.topButton} onClick={() => surprise(places)} title="A random song from a random place">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <rect x="2" y="2" width="12" height="12" rx="3" />
              <path d="M5.2 5.2h.01M10.8 5.2h.01M8 8h.01M5.2 10.8h.01M10.8 10.8h.01" strokeWidth="2.2" />
            </svg>
            Surprise me
          </button>
        )}
        {!onlyPlace && !home && (
          <button
            className={styles.topButton}
            onClick={() => {
              props.onClearFilters()
              go(here.tagId)
            }}
          >
            Clear filters
          </button>
        )}
        {status}
        <div className={styles.grow} />
        {!home && sort}
        {(wide || !track) && <ThemeSwitcher />}
      </header>

      {rowShown && (
        <nav
          ref={row}
          className={styles.strip}
          aria-label="Places"
          onScroll={(event) => fadeEnds(event.currentTarget)}
          onWheel={(event) => event.deltaX === 0 && event.currentTarget.scrollBy({ left: event.deltaY * 1.5, behavior: 'smooth' })}
        >
          {places.list.map((place) => (
            <Thumb
              key={place.id}
              place={place}
              className={styles.thumb}
              here={place.id === here.id}
              playing={place.id === lives?.id}
              onPick={(event) => {
                const { tagId } = place
                if ((event.ctrlKey || event.metaKey) && typeof tagId === 'number') toggleTag(tagId)
                else go(tagId)
              }}
            />
          ))}
        </nav>
      )}

      {drawer && !visuals && (
        <aside className={styles.drawer} data-pane="sidebar">
          <Glass />
          {sidebar}
        </aside>
      )}

      {home && !visuals && <Wall places={places} lives={lives?.id ?? null} />}

      {/* Stays in place under the wall and the visuals, so the list is where it was afterwards. */}
      <main className={styles.list} data-pane="list" hidden={home || !!visuals}>
        {!home && !visuals && <Glass />}
        <PlaceHead place={here} visibleTracks={visibleTracks} follows={here.id === 'all' && lives !== null} />
        <div className={styles.songs}>{list}</div>
      </main>

      {roomy && !home && !visuals && (
        <div className={styles.sky} data-sky>
          {card && <SongCard track={track} places={places} here={here} lives={lives} />}
        </div>
      )}

      {visuals && <Suspense fallback={null}>{visuals}</Suspense>}

      {track && (
        <footer className={styles.footer} data-pane="footer">
          <div className={styles.land} data-screen>
            <WaveformPanel />
          </div>
          <div className={styles.player}>
            <NowPlayingBar tools={!card} />
            {!wide && <ThemeSwitcher />}
          </div>
        </footer>
      )}
    </div>
  )
}

export default WorldsShell

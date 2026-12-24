import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { useLibraryStore } from '../../state/libraryStore'
import { useFilterStore } from '../../state/filterStore'
import { usePlaybackStore } from '../../state/playbackStore'
import { useTagStore } from '../../state/tagStore'
import { useRatingStore } from '../../state/ratingStore'
import { useAliasStore } from '../../state/aliasStore'
import { useRecentActivityStore } from '../../state/recentActivityStore'
import { useProjectStore } from '../../state/projectStore'
import { useBookmarkStore } from '../../state/bookmarkStore'
import { useDuplicateStore } from '../../state/duplicateStore'
import { useNowPlayingStore } from '../../state/nowPlayingStore'
import { useSortStore, type SortBy } from '../../state/sortStore'
import { useVisibleTracks } from '../../state/useVisibleTracks'
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts'
import { useCustomKeybinds } from '../../hooks/useCustomKeybinds'
import { useMediaSession } from '../../hooks/useMediaSession'
import { useMiniPlayerBridge } from '../../hooks/useMiniPlayerBridge'
import { usePremiereAnalysisResponder } from '../../hooks/usePremiereAnalysisResponder'
import { useBackgroundWaveformGeneration } from '../../audio/useBackgroundWaveformGeneration'
import PlaybackBoundaryWatcher from '../player/PlaybackBoundaryWatcher'
import { useUiSignalStore } from '../../state/uiSignalStore'
import { buildFolderTree, filterFolderTree } from '../../lib/folderTree'
import FolderTree from '../library/FolderTree'
import TrackList from '../library/TrackList'
import NowPlayingBar from '../player/NowPlayingBar'
import WaveformPanel from '../player/WaveformPanel'
import TagSidebarSection from '../tags/TagSidebarSection'
import TagFilterSearch from '../tags/TagFilterSearch'
import { useNoShiftTextSelect } from '../../hooks/useNoShiftTextSelect'
import { useGlassRefraction } from '../../hooks/useGlassRefraction'
import DurationFilterControl from './DurationFilterControl'
import BpmFilterControl from './BpmFilterControl'
import SearchBlacklistControl from './SearchBlacklistControl'
import ScanStatus from './ScanStatus'
import FavoritesSidebarSection from '../favorites/FavoritesSidebarSection'
import EnergySidebarSection from '../favorites/EnergySidebarSection'
import ProjectsSidebarSection from '../projects/ProjectsSidebarSection'
import KeybindsSection from './KeybindsSection'
import DownloadModal from '../download/DownloadModal'
import BuildUpsModal from '../tags/BuildUpsModal'
import WorldsShell from '../worlds/WorldsShell'
import { WORLDS, useThemeStore } from '../../state/themeStore'
import { useWorldsStore } from '../../worlds/worldsStore'
import ReactiveVisualizer from '../player/ReactiveVisualizer'
import AudioAnalyzerPanels from '../player/AudioAnalyzerPanels'
import SidebarSection from './SidebarSection'
import ThemeSwitcher from './ThemeSwitcher'
import UpdateBadge from './UpdateBadge'
import SyncBadge from './SyncBadge'
import PremiereExtBadge from './PremiereExtBadge'
import styles from './AppShell.module.css'

// Loaded the first time it's opened: the drawing code is of no use until then.
const NowPlayingView = lazy(() => import('../nowplaying/NowPlayingView'))

const AUTO_RESCAN_INTERVAL_MS = 15 * 60 * 1000

function hasAnyFilterActive(
  selectedFolder: unknown,
  selectedTagIds: unknown[],
  withoutMood: boolean,
  selectedFavoriteLevel: unknown,
  selectedEnergyLevels: unknown[],
  searchQuery: string,
  activeView: string,
  minDurationSeconds: unknown,
  maxDurationSeconds: unknown,
  minBpm: unknown,
  maxBpm: unknown
): boolean {
  return (
    selectedFolder !== null ||
    selectedTagIds.length > 0 ||
    withoutMood ||
    selectedFavoriteLevel !== null ||
    selectedEnergyLevels.length > 0 ||
    searchQuery.trim().length > 0 ||
    activeView !== 'library' ||
    minDurationSeconds !== null ||
    maxDurationSeconds !== null ||
    minBpm !== null ||
    maxBpm !== null
  )
}

function AppShell(): React.JSX.Element {
  const [collapseSignal, setCollapseSignal] = useState(0)
  const [folderSearchQuery, setFolderSearchQuery] = useState('')
  const [showDownloadModal, setShowDownloadModal] = useState(false)
  const [showBuildUps, setShowBuildUps] = useState(false)
  const openDownloadModalSignal = useUiSignalStore((s) => s.openDownloadModalSignal)

  useEffect(() => {
    if (openDownloadModalSignal > 0) setShowDownloadModal(true)
  }, [openDownloadModalSignal])

  const tracks = useLibraryStore((s) => s.tracks)
  const libraryRoots = useLibraryStore((s) => s.libraryRoots)
  const isLoadingInitial = useLibraryStore((s) => s.isLoadingInitial)
  const isScanning = useLibraryStore((s) => s.isScanning)
  const scanError = useLibraryStore((s) => s.scanError)
  const loadError = useLibraryStore((s) => s.loadError)
  const tagImportNote = useLibraryStore((s) => s.tagImportNote)
  const loadInitial = useLibraryStore((s) => s.loadInitial)
  const addFolder = useLibraryStore((s) => s.addFolder)
  const rescanAll = useLibraryStore((s) => s.rescanAll)

  const activeView = useFilterStore((s) => s.activeView)
  const setActiveView = useFilterStore((s) => s.setActiveView)
  const selectedFolder = useFilterStore((s) => s.selectedFolder)
  const setSelectedFolder = useFilterStore((s) => s.setSelectedFolder)
  const selectedTagIds = useFilterStore((s) => s.selectedTagIds)
  const toggleTag = useFilterStore((s) => s.toggleTag)
  const clearTags = useFilterStore((s) => s.clearTags)
  const selectedFavoriteLevel = useFilterStore((s) => s.selectedFavoriteLevel)
  const selectedEnergyLevels = useFilterStore((s) => s.selectedEnergyLevels)
  const clearAllFilters = useFilterStore((s) => s.clearAllFilters)
  const searchQuery = useFilterStore((s) => s.searchQuery)
  const setSearchQuery = useFilterStore((s) => s.setSearchQuery)
  const minDurationSeconds = useFilterStore((s) => s.minDurationSeconds)
  const maxDurationSeconds = useFilterStore((s) => s.maxDurationSeconds)
  const minBpm = useFilterStore((s) => s.minBpm)
  const maxBpm = useFilterStore((s) => s.maxBpm)

  const sortBy = useSortStore((s) => s.sortBy)
  const setSortBy = useSortStore((s) => s.setSortBy)
  const sortDirection = useSortStore((s) => s.sortDirection)
  const toggleSortDirection = useSortStore((s) => s.toggleSortDirection)

  const currentTrack = usePlaybackStore((s) => s.currentTrack)
  const playTrack = usePlaybackStore((s) => s.playTrack)
  const theme = useThemeStore((s) => s.theme)
  const lit = theme === 'limelight'
  const visualsOpen = useNowPlayingStore((s) => s.isOpen) && currentTrack !== null
  // Kept in place behind the visuals, so the list is where it was afterwards.
  const covered = visualsOpen ? styles.covered : ''

  const tags = useTagStore((s) => s.tags)
  const loadTags = useTagStore((s) => s.loadAll)
  const loadRatings = useRatingStore((s) => s.loadAll)
  const loadAliases = useAliasStore((s) => s.loadAll)
  const loadRecentlyPlayed = useRecentActivityStore((s) => s.loadRecentlyPlayed)
  const loadMostUsed = useRecentActivityStore((s) => s.loadMostUsed)
  const loadProjects = useProjectStore((s) => s.loadAll)
  const loadBookmarks = useBookmarkStore((s) => s.loadAll)
  const loadDuplicates = useDuplicateStore((s) => s.loadDuplicates)

  const visibleTracks = useVisibleTracks()
  useKeyboardShortcuts(visibleTracks)

  const disabledFolders = useLibraryStore((s) => s.disabledFolders)
  const folderTree = useMemo(
    () => buildFolderTree(tracks, libraryRoots, disabledFolders),
    [tracks, libraryRoots, disabledFolders]
  )
  const filteredFolderTree = useMemo(
    () => filterFolderTree(folderTree, folderSearchQuery),
    [folderTree, folderSearchQuery]
  )

  useCustomKeybinds(visibleTracks)
  useMediaSession(visibleTracks)
  useMiniPlayerBridge(visibleTracks)
  useBackgroundWaveformGeneration(tracks)
  usePremiereAnalysisResponder()
  useGlassRefraction()
  useNoShiftTextSelect()

  useEffect(() => {
    // Rescan once on open so anything added since the app last ran shows up without
    // a manual click, then keep repeating in the background — rescan() no-ops on its
    // own if a scan is already running, so overlapping ticks can't stack up.
    loadInitial().then(() => rescanAll())
    void loadTags()
    void loadRatings()
    void loadAliases()
    void loadProjects()
    void loadBookmarks()
    const intervalId = setInterval(() => rescanAll(), AUTO_RESCAN_INTERVAL_MS)
    return () => clearInterval(intervalId)
  }, [loadInitial, rescanAll, loadTags, loadRatings, loadAliases, loadProjects, loadBookmarks])

  // The main process force-reopens its database connection on every window
  // focus (a confirmed-real bug where that connection could otherwise keep
  // reading stale data — see refreshDatabaseConnection in the main process) —
  // this re-fetches everything through the fresh connection so the UI actually
  // reflects it, rather than continuing to show whatever was loaded before.
  useEffect(() => {
    return window.api.onDatabaseRefreshed(() => {
      void loadInitial()
      void loadTags()
      void loadRatings()
      void loadAliases()
      void loadProjects()
      void loadBookmarks()
    })
  }, [loadInitial, loadTags, loadRatings, loadAliases, loadProjects, loadBookmarks])

  const withoutMood = useFilterStore((s) => s.withoutMood)
  const anyFilterActive = hasAnyFilterActive(
    selectedFolder,
    selectedTagIds,
    withoutMood,
    selectedFavoriteLevel,
    selectedEnergyLevels,
    searchQuery,
    activeView,
    minDurationSeconds,
    maxDurationSeconds,
    minBpm,
    maxBpm
  )

  // In the lit theme the disc, its ring and the meters are part of the scene behind the waveform.
  const gear = (
    <>
      <AudioAnalyzerPanels track={currentTrack} />
      <ReactiveVisualizer track={currentTrack} />
    </>
  )
  const sidebar = (
    <div className={styles.sidebar}>
      <UpdateBadge />
      <SyncBadge />
      <PremiereExtBadge />
      <SidebarSection title="Download" accentColor="var(--section-download)" storageKey="download">
        <button className={styles.textButton} onClick={() => setShowDownloadModal(true)}>
          Download from URL…
        </button>
      </SidebarSection>

      <SidebarSection title="Library" accentColor="var(--section-library)" storageKey="library">
        <div
          className={`${styles.sidebarItem} ${activeView === 'recentlyPlayed' ? styles.sidebarItemActive : ''}`}
          onClick={() => {
            setActiveView('recentlyPlayed')
            void loadRecentlyPlayed()
          }}
        >
          Recently Played
        </div>
        <div
          className={`${styles.sidebarItem} ${activeView === 'mostUsed' ? styles.sidebarItemActive : ''}`}
          onClick={() => {
            setActiveView('mostUsed')
            void loadMostUsed()
          }}
        >
          Most Used
        </div>
        <div
          className={`${styles.sidebarItem} ${activeView === 'duplicates' ? styles.sidebarItemActive : ''}`}
          onClick={() => {
            setActiveView('duplicates')
            void loadDuplicates()
          }}
        >
          Duplicates
        </div>
      </SidebarSection>

      <SidebarSection title="Favorites" accentColor="var(--section-favorites)" storageKey="favorites">
        <FavoritesSidebarSection />
      </SidebarSection>

      <SidebarSection title="Energy" accentColor="var(--section-energy)" storageKey="energy">
        <EnergySidebarSection />
      </SidebarSection>

      <SidebarSection
        title="Tags"
        accentColor="var(--section-tags)"
        storageKey="tags"
        extra={
          <button
            className={styles.textButton}
            title="Finds songs that build up and lets you tag them"
            onClick={() => setShowBuildUps(true)}
          >
            Find builds…
          </button>
        }
      >
        <TagSidebarSection />
      </SidebarSection>

      <SidebarSection title="Projects" accentColor="var(--section-projects)" storageKey="projects">
        <ProjectsSidebarSection />
      </SidebarSection>

      <SidebarSection
        title="Folders"
        accentColor="var(--section-folders)"
        storageKey="folders"
        extra={
          <button className={styles.textButton} onClick={() => addFolder()} disabled={isScanning}>
            + Add
          </button>
        }
      >
        {libraryRoots.length > 0 && (
          <>
            <input
              className={styles.folderSearchInput}
              placeholder="Find a folder…"
              value={folderSearchQuery}
              spellCheck={false}
              onChange={(e) => setFolderSearchQuery(e.target.value)}
            />
            <div
              className={`${styles.sidebarItem} ${selectedFolder === null ? styles.sidebarItemActive : ''}`}
              onClick={() => {
                setSelectedFolder(null)
                if (WORLDS) useWorldsStore.getState().showList()
              }}
            >
              All ({tracks.length})
            </div>
          </>
        )}
        <FolderTree
          nodes={filteredFolderTree}
          collapseSignal={collapseSignal}
          isFiltered={folderSearchQuery.trim().length > 0}
        />
        {libraryRoots.length > 0 && (
          <div className={styles.folderActions}>
            <button className={styles.textButton} disabled={isScanning} onClick={() => rescanAll()}>
              Rescan
            </button>
            <button className={styles.textButton} onClick={() => setCollapseSignal((n) => n + 1)}>
              Collapse all
            </button>
          </div>
        )}
      </SidebarSection>

      <SidebarSection title="Keybinds" accentColor="var(--section-keybinds)" storageKey="keybinds">
        <KeybindsSection folderTree={folderTree} />
      </SidebarSection>
    </div>
  )
  const search = (
    <input
      className={styles.searchInput}
      placeholder="Search tracks, tags, aliases…"
      value={searchQuery}
      spellCheck={false}
      onChange={(e) => setSearchQuery(e.target.value)}
    />
  )
  const filters = (
    <>
      <TagFilterSearch />
      <DurationFilterControl />
      <BpmFilterControl />
      <SearchBlacklistControl folderTree={folderTree} />
    </>
  )
  const status = (
    <>
      <ScanStatus />
      {scanError && <span className={styles.scanError}>{scanError}</span>}
      {loadError && <span className={styles.scanError}>Couldn't load your library: {loadError}</span>}
      {tagImportNote && <span className={styles.scanStatus}>{tagImportNote}</span>}
    </>
  )
  const sort = (
    <div className={styles.sortControl} title={activeView !== 'library' ? 'Sort only applies to library browsing' : undefined}>
      <select
        className={styles.sortSelect}
        value={sortBy}
        disabled={activeView !== 'library'}
        onChange={(e) => setSortBy(e.target.value as SortBy)}
      >
        <option value="folder">Folder</option>
        <option value="name">Name</option>
        <option value="recentlyAdded">Recently added</option>
        <option value="bpm">BPM</option>
      </select>
      <button
        className={styles.sortDirectionBtn}
        disabled={activeView !== 'library'}
        onClick={() => toggleSortDirection()}
        aria-label={sortDirection === 'asc' ? 'Ascending' : 'Descending'}
        title={sortDirection === 'asc' ? 'Ascending' : 'Descending'}
      >
        {sortDirection === 'asc' ? '↑' : '↓'}
      </button>
    </div>
  )
  const list = isLoadingInitial ? (
    <div className={styles.emptyHint}>Loading your library…</div>
  ) : loadError ? (
    <div className={styles.emptyHint}>Couldn't load your library — see the error above</div>
  ) : tracks.length === 0 && !isScanning ? (
    <div className={styles.emptyHint}>
      {disabledFolders.length > 0
        ? 'Every folder with songs is turned off — turn one on in the sidebar'
        : 'No library scanned yet — click “+ Add” to pick a folder'}
    </div>
  ) : (
    <TrackList
      tracks={visibleTracks}
      activeTrackId={currentTrack?.id ?? null}
      onSelectTrack={(track) => playTrack(track)}
    />
  )
  const dialogs = (
    <>
      {showBuildUps && <BuildUpsModal onClose={() => setShowBuildUps(false)} />}
      {showDownloadModal && (
        <DownloadModal folderTree={folderTree} onClose={() => setShowDownloadModal(false)} />
      )}
    </>
  )

  if (WORLDS && theme === 'worlds') {
    return (
      <>
        <PlaybackBoundaryWatcher visibleTracks={visibleTracks} />
        <WorldsShell
          sidebar={sidebar}
          search={search}
          filters={filters}
          status={status}
          sort={sort}
          list={list}
          visibleTracks={visibleTracks}
          anyFilterActive={anyFilterActive}
          onClearFilters={clearAllFilters}
          visuals={visualsOpen ? <NowPlayingView track={currentTrack} visibleTracks={visibleTracks} /> : null}
        />
        {dialogs}
      </>
    )
  }

  return (
    <div className={styles.shell} data-app-shell>
      <PlaybackBoundaryWatcher visibleTracks={visibleTracks} />
      <aside className={`${styles.sidebarPane} ${covered}`} data-pane="sidebar">
        {sidebar}
      </aside>

      <div className={`${styles.search} ${covered}`} data-pane="header">
        {search}
        {filters}
        {selectedTagIds.length > 0 && (
          <div className={styles.activeTagChips}>
            {selectedTagIds.map((tagId) => {
              const tag = tags.find((t) => t.id === tagId)
              if (!tag) return null
              return (
                <span key={tagId} className={styles.activeTagChip} onClick={() => toggleTag(tagId)}>
                  {tag.name} ×
                </span>
              )
            })}
            <span className={styles.clearFiltersBtn} onClick={() => clearTags()}>
              Clear tags
            </span>
          </div>
        )}
        {anyFilterActive && (
          <span className={styles.clearFiltersBtn} onClick={() => clearAllFilters()}>
            Clear all filters
          </span>
        )}
        {status}

        {tracks.length > 0 && (
          <span className={styles.songCount}>
            {visibleTracks.length === tracks.length
              ? `${tracks.length.toLocaleString()} songs`
              : `${visibleTracks.length.toLocaleString()} of ${tracks.length.toLocaleString()} songs`}
          </span>
        )}
        {sort}
      </div>

      <main className={`${styles.list} ${covered}`} data-pane="list">
        {list}
        {!visualsOpen && !lit && gear}
      </main>

      {visualsOpen && (
        <Suspense fallback={null}>
          <NowPlayingView track={currentTrack} visibleTracks={visibleTracks} />
        </Suspense>
      )}

      <footer className={styles.nowPlaying} data-pane="footer">
        <div className={styles.waveformArea} data-screen>
          <WaveformPanel />
        </div>
        <div className={styles.transportRow}>
          <NowPlayingBar />
          <ThemeSwitcher />
        </div>
      </footer>

      {dialogs}
    </div>
  )
}

export default AppShell

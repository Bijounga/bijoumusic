import { useMemo } from 'react'
import type { Tag, TagGroup, Track } from '@shared/types'
import { useFilterStore } from '../state/filterStore'
import { useLibraryStore } from '../state/libraryStore'
import { useTagStore } from '../state/tagStore'
import { moodTags, sceneForMood } from './moods'
import { SCENES, type Scene } from './scenes'
import { useWorldsStore } from './worldsStore'

// Every mood tag is a place with its own scene. Songs without a mood have a place too, and so does
// everything together, so no song is ever out of reach.

export interface Place {
  /** 'all', 'none', or 't' and the tag's number. */
  id: string
  tagId: number | 'none' | null
  name: string
  scene: Scene
  count: number
}

export interface Places {
  list: Place[]
  byId: Map<string, Place>
}

const sceneById = new Map(SCENES.map((s) => [s.id, s]))
/** "All songs" and "No mood yet" keep theirs to themselves. */
const forMoods = SCENES.map((s) => s.id).filter((id) => id !== 'planet' && id !== 'fog')
export const sceneOf = (id: string): Scene => sceneById.get(id) ?? SCENES[0]

/** A scene for every mood: the one the user picked, or else the one its name asks for, or else one
 *  that is still free. No two look the same as long as there are enough of them. */
function giveScenes(moods: Tag[], picks: Record<string, string>): Map<number, Scene> {
  const given = new Map<number, Scene>()
  const used = new Set<string>()
  const give = (tag: Tag, id: string): void => {
    given.set(tag.id, sceneOf(id))
    used.add(id)
  }
  const nameOf = (tag: Tag): string => tag.name.toLowerCase()
  for (const tag of moods) if (sceneById.has(picks[nameOf(tag)])) give(tag, picks[nameOf(tag)])
  for (const tag of moods) {
    const id = sceneForMood(tag)
    if (id && !given.has(tag.id) && !used.has(id)) give(tag, id)
  }
  for (const tag of moods) {
    if (given.has(tag.id)) continue
    // Starting at the tag's own number, so another new tag doesn't move all of these around.
    const inTurn = forMoods.map((_, i) => forMoods[(tag.id + i) % forMoods.length])
    give(tag, inTurn.find((id) => !used.has(id)) ?? sceneForMood(tag) ?? inTurn[0])
  }
  return given
}

let last: { key: unknown[]; places: Places } | null = null

function build(tracks: Track[], trackTags: Map<number, Set<number>>, tags: Tag[], groups: TagGroup[], picks: Record<string, string>): Places {
  const key = [tracks, trackTags, tags, groups, picks]
  if (last && last.key.every((v, i) => v === key[i])) return last.places
  const moods = moodTags(groups, tags)
  const counts = new Map<number, number>(moods.map((t) => [t.id, 0]))
  let none = 0
  for (const track of tracks) {
    let any = false
    for (const id of trackTags.get(track.id) ?? []) {
      const n = counts.get(id)
      if (n === undefined) continue
      counts.set(id, n + 1)
      any = true
    }
    if (!any) none++
  }

  const scenes = giveScenes(moods, picks)
  const list: Place[] = [
    { id: 'all', tagId: null, name: 'All songs', scene: sceneOf(picks['*all'] ?? 'planet'), count: tracks.length },
    ...moods.map((t) => ({ id: `t${t.id}`, tagId: t.id, name: t.name, scene: scenes.get(t.id)!, count: counts.get(t.id)! }))
  ]
  if (moods.length > 0) list.push({ id: 'none', tagId: 'none', name: 'No mood yet', scene: sceneOf(picks['*none'] ?? 'fog'), count: none })
  const places = { list, byId: new Map(list.map((p) => [p.id, p])) }
  last = { key, places }
  return places
}

export function usePlaces(): Places {
  const tracks = useLibraryStore((s) => s.tracks)
  const trackTags = useTagStore((s) => s.trackTags)
  const tags = useTagStore((s) => s.tags)
  const groups = useTagStore((s) => s.groups)
  const picks = useWorldsStore((s) => s.picks)
  return useMemo(() => build(tracks, trackTags, tags, groups, picks), [tracks, trackTags, tags, groups, picks])
}

/** The place the list is showing right now. */
export function useHere(places: Places): Place {
  const tagIds = useFilterStore((s) => s.selectedTagIds)
  const withoutMood = useFilterStore((s) => s.withoutMood)
  const view = useFilterStore((s) => s.activeView)
  if (view === 'library') {
    if (withoutMood && places.byId.has('none')) return places.byId.get('none')!
    for (const id of [...tagIds].reverse()) {
      const place = places.byId.get(`t${id}`)
      if (place) return place
    }
  }
  return places.byId.get('all')!
}

/** Where a song lives. With several moods it's the one the fewest songs have: that says the most
 *  about it, and brings the smaller places to life too. */
export function placeOfTrack(places: Places, tagIds: Set<number> | undefined): Place | null {
  let home: Place | null = null
  for (const place of places.list) {
    if (typeof place.tagId === 'number' && tagIds?.has(place.tagId) && (!home || place.count < home.count)) home = place
  }
  return home
}

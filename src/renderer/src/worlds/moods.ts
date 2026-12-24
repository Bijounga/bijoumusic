import type { Tag, TagGroup } from '@shared/types'

/** What moods are called, each with the scene that fits it (scenes.ts). */
const SCENE_FOR: Record<string, string> = {
  hopeful: 'hills', chill: 'aurora', melancholic: 'rain', hype: 'city', epic: 'peaks', goofy: 'bubbles',
  serene: 'reef', tension: 'storm', 'bombastic-heavy': 'volcano', bombastic: 'volcano', heavy: 'volcano',
  adventure: 'islands', victory: 'castle', mysterious: 'forest', ominous: 'redmoon', awkward: 'desert',
  'build-up': 'launch', buildup: 'launch', happy: 'balloons', intense: 'neon', calm: 'lotus', upbeat: 'beach',
  sad: 'leaves', beachy: 'beach', ambient: 'planet', dreamy: 'aurora', dark: 'redmoon', scary: 'redmoon',
  romantic: 'lotus', relaxing: 'lotus', energetic: 'neon', fun: 'bubbles', funny: 'bubbles', nostalgic: 'leaves',
  suspense: 'storm', angry: 'volcano', inspiring: 'hills', uplifting: 'hills', peaceful: 'reef', magical: 'forest',
  heroic: 'castle', lonely: 'rain', silly: 'bubbles', space: 'planet', loss: 'leaves'
}
const byName = new Map(Object.entries(SCENE_FOR))
export const sceneForMood = (tag: Tag): string | undefined => byName.get(tag.name.toLowerCase())

/** The tags that are moods: the ones in the section called that or, without one, in the section with
 *  the most of the names above. Loose tags with such a name count too. */
export function moodTags(groups: TagGroup[], tags: Tag[]): Tag[] {
  let section = groups.find((g) => /mood|vibe|feel/i.test(g.name))
  if (!section) {
    let most = 0
    for (const group of groups) {
      const count = tags.filter((t) => t.groupId === group.id && sceneForMood(t)).length
      if (count > most) {
        most = count
        section = group
      }
    }
  }
  return tags.filter((t) => (t.groupId === null ? sceneForMood(t) !== undefined : t.groupId === section?.id))
}

import { useLayoutEffect, useRef } from 'react'
import { css } from '../../nowplaying/color'
import type { Place } from '../../worlds/places'
import { onStage } from '../../worlds/theatre'
import { useWorldsStore } from '../../worlds/worldsStore'

// The two sizes a place comes in: a tile on the wall and a small one in the row on top. The scene
// itself is drawn behind the tile (WorldsBackdrop), and right into the small one.

const number = new Intl.NumberFormat()
const unit = (n: number): string => (n === 1 ? 'song' : 'songs')
export const songs = (n: number): string => `${number.format(n)} ${unit(n)}`

interface PictureProps {
  place: Place
  className: string
  /** The playing song lives here. */
  playing: boolean
  onPick: (event: React.MouseEvent) => void
}

const pointing = (id: string): Pick<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onPointerEnter' | 'onPointerLeave' | 'onFocus' | 'onBlur'> => {
  const { point } = useWorldsStore.getState()
  return {
    onPointerEnter: () => point(id),
    onPointerLeave: () => useWorldsStore.getState().pointed === id && point(null),
    onFocus: (e) => e.currentTarget.matches(':focus-visible') && point(id),
    onBlur: () => useWorldsStore.getState().pointed === id && point(null)
  }
}

export function Tile({ place, className, playing, onPick }: PictureProps): React.JSX.Element {
  const ref = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    onStage.tiles.set(place.id, el)
    return () => {
      if (onStage.tiles.get(place.id) === el) onStage.tiles.delete(place.id)
    }
  }, [place.id])
  return (
    <button
      ref={ref}
      className={className}
      data-tile={place.id}
      data-playing={playing || undefined}
      style={{ '--a': css(place.scene.colors.main), '--b': css(place.scene.colors.deep) } as React.CSSProperties}
      onClick={onPick}
      {...pointing(place.id)}
    >
      <span>
        <b>{place.name}</b>
        <i>
          {playing ? (
            <>
              ♪<em> Playing now</em>
            </>
          ) : (
            <>
              {number.format(place.count)}
              <em> {unit(place.count)}</em>
            </>
          )}
        </i>
      </span>
    </button>
  )
}

export function Thumb({ place, className, playing, onPick, here }: PictureProps & { here: boolean }): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    onStage.thumbs.set(place.id, el)
    onStage.changed()
    return () => {
      if (onStage.thumbs.get(place.id) === el) onStage.thumbs.delete(place.id)
    }
  }, [place.id])
  useLayoutEffect(() => {
    if (here) button.current!.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [here])
  return (
    <button
      ref={button}
      className={className}
      data-thumb={place.id}
      data-playing={playing || undefined}
      aria-current={here || undefined}
      title={`${place.name}: ${songs(place.count)}`}
      onClick={onPick}
      {...pointing(place.id)}
    >
      <canvas ref={ref} width={192} height={108} />
      <span>{place.name}</span>
    </button>
  )
}

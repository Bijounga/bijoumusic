import { useState } from 'react'
import type { Track } from '@shared/types'
import { usePremiereStatus } from '../../hooks/usePremiereStatus'
import { usePremiereExport } from '../../hooks/usePremiereExport'
import { usePreviewClipStore } from '../../state/previewClipStore'
import TagEditorPopover from '../tags/TagEditorPopover'
import AliasEditorPopover from '../aliases/AliasEditorPopover'
import BookmarksPopover from './BookmarksPopover'
import PreviewClipPopover from './PreviewClipPopover'
import ProjectPickerPopover from '../projects/ProjectPickerPopover'
import FavoriteSelector from '../favorites/FavoriteSelector'
import EnergySelector from '../favorites/EnergySelector'
import { RangeIcon, SendIcon } from '../common/ActionIcons'
import { DragHandleIcon } from './TransportIcons'
import styles from './NowPlayingBar.module.css'

/** Everything that can be done with the playing song: hand it to an editor, rate it, tag it,
 *  bookmark it, cut a clip from it. */
function SongTools({ track, labels = false }: { track: Track | null; labels?: boolean }): React.JSX.Element {
  const isDrawingRange = usePreviewClipStore((s) => s.isDrawingRange)
  const toggleDrawingRange = usePreviewClipStore((s) => s.toggleDrawingRange)
  const premiereConnected = usePremiereStatus()
  const premiereExport = usePremiereExport(track)
  const [sendingToPremiere, setSendingToPremiere] = useState(false)
  const [sendingToStudio, setSendingToStudio] = useState(false)

  async function sendToStudio(): Promise<void> {
    if (!track || sendingToStudio) return
    setSendingToStudio(true)
    try {
      await window.api.studioSendTrack(track.id)
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err))
    } finally {
      setSendingToStudio(false)
    }
  }

  async function handlePremiereButtonClick(): Promise<void> {
    if (!premiereConnected) {
      alert("Premiere extension not connected — open Premiere with the BijouMusic panel loaded, then try again.")
      return
    }
    if (!track) {
      alert('Select a track first.')
      return
    }
    setSendingToPremiere(true)
    try {
      await premiereExport.sendToPremiere()
    } catch (err) {
      alert(`Couldn't send to Premiere: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setSendingToPremiere(false)
    }
  }

  return (
    <>
      <div className={styles.toolGroup}>
        <button
          className={styles.dragHandleBtn}
          disabled={!track}
          draggable={!!track}
          onDragStart={(e) => {
            e.preventDefault()
            if (!track) return
            // Tells the extension what to watch for before the drag actually starts —
            // dragstart can't await this (the gesture would be long over by the time
            // an async round trip resolves), so the temp file has to already be ready
            // (see usePremiereExport) and this notification is fire-and-forget.
            premiereExport.notifyExpectedDrop()
            window.api.startTrackDrag([premiereExport.getDragPath()])
          }}
          aria-label="Drag into Bijou Studio, Premiere or DaVinci"
          title="Drag into Bijou Studio, Premiere or DaVinci"
        >
          <DragHandleIcon size={16} />
          {labels && 'Drag into your edit'}
        </button>

        <button
          className={styles.premiereStatusBtn}
          onClick={() => void handlePremiereButtonClick()}
          disabled={sendingToPremiere}
          aria-label="Send to Premiere"
          title={
            sendingToPremiere
              ? 'Sending…'
              : premiereConnected
                ? 'Send the current track to Premiere'
                : 'Premiere extension not connected — open Premiere with the BijouMusic panel loaded'
          }
        >
          <span className={`${styles.premiereStatusDot} ${premiereConnected ? styles.premiereStatusDotOn : ''}`} />
          <SendIcon size={16} />
          {labels && 'Premiere'}
        </button>

        <button
          className={styles.premiereStatusBtn}
          disabled={!track || sendingToStudio}
          onClick={() => void sendToStudio()}
          aria-label="Send to Bijou Studio"
          title="Place the track or selected range at the Bijou Studio playhead"
        >
          <SendIcon size={14} />
          {sendingToStudio ? 'Sending…' : 'Studio'}
        </button>
      </div>
      <div className={styles.toolGroup}>
        <EnergySelector track={track} />
        <FavoriteSelector track={track} />
      </div>
      <div className={styles.toolGroup}>
        <AliasEditorPopover track={track} />
        <BookmarksPopover track={track} />
        <PreviewClipPopover track={track} />
        <button
          className={`${styles.auditionBtn} ${isDrawingRange ? styles.auditionBtnActive : ''}`}
          onClick={() => toggleDrawingRange()}
          aria-label="Draw range"
          title={
            isDrawingRange
              ? 'Draw range on — click and drag on the waveform to set the in/out points'
              : 'Draw range: click and drag on the waveform to set the in/out points'
          }
        >
          <RangeIcon />
        </button>
        <ProjectPickerPopover track={track} />
        <TagEditorPopover track={track} />
      </div>
    </>
  )
}

export default SongTools

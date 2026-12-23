import { useLibraryStore } from '../../state/libraryStore'
import styles from './AppShell.module.css'

/** "Scanning… 1,200/3,328". On its own so its several updates a second redraw this text
 *  and not the whole window. */
function ScanStatus(): React.JSX.Element | null {
  const isScanning = useLibraryStore((s) => s.isScanning)
  const progress = useLibraryStore((s) => s.scanProgress)
  if (!isScanning) return null
  return (
    <span className={styles.scanStatus}>
      Scanning… {progress ? `${progress.scanned.toLocaleString()}/${progress.total.toLocaleString()}` : ''}
    </span>
  )
}

export default ScanStatus

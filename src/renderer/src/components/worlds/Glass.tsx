import { useLayoutEffect, useRef } from 'react'
import { onStage } from '../../worlds/theatre'
import styles from './Worlds.module.css'

/** The frosted glass of a pane: the light of the scene behind it. */
function Glass(): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current!
    onStage.glass.add(canvas)
    const observer = new ResizeObserver(() => onStage.changed())
    observer.observe(canvas)
    return () => {
      observer.disconnect()
      onStage.glass.delete(canvas)
      onStage.changed()
    }
  }, [])
  return <canvas ref={ref} className={styles.glass} width={2} height={2} aria-hidden="true" />
}

export default Glass

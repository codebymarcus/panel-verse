import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { boundsFor, scaleFor, zoomOffset, type Sizing } from '../utils/fit'
import styles from './PageCanvas.module.scss'

type Props = { sizing: Sizing; loading: boolean; children: ReactNode }

export function PageCanvas({ sizing, loading, children }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const previous = useRef<Sizing | null>(null)

  useLayoutEffect(() => {
    const viewport = root.current!
    const strip = stage.current!
    if (loading) {
      previous.current = null
      return
    }
    const images = Array.from(strip.querySelectorAll('img'))
    if (!images.length || images.some(img => !img.naturalWidth)) return
    const bounds = boundsFor(images.map(img => ({ width: img.naturalWidth, height: img.naturalHeight })))
    const gap = strip.childElementCount > 1 ? 2 : 0

    function resize() {
      const w = viewport.clientWidth
      const h = viewport.clientHeight
      if (!w || !h) return
      const old = previous.current
      const zooming = old && old !== sizing && old.fit === sizing.fit && (old.zoom !== sizing.zoom || sizing.focus)
      const before = strip.getBoundingClientRect()
      const left = viewport.scrollLeft
      const top = viewport.scrollTop
      const available = strip.childElementCount > images.length ? w / 2 : w
      const scale = scaleFor(sizing.fit, bounds.width, bounds.height, available - gap, h) * sizing.zoom
      for (const img of images) {
        img.style.width = img.naturalWidth * scale + 'px'
        img.style.height = img.naturalHeight * scale + 'px'
      }
      const after = strip.getBoundingClientRect()
      viewport.toggleAttribute('data-pannable', viewport.scrollWidth > w || viewport.scrollHeight > h)
      if (old && old !== sizing && sizing.restore) {
        viewport.scrollLeft = sizing.restore.x
        viewport.scrollTop = sizing.restore.y
      } else if (zooming && before.width && before.height) {
        viewport.scrollLeft = zoomOffset(left, sizing.point?.x ?? w / 2, w, before.width, after.width,
          sizing.focus ? viewport.clientWidth / 2 : undefined)
        viewport.scrollTop = zoomOffset(top, sizing.point?.y ?? h / 2, h, before.height, after.height,
          sizing.focus ? viewport.clientHeight / 2 : undefined)
      } else if (!old || old.fit !== sizing.fit) {
        viewport.scrollLeft = Math.max(0, (after.width - w) / 2)
        viewport.scrollTop = 0
      }
      previous.current = sizing
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [sizing, loading])

  return (
    <div ref={root} data-zoom className={styles.canvas}>
      <div ref={stage} className={styles.stage}>{children}</div>
    </div>
  )
}

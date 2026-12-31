import { useEffect, useRef, useState } from 'react'
import { useScroll } from '../hooks/use-scroll'
import { usePan } from '../hooks/use-pan'
import type { createPageCache } from '../utils/cache'
import type { Sizing } from '../utils/fit'
import styles from './ContinuousPages.module.scss'
import readerStyles from './ReaderPage.module.scss'

type Props = {
  cache: ReturnType<typeof createPageCache>
  count: number
  target: { index: number; offset?: number }
  sizing?: Sizing
  onIndex(index: number, offset: number): void
  onDisplay?(index: number): void
  onForward?(): void
}

type ImageState = { url?: string; error?: string; ready?: boolean }

export function ContinuousPages({ cache, count, target, onIndex, onDisplay, onForward, sizing }: Props) {
  const pan = usePan()
  const { root, track, frame, measure, observe } = useScroll(count, target, onIndex, sizing)
  const first = frame?.first ?? 0
  const last = frame?.last ?? -1
  const live = useRef(new Map<number, string>())
  const [images, setImages] = useState(new Map<number, ImageState>())
  // Drop old sources before rendering a smaller window, even when no new blobs arrive.
  if ([...images.keys()].some(index => index < first - 1 || index > last + 1)) {
    setImages(new Map([...images].filter(([index]) => index >= first - 1 && index <= last + 1)))
  }

  useEffect(() => {
    const urls = live.current
    return () => {
      for (const url of urls.values()) URL.revokeObjectURL(url)
      urls.clear()
    }
  }, [])

  useEffect(() => {
    if (last < first) return
    let active = true
    const urls = live.current
    const inRange = (index: number) => index >= first - 1 && index <= last + 1
    for (const [index, url] of urls) {
      if (!inRange(index)) {
        URL.revokeObjectURL(url)
        urls.delete(index)
      }
    }
    function publish(index: number, blob: Blob | null) {
      if (!active || urls.has(index)) return
      const url = blob ? URL.createObjectURL(blob) : undefined
      if (url) urls.set(index, url)
      setImages(previous => new Map(previous).set(index, url ? { url } : { error: `Cannot read page ${index + 1}.` }))
    }
    const indices = Array.from({ length: last - first + 1 }, (_, i) => first + i)
    cache.showPages(indices, publish).forEach((request, position) => {
      const index = indices[position]
      request.then(blob => { if (blob) publish(index, blob) }, () => publish(index, null))
    })
    return () => { active = false }
  }, [cache, first, last])

  const rows = []
  if (frame) {
    for (let index = Math.max(0, first - 1); index <= Math.min(count - 1, last + 1); index++) {
      const image = images.get(index)
      const top = frame.offsets[index]
      rows.push(
        <div ref={observe} key={index} className={styles.slot} style={{ top, height: frame.offsets[index + 1] - top }}>
          {image?.error ? <p role="alert">{image.error}</p> : image?.url && (
            <img src={image.url} draggable={false} alt={`Page ${index + 1} of ${count}`}
              onLoad={event => {
                measure(index, event.currentTarget)
                setImages(prev => new Map(prev).set(index, { ...image, ready: true }))
              }}
              onError={() => setImages(prev => new Map(prev).set(index, { error: `Cannot display page ${index + 1}.` }))} />
          )}
        </div>,
      )
    }
  }
  const center = frame && images.get(frame.center)
  useEffect(() => {
    if (frame && center?.ready) onDisplay?.(frame.center)
  }, [frame, center, onDisplay])
  const loading = !center?.ready && !center?.error
  const lastMotion = useRef(-Infinity)
  const swipe = useRef<number | null>(null)
  function atBottom() {
    const el = root.current
    return frame?.center === count - 1 && center?.ready && el &&
      el.scrollHeight - el.scrollTop - el.clientHeight <= 1
  }
  function move(y: number) {
    if (swipe.current === null || swipe.current - y < 40) return
    swipe.current = null
    if (atBottom()) onForward?.()
  }
  return (
    <div ref={pan} className={styles.container}>
      <div ref={root} data-zoom className={styles.scroll} role="region" aria-label="Continuous pages" tabIndex={0}
        onScroll={() => { lastMotion.current = performance.now() }}
        onWheel={event => {
          const now = performance.now()
          // A wheel burst can keep firing well after the last scroll event.
          const fresh = now - lastMotion.current > 300
          lastMotion.current = now
          if (fresh && event.deltaY > Math.abs(event.deltaX) && !event.ctrlKey && !event.metaKey && atBottom()) {
            onForward?.()
          }
        }}
        onPointerDown={event => {
          swipe.current = event.pointerType !== 'touch' && event.button === 0 && atBottom() ? event.clientY : null
        }}
        onPointerMove={event => { if (event.buttons === 1) move(event.clientY) }}
        onPointerUp={() => { swipe.current = null }}
        onTouchStart={event => {
          swipe.current = event.touches.length === 1 && atBottom() ? event.touches[0].clientY : null
        }}
        onTouchMove={event => { if (event.touches.length === 1) move(event.touches[0].clientY) }}
        onTouchEnd={() => { swipe.current = null }}>
        <div ref={track} className={styles.track}>{rows}</div>
      </div>
      {loading && <span className={readerStyles.spinner} role="status" aria-label="Loading page" />}
    </div>
  )
}

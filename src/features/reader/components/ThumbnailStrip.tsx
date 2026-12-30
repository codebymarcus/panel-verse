import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import styles from './ThumbnailStrip.module.scss'

const step = 84

type Props = {
  count: number
  index: number
  rtl: boolean
  show(index: number): void
  thumbnail(index: number, signal: AbortSignal): Promise<Blob | null>
}

function Preview({ index, thumbnail }: Pick<Props, 'index' | 'thumbnail'>) {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    const controller = new AbortController()
    let url: string | undefined
    void thumbnail(index, controller.signal).then(blob => {
      if (!blob || controller.signal.aborted) return
      url = URL.createObjectURL(blob)
      setSrc(url)
    })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [index, thumbnail])
  return src && <img src={src} alt="" />
}

export function ThumbnailStrip({ count, index, rtl, show, thumbnail }: Props) {
  const strip = useRef<HTMLDivElement>(null)
  const [range, setRange] = useState({ first: 0, end: 0 })

  useLayoutEffect(() => {
    const el = strip.current!
    function measure() {
      const offset = Math.abs(el.scrollLeft)
      const first = Math.floor(offset / step)
      const end = Math.min(count, Math.ceil((offset + el.clientWidth) / step))
      setRange(old => old.first === first && old.end === end ? old : { first, end })
    }
    function reveal() {
      const offset = Math.abs(el.scrollLeft)
      const start = index * step
      const target = Math.min(start, Math.max(offset, start + step - el.clientWidth))
      el.scrollLeft = rtl ? -target : target
      measure()
    }
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.deltaX || !event.deltaY || el.scrollWidth <= el.clientWidth) return
      event.preventDefault()
      el.scrollLeft += (rtl ? -1 : 1) * event.deltaY
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(el)
    el.addEventListener('scroll', measure)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', measure)
      el.removeEventListener('wheel', wheel)
    }
  }, [count, index, rtl])

  return (
    <div ref={strip} className={styles.strip} dir={rtl ? 'rtl' : 'ltr'}
      role="region" aria-label="Page thumbnails">
      <div className={styles.track} style={{ width: count * step }}>
        {Array.from({ length: range.end - range.first }, (_, i) => {
          const page = range.first + i
          return (
            <button key={page} className={styles.tile} onClick={() => show(page)}
              style={{ insetInlineStart: page * step + 4, width: step - 8 }}
              aria-current={index === page ? 'page' : undefined} aria-label={`Go to page ${page + 1}`}>
              <Preview index={page} thumbnail={thumbnail} />
              <span>{page + 1}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

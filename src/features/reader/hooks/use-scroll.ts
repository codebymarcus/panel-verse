import { useCallback, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { scaleFor, zoomOffset, type Sizing } from '../utils/fit'
import { readerBars } from '../utils/controls'

type Frame = { offsets: number[]; first: number; last: number; center: number }
type Target = { index: number; offset?: number }

function pageAt(offsets: number[], y: number) {
  let low = 0
  let high = offsets.length - 1
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2)
    if (offsets[mid] <= y) low = mid
    else high = mid
  }
  return low
}

const initialSize: Sizing = { fit: 'width', zoom: 1 }

export function useScroll(count: number, target: Target, onIndex: (index: number, offset: number) => void, sizing = initialSize) {
  const root = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const observer = useRef<IntersectionObserver | null>(null)
  const observe = useCallback((slot: HTMLDivElement | null) => {
    if (!slot) return
    const current = observer.current
    current?.observe(slot)
    return () => current?.unobserve(slot)
  }, [])
  const [frame, setFrame] = useState<Frame | null>(null)
  const notify = useEffectEvent(onIndex)
  const controls = useRef<{
    jump(target: Target): void
    resize(size: Sizing): void
    measure(index: number, ratio: number): void
  } | null>(null)

  useLayoutEffect(() => {
    const viewport = root.current!
    const strip = track.current!
    const bars = readerBars(viewport)
    const ratios = new Map<number, number>()
    let offsets: number[] = []
    let height = 0
    let width = 0
    let trackWidth = 0
    let sizeMode = initialSize
    let current: Frame | undefined
    let restored: Target | undefined
    let bookmark: { index: number; fraction: number; x: number } | undefined

    function update() {
      if (!height) return
      const top = viewport.scrollTop
      const center = pageAt(offsets, top + height / 2)
      const size = offsets[center + 1] - offsets[center]
      const within = top + height / 2 - offsets[center]
      // Chrome can round a restored scrollTop to the nearest pixel.
      if (restored?.index !== center || restored.offset === undefined ||
          Math.abs(within - restored.offset * size) > .5) restored = undefined
      notify(center, restored?.offset ?? Math.max(0, Math.min(1, within / size)))
      const first = pageAt(offsets, top)
      const last = pageAt(offsets, top + height - 1)
      if (current?.offsets === offsets && current.first === first &&
          current.last === last && current.center === center) return
      current = { offsets, first, last, center }
      setFrame(current)
    }

    function layout(jump?: Target, action?: Sizing) {
      if (jump) restored = jump
      const point = action?.point
      const restore = action?.restore && bookmark
      const y = viewport.scrollTop + (point?.y ?? height / 2)
      const anchor = jump?.index ?? restore?.index ?? pageAt(offsets, y)
      const fraction = restore?.fraction ?? (height ? (y - offsets[anchor]) / (offsets[anchor + 1] - offsets[anchor]) : 0)
      const oldLeft = viewport.scrollLeft
      const oldWidth = trackWidth
      height = viewport.clientHeight
      width = viewport.clientWidth
      if (!height || !width) return
      // Estimate unmeasured pages at 2:3. Only the offsets, not image data, scale with book length.
      const pageWidth = (ratio: number) => scaleFor(sizeMode.fit, 1, ratio, width, height) * sizeMode.zoom
      trackWidth = pageWidth(1.5)
      for (const ratio of ratios.values()) trackWidth = Math.max(trackWidth, pageWidth(ratio))
      strip.style.width = trackWidth + 'px'
      const size = (i: number) => {
        const ratio = ratios.get(i) ?? 1.5
        return Math.max(32, Math.round(pageWidth(ratio) * ratio))
      }
      // Continuous mode has no outer canvas inset, so leave a small gap at both ends.
      const gap = 12
      offsets = [Math.max(bars.top + gap, (height - size(0)) / 2)]
      for (let i = 0; i < count; i++) offsets.push(offsets[i] + size(i))
      const tail = Math.max(bars.bottom + gap, (height - size(count - 1)) / 2)
      strip.style.height = offsets[count] + tail + 'px'
      const within = jump && jump.offset === undefined ? Math.min(height, size(anchor)) / 2
        : (jump?.offset ?? fraction) * size(anchor)
      const destination = action?.focus ? height / 2 : point?.y ?? height / 2
      viewport.scrollTop = Math.max(0, offsets[anchor] + within - destination)
      if (restore) {
        viewport.scrollLeft = restore.x * trackWidth - width / 2
      } else if (oldWidth && (oldWidth !== trackWidth || action?.focus)) {
        viewport.scrollLeft = zoomOffset(oldLeft, point?.x ?? width / 2, width, oldWidth, trackWidth,
          action?.focus ? width / 2 : undefined)
      }
      update()
    }

    controls.current = {
      jump: layout,
      resize(next) {
        // Other pages can change height while panning. Save a page-relative position.
        if (next.focus && height && trackWidth) {
          const y = viewport.scrollTop + height / 2
          const index = pageAt(offsets, y)
          bookmark = {
            index,
            fraction: (y - offsets[index]) / (offsets[index + 1] - offsets[index]),
            x: .5 + (viewport.scrollLeft - Math.max(0, trackWidth - width) / 2) / trackWidth,
          }
        }
        sizeMode = next
        if (height) layout(undefined, next)
        if (!next.focus) bookmark = undefined
      },
      measure(index, ratio) {
        if (ratios.get(index) === ratio) return
        ratios.set(index, ratio)
        layout()
      },
    }
    const resize = new ResizeObserver(() => layout())
    resize.observe(viewport)
    bars.observe(resize)
    viewport.addEventListener('scroll', update, { passive: true })
    observer.current = new IntersectionObserver(update, { root: viewport })
    return () => {
      viewport.removeEventListener('scroll', update)
      resize.disconnect()
      observer.current?.disconnect()
      controls.current = null
    }
  }, [count])

  useLayoutEffect(() => { controls.current?.resize(sizing) }, [sizing, count])
  useLayoutEffect(() => { controls.current?.jump(target) }, [target, count])

  function measure(index: number, image: HTMLImageElement) {
    if (image.naturalWidth && image.naturalHeight) {
      controls.current?.measure(index, image.naturalHeight / image.naturalWidth)
    }
  }

  return { root, track, frame, measure, observe }
}

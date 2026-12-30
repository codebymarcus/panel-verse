import { useCallback, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'

type Frame = { offsets: number[]; first: number; last: number; center: number }
type Target = { index: number }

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

export function useScroll(count: number, target: Target, onIndex: (index: number) => void) {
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
    jump(index: number): void
    measure(index: number, ratio: number): void
  } | null>(null)

  useLayoutEffect(() => {
    const viewport = root.current!
    const strip = track.current!
    const ratios = new Map<number, number>()
    let offsets: number[] = []
    let height = 0
    let width = 0
    let current: Frame | undefined

    function update() {
      if (!height) return
      const top = viewport.scrollTop
      const center = pageAt(offsets, top + height / 2)
      const first = pageAt(offsets, top)
      const last = pageAt(offsets, top + height - 1)
      if (current?.offsets === offsets && current.first === first &&
          current.last === last && current.center === center) return
      if (current?.center !== center) notify(center)
      current = { offsets, first, last, center }
      setFrame(current)
    }

    function layout(jump?: number) {
      const y = viewport.scrollTop + height / 2
      const anchor = jump ?? pageAt(offsets, y)
      const fraction = height ? (y - offsets[anchor]) / (offsets[anchor + 1] - offsets[anchor]) : 0
      height = viewport.clientHeight
      width = strip.clientWidth || viewport.clientWidth
      if (!height || !width) return
      // Estimate unmeasured pages at 2:3. Only the offsets, not image data, scale with book length.
      const size = (i: number) => Math.max(32, Math.round(width * (ratios.get(i) ?? 1.5)))
      offsets = [Math.max(0, (height - size(0)) / 2)]
      for (let i = 0; i < count; i++) offsets.push(offsets[i] + size(i))
      const tail = Math.max(0, (height - size(count - 1)) / 2)
      strip.style.height = offsets[count] + tail + 'px'
      const within = jump === undefined ? fraction * size(anchor) : Math.min(height, size(anchor)) / 2
      viewport.scrollTop = Math.max(0, offsets[anchor] + within - height / 2)
      update()
    }

    controls.current = {
      jump: layout,
      measure(index, ratio) {
        if (ratios.get(index) === ratio) return
        ratios.set(index, ratio)
        layout()
      },
    }
    const resize = new ResizeObserver(() => {
      if (height !== viewport.clientHeight || width !== strip.clientWidth) layout()
    })
    resize.observe(viewport)
    viewport.addEventListener('scroll', update, { passive: true })
    observer.current = new IntersectionObserver(update, { root: viewport })
    return () => {
      viewport.removeEventListener('scroll', update)
      resize.disconnect()
      observer.current?.disconnect()
      controls.current = null
    }
  }, [count])

  useLayoutEffect(() => { controls.current?.jump(target.index) }, [target, count])

  function measure(index: number, image: HTMLImageElement) {
    if (image.naturalWidth && image.naturalHeight) {
      controls.current?.measure(index, image.naturalHeight / image.naturalWidth)
    }
  }

  return { root, track, frame, measure, observe }
}

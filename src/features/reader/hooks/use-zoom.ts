import { useEffect, useState } from 'react'
import type { Fit, Sizing } from '../utils/fit'

export function useZoom() {
  const [sizing, setSizing] = useState<Sizing>({ fit: 'screen', zoom: 1 })

  function changeZoom(step: number, point?: Sizing['point']) {
    setSizing(old => {
      const zoom = Math.max(.25, Math.min(4, old.zoom + step * .25))
      return { fit: old.fit, zoom, point }
    })
  }

  useEffect(() => {
    function wheel(event: WheelEvent) {
      if (!(event.target instanceof Element)) return
      const edge = event.target.closest('[data-page-edge]')
      const viewport = edge
        ? edge.parentElement?.querySelector('[data-zoom]')
        : event.target.closest('[data-zoom]')
      if (!viewport) return
      if (!event.ctrlKey && !event.metaKey) {
        // Edge buttons overlay the scrollable page but are not its descendants.
        if (edge) {
          const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1
          viewport.scrollBy(event.deltaX * unit, event.deltaY * unit)
          event.preventDefault()
        }
        return
      }
      if (!event.deltaY) return
      event.preventDefault()
      const rect = viewport.getBoundingClientRect()
      changeZoom(-Math.sign(event.deltaY), {
        x: event.clientX - rect.left - viewport.clientLeft,
        y: event.clientY - rect.top - viewport.clientTop,
      })
    }
    window.addEventListener('wheel', wheel, { passive: false })
    return () => window.removeEventListener('wheel', wheel)
  }, [])

  function fitTo(fit: Fit) {
    setSizing({ fit, zoom: 1 })
  }

  return { sizing, changeZoom, fitTo }
}

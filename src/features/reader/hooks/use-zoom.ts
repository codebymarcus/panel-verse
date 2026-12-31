import { useEffect, useEffectEvent, useRef, useState, type MouseEvent } from 'react'
import type { Fit, Point, Sizing } from '../utils/fit'

function viewportAt(target: Element) {
  const edge = target.closest('[data-page-edge]')
  return edge ? edge.parentElement?.querySelector<HTMLElement>('[data-zoom]')
    : target.closest<HTMLElement>('[data-zoom]')
}

export function useZoom(initialFit: Fit = 'screen') {
  const [sizing, setSizing] = useState<Sizing>({ fit: initialFit, zoom: 1 })
  const saved = useRef<{ fit: Fit; zoom: number; restore: Point } | null>(null)
  const edgeTimer = useRef<number | undefined>(undefined)

  function cancelEdge() {
    window.clearTimeout(edgeTimer.current)
    edgeTimer.current = undefined
  }

  function leavePage() {
    cancelEdge()
    if (!saved.current) return
    const { fit, zoom } = saved.current
    saved.current = null
    setSizing({ fit, zoom })
  }

  function toggleDetail(viewport: HTMLElement, point: Point) {
    cancelEdge()
    if (saved.current) {
      setSizing(saved.current)
      saved.current = null
      return
    }
    const { fit, zoom } = sizing
    saved.current = { fit, zoom, restore: { x: viewport.scrollLeft, y: viewport.scrollTop } }
    setSizing({ fit, zoom: Math.min(4, zoom * 2), point, focus: true })
  }

  function edgeClick(event: MouseEvent<HTMLButtonElement>, turn: () => void) {
    event.currentTarget.blur()
    cancelEdge()
    if (event.detail === 0) turn()
    else if (event.detail === 1) edgeTimer.current = window.setTimeout(turn, 350)
  }

  function doubleClick(event: MouseEvent) {
    if (!(event.target instanceof Element) || event.button !== 0) return
    const viewport = viewportAt(event.target)
    if (!viewport || event.target.closest('button:not([data-page-edge])')) return
    cancelEdge()
    const { clientX, clientY } = event
    const hit = Array.from(viewport.querySelectorAll('img')).some(image => {
      const rect = image.getBoundingClientRect()
      return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom
    })
    if (!hit) return
    event.preventDefault()
    const rect = viewport.getBoundingClientRect()
    toggleDetail(viewport, {
      x: clientX - rect.left - viewport.clientLeft,
      y: clientY - rect.top - viewport.clientTop,
    })
  }

  function adjustZoom(delta: number, point?: Sizing['point']) {
    cancelEdge()
    saved.current = null
    setSizing(old => {
      const zoom = Math.max(.25, Math.min(4, old.zoom + delta))
      return { fit: old.fit, zoom, point }
    })
  }

  function changeZoom(step: number) {
    adjustZoom(step * .25)
  }

  const wheelZoom = useEffectEvent(adjustZoom)
  useEffect(() => {
    function wheel(event: WheelEvent) {
      if (!(event.target instanceof Element)) return
      const edge = event.target.closest('[data-page-edge]')
      const viewport = viewportAt(event.target)
      if (!viewport) return
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1
      if (!event.ctrlKey && !event.metaKey) {
        // Edge buttons overlay the scrollable page but are not its descendants.
        if (edge) {
          viewport.scrollBy(event.deltaX * unit, event.deltaY * unit)
          event.preventDefault()
        }
        return
      }
      if (!event.deltaY) return
      event.preventDefault()
      const rect = viewport.getBoundingClientRect()
      // Trackpad pinches emit many small Ctrl+wheel deltas. Keep fractional changes.
      const pixels = Math.max(-100, Math.min(100, event.deltaY * unit))
      wheelZoom(-pixels / 1000, {
        x: event.clientX - rect.left - viewport.clientLeft,
        y: event.clientY - rect.top - viewport.clientTop,
      })
    }
    window.addEventListener('wheel', wheel, { passive: false })
    return () => {
      cancelEdge()
      window.removeEventListener('wheel', wheel)
    }
  }, [])

  function fitTo(fit: Fit) {
    cancelEdge()
    saved.current = null
    setSizing({ fit, zoom: 1 })
  }

  return { sizing, changeZoom, fitTo, toggleDetail, leavePage, edgeClick, doubleClick }
}

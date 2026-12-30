import { useCallback } from 'react'

type Gesture = {
  id: number
  capture: HTMLElement
  viewport: HTMLElement
  x: number
  y: number
  dragging: boolean
}

function clamp(value: number, max: number) {
  return Math.max(0, Math.min(value, max))
}

// Keep capture on the edge button for a click, or the stable viewport for a page
// that might be unmounted while scrolling through a continuous book.
export function usePan() {
  return useCallback((root: HTMLElement | null) => {
    if (!root) return
    const controller = new AbortController()
    const { signal } = controller
    let gesture: Gesture | undefined
    let suppressClick = false

    const finish = () => {
      if (!gesture) return
      const { capture, id } = gesture
      gesture = undefined
      delete root.dataset.panning
      if (capture.hasPointerCapture?.(id)) capture.releasePointerCapture(id)
    }

    root.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || gesture) return
      suppressClick = false
      if (!(event.target instanceof HTMLElement)) return
      const edge = event.target.closest<HTMLElement>('[data-page-edge]')
      if (!edge && event.target.closest('button, input, select, a')) return
      const viewport = root.querySelector<HTMLElement>('[data-zoom]')
      if (!viewport || (!edge && !viewport.contains(event.target))) return
      // Let touchscreens use native momentum scrolling in continuous mode.
      if (event.pointerType === 'touch' && !root.hasAttribute('data-pair')) return
      if (!edge && event.target === viewport) {
        const rect = viewport.getBoundingClientRect()
        if (event.clientX - rect.left >= viewport.clientWidth ||
            event.clientY - rect.top >= viewport.clientHeight) return
      }
      const capture = edge ?? viewport
      capture.setPointerCapture?.(event.pointerId)
      gesture = { id: event.pointerId, capture, viewport, x: event.clientX, y: event.clientY, dragging: false }
    }, { signal })

    const move = (event: PointerEvent) => {
      if (!gesture || event.pointerId !== gesture.id) return
      const { x, y, viewport } = gesture
      const dx = event.clientX - x
      const dy = event.clientY - y
      if (!gesture.dragging && Math.hypot(dx, dy) <= 5) return
      gesture.dragging = true
      suppressClick = true
      root.dataset.panning = 'true'
      const left = clamp(viewport.scrollLeft - dx, viewport.scrollWidth - viewport.clientWidth)
      const top = clamp(viewport.scrollTop - dy, viewport.scrollHeight - viewport.clientHeight)
      viewport.scrollLeft = left
      viewport.scrollTop = top
      // Carry any subpixel remainder into the next move, even on integer scroll surfaces.
      gesture.x = event.clientX + (left - viewport.scrollLeft)
      gesture.y = event.clientY + (top - viewport.scrollTop)
    }

    function end(event: PointerEvent) {
      if (event.pointerId !== gesture?.id) return
      if (event.type === 'pointerup') move(event)
      finish()
    }

    root.addEventListener('pointermove', move, { signal })
    root.addEventListener('pointerup', end, { signal })
    root.addEventListener('pointercancel', end, { signal })
    root.addEventListener('lostpointercapture', end, { signal })
    root.addEventListener('click', event => {
      if (!suppressClick || event.detail === 0) return
      suppressClick = false
      event.preventDefault()
      event.stopPropagation()
    }, { capture: true, signal })

    return () => {
      controller.abort()
      finish()
    }
  }, [])
}

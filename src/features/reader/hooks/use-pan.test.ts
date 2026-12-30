import { fireEvent, renderHook } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { usePan } from './use-pan'

function setup() {
  const root = document.createElement('section')
  const viewport = document.createElement('div')
  viewport.dataset.zoom = ''
  const edge = document.createElement('button')
  edge.dataset.pageEdge = ''
  root.append(viewport, edge)
  Object.defineProperties(viewport, {
    clientWidth: { value: 400 }, clientHeight: { value: 300 },
    scrollWidth: { value: 600 }, scrollHeight: { value: 700 },
  })
  viewport.scrollLeft = 100
  viewport.scrollTop = 100
  edge.setPointerCapture = vi.fn()
  edge.releasePointerCapture = vi.fn()
  edge.hasPointerCapture = () => true
  let index = 2
  edge.onclick = () => { index++ }
  const { result } = renderHook(usePan)
  const detach = result.current(root)
  function pointer(type: string, x: number, y = 100) {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 })
    Object.assign(event, { pointerId: 1, isPrimary: true, pointerType: 'mouse' })
    fireEvent(edge, event)
  }
  return { edge, viewport, pointer, detach, currentIndex: () => index }
}

test('dragging an edge by 50 pixels pans without turning, then a fresh click turns', () => {
  const { edge, viewport, pointer, currentIndex } = setup()
  pointer('pointerdown', 100)
  pointer('pointermove', 150)
  expect(edge.setPointerCapture).toHaveBeenCalledWith(1)
  pointer('pointerup', 150)
  fireEvent.click(edge, { detail: 1 })
  expect(currentIndex()).toBe(2)
  expect(viewport.scrollLeft).toBe(50)
  pointer('pointerdown', 100)
  pointer('pointerup', 100)
  fireEvent.click(edge, { detail: 1 })
  expect(currentIndex()).toBe(3)
})

test('a five pixel wobble still clicks and does not move the page', () => {
  const { edge, viewport, pointer, currentIndex } = setup()
  pointer('pointerdown', 100)
  pointer('pointermove', 103, 104)
  pointer('pointerup', 103, 104)
  fireEvent.click(edge, { detail: 1 })
  expect(currentIndex()).toBe(3)
  expect(viewport.scrollLeft).toBe(100)
  expect(viewport.scrollTop).toBe(100)
})

test('fractional movements do not accumulate browser scroll rounding errors', () => {
  const { pointer, viewport } = setup()
  let left = 100
  Object.defineProperty(viewport, 'scrollLeft', {
    get: () => left,
    set: (value: number) => { left = Math.round(value) },
  })
  pointer('pointerdown', 100)
  for (let i = 1; i <= 8; i++) pointer('pointermove', 100 - i * 7.5)
  pointer('pointerup', 40)
  expect(viewport.scrollLeft).toBe(160)
})

test('clamps both axes, cancels cleanly and leaves wheel scrolling native', () => {
  const { edge, viewport, pointer } = setup()
  pointer('pointerdown', 100)
  pointer('pointermove', -500, 900)
  expect([viewport.scrollLeft, viewport.scrollTop]).toEqual([200, 0])
  pointer('pointermove', 900, -500)
  expect([viewport.scrollLeft, viewport.scrollTop]).toEqual([0, 400])
  pointer('pointercancel', 900)
  expect(edge.releasePointerCapture).toHaveBeenCalledWith(1)
  pointer('pointermove', 110)
  expect([viewport.scrollLeft, viewport.scrollTop]).toEqual([0, 400])
  expect(fireEvent.wheel(viewport, { deltaY: 80 })).toBe(true)
})

test('losing capture or removing the reader ends the gesture', () => {
  const { pointer, viewport, detach } = setup()
  pointer('pointerdown', 100)
  pointer('pointermove', 115)
  pointer('lostpointercapture', 115)
  pointer('pointermove', 135)
  expect(viewport.scrollLeft).toBe(85)
  pointer('pointerdown', 100)
  detach?.()
  pointer('pointermove', 150)
  expect(viewport.scrollLeft).toBe(85)
})

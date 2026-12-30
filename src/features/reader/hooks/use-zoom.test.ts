import { act, renderHook } from '@testing-library/react'
import { expect, test } from 'vitest'
import { zoomOffset } from '../utils/fit'
import { useZoom } from './use-zoom'

test('double-click centers an off-center detail and restores the original fit and offsets after panning', () => {
  const { result } = renderHook(useZoom)
  const viewport = document.createElement('div')
  viewport.scrollLeft = 180
  viewport.scrollTop = 240
  act(() => result.current.fitTo('width'))
  act(() => result.current.changeZoom(1))
  act(() => result.current.toggleDetail(viewport, { x: 320, y: 130 }))
  expect(result.current.sizing).toMatchObject({ zoom: 2.5, focus: true, point: { x: 320, y: 130 } })
  expect(zoomOffset(180, 320, 800, 1200, 2400, 400)).toBe(600)
  expect(zoomOffset(0, 10, 800, 1200, 2400, 400)).toBe(0)
  viewport.scrollTop = 900
  viewport.scrollLeft = 700
  act(() => result.current.toggleDetail(viewport, { x: 40, y: 35 }))
  expect(result.current.sizing).toEqual({ fit: 'width', zoom: 1.25, restore: { x: 180, y: 240 } })
})

test('leaving the page clears detail zoom without carrying over a stale position', () => {
  const { result } = renderHook(useZoom)
  const viewport = document.createElement('div')
  act(() => result.current.toggleDetail(viewport, { x: 40, y: 55 }))
  act(() => result.current.leavePage())
  expect(result.current.sizing).toEqual({ fit: 'screen', zoom: 1 })
  act(() => result.current.toggleDetail(viewport, { x: 10, y: 20 }))
  expect(result.current.sizing.zoom).toBe(2)
})

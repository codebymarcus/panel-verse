import { expect, test } from 'vitest'
import { boundsFor, scaleFor, zoomOffset } from './fit'

test('fits portrait and landscape images without changing proportions', () => {
  expect(scaleFor('screen', 1000, 2000, 800, 600)).toBe(0.3)
  expect(scaleFor('width', 1000, 2000, 800, 600)).toBe(0.8)
  expect(scaleFor('height', 2000, 1000, 800, 600)).toBe(0.6)
  expect(scaleFor('screen', 2000, 1000, 800, 600)).toBe(0.4)
})

test('measures both pages together using the taller page', () => {
  const bounds = boundsFor([{ width: 400, height: 600 }, { width: 600, height: 850 }])
  expect(bounds).toEqual({ width: 1000, height: 850 })
  expect(scaleFor('screen', bounds.width, bounds.height, 500, 600)).toBe(0.5)
})

test('keeps the same image coordinate under the pointer and clamps at the edges', () => {
  expect(zoomOffset(120, 80, 500, 1000, 2000)).toBe(320)
  expect(zoomOffset(0, 150, 500, 400, 800)).toBe(50)
  expect(zoomOffset(0, 20, 500, 400, 800)).toBe(0)
  expect(zoomOffset(500, 400, 500, 1000, 400)).toBe(0)
})

import { expect, test } from 'vitest'
import { spread, turnTarget } from './layout'

test('wide pages split portrait runs and never share a spread, even in manga mode', () => {
  const wide = new Set([3, 7, 8])
  const groups = [[0], [1, 2], [3], [4, 5], [6], [7], [8], [9, 10]]
  for (const [position, group] of groups.entries()) {
    for (const index of group) {
      expect(spread(index, 11, false, wide)).toEqual(group)
      expect(spread(index, 11, true, wide)).toEqual([...group].reverse())
      expect(turnTarget(index, 11, true, 1, wide)).toBe(groups[position + 1]?.[0] ?? index)
      expect(turnTarget(index, 11, true, -1, wide)).toBe(groups[position - 1]?.[0] ?? index)
    }
  }
})

test('manga reverses pairs but leaves the cover and a lone final page alone', () => {
  expect(spread(0, 4, true)).toEqual([0])
  expect(spread(2, 4, true)).toEqual([2, 1])
  expect(spread(3, 4, true)).toEqual([3])
})

test('both halves select the same pair and a single page is always alone', () => {
  expect(spread(0, 1, false)).toEqual([0])
  expect(spread(0, 1, true)).toEqual([0])
  expect(spread(3, 5, false)).toEqual([3, 4])
  expect(spread(4, 5, false)).toEqual([3, 4])
})

test('turns advance by a whole spread from either half and stop at the ends', () => {
  expect(turnTarget(0, 1, true, 1)).toBe(0)
  expect(turnTarget(0, 4, true, 1)).toBe(1)
  expect(turnTarget(1, 4, true, 1)).toBe(3)
  expect(turnTarget(2, 4, true, 1)).toBe(3)
  expect(turnTarget(3, 4, true, -1)).toBe(1)
  expect(turnTarget(2, 5, true, -1)).toBe(0)
  expect(turnTarget(3, 5, true, 1)).toBe(3)
  expect(turnTarget(4, 5, true, 1)).toBe(4)
})

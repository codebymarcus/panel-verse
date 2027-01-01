import { expect, test } from 'vitest'
import { imageFilter } from './adjustments'

test('applies brightness before contrast', () => {
  expect(imageFilter(75, 125)).toBe('brightness(75%) contrast(125%)')
  expect(imageFilter(150, 50)).toBe('brightness(150%) contrast(50%)')
})

test('each neutral adjustment leaves the other unchanged', () => {
  expect(imageFilter(100, 100)).toBe('none')
  expect(imageFilter(100, 125)).toBe('contrast(125%)')
  expect(imageFilter(75, 100)).toBe('brightness(75%)')
})

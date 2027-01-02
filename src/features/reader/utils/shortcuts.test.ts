import { expect, test } from 'vitest'
import { captureKey, defaults, resolveTurn } from './shortcuts'

const key = (key: string, options: KeyboardEventInit = {}) =>
  new KeyboardEvent('keydown', { key, cancelable: true, ...options })

test('maps physical left and right to logical page turns', () => {
  const right = key('ArrowRight')
  expect(resolveTurn(right, defaults, false)).toBe(1)
  expect(resolveTurn(right, defaults, true)).toBe(-1)
  const bindings = { left: 'a', right: 'd' }
  expect(resolveTurn(right, bindings, false)).toBe(0)
  expect(resolveTurn(key('A'), bindings, false)).toBe(-1)
  expect(resolveTurn(key('d'), bindings, true)).toBe(-1)
  expect(resolveTurn(key('a'), bindings, true)).toBe(1)
})

test('accepts single characters and arrows and leaves browser commands alone', () => {
  expect(captureKey(key('ArrowUp'))).toBe('ArrowUp')
  expect(captureKey(key('/'))).toBe('/')
  for (const name of ['Enter', ' ', 'Tab', 'Escape', 'F1', 'Dead']) expect(captureKey(key(name))).toBeNull()
  for (const flag of ['shiftKey', 'ctrlKey', 'altKey', 'metaKey', 'isComposing']) {
    expect(captureKey(key('a', { [flag]: true }))).toBeNull()
    expect(resolveTurn(key('ArrowLeft', { [flag]: true }), defaults, false)).toBe(0)
  }
})

test('leaves native editing and dialog interaction alone', () => {
  for (const selector of ['input', 'select', 'textarea', 'dialog', 'div']) {
    const target = document.createElement(selector)
    if (selector === 'div') target.setAttribute('contenteditable', 'true')
    const event = key('ArrowRight')
    target.dispatchEvent(event)
    expect(resolveTurn(event, defaults, false)).toBe(0)
  }
})

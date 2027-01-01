import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { readPrefs, usePreferences } from './use-preferences'

const defaults = { bindings: { left: 'ArrowLeft', right: 'ArrowRight' }, brightness: 100, contrast: 100, mode: 'spread', rtl: false, fit: 'screen', autoAdvance: false }
function storage(value?: unknown) {
  const local = {
    get: vi.fn(async () => ({ prefs: value })),
    set: vi.fn(async ({ prefs }) => { value = prefs }),
  }
  vi.stubGlobal('chrome', { storage: { local } })
  return local
}
afterEach(() => vi.unstubAllGlobals())

test('starts in two pages and validates each stored preference independently', async () => {
  storage()
  expect(await readPrefs()).toEqual(defaults)
  storage({ mode: 'book', rtl: 'false', fit: 'width', autoAdvance: 'true' })
  expect(await readPrefs()).toEqual({ ...defaults, fit: 'width' })
  storage({ mode: 'single', rtl: true, fit: 42 })
  expect(await readPrefs()).toEqual({ ...defaults, mode: 'single', rtl: true })
})

test('invalid shortcuts fall back independently and valid keys normalize on load', async () => {
  storage({ rtl: true, bindings: { left: 'a', right: 'A' } })
  expect(await readPrefs()).toEqual({ ...defaults, rtl: true })
  storage({ bindings: { left: 'A', right: 'D' } })
  expect((await readPrefs()).bindings).toEqual({ left: 'a', right: 'd' })
})

test('hydrates without writing and restores changes in a new tab', async () => {
  const local = storage({ ...defaults, rtl: true })
  const tab = renderHook(usePreferences)
  expect(tab.result.current.prefs).toBeNull()
  await waitFor(() => expect(tab.result.current.prefs?.rtl).toBe(true))
  expect(local.set).not.toHaveBeenCalled()
  act(() => {
    tab.result.current.update({ mode: 'continuous', autoAdvance: true })
    tab.result.current.update({ fit: 'height' })
  })
  await waitFor(() => expect(local.set).toHaveBeenCalledTimes(2))
  tab.unmount()
  const reopened = renderHook(usePreferences)
  await waitFor(() => expect(reopened.result.current.prefs).toEqual({ ...defaults, mode: 'continuous', rtl: true, fit: 'height', autoAdvance: true }))
  expect(local.set).toHaveBeenCalledTimes(2)
})

test('failed writes keep settings usable and retry on the next change', async () => {
  const local = storage()
  local.set.mockRejectedValueOnce(new Error('unavailable'))
  const { result } = renderHook(usePreferences)
  await waitFor(() => expect(result.current.prefs).toEqual(defaults))
  act(() => result.current.update({ rtl: true, brightness: 75 }))
  await waitFor(() => expect(result.current.error).toBeTruthy())
  expect(result.current.prefs).toMatchObject({ rtl: true, brightness: 75 })
  act(() => result.current.update({ fit: 'width' }))
  await waitFor(() => expect(result.current.error).toBeFalsy())
  expect(await readPrefs()).toEqual({ ...defaults, rtl: true, brightness: 75, fit: 'width' })
})

test.each([null, '75', 49, 151, 72, 100.5, NaN, Infinity])('normalizes invalid adjustment %s independently', async value => {
  storage({ brightness: value, contrast: 150 })
  expect(await readPrefs()).toEqual({ ...defaults, contrast: 150 })
  storage({ brightness: 50, contrast: value })
  expect(await readPrefs()).toEqual({ ...defaults, brightness: 50 })
})

test('persists both adjustments and resets only those values in a single write', async () => {
  const other = { rtl: true, mode: 'continuous', fit: 'height', autoAdvance: true }
  const local = storage(other)
  const tab = renderHook(usePreferences)
  await waitFor(() => expect(tab.result.current.prefs).toEqual({ ...defaults, ...other }))
  act(() => {
    tab.result.current.update({ brightness: 75 })
    tab.result.current.update({ contrast: 125 })
  })
  await waitFor(() => expect(local.set).toHaveBeenCalledTimes(2))
  tab.unmount()
  const reopened = renderHook(usePreferences)
  await waitFor(() => expect(reopened.result.current.prefs).toEqual({ ...defaults, ...other, brightness: 75, contrast: 125 }))
  act(() => reopened.result.current.update({ brightness: 100, contrast: 100 }))
  await waitFor(() => expect(local.set).toHaveBeenCalledTimes(3))
  const reset = await readPrefs()
  expect(reset.brightness).toBe(100)
  expect(reset.contrast).toBe(100)
  expect(reset.rtl).toBe(true)
  expect(reset).toEqual({ ...defaults, ...other })
})

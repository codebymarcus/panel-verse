import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { readPrefs, usePreferences } from './use-preferences'

const defaults = { mode: 'spread', rtl: false, fit: 'screen', autoAdvance: false }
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
  await waitFor(() => expect(reopened.result.current.prefs).toEqual({ mode: 'continuous', rtl: true, fit: 'height', autoAdvance: true }))
  expect(local.set).toHaveBeenCalledTimes(2)
})

test('failed writes keep settings usable and retry on the next change', async () => {
  const local = storage()
  local.set.mockRejectedValueOnce(new Error('unavailable'))
  const { result } = renderHook(usePreferences)
  await waitFor(() => expect(result.current.prefs).toEqual(defaults))
  act(() => result.current.update({ rtl: true }))
  await waitFor(() => expect(result.current.error).toBeTruthy())
  expect(result.current.prefs?.rtl).toBe(true)
  act(() => result.current.update({ fit: 'width' }))
  await waitFor(() => expect(result.current.error).toBeFalsy())
  expect(await readPrefs()).toEqual({ ...defaults, rtl: true, fit: 'width' })
})

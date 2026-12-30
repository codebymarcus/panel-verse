import { expect, test, vi } from 'vitest'

test('opens the packaged reader on each toolbar click', async () => {
  const create = vi.fn()
  const addListener = vi.fn()
  vi.stubGlobal('chrome', {
    tabs: { create }, action: { onClicked: { addListener } },
    runtime: { getURL: (path: string) => 'chrome-extension://test/' + path },
  })
  try {
    const { openReader } = await import('./action')
    expect(addListener).toHaveBeenCalledWith(openReader)
    await openReader()
    expect(create).toHaveBeenCalledWith({ url: chrome.runtime.getURL('index.html') })
  } finally {
    vi.unstubAllGlobals()
  }
})

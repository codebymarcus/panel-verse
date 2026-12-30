import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ReaderControls, FullscreenButton } from './ReaderControls'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('controls stay visible during focus, hover and dragging, and wake on movement', () => {
  vi.useFakeTimers()
  render(<ReaderControls><header data-controls><button>Focus</button></header></ReaderControls>)
  const button = screen.getByRole('button')
  const toolbar = button.closest('header')!
  const wait = () => act(() => { vi.advanceTimersByTime(2100) })
  act(() => button.focus())
  wait()
  expect(toolbar).toBeVisible()
  expect(toolbar.parentElement).toHaveAttribute('data-idle', 'false')
  act(() => button.blur())
  wait()
  expect(toolbar.parentElement).toHaveAttribute('data-idle', 'true')
  fireEvent.pointerMove(document.body)
  expect(toolbar.parentElement).toHaveAttribute('data-idle', 'false')
  fireEvent.pointerOver(button)
  wait()
  expect(toolbar.parentElement).toHaveAttribute('data-idle', 'false')
  fireEvent.pointerDown(button)
  fireEvent.pointerOut(button)
  wait()
  expect(toolbar.parentElement).toHaveAttribute('data-idle', 'false')
  fireEvent.pointerUp(document.body)
  wait()
  expect(toolbar.parentElement).toHaveAttribute('data-idle', 'true')
})

test('Escape requests exit and the label follows browser fullscreen changes', () => {
  const exit = vi.fn().mockResolvedValue(undefined)
  Object.defineProperties(document, {
    fullscreenElement: { configurable: true, value: document.documentElement },
    exitFullscreen: { configurable: true, value: exit },
  })
  try {
    render(<FullscreenButton />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(exit).toHaveBeenCalledOnce()
    expect(screen.getByRole('button')).toHaveTextContent('Exit fullscreen')
    Reflect.deleteProperty(document, 'fullscreenElement')
    fireEvent(document, new Event('fullscreenchange'))
    expect(screen.getByRole('button')).toHaveTextContent('Fullscreen')
  } finally {
    Reflect.deleteProperty(document, 'fullscreenElement')
    Reflect.deleteProperty(document, 'exitFullscreen')
  }
})

test('fullscreen refusal keeps the reader usable', async () => {
  const request = vi.fn().mockRejectedValue(new Error('Denied'))
  Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: request })
  try {
    render(<FullscreenButton />)
    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/fullscreen/i)
    expect(request).toHaveBeenCalledOnce()
  } finally {
    Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
  }
})

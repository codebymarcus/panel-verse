import { useCallback, useEffect, useRef } from 'react'
import { addReadingTime } from '@/lib/storage/statistics'

const idleMs = 60_000
const flushMs = 15_000

function track(bookId: string, db?: IDBDatabase) {
  const listeners = new AbortController()
  let lease: AbortController | undefined
  let since: number | undefined
  let deadline = 0
  let interval: number | undefined
  let suspended = false

  function flush(now: number) {
    if (since === undefined) return
    const until = Math.min(now, deadline)
    const elapsed = until - since
    since = until
    // Statistics are optional. A failed write must not stop navigation or future saves.
    if (elapsed > 0) void addReadingTime(bookId, elapsed, db).catch(() => {})
  }

  function pause() {
    flush(performance.now())
    since = undefined
    window.clearInterval(interval)
    lease?.abort()
    lease = undefined
  }

  function eligible() {
    return !suspended && !document.hidden && document.hasFocus()
  }

  function activity() {
    if (!eligible()) return
    const now = performance.now()
    if (lease && now >= deadline) pause()
    deadline = now + idleMs
    if (lease) return
    lease = new AbortController()
    const { signal } = lease
    function acquire() {
      if (signal.aborted) return
      if (!eligible() || performance.now() >= deadline) return pause()
      since = performance.now()
      interval = window.setInterval(() => {
        const time = performance.now()
        if (!eligible() || time >= deadline) pause()
        else flush(time)
      }, flushMs)
      return new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }))
    }
    // A single extension-wide owner prevents overlapping time even across different books.
    if (navigator.locks) {
      void navigator.locks.request('panel-verse:reading-time', { signal }, acquire)
        .catch(() => { if (!signal.aborted) pause() })
    } else {
      void acquire()
    }
  }

  const options = { signal: listeners.signal, passive: true }
  for (const event of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'focus']) {
    window.addEventListener(event, activity, options)
  }
  window.addEventListener('blur', pause, options)
  window.addEventListener('pagehide', () => { suspended = true; pause() }, options)
  window.addEventListener('pageshow', () => { suspended = false; activity() }, options)
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : activity(), options)
  activity()

  return { bookId, stop() { listeners.abort(); pause() } }
}

// Repeated display notifications from the same page must not extend the idle deadline.
export function useReadingTime() {
  const current = useRef<ReturnType<typeof track> | null>(null)
  const display = useCallback((bookId?: string, db?: IDBDatabase) => {
    if (current.current?.bookId === bookId) return
    current.current?.stop()
    current.current = bookId ? track(bookId, db) : null
  }, [])
  useEffect(() => () => display(), [display])
  return display
}

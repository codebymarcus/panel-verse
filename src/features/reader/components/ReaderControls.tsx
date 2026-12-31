import { useEffect, useRef, useState, type ReactNode } from 'react'
import styles from './ReaderPage.module.scss'
import { motion, useReducedMotion } from 'framer-motion'
import type { Prefs } from '../types'
import { ReaderIcon } from './ReaderIcon'
import { BookmarkList, type BookmarkProps } from './BookmarkList'

export function ReaderControls({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const [idle, setIdle] = useState(false)

  useEffect(() => {
    const container = root.current!
    const listeners = new AbortController()
    const pointers = new Set<number>()
    let hovered = false
    let timer: number

    function activity(event?: Event) {
      if (event instanceof PointerEvent) {
        if (event.type === 'pointerdown') pointers.add(event.pointerId)
        if (event.type === 'pointerup' || event.type === 'pointercancel') pointers.delete(event.pointerId)
        if (event.type === 'pointerover' || event.type === 'pointerout') {
          if (!(event.target instanceof Element && event.target.closest('[data-controls]'))) return
          hovered = event.pointerType !== 'touch' && event.type === 'pointerover'
        }
      }
      if (event?.type === 'blur') {
        pointers.clear()
        hovered = false
      }
      clearTimeout(timer)
      setIdle(false)
      timer = window.setTimeout(() => {
        const focused = document.activeElement?.closest('[data-controls]')
        if (!hovered && !pointers.size && !container.contains(focused ?? null)) {
          setIdle(true)
        }
      }, 2000)
    }

    for (const name of ['pointermove', 'pointerover', 'pointerout', 'pointerdown', 'pointerup',
      'pointercancel', 'focusin', 'focusout', 'keydown', 'wheel', 'fullscreenchange', 'blur']) {
      window.addEventListener(name, activity, { signal: listeners.signal, passive: true })
    }
    activity()
    return () => {
      clearTimeout(timer)
      listeners.abort()
    }
  }, [])

  return <div className={styles.controls} ref={root} data-idle={idle}>{children}</div>
}

const modes = [['single', 'Single page'], ['spread', 'Two pages'], ['continuous', 'Continuous']] as const

export function ReadingMode({ mode, select }: { mode: Prefs['mode']; select(mode: Prefs['mode']): void }) {
  const reduced = useReducedMotion()
  const index = modes.findIndex(([value]) => value === mode)
  return <div role="group" aria-label="Reading mode" className={styles.modes}>
    <motion.span aria-hidden="true" initial={false} animate={{ x: index * 100 + '%' }}
      transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 430, damping: 36 }} />
    {modes.map(([value, label]) => <button key={value} title={label} aria-label={label}
      aria-pressed={value === mode} onClick={() => { if (mode !== value) select(value) }}>
      <ReaderIcon name={value} /><span>{label}</span>
    </button>)}
  </div>
}

export function AutoAdvanceButton({ enabled, toggle }: { enabled: boolean; toggle(): void }) {
  return <button aria-label="Auto-advance" aria-pressed={enabled} className={styles.autoAdvance}
    title={`Auto-advance: ${enabled ? 'on' : 'off'} · Open the next comic when you finish`} onClick={toggle}>
    <ReaderIcon name="advance" /><span>Auto-advance</span>
  </button>
}

export function BookmarksButton(props: BookmarkProps) {
  const [open, setOpen] = useState(false)
  return <>
    <button aria-haspopup="dialog" title="Bookmarks" aria-label="Bookmarks" onClick={() => setOpen(true)}>
      <ReaderIcon name="bookmark" /><span>Bookmarks</span>
    </button>
    {open && <BookmarkList {...props} onClose={() => setOpen(false)} />}
  </>
}

export function FullscreenButton() {
  const [active, setActive] = useState(!!document.fullscreenElement)
  const [error, setError] = useState('')

  useEffect(() => {
    function sync() {
      setActive(!!document.fullscreenElement)
      setError('')
    }
    function escape(event: KeyboardEvent) {
      if (event.target instanceof Element && event.target.closest('dialog')) return
      if (event.key === 'Escape' && !event.defaultPrevented && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {
          if (document.fullscreenElement) setError('Could not exit fullscreen. Try again.')
        })
      }
    }
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('keydown', escape)
    }
  }, [])

  async function toggle() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setError(active ? 'Press Esc to exit fullscreen.' : 'Fullscreen is unavailable. Check browser permissions.')
    }
  }

  return <>
    <button title={active ? 'Exit fullscreen' : 'Fullscreen'} onClick={event => {
      if (event.detail) event.currentTarget.blur()
      void toggle()
    }}><ReaderIcon name={active ? 'exit' : 'fullscreen'} />
      <span className={styles.srOnly}>{active ? 'Exit fullscreen' : 'Fullscreen'}</span>
    </button>
    {error && <span role="alert">{error}</span>}
  </>
}

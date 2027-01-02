import { comicTitle } from '@/lib/pages/formats'
import { useCallback, useEffect, useRef, useState } from 'react'
import { openPageSource, type PageSource } from '@/lib/pages/source'
import type { Source } from '@/lib/files/source'
import { openDb, resolveBook } from '@/lib/storage/db'
import { recordPages } from '@/lib/storage/statistics'
import { recordDisplay } from '@/lib/storage/catalog'
import { finishBook, restartBook, loadPosition, savePosition, type Position } from '@/lib/storage/progress'
import { createPageCache } from '../utils/cache'
import { defaultPrefs, type Prefs } from '../types'
import { useReadingTime } from './use-reading-time'
import { spread, turnTarget } from '../utils/layout'

type Prepared = { pageSource: PageSource; cache: ReturnType<typeof createPageCache> }

type Session = {
  ending?: boolean
  advancing?: boolean
  restarting?: boolean
  displayedIndex?: number
  displayed?: (indexes: number[]) => void
  pauseReading?: () => void
  remember?: (index: number, offset?: number) => void
  flush?: () => void
  db?: IDBDatabase
  controller: AbortController
  pageSource?: PageSource
  cache?: ReturnType<typeof createPageCache>
  index?: number
  request: number
  paired?: boolean
  urls: Set<string>
  wide: Set<number>
  anchor?: number
}

type Page = { index: number; url?: string; error?: string; ready?: boolean }

type View = {
  end?: { title: string; saving?: boolean; error?: string }
  bookId?: string
  storageError?: string
  scroll?: { cache: ReturnType<typeof createPageCache>; target: { index: number; offset?: number } }
  source: Source | null
  count: number
  index: number
  pages: Page[]
  error: string
}

const empty: View = { source: null, count: 0, index: 0, pages: [], error: '' }

function release(session: Session) {
  for (const url of session.urls) URL.revokeObjectURL(url)
  session.urls.clear()
}

function dispose(session: Session | null) {
  if (!session) return
  session.flush?.()
  session.pauseReading?.()
  session.db?.close()
  release(session)
  session.cache?.close()
  session.pageSource?.close()
  session.controller.abort()
}

export function useReader(prefs: Prefs = defaultPrefs, update?: (change: Partial<Prefs>) => void,
  onDisplayed?: (bookId: string, source: Source) => void,
  autoNext?: (bookId: string) => Promise<Source | null>) {
  const readingTime = useReadingTime()
  const active = useRef<Session | null>(null)
  const [view, setView] = useState(empty)
  const [visible, setVisible] = useState(() => !document.hidden)
  const [paired, setPaired] = useState(prefs.mode !== 'single')
  const [rtl, setDirection] = useState(prefs.rtl)
  const [continuousMode, setContinuousMode] = useState(prefs.mode === 'continuous')

  useEffect(() => {
    const session = active.current
    if (!session || !visible || view.scroll || session.index !== view.index) return
    // The spread stays hidden until every slot is ready or has failed.
    if (view.pages.some(page => !page.ready && !page.error)) return
    const shown = view.pages.filter(page => page.ready && page.url && session.urls.has(page.url))
    if (shown.length) session.displayed?.(shown.map(page => page.index))
  }, [view.pages, view.scroll, view.index, visible])

  function onScrollDisplay(index: number) {
    const session = active.current
    if (view.scroll && session?.cache === view.scroll.cache && session.index === index) {
      session.displayedIndex = index
      if (visible) session.displayed?.([index])
    }
  }

  function setRtl(rtl: boolean) {
    setDirection(rtl)
    update?.({ rtl })
  }

  useEffect(() => {
    const flush = () => active.current?.flush?.()
    const visibility = () => {
      setVisible(!document.hidden)
      flush()
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', flush)
      dispose(active.current)
      active.current = null
    }
  }, [])

  function close() {
    dispose(active.current)
    active.current = null
    setView(empty)
  }

  async function show(target: number, { twoPages = paired, backwards = false, reflow = false,
    continuous = !!view.scroll, restore = null as Position | null } = {}) {
    const session = active.current
    if (!session?.pageSource || !session.cache || session.ending || !Number.isFinite(target)) return
    const { pageSource } = session
    const index = Math.max(0, Math.min(pageSource.count - 1, Math.trunc(target)))
    if (continuous) {
      session.pauseReading?.()
      session.index = index
      session.paired = undefined
      session.request++
      release(session)
      const scroll = { cache: session.cache, target: { index, offset: restore?.offset } }
      setView(previous => ({ ...previous, count: pageSource.count, index, pages: [], scroll }))
      return
    }
    if (!reflow && index === session.index && session.paired === twoPages) return
    session.index = index
    session.pauseReading?.()
    session.paired = twoPages
    const indices = twoPages ? spread(index, pageSource.count, false, session.wide) : [index]
    // On a backward turn keep the nearest page if a newly detected landscape splits the pair.
    session.anchor = backwards ? indices[indices.length - 1] : index
    if (!restore) session.remember?.(index)
    const request = ++session.request
    const isCurrent = () => active.current === session && session.request === request
    release(session)
    setView(previous => ({
      ...previous, count: pageSource.count, index, pages: indices.map(index => ({ index })), scroll: undefined,
    }))
    const requests = session.cache.showPages(indices)
    await Promise.all(requests.map(async (pending, position) => {
      const pageIndex = indices[position]
      let page: Page
      try {
        const blob = await pending
        if (!blob || !isCurrent()) return
        const url = URL.createObjectURL(blob)
        session.urls.add(url)
        page = { index: pageIndex, url }
      } catch (error) {
        if (!isCurrent()) return
        page = { index: pageIndex, error: error instanceof Error ? error.message : 'Cannot read this page.' }
      }
      setView(previous => ({
        ...previous, pages: previous.pages.map(item => item.index === pageIndex ? page : item),
      }))
    }))
  }

  // Keep the completed session alive until the new file is readable and indexed.
  async function advance(load: () => Promise<Source | null>) {
    const session = active.current
    if (!session?.ending || session.advancing || session.restarting) return
    session.advancing = true
    try {
      const source = await load()
      if (!source || active.current !== session) return
      const controller = new AbortController()
      const cancel = () => controller.abort()
      session.controller.signal.addEventListener('abort', cancel)
      let prepared: Prepared | undefined
      try {
        const pageSource = await openPageSource(source.file, controller.signal)
        prepared = { pageSource, cache: createPageCache(pageSource) }
        // Validate the resume page before disposing the completed book.
        if (source.linkedBookId) {
          const position = await loadPosition(source.linkedBookId, session.db)
          const index = Math.min(position?.index ?? 0, pageSource.count - 1)
          const blob = await prepared.cache.show(index)
          if (!blob) throw Error('Cannot read the next comic.')
          const bitmap = await createImageBitmap(blob)
          bitmap.close()
        }
        controller.signal.throwIfAborted()
      } catch (reason) {
        prepared?.cache.close()
        prepared?.pageSource.close()
        throw reason
      } finally {
        session.controller.signal.removeEventListener('abort', cancel)
      }
      await open(source, prepared)
    } finally {
      session.advancing = false
    }
  }

  async function open(source: Source, prepared?: Prepared) {
    dispose(active.current)
    const session: Session = { controller: new AbortController(), request: 0, urls: new Set(), wide: new Set() }
    active.current = session
    setView({ ...empty, source })
    try {
      const pageSource = prepared?.pageSource ?? await openPageSource(source.file, session.controller.signal)
      if (active.current !== session) return pageSource.close()
      session.pageSource = pageSource
      session.cache = prepared?.cache ?? createPageCache(pageSource, undefined, source.onCover)
      let restore: Position | null = null
      try {
        const bookId = await resolveBook(source, session.controller.signal)
        const db = await openDb()
        if (active.current !== session) return db.close()
        session.db = db
        setView(previous => ({ ...previous, bookId }))
        restore = await loadPosition(bookId, db)
        let pending: Position | undefined
        let timer: number | undefined
        let displayed = false
        const flush = () => {
          window.clearTimeout(timer)
          timer = undefined
          if (!pending || !displayed) return
          void savePosition(pending, db).catch(() => {
            if (active.current === session) {
              setView(previous => ({ ...previous, storageError: 'Could not save reading progress.' }))
            }
          })
          pending = undefined
        }
        session.flush = flush
        session.pauseReading = () => readingTime()
        const counted = new Set<number>()
        session.displayed = indexes => {
          if (active.current !== session || session.ending) return
          readingTime(bookId, db)
          const fresh = indexes.filter(index => !counted.has(index))
          if (fresh.length) {
            for (const index of fresh) counted.add(index)
            void recordPages(bookId, fresh, db).catch(() => {
              for (const index of fresh) counted.delete(index)
            })
          }
          if (displayed) return
          displayed = true
          onDisplayed?.(bookId, source)
          flush()
          void recordDisplay(db, bookId, pageSource.count).catch(() => {
            if (active.current === session) {
              setView(previous => ({ ...previous, storageError: 'Could not update reading history.' }))
            }
          })
        }
        session.remember = (index, offset) => {
          pending = { bookId, index, offset: offset ?? 0 }
          if (offset === undefined) flush()
          else timer ??= window.setTimeout(flush, 250)
        }
      } catch (error) {
        if (active.current !== session) return
        const storageError = error instanceof DOMException && error.name === 'BlockedError'
          ? error.message : 'Could not access saved comic records. You can still read this file.'
        setView(previous => ({ ...previous, storageError }))
      }
      if (active.current !== session) return
      await show(restore?.index ?? 0, { continuous: continuousMode, restore })
    } catch (error) {
      if (active.current !== session) return
      const message = error instanceof Error ? error.message : 'Cannot open this comic. Try another file.'
      setView({ ...empty, source, error: message })
    }
  }

  function imageLoaded(index: number, url: string, image: HTMLImageElement) {
    const session = active.current
    if (!session?.urls.has(url)) return
    if (image.naturalWidth > image.naturalHeight) {
      session.wide.add(index)
      if (view.pages.length === 2) {
        void show(session.anchor ?? index, { reflow: true })
        return
      }
    }
    setView(previous => ({
      ...previous,
      pages: previous.pages.map(page => page.url === url ? { ...page, ready: true } : page),
    }))
  }

  function decodeFailed(url: string) {
    const session = active.current
    if (!session?.urls.delete(url)) return
    URL.revokeObjectURL(url)
    setView(previous => ({
      ...previous,
      pages: previous.pages.map(page => page.url === url
        ? { index: page.index, error: `Cannot display page ${page.index + 1}. The image may be damaged.` }
        : page),
    }))
  }

  async function onEnd() {
    const session = active.current
    if (!session?.pageSource || session.ending) return
    session.pauseReading?.()
    session.ending = true
    session.flush?.()
    let title = comicTitle(view.source!.file.name)
    setView(previous => ({ ...previous, end: { title, saving: true } }))
    let error: string | undefined
    try {
      if (!session.db || !view.bookId) throw Error('Storage unavailable')
      title = await finishBook(session.db, view.bookId, session.pageSource.count - 1)
    } catch {
      error = 'Could not save completion to your library.'
    }
    const bookId = view.bookId
    if (!error && bookId && prefs.autoAdvance && autoNext && active.current === session) {
      try {
        await advance(() => autoNext(bookId))
      } catch {
        error = 'Could not open the next comic automatically. Try Read Next Chapter or restore access in the library.'
      }
    }
    if (active.current === session) setView(previous => ({ ...previous, end: { title, error } }))
  }

  async function readAgain() {
    const session = active.current
    if (!session?.ending || session.advancing || session.restarting || view.end?.saving) return
    session.restarting = true
    let storageError: string | undefined
    try {
      if (!session.db || !view.bookId) throw Error('Storage unavailable')
      await restartBook(session.db, view.bookId)
    } catch {
      storageError = 'Could not reset saved progress.'
    }
    if (active.current !== session) return
    session.ending = false
    session.restarting = false
    session.displayedIndex = undefined
    setView(previous => ({ ...previous, end: undefined, storageError }))
    await show(0, { reflow: true })
  }

  const finalPage = view.count - 1
  const atEnd = view.scroll ? view.index === finalPage : view.pages.some(page => page.index === finalPage)

  function turn(delta: number) {
    const session = active.current
    if (session?.index === undefined || !session.pageSource || session.ending) return
    if (delta > 0 && atEnd) {
      const ready = view.scroll ? session.displayedIndex === finalPage
        : view.pages.every(page => page.ready || page.error)
      if (ready && session.index === view.index) void onEnd()
      return
    }
    const target = turnTarget(session.index, session.pageSource.count, paired && !view.scroll, delta, session.wide)
    void show(target, { backwards: delta < 0 })
  }

  function setMode(mode: Prefs['mode']) {
    const twoPages = mode === 'spread'
    const continuous = mode === 'continuous'
    setPaired(twoPages)
    setContinuousMode(continuous)
    update?.({ mode })
    void show(view.index, { twoPages, continuous })
  }

  function onScrollIndex(index: number, offset: number) {
    if (!active.current || active.current.ending || active.current.cache !== view.scroll?.cache || !view.scroll) return
    active.current.remember?.(index, offset)
    if (active.current.index === index) return
    active.current.pauseReading?.()
    active.current.index = index
    setView(previous => previous.index === index ? previous : { ...previous, index })
  }

  const thumbnail = useCallback((index: number, signal: AbortSignal) =>
    active.current?.cache?.thumbnail(index, signal) ?? Promise.resolve(null), [])

  const pages = rtl ? [...view.pages].reverse() : view.pages
  return { ...view, pages, paired, setMode, onScrollIndex, rtl, setRtl,
    open, show, turn, close, imageLoaded, decodeFailed, thumbnail, onScrollDisplay, atEnd, readAgain, advance }
}

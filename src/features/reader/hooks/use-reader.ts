import { useCallback, useEffect, useRef, useState } from 'react'
import { openArchive, type Archive } from '@/lib/archive/archive'
import type { Source } from '@/lib/files/source'
import { resolveBook } from '@/lib/storage/db'
import { createPageCache } from '../utils/cache'
import { defaultPrefs, type Prefs } from '../types'
import { spread, turnTarget } from '../utils/layout'

type Session = {
  bookId?: string
  controller: AbortController
  archive?: Archive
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
  storageError?: string
  scroll?: { cache: ReturnType<typeof createPageCache>; target: { index: number } }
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
  release(session)
  session.cache?.close()
  session.archive?.close()
  session.controller.abort()
}

export function useReader(prefs: Prefs = defaultPrefs, update?: (change: Partial<Prefs>) => void) {
  const active = useRef<Session | null>(null)
  const [view, setView] = useState(empty)
  const [paired, setPaired] = useState(prefs.mode !== 'single')
  const [rtl, setDirection] = useState(prefs.rtl)
  const [continuousMode, setContinuousMode] = useState(prefs.mode === 'continuous')

  function setRtl(rtl: boolean) {
    setDirection(rtl)
    update?.({ rtl })
  }

  useEffect(() => () => {
    dispose(active.current)
    active.current = null
  }, [])

  function close() {
    dispose(active.current)
    active.current = null
    setView(empty)
  }

  async function show(target: number, { twoPages = paired, backwards = false, reflow = false, continuous = !!view.scroll } = {}) {
    const session = active.current
    if (!session?.archive || !session.cache || !Number.isFinite(target)) return
    const { archive } = session
    const index = Math.max(0, Math.min(archive.count - 1, Math.trunc(target)))
    if (continuous) {
      session.index = index
      session.paired = undefined
      session.request++
      release(session)
      const scroll = { cache: session.cache, target: { index } }
      setView(previous => ({ ...previous, count: archive.count, index, pages: [], scroll }))
      return
    }
    if (!reflow && index === session.index && session.paired === twoPages) return
    session.index = index
    session.paired = twoPages
    const indices = twoPages ? spread(index, archive.count, false, session.wide) : [index]
    // On a backward turn keep the nearest page if a newly detected landscape splits the pair.
    session.anchor = backwards ? indices[indices.length - 1] : index
    const request = ++session.request
    const isCurrent = () => active.current === session && session.request === request
    release(session)
    setView(previous => ({
      ...previous, count: archive.count, index, pages: indices.map(index => ({ index })), scroll: undefined,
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

  async function open(source: Source) {
    dispose(active.current)
    const session: Session = { controller: new AbortController(), request: 0, urls: new Set(), wide: new Set() }
    active.current = session
    setView({ ...empty, source })
    try {
      const archive = await openArchive(source.file, session.controller.signal)
      if (active.current !== session) return archive.close()
      session.archive = archive
      session.cache = createPageCache(archive)
      try {
        session.bookId = await resolveBook(source, session.controller.signal)
      } catch {
        if (active.current !== session) return
        setView(previous => ({ ...previous, storageError: 'Could not access saved comic records. You can still read this file.' }))
      }
      if (active.current !== session) return
      await show(0, { continuous: continuousMode })
    } catch (error) {
      if (active.current !== session) return
      const message = error instanceof Error ? error.message : 'Cannot open this CBZ. Try another file.'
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

  function turn(delta: number) {
    const session = active.current
    if (session?.index === undefined || !session.archive) return
    const target = turnTarget(session.index, session.archive.count, paired && !view.scroll, delta, session.wide)
    void show(target, { backwards: delta < 0 })
  }

  function togglePair() {
    const twoPages = !!view.scroll || !paired
    setPaired(twoPages)
    setContinuousMode(false)
    update?.({ mode: twoPages ? 'spread' : 'single' })
    void show(view.index, { twoPages, continuous: false })
  }

  function toggleScroll() {
    setContinuousMode(!view.scroll)
    update?.({ mode: view.scroll ? (paired ? 'spread' : 'single') : 'continuous' })
    void show(view.index, { continuous: !view.scroll })
  }

  function onScrollIndex(index: number) {
    if (!active.current || !view.scroll) return
    active.current.index = index
    setView(previous => previous.index === index ? previous : { ...previous, index })
  }

  const thumbnail = useCallback((index: number, signal: AbortSignal) =>
    active.current?.cache?.thumbnail(index, signal) ?? Promise.resolve(null), [])

  const pages = rtl ? [...view.pages].reverse() : view.pages
  return { ...view, pages, paired, togglePair, toggleScroll, onScrollIndex, rtl, setRtl,
    open, show, turn, close, imageLoaded, decodeFailed, thumbnail }
}

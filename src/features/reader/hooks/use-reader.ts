import { useEffect, useRef, useState } from 'react'
import { openArchive, type Archive } from '@/lib/archive/archive'
import type { Source } from '@/lib/files/source'
import { createPageCache } from '../utils/cache'

type Session = {
  controller: AbortController
  archive?: Archive
  cache?: ReturnType<typeof createPageCache>
  index?: number
  request: number
  url?: string
}

type View = {
  source: Source | null
  count: number
  index: number
  url: string | null
  error: string
}

const empty: View = { source: null, count: 0, index: 0, url: null, error: '' }

function release(session: Session) {
  if (session.url) URL.revokeObjectURL(session.url)
  session.url = undefined
}

function dispose(session: Session | null) {
  if (!session) return
  release(session)
  session.cache?.close()
  if (session.archive) session.archive.close()
  else session.controller.abort()
}

export function useReader() {
  const active = useRef<Session | null>(null)
  const [view, setView] = useState(empty)

  useEffect(() => () => {
    dispose(active.current)
    active.current = null
  }, [])

  function close() {
    dispose(active.current)
    active.current = null
    setView(empty)
  }

  async function show(target: number) {
    const session = active.current
    if (!session?.archive || !session.cache || !Number.isFinite(target)) return
    const { archive } = session
    const index = Math.max(0, Math.min(archive.count - 1, Math.trunc(target)))
    if (index === session.index) return
    session.index = index
    const request = ++session.request
    const isCurrent = () => active.current === session && session.request === request
    release(session)
    setView(previous => ({ ...previous, count: archive.count, index, url: null, error: '' }))
    try {
      const blob = await session.cache.show(index)
      if (!blob || !isCurrent()) return
      const url = URL.createObjectURL(blob)
      session.url = url
      setView(previous => ({ ...previous, url }))
    } catch (error) {
      if (!isCurrent()) return
      const message = error instanceof Error ? error.message : 'Cannot read this page.'
      setView(previous => ({ ...previous, error: message }))
    }
  }

  async function open(source: Source) {
    dispose(active.current)
    const session: Session = { controller: new AbortController(), request: 0 }
    active.current = session
    setView({ ...empty, source })
    try {
      const archive = await openArchive(source.file, session.controller.signal)
      if (active.current !== session) return archive.close()
      session.archive = archive
      session.cache = createPageCache(archive)
      await show(0)
    } catch (error) {
      if (active.current !== session) return
      const message = error instanceof Error ? error.message : 'Cannot open this CBZ. Try another file.'
      setView({ ...empty, source, error: message })
    }
  }

  function decodeFailed(url: string) {
    const session = active.current
    if (session?.url !== url) return
    release(session)
    setView(previous => ({
      ...previous, url: null, error: `Cannot display page ${previous.index + 1}. The image may be damaged.`,
    }))
  }

  function turn(delta: number) {
    const index = active.current?.index
    if (index !== undefined) void show(index + delta)
  }

  return { ...view, open, show, turn, close, decodeFailed }
}

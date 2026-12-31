import { useEffect, useState } from 'react'
import { findNextComic, getCover, LibraryPage, selectImports, type LibraryContext } from '@/features/library'
import type { Source } from '@/lib/files/source'
import { ReaderPage } from '@/features/reader'
import { usePreferences } from './use-preferences'
import { openBook } from './open-book'

type TabComic = { bookId: string; file?: File }

function rememberTab(reader?: TabComic) {
  try {
    history.replaceState({ ...history.state, reader }, '')
  } catch {
    // History storage may be restricted. Keep the current comic readable.
  }
}

function refreshedComic(): TabComic | undefined {
  const navigation = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined
  return navigation?.type === 'reload' ? history.state?.reader : undefined
}

async function nextChapter(bookId: string) {
  const next = await findNextComic(bookId)
  if (typeof next === 'string') return next
  return {
    title: next.title,
    cover: (signal: AbortSignal) => getCover(next, signal),
    open: () => openBook(next.bookId),
  }
}

export function App() {
  const { prefs, update, error } = usePreferences()
  const [source, setSource] = useState<Source | null>(null)
  const [startup, setStartup] = useState(true)
  const [folderId, setFolderId] = useState<string>()
  const [context, setContext] = useState<LibraryContext>()
  const [pending, setPending] = useState(refreshedComic)
  useEffect(() => {
    if (!pending) return
    let cancelled = false
    void openBook(pending.bookId, { automatic: true, file: pending.file }).then(comic => {
      if (cancelled) return
      setSource(comic)
      setPending(undefined)
    }, () => {
      if (cancelled) return
      rememberTab()
      setPending(undefined)
    })
    return () => { cancelled = true }
  }, [pending])
  if (!prefs || pending) return null
  if (!source) return <LibraryPage folderId={folderId} onFolder={setFolderId}
    startup={startup} context={context} onOpen={(comic, snapshot) => {
      setContext(snapshot)
      setSource(comic)
    }} onImport={selectImports} openBook={openBook} />
  return <ReaderPage initialSource={source} nextChapter={nextChapter}
    onDisplayed={(bookId, comic) => rememberTab({ bookId, file: comic.handle ? undefined : comic.file })}
    onBack={() => { rememberTab(); setStartup(false); setSource(null) }}
    prefs={prefs} update={update} preferenceError={error} />
}

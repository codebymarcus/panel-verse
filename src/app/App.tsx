import { useEffect, useState } from 'react'
import { findNextComic, getCover, LibraryPage, selectImports, type LibraryContext } from '@/features/library'
import type { Source } from '@/lib/files/source'
import { ReaderPage } from '@/features/reader'
import { Settings } from './Settings'
import { usePreferences } from './use-preferences'
import { openBook, resumeBook } from './open-book'
import { advancePastEnd } from './chapters'

type TabComic = { bookId: string; file?: File }

function rememberTab(reader?: TabComic) {
  try {
    history.replaceState({ ...history.state, reader }, '')
  } catch {
    // History storage may be restricted. Keep the current comic readable.
  }
}

const lastComicKey = 'panel-verse:lastDisplayedComic'

function rememberDisplay(bookId: string, comic: Source) {
  if (comic.edition && !comic.offline) {
    rememberTab()
    try { localStorage.removeItem(lastComicKey) } catch { /* Storage is optional. */ }
    return
  }
  rememberTab({ bookId, file: comic.offline || comic.handle || comic.desktopId ? undefined : comic.file })
  try { localStorage.setItem(lastComicKey, bookId) } catch { /* Tab refresh still works. */ }
}

function launchTarget(): (TabComic & { fresh?: boolean }) | undefined {
  const navigation = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined
  if (navigation?.type === 'reload') return history.state?.reader
  try {
    const bookId = localStorage.getItem(lastComicKey)
    if (bookId) return { bookId, fresh: true }
  } catch { /* Storage is optional for opening the library. */ }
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
  const [pending, setPending] = useState(launchTarget)
  const [recoveryId, setRecoveryId] = useState<string>()
  useEffect(() => {
    if (!pending) return
    let cancelled = false
    const opening = pending.fresh ? resumeBook(pending.bookId)
      : openBook(pending.bookId, { automatic: true, file: pending.file })
    void opening.then(comic => {
      if (cancelled) return
      setSource(comic)
      setPending(undefined)
    }, () => {
      if (cancelled) return
      rememberTab()
      setRecoveryId(pending.bookId)
      setPending(undefined)
    })
    return () => { cancelled = true }
  }, [pending])
  if (!prefs || pending) return null
  if (!source) return <LibraryPage settings={<Settings prefs={prefs} update={update} error={error} />} folderId={folderId} onFolder={setFolderId}
    startup={startup} recoveryId={recoveryId} context={context} onOpen={(comic, snapshot) => {
      setRecoveryId(undefined)
      setStartup(false)
      setContext(snapshot)
      setSource(comic)
    }} onImport={selectImports} openBook={openBook} />
  return <ReaderPage initialSource={source} nextChapter={nextChapter} autoNext={advancePastEnd}
    renderSettings={change => <Settings prefs={prefs} update={change} error={error} />}
    onDisplayed={rememberDisplay}
    onBack={() => { rememberTab(); setSource(null) }}
    prefs={prefs} update={update} preferenceError={error} />
}

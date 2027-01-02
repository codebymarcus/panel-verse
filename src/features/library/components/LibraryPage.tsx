import { comicFormats } from '@/lib/pages/formats'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { dropLocal, pick } from '@/lib/providers/local'
import { libraryPages } from '@/lib/storage/progress'
import { BookCard } from './BookCard'
import { desktop } from '@/lib/platform'
import { DriveShelf } from './DriveShelf'
import { ReadingStats } from './ReadingStats'
import { ReadingShelf } from './ReadingShelf'
import type { Book } from '@/lib/storage/catalog'
import { LibraryControls } from './LibraryControls'
import { useFavorites, useLibrary } from '../hooks/use-library'
import { emptyQuery } from '../utils/filter'
import { animate, useReducedMotion } from 'framer-motion'
import { FolderStack, previewCount } from './FolderStack'
import { ImportStatus } from './ImportStatus'
import { useImport } from '../hooks/use-import'
import { useSync } from '../hooks/use-sync'
import { SyncPanel } from './SyncPanel'
import { clearImports, libraryBooks } from '../api/import'
import { reconnect } from '../api/reconnect'
import { EditBook } from './EditBook'
import type { ImportSummary, LibraryContext, LibraryPageProps } from '../types'
import styles from './LibraryPage.module.scss'

const spreadLimit = 10
const batchSize = 48
// Mount the first rows before preparing cards further down the folder.
const gridBatch = 12
type LibraryView = LibraryContext['view']

function savedView(): LibraryView {
  try { return localStorage.getItem('libraryView') === 'list' ? 'list' : 'grid' }
  catch { return 'grid' }
}

export function LibraryPage({ settings, onOpen, onImport, openBook, startup = false, recoveryId, folderId, onFolder, context }: LibraryPageProps) {
  const reduced = useReducedMotion()
  const [view, setView] = useState(() => context?.view ?? savedView())
  const [limit, setLimit] = useState(context?.limit ?? batchSize)
  const [loaded, setLoaded] = useState(false)
  const restore = useRef(context)
  const [pages, setPages] = useState(new Map<string, number>())
  const more = useRef<HTMLButtonElement>(null)
  function switchView(next: LibraryView) {
    setView(next)
    try { localStorage.setItem('libraryView', next) } catch { /* Session only. */ }
  }
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const selection = useRef(0)
  useEffect(() => () => { selection.current++ }, [])
  const [driveBooks, setDriveBooks] = useState<Book[]>([])
  const [books, setBooks] = useState<Book[]>([])
  const recovery = recoveryId && books.find(book => book.bookId === recoveryId)
  const [recovering, setRecovering] = useState(false)
  const [editing, setEditing] = useState<Book>()
  const imported = books.filter(book => book.importedAt != null)
  const favorites = useFavorites((id, favorite) => {
    setBooks(items => items.map(item => item.bookId === id ? { ...item, favorite } : item))
  })
  const [summary, setSummary] = useState<ImportSummary>()
  const [importingFiles, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const folder = useImport(() => setRevision(value => value + 1))
  const [clearing, setClearing] = useState(false)
  const importing = clearing || importingFiles || !!folder.progress?.running
  const sync = useSync(revision, startup, importing, () => {
    setSummary(undefined)
    folder.clear()
    setRevision(value => value + 1)
  })
  const busy = importing || !!sync.current || recovering
  const groups = new Map(sync.roots.map(root => [root.rootId, [] as typeof books]))
  const individual: typeof books = []
  for (const book of imported) {
    const group = book.rootId ? groups.get(book.rootId) : undefined
    if (group) group.push(book)
    else individual.push(book)
  }
  const current = sync.roots.find(root => root.rootId === folderId)
  const { active: filtering, matches, query, setQuery, shelves } = useLibrary(books, pages, current?.rootId, context?.query)
  const increment = current && view === 'grid' ? gridBatch : batchSize
  const visible = filtering ? matches : current ? groups.get(current.rootId)! : individual
  useEffect(() => {
    if (!more.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setLimit(limit + increment)
    }, { rootMargin: '400px' })
    observer.observe(more.current)
    return () => observer.disconnect()
  }, [limit, visible.length, folderId, increment])

  const grid = useRef<HTMLUListElement>(null)
  useLayoutEffect(() => {
    const snapshot = restore.current
    if (!snapshot || !loaded || !sync.ready || busy) return
    restore.current = undefined
    if (!snapshot.bookId) {
      if (window.scrollY !== snapshot.top) window.scrollTo(0, snapshot.top)
      return
    }
    const anchor = document.getElementById((snapshot.shelf ?? 'read') + '-' + snapshot.bookId)
    if (anchor) {
      anchor.focus({ preventScroll: true })
      window.scrollBy(0, anchor.getBoundingClientRect().top - snapshot.top)
    } else {
      const fallback = grid.current?.querySelector('button') ??
        document.querySelector<HTMLInputElement>('input[type="search"]') ??
        document.querySelector<HTMLElement>('main h1')
      fallback?.focus()
    }
  }, [loaded, sync.ready, busy])
  const stackOrigin = useRef<DOMRect | undefined>(undefined)
  useLayoutEffect(() => {
    const origin = stackOrigin.current
    stackOrigin.current = undefined
    if (!origin?.width || reduced || view !== 'grid' || !grid.current) return
    // Preview covers already have shared layouts. Start the others behind the front cover.
    const covers = Array.from(grid.current.children).slice(previewCount, spreadLimit)
      .map(item => item.querySelector<HTMLElement>('.' + styles.cover)!)
    const targets = covers.map(cover => cover.getBoundingClientRect())
    const animations = covers.map((cover, index) => {
      const target = targets[index]
      const x = origin.left - target.left + (origin.width - target.width) / 2
      const y = origin.top - target.top + (origin.height - target.height) / 2
      return animate(cover, {
        transform: [`translate(${x}px, ${y}px) scale(${origin.width / target.width})`, 'translate(0px, 0px) scale(1)'],
        opacity: [0, 1, 1],
      }, { duration: .26, delay: index * .009, ease: [.22, .8, .25, 1] })
    })
    return () => animations.forEach(animation => animation.cancel())
  }, [folderId, reduced, view])

  const folderFocus = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (!folderFocus.current) return
    document.getElementById(folderFocus.current)?.focus()
    folderFocus.current = null
  }, [folderId])

  function browse(id?: string, origin?: DOMRect) {
    setQuery(emptyQuery)
    setLimit(id && view === 'grid' ? gridBatch : batchSize)
    stackOrigin.current = origin
    selection.current++
    folderFocus.current = id ? 'all-folders' : 'folder-' + folderId
    onFolder(id)
  }

  async function resetLibrary() {
    if (!window.confirm(`Clear all ${imported.filter(book => !book.offline).length} local imports and unlink synced folders?${desktop ? ' Offline downloads will be kept.' : ''} Original files, reading history, progress and preferences will be kept.`)) return
    setClearing(true)
    setError('')
    try {
      await clearImports()
      setQuery(emptyQuery)
      onFolder()
      sync.clear()
      folder.clear()
      setSummary(undefined)
      setRevision(value => value + 1)
    } catch {
      setError('Could not clear imports. Please try again.')
    } finally {
      setClearing(false)
    }
  }

  useEffect(() => {
    let active = true
    void Promise.all([libraryBooks(desktop ? rows => { if (active) setDriveBooks(rows) } : undefined), libraryPages().catch(() => new Map<string, number>())]).then(([items, saved]) => {
      if (!active) return
      setPages(saved)
      setBooks(items)
      setLoaded(true)
    }, () => {
      if (active) setError('Could not load the library. You can still open a comic directly.')
    })
    return () => { active = false }
  }, [revision])

  async function startImport() {
    sync.clear()
    folder.clear()
    selection.current++
    setBusy(true)
    setError('')
    setSummary(undefined)
    try {
      const result = await onImport()
      setSummary(result)
      if (result.added || result.existing) setRevision(value => value + 1)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not import files.')
    } finally {
      setBusy(false)
    }
  }

  async function resume(bookId: string, locate: boolean) {
    const id = ++selection.current
    setRecovering(true)
    setError('')
    try {
      const source = await (locate ? reconnect(bookId) : openBook(bookId))
      if (source && selection.current === id) onOpen(source, { query, view, limit, top: window.scrollY })
    } catch (reason) {
      if (selection.current === id) setError(reason instanceof Error ? reason.message : 'Could not resume this comic.')
    } finally { setRecovering(false) }
  }

  async function select(files?: FileList) {
    if (busy) return
    const id = ++selection.current
    setError('')
    try {
      const source = await (files ? dropLocal(files) : pick())
      if (source && id === selection.current) onOpen(source, { query, view, limit, top: window.scrollY })
    } catch (reason) {
      if (id === selection.current) {
        setError(reason instanceof Error ? reason.message : 'Could not select a comic.')
      }
    }
  }

  function renderBook(book: Book, index: number, shelf?: LibraryContext['shelf']) {
    const cardId = (shelf ?? 'read') + '-' + book.bookId
    return <BookCard key={book.bookId} id={cardId} book={book} disabled={busy} openBook={openBook}
      page={pages.get(book.bookId)}
      saving={!!favorites.pending} onFavorite={() => void favorites.toggle(book)}
      onEdit={() => setEditing(book)}
      shared={view === 'grid' && !!current && index < previewCount && !reduced}
      reveal={view === 'grid' && !!current && index >= spreadLimit && !reduced}
      onSelect={async resolve => {
        const id = ++selection.current
        const source = await resolve()
        if (source && id === selection.current) {
          const top = document.getElementById(cardId)?.getBoundingClientRect().top ?? 0
          onOpen(source, { query, view, limit, bookId: book.bookId, shelf, top })
        }
      }} />
  }

  return (
    <main className={styles.library} data-dragging={dragging}
      onDragOver={event => { event.preventDefault(); setDragging(true) }}
      onDragLeave={event => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
          setDragging(false)
        }
      }}
      onDrop={event => {
        event.preventDefault()
        setDragging(false)
        void select(event.dataTransfer.files)
      }}>
      {editing && <EditBook book={editing} onClose={() => setEditing(undefined)}
        onSaved={() => setRevision(value => value + 1)} />}
      <header className={styles.bar}>
        <div className={styles.brand}>
          <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
            <path fill="currentColor" d="M6 3h22l-2 9H14l-4 17H1z"/>
            <path fill="#8770e7" d="M16 15h12l-3 14H13z"/>
          </svg>
          Panel Verse
        </div>
        <small title="Version and Git commit">{import.meta.env.VITE_BUILD_LABEL}</small>
        <div className={styles.actions}><ReadingStats />{settings}</div>
      </header>
      <div className={styles.content}>
        <div className={styles.heading}>
          <h1 tabIndex={-1}>Library</h1>
          {books.length > 0 && <button disabled={busy} className={styles.secondary}
            onClick={() => void select()}>Open comic</button>}
          <button disabled={busy} onClick={() => void startImport()}>Import Files</button>
          <button disabled={busy} className={styles.secondary} onClick={() => {
            selection.current++
            setError('')
            setSummary(undefined)
            sync.clear()
            void folder.startFolder()
          }}>Import Folder</button>
        </div>
        {desktop && !current && <DriveShelf books={books} records={driveBooks} pages={pages} initial={context?.drive} loaded={loaded}
          disabled={busy} onSaved={() => setRevision(value => value + 1)}
          onOpen={(source, drive) => onOpen(source, { query, view, limit, drive, top: window.scrollY })} />}
        {recovery && <section className={styles.recovery} aria-label="Resume last comic">
          <span>Restore access to <strong>{recovery.title}</strong> to resume
            {pages.has(recovery.bookId) && ` on page ${pages.get(recovery.bookId)}`}.</span>
          {(recovery.handle || recovery.desktopId) && recovery.availability !== 'missing' &&
            <button disabled={busy} onClick={() => void resume(recovery.bookId, false)}>Reconnect</button>}
          <button disabled={busy} onClick={() => void resume(recovery.bookId, true)}>Locate</button>
        </section>}
        <SyncPanel sync={sync} disabled={importing} />
        {folder.progress && !sync.current && <ImportStatus progress={folder.progress} cancel={folder.cancel} />}
        {importingFiles && <p role="status">Importing files…</p>}
        {summary && <p role="status" className={styles.summary}>
          {summary.added} added · {summary.existing} existing · {summary.failed} failed · {summary.cancelled} cancelled
          {summary.failed > 0 && ` — Check file access and select ${comicFormats} files.`}
        </p>}
        {error && <p role="alert">{error}</p>}
        {favorites.error && <p role="alert">{favorites.error}</p>}
        {current ? <div className={styles.path}>
          <button id="all-folders" className={styles.secondary} onClick={() => browse()}>← All folders</button>
          <h2>{current.name}</h2>
          <small>{visible.length} {visible.length === 1 ? 'comic' : 'comics'}</small>
        </div> : null}
        {books.length > 0 && <LibraryControls folder={current?.name} query={query} onChange={next => {
          setLimit(increment)
          setQuery(next)
        }} />}
        {!current && !filtering && <>
          <ReadingShelf title="Continue Reading" books={shelves.continuing}
            renderBook={book => renderBook(book, 0, 'continuing')} />
          <ReadingShelf title="Recently Opened" books={shelves.recent}
            renderBook={book => renderBook(book, 0, 'recent')} />
        </>}
        {!current && !filtering && sync.roots.length > 0 && <>
          <h2>Folders</h2>
          <ul className={styles.books} aria-label="Folders">
            {sync.roots.map(root => <FolderStack key={root.rootId} id={'folder-' + root.rootId}
              name={root.name} books={groups.get(root.rootId)!} onOpen={origin => browse(root.rootId, origin)} />)}
          </ul>
          {individual.length > 0 && <h2>Individual comics</h2>}
        </>}
        {visible.length > 0 && <div className={styles.views} role="group" aria-label="Comic layout">
          <small role="status">{Math.min(limit, visible.length)} of {visible.length} shown</small>
          <button aria-pressed={view === 'grid'} onClick={() => switchView('grid')}>
            <svg aria-hidden="true" width="16" height="16" fill="currentColor"><path d="M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z"/></svg>Grid
          </button>
          <button aria-pressed={view === 'list'} onClick={() => switchView('list')}>
            <svg aria-hidden="true" width="16" height="16" stroke="currentColor" strokeWidth="2"><path d="M1 3h14M1 8h14M1 13h14"/></svg>List
          </button>
        </div>}
        {visible.length ? <ul ref={grid} className={styles.books} data-view={view} aria-label="Imported comics">
          {visible.slice(0, limit).map((book, index) => renderBook(book, index))}
        </ul> : filtering && books.length ? <p role="status" className={styles.empty}>
          No matching comics. Try another title or clear filters.
        </p> : current ? <p>No comics in this folder. Sync after adding {comicFormats} files.</p>
          : !books.length && !sync.roots.length && <section className={styles.empty} aria-labelledby="open-title">
          <svg width="230" viewBox="0 0 240 142" aria-hidden="true">
            <defs>
              <pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1" fill="#503879"/>
              </pattern>
            </defs>
            <ellipse cx="120" cy="126" rx="91" ry="7" fill="#101015"/>
            <g stroke="#c2abff" strokeWidth="2" strokeLinejoin="round">
              <path fill="#352c50" d="M34 39l76 10 9 8 7-8 79-13-4 82-71 6-10 5-11-5-70-6z"/>
              <path fill="#e0d4ff" d="M40 26q46 0 79 20l1 78q-25-17-74-14z"/>
              <path fill="#ab91ea" d="M119 46q34-21 78-20l-3 84q-45-3-74 14z"/>
            </g>
            <path fill="#322453" d="M48 34q37 3 64 16l1 33-62-10zm4 44 25 4 1 22-24-2zm30 5 31 5v22l-30-6z"/>
            <path fill="#f9df91" d="M79 39l5 16 17-3-12 10 9 12-17-8-14 6 5-12-15-9 17 3z"/>
            <path fill="url(#dots)" d="M126 50q29-14 64-17l-3 69q-34 0-61 10z"/>
            <circle cx="162" cy="63" r="17" fill="#f6edff"/>
            <path fill="#291f42" d="M126 88l12-3V72l7-2 1-10 2 10 6-1v22l9-3V77l11-2v8l14-4-1 23q-34 0-61 10z"/>
            <path stroke="#d1bbff" strokeWidth="3" strokeLinecap="round" d="M17 51l9 4M19 74l8-2m183-16 12-5m-10 21 10 3M111 24l-7-12m20 11 4-15m9 20 9-9"/>
          </svg>
          <h2 id="open-title">{dragging ? 'Drop your comic here' : desktop ? 'Your local library is empty' : 'Your library is empty'}</h2>
          <p>Import files to build your library, or drop a {comicFormats} file here to read it.</p>
          <button disabled={busy} onClick={() => void select()}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 19V5h7l2 2h9v4M3 19l3-8h16l-3 8z"/>
            </svg>
            Open comic
          </button>
        </section>}
        {limit < visible.length && <button ref={more} className={styles.secondary}
          onClick={() => setLimit(limit + batchSize)}>Show more comics</button>}
        <footer>
          Comics and reading progress stay on this device.
          {imported.some(book => !book.offline) && <button className={styles.clear} disabled={busy}
            onClick={() => void resetLibrary()}>Clear imports</button>}
        </footer>
      </div>
    </main>
  )
}

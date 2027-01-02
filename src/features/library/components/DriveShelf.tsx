import type { Source } from '@/lib/files/source'
import type { Book } from '@/lib/storage/catalog'
import { offlineFile, resolveBookRecord } from '@/lib/storage/db'
import { editionId, receive, saveCopy } from '@/lib/providers/drive-reader'
import type { DriveEntry } from '@/lib/providers/google-drive'
import type { DriveBrowse } from '../types'
import { setFavorite } from '../hooks/use-library'
import { rememberArt } from '../api/drive-covers'
import { DriveCard } from './DriveCard'
import card from './LibraryPage.module.scss'
import { useLayoutEffect, useRef, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { drive } from '@/app/drive-store'
import { comicTitle, formatOf } from '@/lib/pages/formats'
import { emptyQuery, filterBooks } from '../utils/filter'
import styles from './DriveShelf.module.scss'

type Props = {
  books: Book[]; records: Book[]; pages: Map<string, number>; initial?: DriveBrowse; loaded: boolean
  disabled: boolean; onSaved(): void; onOpen(source: Source, snapshot: DriveBrowse): void
}
const mib = (bytes: number) => (bytes / 1048576).toFixed(1) + ' MiB'

export function DriveShelf(props: Props) {
  const info = useSyncExternalStore(drive.subscribe, drive.snapshot)
  if (!info?.account) return null
  return <DriveList {...props} key={info.account + info.selection} />
}

function DriveList({ books, records, pages, initial, loaded, disabled, onSaved, onOpen }: Props) {
  const info = useSyncExternalStore(drive.subscribe, drive.snapshot)
  const previous = initial?.selection === info?.selection ? initial : undefined
  const [query, setQuery] = useState(previous?.query ?? emptyQuery)
  const [format, setFormat] = useState(previous?.format ?? '')
  const [limit, setLimit] = useState(previous?.limit ?? 40)
  const [sort, setSort] = useState(previous?.sort ?? 'title')
  const [view, setView] = useState(previous?.view ?? 'list')
  const [saving, setSaving] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  const restore = useRef(previous)
  const [awaitingRows, setAwaitingRows] = useState(!!previous)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [free, setFree] = useState(Infinity)
  const [message, setMessage] = useState('')
  const [retry, setRetry] = useState<{ row: DriveEntry; save: boolean }>()
  const [reading, setReading] = useState(false)
  const saved = useMemo(() => new Set(books.filter(book => book.offline).map(book => book.bookId)), [books])
  const editions = useMemo(() => new Set([...saved].map(id => id.split(':').slice(0, 3).join(':'))), [saved])
  useEffect(() => {
    void navigator.storage.estimate().then(({ quota, usage }) => {
      if (quota != null && usage != null) setFree(Math.max(0, quota - usage))
    }).catch(() => {})
  }, [books])
  useEffect(() => () => {
    if (drive.transfer) {
      drive.transfer.abort()
      void window.driveAccount('cancel')
    }
  }, [])

  async function read(row: DriveEntry, save: boolean) {
    if (!info?.account || !info.selection || drive.transfer) return
    const edition = editionId(info.account, row)
    const controller = new AbortController()
    drive.transfer = controller
    const { signal } = controller
    setReading(true)
    setRetry(undefined)
    setMessage('Opening ' + row.name + '…')
    try {
      const offline = saved.has(edition)
      const file = offline ? await offlineFile(edition) :
        await receive({ ...row, account: info.account, selection: info.selection }, free, signal, bytes =>
          setMessage(row.name + ' · ' + mib(bytes) + ' of ' + mib(row.size)))
      signal.throwIfAborted()
      if (save) {
        setMessage('Checking ' + row.name + '…')
        await saveCopy(edition, file, signal)
        setMessage(row.name + ' saved offline.')
        onSaved()
      } else {
        const onCover = (blob: Blob) => {
          if (drive.snapshot()?.selection === info.selection) void rememberArt(row, blob).catch(() => {})
        }
        onOpen({ file, edition, offline, onCover: offline ? undefined : onCover }, {
          selection: info.selection, query, format, sort, view, limit, item: row.item, scroll: list.current?.scrollTop ?? 0,
        })
      }
    } catch (reason) {
      if (!signal.aborted) {
        await window.driveAccount('cancel').catch(() => {})
        if (reason instanceof Error && reason.cause === 'expired') await drive.run('status')
        setRetry({ row, save })
      }
      setMessage(signal.aborted ? 'Cancelled.' : reason instanceof Error && reason.name === 'QuotaExceededError'
        ? 'Not enough local space.' : reason instanceof Error ? reason.message : 'Could not open comic.')
    } finally {
      if (drive.transfer === controller) drive.transfer = undefined
      setReading(false)
    }
  }
  const preview = info?.preview
  const visible = useMemo(() => {
    const history = new Map([...records, ...books].map(book => [book.bookId, book]))
    const rows = (preview?.entries ?? []).filter(row => !format || formatOf(row.name) === format)
      .map(row => {
        const bookId = editionId(info!.account!, row)
        const record = history.get(bookId)
        const page = pages.get(bookId) ?? (record?.openedAt ? 1 : undefined)
        return { ...row, bookId, edition: bookId, lastModified: 0, createdAt: record?.createdAt ?? 0,
          page, pageCount: record?.pageCount, completedAt: record?.completedAt, openedAt: record?.openedAt,
          favorite: record?.favorite, offline: record?.offline, title: record?.manualTitle ?? comicTitle(row.name),
          inferredSeries: row.path, progress: record?.completedAt ? 1 : (page ?? 0) / (record?.pageCount || 1) }
      })
    const filtered = filterBooks(rows, query)
    if (sort === 'reverse') filtered.reverse()
    if (sort === 'recent') filtered.sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0))
    if (sort === 'progress') filtered.sort((a, b) => b.progress - a.progress)
    return filtered
  }, [preview, format, query, sort, records, books, pages, info])

  if (awaitingRows && loaded) {
    setAwaitingRows(false)
    const index = visible.findIndex(row => row.item === previous?.item)
    if (index >= limit) setLimit(index + 1)
  }
  useLayoutEffect(() => {
    const snapshot = restore.current
    if (!snapshot || !loaded || !list.current) return
    restore.current = undefined
    const index = visible.findIndex(row => row.item === snapshot.item)
    const container = list.current
    container.scrollTop = snapshot.scroll
    const anchor = container.children[index]?.querySelector('button')
    if (anchor) {
      anchor.focus({ preventScroll: true })
      const rect = anchor.getBoundingClientRect()
      const bounds = container.getBoundingClientRect()
      if (rect.bottom < bounds.top || rect.top > bounds.bottom) container.scrollTop += rect.top - bounds.top - 10
    }
  }, [loaded, visible])

  async function favorite(row: typeof visible[number]) {
    setSaving(true)
    try {
      if (!row.createdAt) await resolveBookRecord({ edition: row.bookId, file: row })
      await setFavorite(row.bookId, !row.favorite)
      onSaved()
    } catch { setMessage('Could not save this favorite. Try again.') }
    finally { setSaving(false) }
  }

  async function refresh() {
    setMessage('')
    setRetry(undefined)
    setBusy(true)
    setError(false)
    try { await drive.run('refresh') }
    catch { setError(true) }
    finally { setBusy(false) }
  }

  if (!info?.account) return null
  const account = info.account
  return <section className={styles.shelf} aria-label="Google Drive comics">
    <header>
      <h2>Google Drive</h2>
      <span>{info.name} · {visible.length} of {preview?.entries.length ?? 0} comics</span>
      {busy || reading ? <button onClick={() => {
        drive.transfer?.abort()
        void window.driveAccount('cancel')
      }}>Cancel</button> :
        <button onClick={() => void refresh()}>Refresh Drive</button>}
    </header>
    {preview ? <>
      <p>{info?.cached ? 'Saved list · ' : ''}Read temporarily or save to your library for offline reading
        {Number.isFinite(free) && ' · ' + (free / 1073741824).toFixed(1) + ' GiB available locally (estimated)'}</p>
      <div role="status">{message} {retry && <button disabled={disabled || reading || busy}
        onClick={() => void read(retry.row, retry.save)}>Retry</button>}</div>
      {!!preview.folders.length && <p>{info.fullScan ? 'Full folder scans enabled · Read-only access' :
        'Missing comics? In Settings → Google Drive, choose Enable full folder scans.'}</p>}
      {preview.incomplete && <p role="alert">Some items were unavailable. The list may be incomplete.</p>}
      <div className={styles.controls}>
        <input type="search" placeholder="Search titles and folders" aria-label="Search Drive comics"
          value={query.text} onChange={event => { setQuery({ ...query, text: event.target.value }); setLimit(40) }} />
        <select aria-label="Drive format" value={format} onChange={event => { setFormat(event.target.value); setLimit(40) }}>
          <option value="">All formats</option>
          <option value="cbz">CBZ</option><option value="cbr">CBR</option><option value="pdf">PDF</option>
        </select>
        <select aria-label="Drive reading status" value={query.status} onChange={event => {
          setQuery({ ...query, status: event.target.value as typeof query.status }); setLimit(40)
        }}>
          <option value="all">All states</option><option value="unread">Unread</option>
          <option value="reading">Reading</option><option value="finished">Finished</option>
        </select>
        <select aria-label="Sort Drive comics" value={sort} onChange={event => setSort(event.target.value)}>
          <option value="title">Title A–Z</option><option value="reverse">Title Z–A</option>
          <option value="recent">Recently read</option><option value="progress">Most progress</option>
        </select>
        <button aria-pressed={query.favorites} onClick={() => {
          setQuery({ ...query, favorites: !query.favorites }); setLimit(40)
        }}>★ Favorites</button>
        <div role="group" aria-label="Drive view">
          <button aria-pressed={view === 'grid'} onClick={() => setView('grid')}>Grid</button>
          <button aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
        </div>
      </div>
      <ul ref={list} className={card.books} data-view={view}>
        {visible.slice(0, limit).map(row => <DriveCard key={row.bookId} book={row}
          disabled={busy || reading || disabled || saving || !loaded}
          changed={editions.has('drive:' + account + ':' + row.item) && !saved.has(row.bookId)}
          onRead={() => void read(row, false)} onSave={() => void read(row, true)}
          onFavorite={() => void favorite(row)} />)}
      </ul>
      {!visible.length && <p>{preview.entries.length ? 'No matching comics.' : 'No comics visible. Try selecting individual files.'}</p>}
      {visible.length > limit && <button onClick={() => setLimit(limit + 40)}>Show more · {visible.length - limit} remaining</button>}
    </> : <p>Refresh Drive to load your selection.</p>}
    <small role="status">{busy ? 'Checking Drive…' : error ? 'Refresh failed.' : info?.message}</small>
  </section>
}

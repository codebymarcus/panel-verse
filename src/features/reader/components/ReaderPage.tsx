import { useEffect, useEffectEvent, useId, useRef, useState, type CSSProperties } from 'react'
import type { Source } from '@/lib/files/source'
import { dropLocal, pick } from '@/lib/providers/local'
import { resolveTurn } from '../utils/shortcuts'
import { AdjustmentSlider } from './AdjustmentSlider'
import { Shortcuts } from './Shortcuts'
import { imageFilter } from '../utils/adjustments'
import { useReader } from '../hooks/use-reader'
import { ContinuousPages } from './ContinuousPages'
import { PageCanvas } from './PageCanvas'
import { ThumbnailStrip } from './ThumbnailStrip'
import { AutoAdvanceButton, BookmarksButton, ReaderControls, FullscreenButton, ReadingMode } from './ReaderControls'
import { ReaderIcon } from './ReaderIcon'
import { EndOfBook, type NextChapter } from './EndOfBook'
import { useZoom } from '../hooks/use-zoom'
import { usePan } from '../hooks/use-pan'
import type { Fit } from '../utils/fit'
import { defaultPrefs, type Prefs } from '../types'
import styles from './ReaderPage.module.scss'

type Props = {
  renderSettings?: (change: (patch: Partial<Prefs>) => void) => React.ReactNode
  autoNext?: (bookId: string) => Promise<Source | null>
  nextChapter?: NextChapter
  initialSource?: Source
  onDisplayed?: (bookId: string, source: Source) => void
  onBack?: () => void
  prefs?: Prefs
  update?: (change: Partial<Prefs>) => void
  preferenceError?: string
}

export function ReaderPage({ renderSettings, initialSource, nextChapter, autoNext, onDisplayed, onBack, prefs = defaultPrefs, update, preferenceError }: Props) {
  const adjustmentsId = useId()
  const [localAdjustments, setLocalAdjustments] = useState({ brightness: prefs.brightness, contrast: prefs.contrast })
  const { brightness, contrast } = update ? prefs : localAdjustments
  function adjust(change: Partial<Pick<Prefs, 'brightness' | 'contrast'>>) {
    if (update) update(change)
    else setLocalAdjustments(current => ({ ...current, ...change }))
  }
  const filter = imageFilter(brightness, contrast)
  const pan = usePan()
  const { sizing, changeZoom, fitTo, leavePage, edgeClick, doubleClick } = useZoom(prefs.fit)
  const [thumbnails, setThumbnails] = useState(false)
  const { source, bookId, count, index, pages, error, storageError, open, close, show, turn: turnPage, decodeFailed,
    end, atEnd, readAgain, advance,
    paired, setMode, scroll, onScrollIndex, rtl, setRtl, imageLoaded, thumbnail, onScrollDisplay } = useReader(
    prefs, update, onDisplayed, autoNext && (id => {
      setThumbnails(false)
      fitTo(sizing.fit)
      return autoNext(id)
    }))
  function changeSettings(patch: Partial<Prefs>) {
    if (patch.mode !== undefined) {
      leavePage()
      setMode(patch.mode)
    } else if (patch.rtl !== undefined) {
      leavePage()
      setRtl(patch.rtl)
    } else {
      if (patch.fit) fitTo(patch.fit)
      update?.(patch)
    }
  }

  const heldAtEnd = useRef(false)
  const progress = count <= 1 ? 1 : index / (count - 1)
  const first = Math.min(index, ...pages.map(page => page.index))
  const last = Math.max(index, ...pages.map(page => page.index))
  const loading = pages.some(page => !page.ready && !page.error)
  const [selectionError, setSelectionError] = useState('')
  const selection = useRef(0)

  const openInitial = useEffectEvent(open)
  useEffect(() => () => { selection.current++ }, [])
  useEffect(() => {
    if (!initialSource) return
    let cancelled = false
    // Let a discarded Strict Mode mount cancel before starting an archive worker.
    queueMicrotask(() => {
      if (!cancelled) void openInitial(initialSource)
    })
    return () => { cancelled = true }
  }, [initialSource])

  function jump(target: number) {
    leavePage()
    void show(target)
  }

  function turn(delta: number) {
    leavePage()
    turnPage(delta)
  }

  const [localBindings, setLocalBindings] = useState(prefs.bindings)
  const bindings = update ? prefs.bindings : localBindings
  const onTurnKey = useEffectEvent((event: KeyboardEvent) => {
    if (end) return
    const direction = resolveTurn(event, bindings, rtl)
    if (!direction) return
    event.preventDefault()
    const forward = direction === 1
    if (!event.repeat) heldAtEnd.current = false
    if (forward && event.repeat && (atEnd || heldAtEnd.current)) return
    if (forward && atEnd) heldAtEnd.current = true
    turn(direction)
  })

  useEffect(() => {
    if (!count) return
    window.addEventListener('keydown', onTurnKey)
    return () => window.removeEventListener('keydown', onTurnKey)
  }, [count])

  async function select(files?: FileList) {
    const id = ++selection.current
    try {
      const next = await (files ? dropLocal(files) : pick())
      if (!next || id !== selection.current) return
      leavePage()
      setSelectionError('')
      setThumbnails(false)
      void open(next)
    } catch (reason) {
      if (id === selection.current) {
        setSelectionError(reason instanceof Error ? reason.message : 'Could not select a comic.')
      }
    }
  }

  function closeBook() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    setThumbnails(false)
    leavePage()
    selection.current++
    setSelectionError('')
    close()
    onBack?.()
  }

  const openButton = <button onClick={() => void select()}>Open comic</button>
  const build = <small className={styles.build} title="Version and Git commit">{import.meta.env.VITE_BUILD_LABEL}</small>
  return (
    <main
      style={{ '--page-filter': filter } as CSSProperties}
      onDoubleClick={doubleClick}
      className={count ? styles.reading : styles.reader}
      onDragOver={event => event.preventDefault()}
      onDrop={event => {
        event.preventDefault()
        void select(event.dataTransfer.files)
      }}
    >
      {end?.saving && prefs.autoAdvance && autoNext ? <section className={styles.end}>
        <p role="status">Checking for the next comic…</p>
        <button onClick={closeBook}>Back to Library</button>
      </section> : end ? <EndOfBook {...end} bookId={bookId} nextChapter={nextChapter}
        advance={async load => {
          setThumbnails(false)
          fitTo(sizing.fit)
          await advance(load)
        }} thumbnail={thumbnail} back={closeBook} readAgain={async () => {
        setThumbnails(false)
        fitTo(sizing.fit)
        await readAgain()
      }} /> : count ? (
        <ReaderControls>
          <div data-controls="top">
            <header className={styles.toolbar}>
              <div className={styles.book}>
                <button title={onBack ? 'Back to Library' : 'Close comic'} onClick={closeBook}
                  aria-label={onBack ? 'Back to Library' : 'Close comic'}><ReaderIcon name="back" /></button>
                <div>
                  <strong title={source?.file.name}>{source?.file.name}</strong>
                  {build}
                </div>
              </div>
              <ReadingMode mode={scroll ? 'continuous' : paired ? 'spread' : 'single'}
                select={mode => changeSettings({ mode })} />
              <div className={styles.tools}>
                {autoNext && update && <AutoAdvanceButton enabled={!!prefs.autoAdvance}
                  toggle={() => update({ autoAdvance: !prefs.autoAdvance })} />}
                <Shortcuts bindings={bindings} change={keys => update ? update({ bindings: keys }) : setLocalBindings(keys)} />
                <button popoverTarget={adjustmentsId} aria-label="Image adjustments"
                  title={`Brightness ${brightness}% · Contrast ${contrast}%`} data-adjusted={filter !== 'none'}>
                  <ReaderIcon name="sun" />
                </button>
                <div id={adjustmentsId} popover="auto" className={styles.adjustments}>
                  <AdjustmentSlider label="Brightness" value={brightness} onChange={brightness => adjust({ brightness })} />
                  <AdjustmentSlider label="Contrast" value={contrast} onChange={contrast => adjust({ contrast })} />
                  <button type="button" disabled={filter === 'none'} onClick={() => adjust({
                    brightness: defaultPrefs.brightness, contrast: defaultPrefs.contrast,
                  })}>Reset to default</button>
                </div>
                <button aria-pressed={rtl} title="Right to left" aria-label="Right to left"
                  onClick={() => changeSettings({ rtl: !rtl })}><ReaderIcon name="rtl" /></button>
                <button title="Open comic" aria-label="Open comic" onClick={() => void select()}><ReaderIcon name="open" /></button>
                {renderSettings?.(changeSettings)}
                <FullscreenButton />
              </div>
            </header>
            {selectionError && <p role="alert">{selectionError}</p>}
            {preferenceError && <p role="alert">{preferenceError}</p>}
            {storageError && <p role="alert">{storageError}</p>}
          </div>
          {scroll ? (
            <ContinuousPages {...scroll} count={count} onIndex={onScrollIndex} onDisplay={onScrollDisplay}
              onForward={() => turn(1)} sizing={sizing} />
          ) : (
            <section ref={pan} className={styles.viewport} aria-label="Comic page" data-pair={pages.length === 2}
              aria-busy={loading}>
              <PageCanvas sizing={sizing} loading={loading}>
                {pages.map(({ index: pageIndex, url, error }) => url ? (
                  <img key={url} src={url} draggable={false} alt={`Page ${pageIndex + 1} of ${count}`}
                    onLoad={event => imageLoaded(pageIndex, url, event.currentTarget)}
                    onError={() => decodeFailed(url)} />
                ) : error ? (
                  <div key={pageIndex} className={styles.failure}>
                    <p role="alert">{error}</p>
                    {last < count - 1 && <button onClick={() => turn(1)}>Skip {pages.length === 2 ? 'spread' : 'page'}</button>}
                  </div>
                ) : <span key={pageIndex} aria-hidden="true" />)}
              </PageCanvas>
              {loading && <span className={styles.spinner} role="status" aria-label="Loading page" />}
              <button data-page-edge className={rtl ? styles.forward : styles.back} aria-label="Turn back" tabIndex={-1}
                disabled={first === 0} onClick={event => edgeClick(event, () => turn(-1))} />
              <button data-page-edge className={rtl ? styles.back : styles.forward} aria-label="Turn forward" tabIndex={-1}
                disabled={atEnd && loading} onClick={event => edgeClick(event, () => turn(1))} />
            </section>
          )}
          <div data-controls="bottom">
            {thumbnails && (
              <ThumbnailStrip count={count} index={index} rtl={rtl} show={jump} thumbnail={thumbnail} />
            )}
            <nav className={styles.navigation} aria-label="Page navigation">
              <div className={styles.shortcuts}>
                <button aria-pressed={thumbnails} title="Thumbnails" aria-label="Thumbnails"
                  onClick={() => setThumbnails(!thumbnails)}><ReaderIcon name="thumbnails" /><span>Thumbnails</span></button>
                {bookId && <BookmarksButton key={bookId} bookId={bookId} count={count}
                  visible={pages.length === 2 ? pages.map(page => page.index) : [index]} jump={jump} />}
              </div>
              <div className={styles.pager} dir={rtl ? 'rtl' : 'ltr'}>
                <button title="Previous page" aria-label="Previous page" disabled={first === 0} onClick={() => turn(-1)}>
                  <ReaderIcon name={rtl ? 'right' : 'left'} />
                </button>
                <div className={styles.scrubber}>
                  <input type="range" aria-label="Page" min={1} max={count} value={index + 1}
                    aria-valuetext={`Page ${index + 1} of ${count}`} disabled={count === 1}
                    onChange={event => jump(event.currentTarget.valueAsNumber - 1)} />
                  <span aria-hidden="true" style={{ transform: 'scaleX(' + progress + ')' }} />
                  <i aria-hidden="true" style={{ transform: 'translateX(' + (rtl ? -1 : 1) * progress * 100 + '%)' }} />
                </div>
                <span role="status" dir="ltr">
                  {pages.length === 2 ? `Pages ${first + 1}–${last + 1} of ${count}`
                    : <>Page {index + 1} of <span>{count} {count === 1 ? 'page' : 'pages'}</span></>}
                </span>
                <button title={atEnd ? 'Finish reading' : 'Next page'}
                  aria-label={atEnd && !loading ? 'Finish reading' : 'Next page'}
                  disabled={atEnd && loading} onClick={() => turn(1)}>
                  {atEnd && !loading && 'Finish'}
                  <ReaderIcon name={rtl ? 'left' : 'right'} />
                </button>
              </div>
              <div className={styles.zoom} dir="ltr" role="group" aria-label="Page size" title="Ctrl + mouse wheel to zoom at the pointer">
                <select aria-label="Fit" value={sizing.fit} onChange={e => changeSettings({ fit: e.target.value as Fit })}>
                  <option value="screen">Fit screen</option>
                  <option value="width">Fit width</option>
                  <option value="height">Fit height</option>
                </select>
                <button aria-label="Zoom out" disabled={sizing.zoom <= .25} onClick={() => changeZoom(-1)}>−</button>
                <button aria-label="Reset zoom" title="Reset zoom" onClick={() => fitTo(sizing.fit)}>{Math.round(sizing.zoom * 100)}%</button>
                <button aria-label="Zoom in" disabled={sizing.zoom >= 4} onClick={() => changeZoom(1)}>+</button>
              </div>
            </nav>
          </div>
        </ReaderControls>
      ) : (
        <section className={styles.drop}>
          <svg width="100" height="84" viewBox="0 0 100 84" aria-hidden="true">
            <g stroke="currentColor" strokeWidth="3" strokeLinejoin="round">
              <path fill="#22212c" d="M13 16 58 5l15 61-45 11Z" />
              <path fill="#17161e" d="m40 5 48 9-12 64-48-9Z" />
              <path fill="currentColor" d="m45 13 35 7-4 20-35-7Zm-5 27 14 3-4 20-14-3Zm21 4 13 3-4 20-13-3Z" />
            </g>
          </svg>
          <h1>Comic Reader</h1>
          <p role="status">
            {source ? (
              <>
                Selected <strong>{source.file.name}</strong>
                {!error && 'Indexing pages…'}
              </>
            ) : 'Drop a comic file here or choose one from your device.'}
          </p>
          {(selectionError || error) && <p role="alert">{selectionError || error}</p>}
          {openButton}
          {onBack && <button className={styles.returnButton} onClick={closeBook}>Back to Library</button>}
          <small>Files stay on this device.</small>
          {build}
        </section>
      )}
    </main>
  )
}

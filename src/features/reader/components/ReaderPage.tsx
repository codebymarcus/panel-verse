import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { fromDrop, pick } from '@/lib/files/source'
import { useReader } from '../hooks/use-reader'
import styles from './ReaderPage.module.scss'

export function ReaderPage() {
  const { source, count, index, url, error, open, close, show, turn, decodeFailed } = useReader()
  const [selectionError, setSelectionError] = useState('')
  const selection = useRef(0)

  useEffect(() => () => { selection.current++ }, [])

  const onArrow = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (event.target instanceof HTMLElement &&
      (event.target.isContentEditable || event.target.matches('input, textarea, select'))) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    turn(event.key === 'ArrowLeft' ? -1 : 1)
  })

  useEffect(() => {
    if (!count) return
    window.addEventListener('keydown', onArrow)
    return () => window.removeEventListener('keydown', onArrow)
  }, [count])

  async function select(files?: FileList) {
    const id = ++selection.current
    try {
      const next = files ? fromDrop(files) : await pick()
      if (!next || id !== selection.current) return
      setSelectionError('')
      void open(next)
    } catch (reason) {
      if (id === selection.current) {
        setSelectionError(reason instanceof Error ? reason.message : 'Could not select a comic.')
      }
    }
  }

  function closeBook() {
    selection.current++
    setSelectionError('')
    close()
  }

  const openButton = <button onClick={() => void select()}>Open CBZ</button>
  return (
    <main
      className={count ? styles.reading : styles.reader}
      onDragOver={event => event.preventDefault()}
      onDrop={event => {
        event.preventDefault()
        void select(event.dataTransfer.files)
      }}
    >
      {count ? (
        <>
          <header className={styles.toolbar}>
            <strong title={source?.file.name}>{source?.file.name}</strong>
            <span role="status">Page {index + 1} of <span>{count} {count === 1 ? 'page' : 'pages'}</span></span>
            {openButton}
            <button onClick={closeBook}>Close comic</button>
          </header>
          {selectionError && <p role="alert">{selectionError}</p>}
          <section className={styles.viewport} aria-label="Comic page">
            {url ? (
              <img key={url} src={url} alt={`Page ${index + 1} of ${count}`} onError={() => decodeFailed(url)} />
            ) : error ? (
              <div>
                <p role="alert">{error}</p>
                {index + 1 < count && <button onClick={() => void show(index + 1)}>Skip page</button>}
              </div>
            ) : <p role="status">Loading page…</p>}
            <button className={styles.back} aria-label="Turn back" tabIndex={-1}
              disabled={index === 0} onClick={() => turn(-1)} />
            <button className={styles.forward} aria-label="Turn forward" tabIndex={-1}
              disabled={index === count - 1} onClick={() => turn(1)} />
          </section>
          <nav className={styles.navigation} aria-label="Page navigation">
            <button aria-label="Previous page" disabled={index === 0} onClick={() => turn(-1)}>
              <span aria-hidden="true">←</span> Previous
            </button>
            <input type="range" aria-label="Page" min={1} max={count} value={index + 1}
              aria-valuetext={`Page ${index + 1} of ${count}`} disabled={count === 1}
              onChange={event => void show(event.currentTarget.valueAsNumber - 1)} />
            <button aria-label="Next page" disabled={index === count - 1} onClick={() => turn(1)}>
              Next <span aria-hidden="true">→</span>
            </button>
          </nav>
        </>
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
            ) : 'Drop a CBZ file here or choose one from your device.'}
          </p>
          {(selectionError || error) && <p role="alert">{selectionError || error}</p>}
          {openButton}
          <small>Files stay on this device.</small>
        </section>
      )}
    </main>
  )
}

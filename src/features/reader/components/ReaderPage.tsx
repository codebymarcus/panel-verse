import { useEffect, useState } from 'react'
import { openArchive, type Archive } from '@/lib/archive/archive'
import { fromDrop, pick, type Source } from '@/lib/files/source'
import styles from './ReaderPage.module.scss'

export function ReaderPage() {
  const [source, setSource] = useState<Source | null>(null)
  const [count, setCount] = useState<number | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!source) return
    const controller = new AbortController()
    const { signal } = controller
    let archive: Archive | undefined
    openArchive(source.file, signal).then(book => {
      if (signal.aborted) return book.close()
      archive = book
      setCount(book.count)
    }).catch(reason => {
      if (!signal.aborted) setError(reason instanceof Error ? reason.message : 'Cannot open this CBZ. Try another file.')
    })
    return () => {
      if (archive) archive.close()
      else controller.abort()
    }
  }, [source])

  async function select(files?: FileList) {
    try {
      const next = files ? fromDrop(files) : await pick()
      if (!next) return
      setCount(null)
      setSource(next)
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not select a comic.')
    }
  }

  return (
    <main
      className={styles.reader}
      onDragOver={event => event.preventDefault()}
      onDrop={event => {
        event.preventDefault()
        void select(event.dataTransfer.files)
      }}
    >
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
              {count !== null && <span>{count} {count === 1 ? 'page' : 'pages'}</span>}
              {count === null && !error && 'Indexing pages…'}
            </>
          ) : 'Drop a CBZ file here or choose one from your device.'}
        </p>
        {error && <p role="alert">{error}</p>}
        <button onClick={() => void select()}>Open CBZ</button>
        <small>Files stay on this device.</small>
      </section>
    </main>
  )
}

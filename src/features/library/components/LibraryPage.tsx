import { useRef, useState } from 'react'
import { fromDrop, pick } from '@/lib/files/source'
import type { LibraryPageProps } from '../types'
import styles from './LibraryPage.module.scss'

export function LibraryPage({ onOpen, onImport }: LibraryPageProps) {
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const selection = useRef(0)

  async function select(files?: FileList) {
    const id = ++selection.current
    setError('')
    try {
      const source = files ? fromDrop(files) : await pick()
      if (source && id === selection.current) onOpen(source)
    } catch (reason) {
      if (id === selection.current) {
        setError(reason instanceof Error ? reason.message : 'Could not select a comic.')
      }
    }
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
      <header className={styles.bar}>
        <div className={styles.brand}>
          <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
            <path fill="currentColor" d="M6 3h22l-2 9H14l-4 17H1z"/>
            <path fill="#8770e7" d="M16 15h12l-3 14H13z"/>
          </svg>
          Panel Verse
        </div>
        <small title="Version and Git commit">{import.meta.env.VITE_BUILD_LABEL}</small>
      </header>
      <div className={styles.content}>
        <div className={styles.heading}>
          <h1>Library</h1>
          {onImport && <button onClick={onImport}>Import Files</button>}
        </div>
        <section className={styles.empty} aria-labelledby="open-title">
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
          <h2 id="open-title">{dragging ? 'Drop your comic here' : 'Your library is empty'}</h2>
          <p>Drag a CBZ file here or choose one from your device.</p>
          <button onClick={() => void select()}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 19V5h7l2 2h9v4M3 19l3-8h16l-3 8z"/>
            </svg>
            Open CBZ
          </button>
          {error && <p role="alert">{error}</p>}
        </section>
        <footer>Comics and reading progress stay on this device.</footer>
      </div>
    </main>
  )
}

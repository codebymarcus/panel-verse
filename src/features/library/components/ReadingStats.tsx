import { useEffect, useId, useRef, useState } from 'react'
import { readTotals, type ReadingTotals } from '@/lib/storage/statistics'
import styles from './ReadingStats.module.scss'

function duration(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000)
  if (!seconds) return milliseconds > 0 ? '<1s' : '0s'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return [hours && hours + 'h', minutes && minutes + 'm', seconds % 60 && seconds % 60 + 's']
    .filter(Boolean).join(' ')
}

function Totals({ activeMs, pages, books }: ReadingTotals) {
  return <>
    <dl className={styles.metrics}>
      <div>
        <dt>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2" />
          </svg>
          Active reading time
        </dt>
        <dd>{duration(activeMs)}</dd>
      </div>
      <div>
        <dt>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 3h10l4 4v11H7zM16 3v5h5M3 7v15h14M11 12h6" />
          </svg>
          Unique pages read
        </dt>
        <dd>{pages.toLocaleString()} {pages === 1 ? 'page' : 'pages'}</dd>
      </div>
      <div>
        <dt>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 19V5a2 2 0 0 1 2-2h12v14H7a2 2 0 0 0 0 4h12M18 17v4M9 10l2 2 4-5" />
          </svg>
          Completed books
        </dt>
        <dd>{books.toLocaleString()} {books === 1 ? 'book' : 'books'}</dd>
      </div>
    </dl>
    {!activeMs && !pages && !books && <p>Open a comic to start tracking your reading.</p>}
  </>
}

function StatsDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<ReadingTotals | 'error' | null>(null)

  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => {
    let active = true
    void readTotals().then(
      totals => { if (active) setResult(totals) },
      () => { if (active) setResult('error') },
    )
    return () => { active = false }
  }, [attempt])

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={heading} onClose={onClose}>
    <header>
      <h2 id={heading}>Reading statistics</h2>
      <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
      </button>
    </header>
    {result === 'error' ? <>
      <p role="alert">Could not load reading statistics.</p>
      <button type="button" onClick={() => { setResult(null); setAttempt(value => value + 1) }}>Try again</button>
    </> : result ? <Totals {...result} /> : <p role="status">Loading statistics…</p>}
    <footer>Totals cover reading since tracking began on this device. Earlier reading history isn’t included.</footer>
  </dialog>
}

export function ReadingStats() {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className={styles.trigger} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 20V10m7 10V4m7 16v-7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      Statistics
    </button>
    {open && <StatsDialog onClose={() => setOpen(false)} />}
  </>
}

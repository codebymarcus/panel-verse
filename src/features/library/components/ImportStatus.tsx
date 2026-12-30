import type { ScanProgress } from '../hooks/use-import'
import styles from './LibraryPage.module.scss'

export function ImportStatus({ progress, cancel }: { progress: ScanProgress; cancel(): void }) {
  const { folder, path, running, added, existing, failed, failures, cancelled } = progress
  const status = running ? 'Scanning' : cancelled ? 'Import cancelled' : 'Scan complete'
  return (
    <section className={styles.scan} aria-label="Folder import">
      <div>
        <strong role="status">{status} {folder}</strong>
        <span>{added} added · {existing} existing · {failed} failed</span>
        {running && <><progress aria-label="Scanning folder" /><small>{path}</small></>}
        {cancelled > 0 && added > 0 && <small>Comics already added are still in your library.</small>}
        {failures.length > 0 && <details>
          <summary>Show errors{failed > failures.length && ' (first 10)'}</summary>
          {failures.map((message, i) => <small key={i}>{message}</small>)}
        </details>}
      </div>
      {running && folder && <button className={styles.secondary} onClick={cancel}>Cancel</button>}
    </section>
  )
}

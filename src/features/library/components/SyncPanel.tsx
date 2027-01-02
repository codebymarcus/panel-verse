import { useEffect, useState } from 'react'
import type { SyncActivity, useSync } from '../hooks/use-sync'
import styles from './LibraryPage.module.scss'
import { SourceAccess } from './SourceAccess'

type Props = { sync: ReturnType<typeof useSync>; disabled: boolean }

export function SyncStatus({ activity }: { activity: SyncActivity }) {
  const [snapshot, setSnapshot] = useState(activity.read)
  useEffect(() => {
    const timer = window.setInterval(() => setSnapshot(activity.read()), 100)
    return () => window.clearInterval(timer)
  }, [activity])

  return <div className={styles.syncStatus}>
    <div role="status">Syncing {activity.folder} · {snapshot.scanned} scanned</div>
    <small title={snapshot.path}>{snapshot.path}</small>
    <div className={styles.track} role="progressbar" aria-label="Syncing folder" />
  </div>
}

export function SyncPanel({ sync, disabled }: Props) {
  const { roots, current, summary } = sync
  if (!roots.length) return null
  const busy = disabled || !!current
  return (
    <section className={styles.sync} aria-label="Folder sync">
      <div className={styles.syncBar}>
        <strong>Linked folders ({roots.length})</strong>
        <label><input type="checkbox" checked={sync.automatic} disabled={busy}
          onChange={event => void sync.toggle(event.target.checked)} /> Sync on Startup</label>
        {current ? <button onClick={sync.cancel}>Cancel</button>
          : <button disabled={busy} onClick={() => void sync.run(roots)}>Sync All</button>}
      </div>
      <details className={styles.manage}>
        <summary>Manage folders</summary>
      {roots.map(root => <div className={styles.syncRow} key={root.rootId}>
        <div><strong>{root.name}</strong>
          <small>Last synced · {root.lastSynced ? new Date(root.lastSynced).toLocaleString() : 'Never'}</small>
        </div>
        <SourceAccess root={root} disabled={busy} onReconnect={sync.reconnect} />
        <button className={styles.secondary} disabled={busy} title={root.name}
          onClick={() => void sync.run([root])}>Sync Folder</button>
      </div>)}
      </details>
      {current && <SyncStatus key={current.rootId} activity={current} />}
      {summary && <div className={styles.results}>
        <strong role="status">{summary.cancelled ? 'Sync cancelled' : summary.failed ? 'Sync incomplete' : 'Sync complete'}</strong>
        <div>{summary.added} added · {summary.updated} updated · {summary.missing} missing · {summary.unchanged} unchanged · {summary.failed} failed</div>
        {summary.errors.length > 0 && <details>
          <summary>Review sync issues</summary>
          {summary.errors.map((error, i) => <small key={i}>{error}</small>)}
        </details>}
      </div>}
      {sync.message && <p role="alert">{sync.message}</p>}
    </section>
  )
}

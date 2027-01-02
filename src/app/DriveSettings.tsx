import { useEffect, useState, useSyncExternalStore } from 'react'
import { drive, type DriveAction } from './drive-store'
import styles from './Settings.module.scss'

export function DriveSettings() {
  const info = useSyncExternalStore(drive.subscribe, drive.snapshot)
  const [busy, setBusy] = useState<DriveAction>()
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void drive.run('status').then(() => {
      if (active) setRemember(!!drive.snapshot()?.remembered)
    }, () => { if (active) setError('Could not load Drive settings.') })
    return () => { active = false }
  }, [])

  async function run(action: DriveAction, option = false) {
    setBusy(action)
    setError('')
    try {
      await drive.run(action, option)
      setRemember(!!drive.snapshot()?.remembered)
    } catch { setError('Could not update Drive settings. Try again.') }
    finally { setBusy(undefined) }
  }

  return <section className={styles.drive} aria-label="Google Drive">
    <h3>Google Drive</h3>
    {info && <>
      {info.name && <p><strong>{info.name}</strong> · {info.expired ? 'Reconnect required' :
        `${info.count} selected · ${info.remembered ? 'Remembered' : 'This session'}`}</p>}
      {!info.configured ? <p>Choose the Desktop app client JSON from Google Auth Platform → Clients.
        Setup saves the configuration on this device. It won’t sign you in.</p> : <>
        <p>{info.fullScan ? 'Full folder scans enabled. Google grants read-only access across Drive. Panel Verse scans only selected folders and files.'
          : 'The picker grants access to individual files and allows file changes. Folder contents may be incomplete.'}
          Panel Verse reads metadata and downloads comics you open or save. History and bookmarks stay local.
          Saved copies remain on this device after disconnecting.</p>
        {info.name && <p>Choosing again replaces your selection and returns to individual file access. Refresh to check for new comics.</p>}
        {info.canRemember ? <label>Remember this connection
          <input type="checkbox" checked={remember} disabled={!!busy} onChange={event => setRemember(event.target.checked)} />
        </label> : <p>Secure storage unavailable. Connections last for this session.</p>}
      </>}
      {info.count > 0 && !info.fullScan && <>
        <p>Full folder scans require permission to view and download all Drive files.
          Panel Verse indexes only selected files and folders, including subfolders. Approve with the same Google account.</p>
        <button disabled={!!busy} onClick={() => void run('scan', remember)}>Enable full folder scans</button>
      </>}
      <div>
        {!info.name && <button disabled={!!busy} onClick={() => void run('setup')}>
          {info.configured ? 'Change client JSON' : 'Choose client JSON'}</button>}
        {info.configured && <button disabled={!!busy} onClick={() => void run('connect', remember)}>
          {info.name ? 'Reconnect and choose files or folders' : 'Connect and choose files or folders'}</button>}
        {info.name && <>
          {!info.expired && <button disabled={!!busy} onClick={() => void run('refresh')}>Refresh selection</button>}
          {!info.expired && <button disabled={!!busy} onClick={() => void run('check')}>Check connection</button>}
          <button disabled={!!busy} onClick={() => void run('disconnect')}>Disconnect</button>
          <button disabled={!!busy} onClick={() => {
            if (window.confirm('Revoke all Google grants for this project across devices and disconnect locally?')) {
              void run('disconnect', true)
            }
          }}>Revoke Google access</button>
        </>}
        {(busy === 'connect' || busy === 'scan' || busy === 'refresh') && <button onClick={() => void window.driveAccount('cancel')}>Cancel</button>}
      </div>
      <p role="status">{busy === 'scan' ? 'Approve read-only access in your browser and wait for the scan…' : busy === 'connect' ? 'Choose in your browser and wait for Drive to return visible items…' : busy ? 'Working…' : info.message}</p>
      {info.preview && <section aria-label="Drive preview">
        <h3>Visible comics · {info.preview.entries.length}</h3>
        {info.preview.folders.length > 0 && <>
          {!info.fullScan && <p>Google may show only previously authorized files.</p>}
          <details open><summary>Folders · {info.preview.folders.length}</summary>
            <ul>{info.preview.folders.map((path, i) => <li key={i}>{path}</li>)}</ul>
          </details>
        </>}
        {info.preview.incomplete && <p role="alert">Drive could not list part of this selection. Results are incomplete.</p>}
        {info.preview.entries.length > 0 ? <ul>{info.preview.entries.slice(0, 20).map(row => <li key={row.item}>{row.path}</li>)}</ul>
          : <p>No downloadable CBZ, CBR or PDF files were visible.</p>}
        <p>Browse the full list in Library → Google Drive. Select Read or Save offline.</p>
      </section>}
    </>}
    {error && <p role="alert">{error}</p>}
  </section>
}

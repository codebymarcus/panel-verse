import { useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AdjustmentSlider, defaultPrefs, ShortcutEditor, type Prefs } from '@/features/reader'
import styles from './Settings.module.scss'
import { desktop } from '@/lib/platform'
import { DriveSettings } from './DriveSettings'

type Props = {
  prefs: Prefs
  update: (change: Partial<Prefs>) => void
  error?: string
}

export function Settings({ prefs, update, error }: Props) {
  const title = useId()
  const opener = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  return <>
    <button ref={opener} className={styles.trigger} aria-label="Settings" title="Settings" aria-haspopup="dialog"
      onClick={() => {
        const panel = dialog.current
        if (!panel) return
        panel.showModal()
        panel.scrollTop = 0
      }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" aria-hidden="true">
        <path d="M3 7h4m6 0h8M3 17h8m6 0h4" />
        <circle cx="10" cy="7" r="3" /><circle cx="14" cy="17" r="3" />
      </svg>
    </button>
    {createPortal(
      <dialog className={styles.dialog} ref={dialog} aria-labelledby={title}
        onClose={() => opener.current?.focus({ preventScroll: true })}>
        <header>
          <h2 id={title}>Settings</h2>
          <button onClick={() => dialog.current?.close()}>Done</button>
        </header>
        {error && <p role="alert">{error}</p>}
        <section>
          <h3>Reading</h3>
          <label>Reading mode
            <select value={prefs.mode} onChange={e => update({ mode: e.target.value as Prefs['mode'] })}>
              <option value="single">Single page</option>
              <option value="spread">Two pages</option>
              <option value="continuous">Continuous</option>
            </select>
          </label>
          <label>Page fit
            <select value={prefs.fit} onChange={e => update({ fit: e.target.value as Prefs['fit'] })}>
              <option value="screen">Fit screen</option>
              <option value="width">Fit width</option>
              <option value="height">Fit height</option>
            </select>
          </label>
          <label>Right to left<input type="checkbox" checked={prefs.rtl}
            onChange={e => update({ rtl: e.target.checked })} /></label>
          <label>Auto-advance<input type="checkbox" checked={!!prefs.autoAdvance}
            onChange={e => update({ autoAdvance: e.target.checked })} /></label>
        </section>
        <section>
          <h3>Appearance</h3>
          <AdjustmentSlider label="Brightness" value={prefs.brightness} onChange={brightness => update({ brightness })} />
          <AdjustmentSlider label="Contrast" value={prefs.contrast} onChange={contrast => update({ contrast })} />
          <button disabled={prefs.brightness === defaultPrefs.brightness && prefs.contrast === defaultPrefs.contrast}
            onClick={() => update({ brightness: defaultPrefs.brightness, contrast: defaultPrefs.contrast })}>
            Reset appearance
          </button>
        </section>
        {desktop && <DriveSettings />}
        <section>
          <h3>Keyboard shortcuts</h3>
          <ShortcutEditor bindings={prefs.bindings} change={bindings => update({ bindings })} />
        </section>
      </dialog>, document.body)}
  </>
}

import { useId, useRef, useState } from 'react'
import { captureKey, defaults, type Bindings } from '../utils/shortcuts'
import styles from './ReaderPage.module.scss'

type Props = { bindings: Bindings; change: (keys: Bindings) => void }

export function ShortcutEditor({ bindings, change }: Props) {
  const [capture, setCapture] = useState<keyof Bindings>()
  const [error, setError] = useState('')

  function cancel() {
    setCapture(undefined)
    setError('')
  }

  return <>
    <p>Choose a side and press an arrow or a single character without modifiers. Right-to-left reading reverses the turns.</p>
    {(['left', 'right'] as const).map(side =>
      <button key={side} aria-pressed={capture === side} onBlur={cancel}
        onClick={() => { setError(''); setCapture(side) }}
        onKeyDown={event => {
          if (capture !== side || event.key === 'Tab') return
          if (event.key === 'Escape') {
            event.preventDefault()
            cancel()
            return
          }
          const key = captureKey(event.nativeEvent)
          if (!key) {
            if (event.key === 'Enter' || event.key === ' ') event.preventDefault()
            setError('Use a single character or arrow without modifiers.')
            return
          }
          event.preventDefault()
          if (event.repeat) return
          const other = side === 'left' ? 'right' : 'left'
          if (key === bindings[other]) {
            setError('That key already turns ' + other + '. Choose another key.')
            return
          }
          change({ ...bindings, [side]: key })
          cancel()
        }}>
        Turn {side} <kbd>{capture === side ? 'Press a key' : bindings[side]}</kbd>
      </button>)}
    {error && <p role="alert">{error}</p>}
    <p>Press Escape to cancel a key change.</p>
    <button disabled={bindings.left === defaults.left && bindings.right === defaults.right}
      onClick={() => change(defaults)}>Reset shortcuts</button>
  </>
}

export function Shortcuts({ bindings, change }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()

  return <>
    <button aria-label="Keyboard shortcuts" title="Keyboard shortcuts" aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M5 9h2m2 0h2m2 0h2m2 0h2M5 12h2m2 0h2m2 0h2m2 0h2M8 15h8" />
      </svg>
    </button>
    <dialog ref={dialog} aria-labelledby={title} className={styles.keys}>
      <h2 id={title}>Keyboard shortcuts</h2>
      <ShortcutEditor bindings={bindings} change={change} />{' '}
      <button onClick={() => dialog.current?.close()}>Done</button>
    </dialog>
  </>
}

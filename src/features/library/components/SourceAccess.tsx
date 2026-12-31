import type { Root } from '../api/scan'
import styles from './LibraryPage.module.scss'

type Props = { root: Root; disabled: boolean; onReconnect(root: Root): void }

export function SourceAccess({ root, disabled, onReconnect }: Props) {
  return (
    <button className={styles.secondary} disabled={disabled}
      aria-label={`Reconnect ${root.name}`} title="Choose this folder again to restore access or update its location"
      onClick={() => onReconnect(root)}>Reconnect</button>
  )
}

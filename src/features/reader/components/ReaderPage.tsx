import styles from './ReaderPage.module.scss'

export function ReaderPage() {
  return (
    <main className={styles.reader}>
      <section className={styles.drop}>
        <svg width="100" height="84" viewBox="0 0 100 84" aria-hidden="true">
          <g stroke="currentColor" strokeWidth="3" strokeLinejoin="round">
            <path fill="#22212c" d="M13 16 58 5l15 61-45 11Z" />
            <path fill="#17161e" d="m40 5 48 9-12 64-48-9Z" />
            <path fill="currentColor" d="m45 13 35 7-4 20-35-7Zm-5 27 14 3-4 20-14-3Zm21 4 13 3-4 20-13-3Z" />
          </g>
        </svg>
        <h1>Comic Reader</h1>
        <p>Drop a CBZ file here or choose one from your device.</p>
        <button>Open CBZ</button>
        <small>Files stay on this device.</small>
      </section>
    </main>
  )
}

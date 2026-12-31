import { useEffect, useRef, useState } from 'react'
import styles from './ReaderPage.module.scss'

type Props = {
  title: string
  saving?: boolean
  error?: string
  thumbnail(index: number, signal: AbortSignal): Promise<Blob | null>
  readAgain(): Promise<void>
  back(): void
}

export function EndOfBook({ title, saving, error, thumbnail, readAgain, back }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [cover, setCover] = useState<string>()
  useEffect(() => {
    heading.current?.focus()
    const controller = new AbortController()
    let url: string | undefined
    void thumbnail(0, controller.signal).then(blob => {
      if (!blob || controller.signal.aborted) return
      url = URL.createObjectURL(blob)
      setCover(url)
    }).catch(() => { /* The title and actions remain available without a cover. */ })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [thumbnail])

  return <section className={styles.end} aria-label="End of Book">
    {cover && <img src={cover} alt="" onError={() => setCover(undefined)} />}
    <p>✓ Reading completed</p>
    <h1 ref={heading} tabIndex={-1}>End of Book</h1>
    <strong>{title}</strong>
    {error && <p role="alert">{error}</p>}
    <div>
      <button disabled={saving} onClick={() => void readAgain()}>Read Again</button>
      <button onClick={back}>Back to Library</button>
    </div>
  </section>
}

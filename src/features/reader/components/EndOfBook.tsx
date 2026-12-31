import { useEffect, useRef, useState } from 'react'
import styles from './ReaderPage.module.scss'
import type { Source } from '@/lib/files/source'

type Chapter = {
  title: string
  cover(signal: AbortSignal): Promise<Blob | null>
  open(): Promise<Source>
}
export type NextChapter = (bookId: string) => Promise<Chapter | 'last' | 'unknown'>

type Props = {
  bookId?: string
  nextChapter?: NextChapter
  advance(load: Chapter['open']): Promise<void>
  title: string
  saving?: boolean
  error?: string
  thumbnail(index: number, signal: AbortSignal): Promise<Blob | null>
  readAgain(): Promise<void>
  back(): void
}

export function EndOfBook({ title, saving, error, thumbnail, readAgain, back, bookId, nextChapter, advance }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [next, setNext] = useState<Chapter>()
  const [preview, setPreview] = useState<string>()
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState('')
  const [opening, setOpening] = useState(false)
  useEffect(() => {
    if (!bookId || !nextChapter) return
    const controller = new AbortController()
    const { signal } = controller
    let url: string | undefined
    void nextChapter(bookId).then(async result => {
      if (signal.aborted) return
      if (typeof result === 'string') {
        setMessage(result === 'last' ? 'You’ve reached the last issue in your library for this series.'
          : 'No clear next issue. Check the series and reading order under Edit in the library.')
        return
      }
      setNext(result)
      const blob = await result.cover(signal).catch(() => null)
      if (blob && !signal.aborted) {
        url = URL.createObjectURL(blob)
        setPreview(url)
      }
    }, () => { if (!signal.aborted) setMessage('Could not check the library for the next issue.') })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [bookId, nextChapter])

  async function proceed(chapter: Chapter) {
    setOpening(true)
    setFailure('')
    try {
      await advance(chapter.open)
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : 'Could not open the next comic. Try again from the library.')
      setOpening(false)
    }
  }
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
    {message && <p role="status">{message}</p>}
    {next && <button className={styles.nextChapter} disabled={saving || opening}
      onClick={() => void proceed(next)}>
      {preview && <img src={preview} alt="" />}
      <span>{next.title}<b>{opening ? 'Opening…' : 'Read Next Chapter →'}</b></span>
    </button>}
    {failure && <p role="alert">{failure}</p>}
    {error && <p role="alert">{error}</p>}
    <div>
      <button disabled={saving || opening} onClick={() => void readAgain()}>Read Again</button>
      <button onClick={back}>Back to Library</button>
    </div>
  </section>
}

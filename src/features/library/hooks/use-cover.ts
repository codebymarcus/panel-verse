import { useEffect, useRef, useState } from 'react'
import type { Book } from '@/lib/storage/catalog'
import { getCover } from '../api/covers'

const pending = new Set<() => Promise<void>>()
let active = 0

function pump() {
  for (const work of pending) {
    if (active >= 2) break
    pending.delete(work)
    active++
    void work().finally(() => {
      active--
      pump()
    })
  }
}

export function useCover(book: Book) {
  const ref = useRef<HTMLButtonElement>(null)
  const [url, setUrl] = useState<string | null>()
  useEffect(() => {
    let release: (() => void) | undefined
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        release?.()
        release = undefined
        setUrl(undefined)
        return
      }
      if (release) return
      const controller = new AbortController()
      let current: string | undefined
      const work = async () => {
        const blob = await getCover(book, controller.signal)
        if (controller.signal.aborted) return
        current = blob ? URL.createObjectURL(blob) : undefined
        setUrl(current ?? null)
      }
      release = () => {
        pending.delete(work)
        controller.abort()
        if (current) URL.revokeObjectURL(current)
      }
      pending.add(work)
      pump()
    }, { rootMargin: '200px' })
    observer.observe(ref.current!)
    return () => {
      observer.disconnect()
      release?.()
    }
  }, [book])
  return { ref, url }
}

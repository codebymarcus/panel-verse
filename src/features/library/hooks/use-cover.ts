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

export function useCover<T extends HTMLElement = HTMLButtonElement>(book: Book) {
  const ref = useRef<T>(null)
  const [preview, setPreview] = useState<{ book: Book; url: string | null }>()
  useEffect(() => {
    let release: (() => void) | undefined
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        release?.()
        release = undefined
        setPreview(undefined)
        return
      }
      if (release) return
      const controller = new AbortController()
      let current: string | undefined
      const work = async () => {
        const blob = await getCover(book, controller.signal)
        if (controller.signal.aborted) return
        current = blob ? URL.createObjectURL(blob) : undefined
        setPreview({ book, url: current ?? null })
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
  return { ref, url: preview?.book === book ? preview.url : undefined }
}

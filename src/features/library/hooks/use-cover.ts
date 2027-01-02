import { useEffect, useRef, useState } from 'react'
import type { Book } from '@/lib/storage/catalog'
import { getCover } from '../api/covers'

const pending = new Set<() => Promise<void>>()
const minimumVisibility = .001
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

export function useCover<T extends HTMLElement = HTMLButtonElement>(book: Book, load = getCover) {
  const ref = useRef<T>(null)
  const [preview, setPreview] = useState<{ book: Book; url: string | null }>()
  useEffect(() => {
    let release: (() => void) | undefined
    const observer = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1]
      if (!entry.isIntersecting || entry.intersectionRatio < minimumVisibility) {
        release?.()
        release = undefined
        setPreview(undefined)
        return
      }
      if (release) return
      const controller = new AbortController()
      let current: string | undefined
      const work = async () => {
        const blob = await load(book, controller.signal, undefined, () => {
          const rect = ref.current?.getBoundingClientRect()
          return !!rect && rect.bottom > 0 && rect.top < window.innerHeight
        })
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
    }, { threshold: minimumVisibility })
    observer.observe(ref.current!)
    return () => {
      observer.disconnect()
      release?.()
    }
  }, [book, load])
  return { ref, url: preview?.book === book ? preview.url : undefined }
}

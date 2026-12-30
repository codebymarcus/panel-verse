import { useEffect, useRef, useState } from 'react'
import { chooseFolder, scan } from '../api/scan'
import type { ImportSummary } from '../types'

export type ScanProgress = ImportSummary & {
  folder: string
  path: string
  failures: string[]
  running: boolean
}

export function useImport(onFinish: () => void) {
  const [progress, setProgress] = useState<ScanProgress>()
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])

  async function startFolder() {
    if (controller.current) return
    const current = new AbortController()
    controller.current = current
    const state: ScanProgress = {
      folder: '', path: '', failures: [], running: true, added: 0, existing: 0, failed: 0, cancelled: 0,
    }
    setProgress({ ...state })
    try {
      const root = await chooseFolder()
      state.folder = root.name
      setProgress({ ...state })
      for await (const event of scan(root, current.signal)) {
        state.path = event.path
        if (event.type === 'error') {
          state.failed++
          if (state.failures.length < 10) state.failures = [...state.failures, event.path + ' — ' + event.message]
        } else state[event.type]++
        setProgress({ ...state })
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') state.cancelled = 1
      else {
        state.failed++
        state.failures = [...state.failures, error instanceof Error ? error.message : 'Could not scan folder.']
      }
    } finally {
      if (current.signal.aborted) state.cancelled = 1
      controller.current = null
      setProgress({ ...state, running: false })
      if (state.added || state.existing) onFinish()
    }
  }

  return { progress, startFolder, cancel: () => controller.current?.abort(), clear: () => setProgress(undefined) }
}

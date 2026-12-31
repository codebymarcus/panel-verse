import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { emptySummary, listRoots, rescan, type SyncSummary } from '../api/rescan'
import type { Root } from '../api/scan'

export function useSync(revision: number, startup: boolean, disabled: boolean, refresh: () => void) {
  const [roots, setRoots] = useState<Root[]>([])
  const [automatic, setAutomatic] = useState(false)
  const [message, setMessage] = useState('')
  const [summary, setSummary] = useState<SyncSummary>()
  const [current, setCurrent] = useState('')
  const controller = useRef<AbortController | null>(null)
  const started = useRef(false)

  async function run(folders: Root[], background = false) {
    if (controller.current || disabled || !folders.length) return
    const job = new AbortController()
    controller.current = job
    setSummary(undefined)
    setMessage('')
    const total = emptySummary()
    try {
      for (const root of folders) {
        if (job.signal.aborted) break
        setCurrent(root.name)
        const result = await rescan(root.rootId, job.signal, {
          automatic: background,
          progress: path => setCurrent(root.name + '/' + path),
        })
        for (const key of ['added', 'updated', 'missing', 'unchanged', 'failed'] as const) total[key] += result[key]
        total.errors.push(...result.errors.slice(0, 10).map(error => root.name + ' / ' + error))
      }
      total.cancelled = job.signal.aborted
      setSummary(total)
    } finally {
      controller.current = null
      setCurrent('')
      refresh()
    }
  }

  const launch = useEffectEvent((folders: Root[], enabled: boolean) => {
    if (started.current) return
    started.current = true
    setAutomatic(enabled)
    if (startup && enabled) void run(folders, true)
  })

  useEffect(() => {
    let active = true
    async function load() {
      const folders = await listRoots()
      const prefs = await chrome.storage.local.get('syncOnStartup').catch(() => ({}))
      if (!active) return
      setRoots(folders)
      launch(folders, 'syncOnStartup' in prefs && prefs.syncOnStartup === true)
    }
    void load().catch(() => {
      if (active) setMessage('Could not load synced folders.')
    })
    return () => { active = false }
  }, [revision])
  useEffect(() => () => controller.current?.abort(), [])

  async function toggle(enabled: boolean) {
    setAutomatic(enabled)
    try {
      await chrome.storage.local.set({ syncOnStartup: enabled })
    } catch {
      setAutomatic(!enabled)
      setMessage('Could not save the startup setting.')
    }
  }

  return { roots, current, summary, automatic, message, toggle, run,
    cancel: () => controller.current?.abort(), clear: () => setSummary(undefined) }
}

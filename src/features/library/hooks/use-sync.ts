import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { emptySummary, listRoots, rescan, type SyncSummary } from '../api/rescan'
import type { Root } from '../api/scan'
import { reconnectFolder } from '../api/reconnect'

export type SyncActivity = { rootId: string; folder: string; read: () => { path: string; scanned: number } }

export function useSync(revision: number, startup: boolean, disabled: boolean, refresh: () => void) {
  const [roots, setRoots] = useState<Root[]>([])
  const [ready, setReady] = useState(false)
  const [automatic, setAutomatic] = useState(false)
  const [message, setMessage] = useState('')
  const [summary, setSummary] = useState<SyncSummary>()
  const [current, setCurrent] = useState<SyncActivity>()
  const controller = useRef<AbortController | null>(null)
  const started = useRef(false)

  async function run(folders: Root[], background = false, reconnecting = false) {
    if (controller.current || disabled || !folders.length) return
    const job = new AbortController()
    controller.current = job
    setSummary(undefined)
    setMessage('')
    const total = emptySummary()
    try {
      for (const root of folders) {
        if (job.signal.aborted) break
        // Keep high-frequency scan updates local to the status display.
        let latest = { path: '', scanned: 0 }
        setCurrent({ rootId: root.rootId, folder: root.name, read: () => latest })
        const progress = (path: string) => {
          latest = { path, scanned: latest.scanned + 1 }
        }
        const result = reconnecting
          ? await reconnectFolder(root, job.signal, progress)
          : await rescan(root.rootId, job.signal, { automatic: background, progress })
        if (result.cancelled) total.cancelled = true
        for (const key of ['added', 'updated', 'missing', 'unchanged', 'failed'] as const) total[key] += result[key]
        total.errors.push(...result.errors.slice(0, 10).map(error => root.name + ' / ' + error))
      }
      total.cancelled ||= job.signal.aborted
      setSummary(total)
    } finally {
      controller.current = null
      setCurrent(undefined)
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
    }).finally(() => { if (active) setReady(true) })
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

  return { roots, ready, current, summary, automatic, message, toggle, run,
    reconnect: (root: Root) => run([root], false, true),
    cancel: () => controller.current?.abort(), clear: () => setSummary(undefined) }
}

import { useEffect, useRef, useState } from 'react'
import { readSetting, writeSetting } from '@/lib/platform'
import { defaultPrefs, validateBindings, type Prefs } from '@/features/reader'

function adjustment(value: unknown): number {
  return typeof value === 'number' && value >= 50 && value <= 150 && value % 5 === 0 ? value : 100
}

export async function readPrefs(): Promise<Prefs> {
  const prefs = await readSetting('prefs')
  if (!prefs || typeof prefs !== 'object') return defaultPrefs
  const { bindings, mode, rtl, fit, autoAdvance, brightness, contrast } = prefs as Partial<Prefs>
  return {
    bindings: validateBindings(bindings) ?? defaultPrefs.bindings,
    brightness: adjustment(brightness),
    contrast: adjustment(contrast),
    autoAdvance: autoAdvance === true,
    mode: mode === 'spread' || mode === 'single' || mode === 'continuous' ? mode : defaultPrefs.mode,
    rtl: typeof rtl === 'boolean' ? rtl : defaultPrefs.rtl,
    fit: fit === 'width' || fit === 'height' || fit === 'screen' ? fit : defaultPrefs.fit,
  }
}

export async function savePrefs(prefs: Prefs): Promise<void> {
  await writeSetting('prefs', prefs)
}

export function usePreferences() {
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [error, setError] = useState('')
  const latest = useRef<Prefs | null>(null)
  const writes = useRef(Promise.resolve())

  useEffect(() => {
    let cancelled = false
    void readPrefs().then(value => {
      if (cancelled) return
      latest.current = value
      setPrefs(value)
    }, () => {
      if (cancelled) return
      latest.current = defaultPrefs
      setPrefs(defaultPrefs)
      setError('Could not load reader preferences.')
    })
    return () => { cancelled = true }
  }, [])

  function update(change: Partial<Prefs>) {
    if (!latest.current) return
    const next = { ...latest.current, ...change }
    latest.current = next
    setPrefs(next)
    writes.current = writes.current.then(() => savePrefs(next)).then(
      () => setError(''),
      () => setError('Could not save reader preferences. Changes apply to this tab.'),
    )
  }

  return { prefs, update, error }
}

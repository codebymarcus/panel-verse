import { useState } from 'react'
import { LibraryPage, selectImports } from '@/features/library'
import type { Source } from '@/lib/files/source'
import { ReaderPage } from '@/features/reader'
import { usePreferences } from './use-preferences'

export function App() {
  const { prefs, update, error } = usePreferences()
  const [source, setSource] = useState<Source | null>(null)
  if (!prefs) return null
  if (!source) return <LibraryPage onOpen={setSource} onImport={selectImports} />
  return <ReaderPage initialSource={source} onBack={() => setSource(null)}
    prefs={prefs} update={update} preferenceError={error} />
}

import { useState } from 'react'
import { LibraryPage, selectImports } from '@/features/library'
import type { Source } from '@/lib/files/source'
import { ReaderPage } from '@/features/reader'
import { usePreferences } from './use-preferences'
import { openBook } from './open-book'

export function App() {
  const { prefs, update, error } = usePreferences()
  const [source, setSource] = useState<Source | null>(null)
  const [startup, setStartup] = useState(true)
  const [folderId, setFolderId] = useState<string>()
  if (!prefs) return null
  if (!source) return <LibraryPage folderId={folderId} onFolder={setFolderId}
    startup={startup} onOpen={setSource} onImport={selectImports} openBook={openBook} />
  return <ReaderPage initialSource={source} onBack={() => { setStartup(false); setSource(null) }}
    prefs={prefs} update={update} preferenceError={error} />
}

import { ReaderPage } from '@/features/reader'
import { usePreferences } from './use-preferences'

export function App() {
  const { prefs, update, error } = usePreferences()
  if (!prefs) return null
  return <ReaderPage prefs={prefs} update={update} preferenceError={error} />
}

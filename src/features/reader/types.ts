import type { Fit } from './utils/fit'

export type Prefs = {
  mode: 'single' | 'spread' | 'continuous'
  rtl: boolean
  fit: Fit
}

export const defaultPrefs: Prefs = { mode: 'spread', rtl: false, fit: 'screen' }

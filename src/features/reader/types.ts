import type { Fit } from './utils/fit'

export type Prefs = {
  brightness: number
  contrast: number
  autoAdvance?: boolean
  mode: 'single' | 'spread' | 'continuous'
  rtl: boolean
  fit: Fit
}

export const defaultPrefs: Prefs = {
  mode: 'spread', rtl: false, fit: 'screen', autoAdvance: false,
  brightness: 100, contrast: 100,
}

import { defaults, type Bindings } from './utils/shortcuts'
import type { Fit } from './utils/fit'

export type Prefs = {
  bindings: Bindings
  brightness: number
  contrast: number
  autoAdvance?: boolean
  mode: 'single' | 'spread' | 'continuous'
  rtl: boolean
  fit: Fit
}

export const defaultPrefs: Prefs = {
  mode: 'spread', rtl: false, fit: 'screen', autoAdvance: false,
  bindings: defaults, brightness: 100, contrast: 100,
}

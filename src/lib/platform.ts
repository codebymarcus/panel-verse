export const desktop = import.meta.env.MODE === 'desktop'
type Setting = 'prefs' | 'syncOnStartup'

export async function readSetting(key: Setting): Promise<unknown> {
  if (!desktop) return (await chrome.storage.local.get(key))[key]
  const value = localStorage.getItem(key)
  return value === null ? undefined : JSON.parse(value)
}

export async function writeSetting(key: Setting, value: unknown) {
  if (!desktop) return chrome.storage.local.set({ [key]: value })
  localStorage.setItem(key, JSON.stringify(value))
}

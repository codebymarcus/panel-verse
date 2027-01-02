export type Bindings = { left: string; right: string }
export const defaults: Bindings = { left: 'ArrowLeft', right: 'ArrowRight' }

export function captureKey(event: KeyboardEvent): string | null {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey ||
    event.metaKey || event.shiftKey) return null
  return normalizeKey(event.key)
}

export function validateBindings(value: unknown): Bindings | null {
  if (!value || typeof value !== 'object' || !('left' in value) || !('right' in value)) return null
  const left = normalizeKey(value.left)
  const right = normalizeKey(value.right)
  return left && right && left !== right ? { left, right } : null
}

function normalizeKey(key: unknown): string | null {
  if (typeof key !== 'string') return null
  if (/^Arrow(Left|Right|Up|Down)$/.test(key)) return key
  return /^[^\s\p{C}]$/u.test(key) ? key.toLowerCase() : null
}

export function resolveTurn(event: KeyboardEvent, bindings: Bindings, rtl: boolean): -1 | 0 | 1 {
  const target = event.target
  if (target instanceof Element && (target.closest('dialog, input, textarea, select, [contenteditable]:not([contenteditable="false"])') ||
    (target instanceof HTMLElement && target.isContentEditable))) return 0
  const key = captureKey(event)
  if (key === bindings.left) return rtl ? 1 : -1
  if (key === bindings.right) return rtl ? -1 : 1
  return 0
}

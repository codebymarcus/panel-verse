// Restart pairing immediately after the cover or the most recent landscape page.
export function spread(index: number, count: number, rtl: boolean, wide?: ReadonlySet<number>): number[] {
  if (index === 0 || wide?.has(index)) return [index]
  let start = 1
  if (wide) {
    for (const page of wide) {
      if (page < index) start = Math.max(start, page + 1)
    }
  }
  const first = index - (index - start) % 2
  if (first + 1 >= count || wide?.has(first + 1)) return [first]
  return rtl ? [first + 1, first] : [first, first + 1]
}

export function turnTarget(index: number, count: number, paired: boolean, delta: number, wide?: ReadonlySet<number>) {
  if (!paired) return Math.max(0, Math.min(count - 1, index + delta))
  const current = spread(index, count, false, wide)
  const adjacent = current[0] + (delta < 0 ? -1 : current.length)
  if (adjacent < 0 || adjacent >= count) return index
  return spread(adjacent, count, false, wide)[0]
}

// The cover stands alone, then pairs begin at odd zero-based indices.
export function spread(index: number, count: number, rtl: boolean): number[] {
  if (index === 0) return [0]
  const first = index % 2 ? index : index - 1
  if (first + 1 >= count) return [first]
  return rtl ? [first + 1, first] : [first, first + 1]
}

export function turnTarget(index: number, count: number, paired: boolean, delta: number) {
  const start = paired ? spread(index, count, false)[0] : index
  const step = paired && start !== 0 ? 2 : 1
  const target = Math.max(0, start + delta * step)
  return target < count ? target : index
}

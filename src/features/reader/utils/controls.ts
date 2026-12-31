// Measure layout heights, which stay constant through the idle slide animation.
export function readerBars(viewport: HTMLElement) {
  const reader = viewport.closest('[data-idle]')
  const top = reader?.querySelector<HTMLElement>('[data-controls="top"]')
  const bottom = reader?.querySelector<HTMLElement>('[data-controls="bottom"]')
  return {
    get top() { return top?.offsetHeight ?? 0 },
    get bottom() { return bottom?.offsetHeight ?? 0 },
    observe(observer: ResizeObserver) {
      if (top) observer.observe(top)
      if (bottom) observer.observe(bottom)
    },
  }
}

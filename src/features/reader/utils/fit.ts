export type Fit = 'screen' | 'width' | 'height'
type Size = { width: number; height: number }
export type Point = { x: number; y: number }
export type Sizing = { fit: Fit; zoom: number; point?: Point; focus?: boolean; restore?: Point }

export function scaleFor(fit: Fit, w: number, h: number, vw: number, vh: number) {
  const width = vw / w
  const height = vh / h
  if (fit === 'width') return width
  if (fit === 'height') return height
  return Math.min(width, height)
}

export function boundsFor(pages: Size[]) {
  return {
    width: pages.reduce((sum, page) => sum + page.width, 0),
    height: Math.max(...pages.map(page => page.height)),
  }
}

// Position within the image, accounting for centering margins before overflow begins.
export function zoomOffset(scroll: number, pointer: number, viewport: number, before: number, after: number, destination = pointer) {
  const margin = Math.max(0, (viewport - before) / 2)
  const offset = (scroll + pointer - margin) * after / before - destination
  return Math.max(0, Math.min(after - viewport, offset))
}

export function brightnessFilter(percent: number): string {
  return percent === 100 ? 'none' : `brightness(${percent}%)`
}

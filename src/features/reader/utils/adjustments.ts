export function imageFilter(brightness: number, contrast: number): string {
  const filters = []
  if (brightness !== 100) filters.push(`brightness(${brightness}%)`)
  if (contrast !== 100) filters.push(`contrast(${contrast}%)`)
  return filters.join(' ') || 'none'
}

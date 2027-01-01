export type Format = 'cbz'

export function formatOf(name: string): Format | undefined {
  return /\.cbz$/i.test(name) ? 'cbz' : undefined
}

export function comicTitle(name: string): string {
  const format = formatOf(name)
  return format ? name.slice(0, -format.length - 1) : name
}

const formats = {
  cbz: 'application/zip',
  cbr: 'application/vnd.rar',
} as const

export type Format = keyof typeof formats
const supported = Object.keys(formats) as Format[]
export const comicExtensions = supported.map(format => '.' + format)
export const comicFormats = supported.map(format => format.toUpperCase()).join(' or ')
export const comicAccept = Object.fromEntries(supported.map(format => [formats[format], ['.' + format]]))

export function formatOf(name: string): Format | undefined {
  const lower = name.toLowerCase()
  return supported.find(format => lower.endsWith('.' + format))
}

export function comicTitle(name: string): string {
  const format = formatOf(name)
  return format ? name.slice(0, -format.length - 1) : name
}

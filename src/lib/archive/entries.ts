export function imageType(filename: string) {
  const extension = filename.split('.').pop()!.toLowerCase()
  return 'image/' + (extension === 'jpg' ? 'jpeg' : extension)
}

const naturalOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'accent' })
const imageSuffix = /\.(?:jpe?g|png|webp|gif|avif)$/i

// Keep the original entry index so reading a page never requires a filename lookup.
export function pageIndices(names: readonly string[]): number[] {
  const pages: { index: number; path: string }[] = []
  names.forEach((name, index) => {
    if (!imageSuffix.test(name)) return
    const path = name.replaceAll('\\', '/')
    if (path.split('/').some(part => part.startsWith('.') || part === '__MACOSX')) return
    pages.push({ index, path })
  })
  return pages
    .sort((a, b) => naturalOrder.compare(a.path, b.path) || a.index - b.index)
    .map(page => page.index)
}

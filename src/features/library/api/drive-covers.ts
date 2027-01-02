import { drive } from '@/app/drive-store'
import { reduceThumbnail } from '@/lib/images/thumbnail'
import { driveArt, type DriveEntry } from '@/lib/providers/google-drive'
import { editionId } from '@/lib/providers/drive-reader'
import type { Book } from '@/lib/storage/catalog'
import { getCover } from './covers'

export async function rememberArt(row: DriveEntry, image: Blob, signal = new AbortController().signal) {
  const info = drive.snapshot()
  if (!info?.account) return null
  const id = editionId(info.account, row)
  const blob = await reduceThumbnail(image, signal, 320, 512)
  if (!blob || signal.aborted || info.selection !== drive.snapshot()?.selection) return null
  if (drive.art.size >= 100) drive.art.delete(drive.art.keys().next().value!)
  drive.art.set(id, blob)
  void driveArt(info, row, blob).catch(() => {})
  return blob
}

export async function driveCover(book: Book, signal: AbortSignal) {
  if (book.offline) return getCover(book, signal)
  const info = drive.snapshot()
  if (!info?.account || !info.selection) return null
  const row = info.preview?.entries.find(item => editionId(info.account!, item) === book.bookId)
  if (!row) return null
  try {
    const cached = drive.art.get(book.bookId) ?? await driveArt(info, row)
    if (cached) return cached
    if (signal.aborted || info.cached) return null
    const image = await window.driveThumbnail({ account: info.account, selection: info.selection,
      item: row.item, revision: row.revision })
    if (!image || signal.aborted || drive.snapshot()?.selection !== info.selection) return null
    return await rememberArt(row, new Blob([image.bytes], { type: image.type }), signal)
  } catch { return null }
}

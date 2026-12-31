import type { Source } from '@/lib/files/source'

export type LibraryPageProps = {
  folderId?: string
  onFolder(id?: string): void
  openBook(bookId: string): Promise<Source>
  startup?: boolean
  onOpen(source: Source): void
  onImport: () => Promise<ImportSummary>
}

export type ImportSummary = { added: number; existing: number; failed: number; cancelled: number }

export type ImportEvent =
  | { type: 'added' | 'existing'; path: string; bookId: string }
  | { type: 'error'; path: string; message: string }

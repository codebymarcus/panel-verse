import type { Source } from '@/lib/files/source'

export type LibraryPageProps = {
  startup?: boolean
  onOpen(source: Source): void
  onImport: () => Promise<ImportSummary>
}

export type ImportSummary = { added: number; existing: number; failed: number; cancelled: number }

export type ImportEvent =
  | { type: 'added' | 'existing'; path: string; bookId: string }
  | { type: 'error'; path: string; message: string }

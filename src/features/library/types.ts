import type { Source } from '@/lib/files/source'
import type { LibraryQuery } from './utils/filter'

export type DriveBrowse = {
  selection: string
  query: LibraryQuery
  format: string
  sort: string
  view: 'grid' | 'list'
  limit: number
  scroll: number
  item?: string
}

export type LibraryContext = {
  drive?: DriveBrowse
  query: LibraryQuery
  view: 'grid' | 'list'
  limit: number
  bookId?: string
  shelf?: 'recent' | 'continuing'
  top: number
}

export type LibraryPageProps = {
  settings?: React.ReactNode
  recoveryId?: string
  folderId?: string
  onFolder(id?: string): void
  openBook(bookId: string): Promise<Source>
  startup?: boolean
  context?: LibraryContext
  onOpen(source: Source, context: LibraryContext): void
  onImport: () => Promise<ImportSummary>
}

export type ImportSummary = { added: number; existing: number; failed: number; cancelled: number }

export type ImportEvent =
  | { type: 'added' | 'existing'; path: string; bookId: string }
  | { type: 'error'; path: string; message: string }

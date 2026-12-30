import type { Source } from '@/lib/files/source'

export type LibraryPageProps = {
  onOpen(source: Source): void
  onImport: () => Promise<ImportSummary>
}

export type ImportSummary = { added: number; existing: number; failed: number; cancelled: number }

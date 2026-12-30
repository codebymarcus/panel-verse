import type { Source } from '@/lib/files/source'

export type LibraryPageProps = {
  onOpen(source: Source): void
  onImport?: () => void
}

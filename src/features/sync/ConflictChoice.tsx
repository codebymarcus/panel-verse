import type { Conflict } from '@/lib/sync/reconcile'
import type { SyncRecord } from '@/lib/sync/record'

function describe(edit: SyncRecord) {
  if (edit.kind === 'bookmark') {
    return edit.action === 'delete' ? 'Remove bookmark' : `Bookmark page ${edit.index + 1}`
  }
  const offset = Number((edit.offset * 100).toFixed(3))
  return `Page ${edit.index + 1}, ${offset}% down · ${edit.completed ? 'Completed' : 'In progress'}`
}

type Props = {
  conflict: Conflict
  onChoose: (choice: Conflict, side: 'local' | 'remote') => void
  saving?: boolean
}

export function ConflictChoice({ conflict, onChoose, saving }: Props) {
  return (
    <fieldset disabled={saving}>
      <legend>{conflict.local.kind === 'position' ? 'Reading position' : 'Bookmark'} changed on two devices</legend>
      <p>Choose which version to keep. Both remain available until you choose.</p>
      <button type="button" onClick={() => onChoose(conflict, 'local')}>
        This device · {describe(conflict.local)}
      </button>
      <button type="button" onClick={() => onChoose(conflict, 'remote')}>
        Other device · {describe(conflict.remote)}
      </button>
    </fieldset>
  )
}

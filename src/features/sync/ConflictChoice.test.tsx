import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { createRecord, newIdentity } from '@/lib/sync/record'
import { ConflictChoice } from './ConflictChoice'

test('shows progress and completion separately and waits for a choice', async () => {
  const id = newIdentity()
  const conflict = {
    local: createRecord(id, 0, { kind: 'position', index: 1, offset: .25, completed: false }),
    remote: createRecord(id, 0, { kind: 'position', index: 9, offset: 1, completed: true }),
  }
  const onChoose = vi.fn()
  render(<ConflictChoice conflict={conflict} onChoose={onChoose} />)
  expect(screen.getByRole('button', { name: /Other device · Page 10, 100% down · Completed/ })).toBeEnabled()
  expect(onChoose).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: /This device · Page 2, 25% down · In progress/ }))
  expect(onChoose).toHaveBeenCalledWith(conflict, 'local')
})

test('distinguishes deletion from moving a bookmark', async () => {
  const id = newIdentity()
  const bookmarkId = crypto.randomUUID()
  const conflict = {
    local: createRecord(id, 1, { kind: 'bookmark', bookmarkId, action: 'put', index: 6 }),
    remote: createRecord(id, 1, { kind: 'bookmark', bookmarkId, action: 'delete' }),
  }
  const onChoose = vi.fn()
  render(<ConflictChoice conflict={conflict} onChoose={onChoose} />)
  expect(screen.getByRole('button', { name: /Bookmark page 7/ })).toBeEnabled()
  await userEvent.click(screen.getByRole('button', { name: /Remove bookmark/ }))
  expect(onChoose).toHaveBeenCalledWith(conflict, 'remote')
})

import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { defaultPrefs } from '@/features/reader'
import { Settings } from './Settings'

HTMLDialogElement.prototype.showModal = function () { this.open = true }
HTMLDialogElement.prototype.close = function () {
  this.open = false
  this.dispatchEvent(new Event('close'))
}

test('edits preferences in one dialog and returns focus to the opener', async () => {
  const update = vi.fn()
  const user = userEvent.setup()
  render(<Settings prefs={defaultPrefs} update={update} />)
  const opener = screen.getByRole('button', { name: 'Settings' })
  await user.click(opener)
  await user.selectOptions(screen.getByLabelText('Reading mode'), 'single')
  await user.selectOptions(screen.getByLabelText('Page fit'), 'width')
  await user.click(screen.getByLabelText('Right to left'))
  await user.click(screen.getByLabelText('Auto-advance'))
  fireEvent.change(screen.getByRole('slider', { name: 'Brightness' }), { target: { value: 75 } })
  await user.click(screen.getByRole('button', { name: /Turn left/ }))
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  await user.keyboard('a')
  expect(update.mock.calls).toEqual([[{ mode: 'single' }], [{ fit: 'width' }], [{ rtl: true }],
    [{ autoAdvance: true }], [{ brightness: 75 }], [{ bindings: { left: 'a', right: 'ArrowRight' } }]])
  await user.click(screen.getByRole('button', { name: 'Done' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(opener).toHaveFocus()
})

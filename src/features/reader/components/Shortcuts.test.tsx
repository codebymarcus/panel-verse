import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { defaults, validateBindings } from '../utils/shortcuts'
import { Shortcuts } from './Shortcuts'

HTMLDialogElement.prototype.showModal = function () { this.open = true }

test('normalizes stored keys and rejects reserved, incomplete or conflicting mappings', () => {
  expect(validateBindings(defaults)).toEqual(defaults)
  expect(validateBindings({ left: 'A', right: 'd' })).toEqual({ left: 'a', right: 'd' })
  expect(validateBindings({ left: 'a', right: 'A' })).toBeNull()
  expect(validateBindings(null)).toBeNull()
  for (const left of ['Escape', 'Tab', 'Enter', 'Space', ' ', 'F2', '', undefined, 3]) {
    expect(validateBindings({ left, right: 'd' })).toBeNull()
  }
})

test('keeps previous keys on conflict or cancellation and resets only shortcuts', async () => {
  const change = vi.fn()
  const user = userEvent.setup()
  render(<Shortcuts bindings={{ left: 'a', right: 'd' }} change={change} />)
  await user.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }))
  const left = screen.getByRole('button', { name: /Turn left/ })
  await user.click(left)
  fireEvent.keyDown(left, { key: 'D' })
  expect(screen.getByRole('alert')).toHaveTextContent('already turns right')
  await user.keyboard('{Escape}')
  expect(left).toHaveTextContent('a')
  expect(change).not.toHaveBeenCalled()
  await user.click(left)
  await user.keyboard('s')
  expect(change).toHaveBeenCalledWith({ left: 's', right: 'd' })
  await user.click(screen.getByRole('button', { name: 'Reset shortcuts' }))
  expect(change).toHaveBeenLastCalledWith(defaults)
})

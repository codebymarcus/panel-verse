import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ReaderPage } from './ReaderPage'

test('keeps the opening action inside the main reading area', () => {
  render(<ReaderPage />)
  expect(screen.getByRole('main')).toContainElement(screen.getByRole('button', { name: 'Open CBZ' }))
})

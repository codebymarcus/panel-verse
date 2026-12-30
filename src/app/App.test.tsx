import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { App } from './App'

test('offers a local comic on launch', () => {
  render(<App />)
  expect(screen.getByRole('button', { name: 'Open CBZ' })).toBeVisible()
})

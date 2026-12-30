import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { App } from './App'

test('offers a local comic even when storage is unavailable', async () => {
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Open CBZ' })).toBeVisible()
})

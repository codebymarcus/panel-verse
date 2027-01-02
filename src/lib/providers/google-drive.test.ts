import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { driveArt, updateIndex, type DriveStatus } from './google-drive'

const status: DriveStatus = {
  configured: true, canRemember: true, remembered: true, expired: false, name: 'Reader',
  account: 'one', selection: 'first', count: 1, message: '',
}
const row = { item: 'a', revision: '1', name: 'Issue.cbz', size: 100, path: 'A/Issue.cbz' }
const preview = { entries: [row], folders: ['A'], incomplete: false }
beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))
afterEach(() => vi.unstubAllGlobals())

test('restores same-name items by ID and handles rename, replacement and removal', async () => {
  const other = { ...row, item: 'b', path: 'B/Issue.cbz' }
  await updateIndex({ ...status, preview: { ...preview, entries: [row, other] } })
  expect((await updateIndex(status)).preview?.entries).toEqual([row, other])
  const renamed = { ...row, name: 'New.cbz', path: 'A/New.cbz', revision: '2' }
  await updateIndex({ ...status, preview: { ...preview, entries: [renamed] } })
  expect((await updateIndex(status)).preview?.entries).toEqual([renamed])
})

test.each([{ account: 'two' }, { selection: 'second' }, { remembered: false }, { account: undefined }])(
  'a different scope cannot read or leave behind previous records %j', async change => {
    await updateIndex({ ...status, preview })
    expect((await updateIndex({ ...status, ...change })).preview).toBeUndefined()
    expect((await updateIndex(status)).preview).toBeUndefined()
  })

test('a partial rescan does not erase the last complete index', async () => {
  await updateIndex({ ...status, preview })
  await updateIndex({ ...status, preview: { ...preview, entries: [], incomplete: true } })
  expect(await updateIndex(status)).toMatchObject({ cached: true, preview })
})

test('Drive art survives restart but is pruned on revision change and disconnect, even for late writes', async () => {
  const image = new Blob(['test'])
  await updateIndex({ ...status, preview })
  await driveArt(status, row, image)
  await updateIndex(status)
  expect(await driveArt(status, row)).toBeDefined()
  await updateIndex({ ...status, preview: { ...preview, entries: [{ ...row, revision: '2' }] } })
  await updateIndex({ ...status, preview })
  expect(await driveArt(status, row)).toBeUndefined()
  await driveArt(status, row, image)
  await updateIndex({ ...status, account: undefined })
  await driveArt(status, row, image)
  await updateIndex({ ...status, preview })
  expect(await driveArt(status, row)).toBeUndefined()
})

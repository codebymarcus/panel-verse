// @vitest-environment node
import { createHash } from 'node:crypto'
import { URL } from 'node:url'
import { expect, test, vi } from 'vitest'
import { driveAccount } from './drive.mjs'
import { readScope, scope } from './oauth.mjs'

function fixture() {
  const state = { name: 'Alice', ids: 'a,b,a', grant: scope, remember: true, allow: true, saved: undefined }
  const vault = {
    available: () => state.remember, load: () => state.saved,
    save: vi.fn(({ key, name, refresh, ids, fullScan, selection }) => { state.saved = refresh ? { key, name, refresh, ids, fullScan, selection } : undefined }),
    clear: vi.fn(() => { state.saved = undefined }),
  }
  const launch = vi.fn(async href => {
    const url = new URL(href)
    const params = url.searchParams
    state.auth = params
    const callback = new URL(params.get('redirect_uri'))
    callback.searchParams.set('code', 'sensitive-code')
    callback.searchParams.set('scope', state.grant)
    if (params.has('trigger_onepick') || state.inject) callback.searchParams.set('picked_file_ids', state.ids)
    callback.searchParams.set('state', 'wrong')
    state.bad = (await globalThis.fetch(callback)).status
    callback.searchParams.set('state', params.get('state'))
    state.good = (await globalThis.fetch(callback)).status
  })
  const request = vi.fn(async (url, options) => {
    if (url.endsWith('/token')) {
      if (options.body.get('grant_type') === 'refresh_token' && state.revoked) {
        return globalThis.Response.json({ error: 'invalid_grant' }, { status: 400 })
      }
      return globalThis.Response.json({ scope: state.scope ?? scope, access_token: 'sensitive-token', refresh_token: 'sensitive-refresh' })
    }
    if (url.endsWith('/revoke')) return new globalThis.Response(null, { status: 503 })
    if (url.includes('/about?')) {
      if (state.expire) {
        state.expire = false
        return new globalThis.Response(null, { status: 401 })
      }
      return globalThis.Response.json({ user: { permissionId: 'key-' + state.name, displayName: state.name } })
    }
    if (url.includes('/files?')) return state.list(new URL(url).searchParams)
    if (url.startsWith('https://lh3.googleusercontent.com/')) {
      return new globalThis.Response(new Uint8Array(state.artSize ?? 12), { headers: { 'content-type': 'image/jpeg' } })
    }
    const id = new URL(url).pathname.split('/').pop()
    if (url.includes('alt=media')) return new globalThis.Response(new Uint8Array(state.bytes ?? 43), { status: state.status ?? 200 })
    return globalThis.Response.json({ id, thumbnailLink: state.link, name: 'Issue.cbz', size: '43', version: state.version ?? '1',
      mimeType: state.mime ?? 'application/zip', capabilities: { canDownload: true } })
  })
  const make = () => driveAccount({
    client: { client_id: 'desktop' }, launch, vault, request, confirmSwitch: async () => state.allow,
  })
  return { state, vault, launch, request, make, ...make() }
}

test('loopback rejects bad state and uses PKCE with only explicitly selected IDs', async () => {
  const { run, state, launch, request } = fixture()
  await run('status')
  expect(launch).not.toHaveBeenCalled()
  expect(request).not.toHaveBeenCalled()
  const status = await run('connect', true)
  expect(status).toMatchObject({ name: 'Alice', count: 2, remembered: true })
  await vi.waitFor(() => expect(state.good).toBe(200))
  expect(state.bad).toBe(400)
  expect(JSON.stringify(status)).not.toMatch(/sensitive|key-Alice/)
  expect(state.auth.get('scope')).toBe(scope)
  expect(state.auth.get('trigger_onepick')).toBe('true')
  expect(state.auth.get('allow_folder_selection')).toBe('true')
  expect(state.auth.get('access_type')).toBe('offline')
  const verifier = request.mock.calls[0][1].body.get('code_verifier')
  expect(state.auth.get('code_challenge')).toBe(createHash('sha256').update(verifier).digest('base64url'))
  expect(request.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
    '/token', '/drive/v3/about', '/drive/v3/files/a', '/drive/v3/files/b',
  ])
  expect(request.mock.calls.every(([, options]) => options.redirect === 'error')).toBe(true)
})

test('empty selection, invalid grants, shortcuts and declined account changes preserve prior selection', async () => {
  const { run, state, vault } = fixture()
  await run('connect', true)
  state.ids = ''
  expect((await run('connect')).name).toBe('Alice')
  state.ids = 'c'
  state.grant = scope + ' extra'
  await run('connect')
  state.grant = scope
  state.scope = 'broad'
  await run('connect')
  state.scope = scope
  state.mime = 'application/vnd.google-apps.shortcut'
  await run('connect')
  state.mime = undefined
  state.name = 'Bob'
  state.allow = false
  expect(await run('connect')).toMatchObject({ name: 'Alice', count: 2 })
  expect(vault.save).toHaveBeenCalledOnce()
  state.allow = true
  expect(await run('connect')).toMatchObject({ name: 'Bob', count: 1 })
})

test('silent renewal after restart and 401 is bounded and revoked grants require a user action', async () => {
  const { run, make, state, launch, request } = fixture()
  await run('connect', true)
  const restored = make()
  expect((await restored.run('check')).message).toBe('Account verified.')
  state.expire = true
  expect((await restored.run('check')).message).toBe('Account verified.')
  state.expire = state.revoked = true
  expect((await restored.run('check')).expired).toBe(true)
  request.mockClear()
  await restored.run('check')
  expect(request).not.toHaveBeenCalled()
  expect(launch).toHaveBeenCalledOnce()
  expect(state.saved).toBeUndefined()
})

test('cancel closes a pending browser flow without sending credentials', async () => {
  const { run, launch, request } = fixture()
  launch.mockResolvedValueOnce(undefined)
  const waiting = run('connect')
  await vi.waitFor(() => expect(launch).toHaveBeenCalledOnce())
  await run('cancel')
  expect((await waiting).name).toBe('')
  expect(request).not.toHaveBeenCalled()
})

test('session-only fallback and failed revocation still disconnect locally', async () => {
  const { run, state, vault } = fixture()
  state.remember = false
  expect((await run('connect', true)).remembered).toBe(false)
  expect(state.auth.get('access_type')).toBe('online')
  const disconnected = await run('disconnect', true)
  expect(disconnected.name).toBe('')
  expect(disconnected.message).toMatch(/unconfirmed/)
  expect(vault.clear).toHaveBeenCalledOnce()
})

const folder = 'application/vnd.google-apps.folder'
const child = (id, parent) => ({ id, parents: [parent], name: id + '.cbz', size: '32', capabilities: { canDownload: true } })

test('a rejected page cursor restarts the scoped scan once and large lists never request bytes', async () => {
  const { state, run, request } = fixture()
  state.ids = 'a'
  state.mime = folder
  let first = true
  state.list = params => {
    if (params.get('pageToken') === 'expired') return new globalThis.Response(null, { status: 400 })
    if (first) {
      first = false
      return globalThis.Response.json({ files: [child('stale', 'a')], nextPageToken: 'expired' })
    }
    const next = params.has('pageToken')
    return globalThis.Response.json({
      files: Array.from({ length: 1000 }, (_, i) => child(String(i + (next ? 1000 : 0)), 'a')),
      nextPageToken: next ? undefined : 'page2',
    })
  }
  const { preview } = await run('connect')
  expect(preview.entries).toHaveLength(2000)
  expect(preview.entries.some(row => row.item === 'stale')).toBe(false)
  expect(request.mock.calls.every(([url]) => !url.includes('alt=media'))).toBe(true)
})

test('folder scan paginates, follows only visible descendants and detects newly visible files on refresh', async () => {
  const { state, run, make, request } = fixture()
  state.ids = 'a'
  state.mime = folder
  let added = false
  const queries = []
  state.list = params => {
    const query = params.get('q')
    queries.push(query)
    if (query.startsWith("'sub'")) return globalThis.Response.json({ files: [child('nested', 'sub')] })
    if (params.get('pageToken')) return globalThis.Response.json({ files: [
      child('existing', 'a'), child('outside', 'other'), { ...child('shortcut', 'a'), mimeType: 'application/vnd.google-apps.shortcut' },
      { id: 'sub', name: 'Volume', mimeType: folder, parents: ['a'] }, ...(added ? [child('new', 'a')] : []),
    ] })
    return globalThis.Response.json({ files: [], nextPageToken: 'more' })
  }
  const initial = await run('connect', true)
  expect(initial.preview.entries.map(row => row.path).sort()).toEqual(['Issue.cbz/Volume/nested.cbz', 'Issue.cbz/existing.cbz'])
  expect(queries).toEqual(["'a' in parents and trashed = false", "'a' in parents and trashed = false", "'sub' in parents and trashed = false"])
  expect(state.saved.ids).toEqual(['a'])
  added = true
  const restored = make()
  expect((await restored.run('refresh')).preview.entries.map(row => row.path)).toContain('Issue.cbz/new.cbz')
  expect(request.mock.calls.every(([url]) => !url.includes('alt=media'))).toBe(true)
  expect((await restored.run('disconnect')).preview).toBeUndefined()
})

test('limited visibility, failed refresh and denied folders do not trigger broader access', async () => {
  const { state, run, launch } = fixture()
  state.ids = 'a'
  state.mime = folder
  state.list = () => globalThis.Response.json({ files: [] })
  const initial = await run('connect')
  expect(initial.preview).toMatchObject({ entries: [], folders: ['Issue.cbz'] })
  state.list = () => globalThis.Response.json({ files: [child('one', 'a')], incompleteSearch: true })
  const partial = await run('refresh')
  expect(partial.preview.incomplete).toBe(true)
  state.list = () => { throw Error('offline') }
  expect((await run('refresh')).preview).toEqual(partial.preview)
  state.list = () => new globalThis.Response(null, { status: 403 })
  expect((await run('refresh')).preview).toMatchObject({ incomplete: true, entries: [] })
  expect(launch).toHaveBeenCalledOnce()
  expect(state.auth.get('scope')).toBe(scope)
})

test('only current selections can stream, with exact length and a stable edition', async () => {
  const { run, pull, request, state } = fixture()
  const { account, selection, preview } = await run('connect')
  const target = { account, selection, ...preview.entries[0] }
  for (const override of [{ account: 'other' }, { selection: 'other' }, { item: 'unknown' }, { revision: '2' }]) {
    expect((await pull({ ...target, ...override })).error).toBeTruthy()
  }
  expect(request.mock.calls.some(([url]) => url.includes('alt=media'))).toBe(false)
  const first = await pull(target)
  expect(first.bytes).toHaveLength(43)
  expect((await pull(target)).error).toBeTruthy()
  state.version = '2'
  expect((await pull(first.token)).error).toMatch(/changed/)
  expect((await pull(target)).error).toMatch(/changed/)
  state.version = '1'
  state.bytes = 44
  expect((await pull(target)).error).toBeTruthy()
  state.bytes = 42
  expect((await pull((await pull(target)).token)).error).toBeTruthy()
  state.bytes = 43
  expect((await pull((await pull(target)).token)).done).toBe(true)
  state.status = 403
  expect((await pull(target)).error).toMatch(/unavailable/)
  state.status = 401
  expect((await pull(target)).expired).toBe(true)
  expect((await run('status')).account).toBeUndefined()
})

test('cancel, account switch and disconnect invalidate unfinished streams', async () => {
  const { run, pull, state } = fixture()
  const { account, selection, preview } = await run('connect')
  const target = { account, selection, ...preview.entries[0] }
  const first = await pull(target)
  await run('cancel')
  expect((await pull(first.token)).error).toBeTruthy()
  const second = await pull(target)
  state.name = 'Bob'
  const bob = await run('connect')
  expect((await pull(second.token)).error).toBeTruthy()
  expect((await pull(target)).error).toBeTruthy()
  const third = await pull({ ...target, account: bob.account, selection: bob.selection })
  expect(third.bytes).toHaveLength(43)
  await run('disconnect')
  expect((await pull(third.token)).error).toBeTruthy()
})

test('separate read-only grant rescans only existing roots and persists across renewal', async () => {
  const { state, run, make, request } = fixture()
  state.ids = 'root'
  state.mime = folder
  state.list = params => {
    expect(params.get('q')).toBe("'root' in parents and trashed = false")
    return globalThis.Response.json({ files: state.scope === readScope
      ? [child('first', 'root'), child('second', 'root'), child('outside', 'other')] : [child('first', 'root')] })
  }
  const prior = await run('connect', true)
  state.ids = 'other'
  state.grant = readScope
  expect((await run('scan', true)).selection).toBe(prior.selection)
  state.scope = readScope
  state.inject = true
  expect((await run('scan', true)).selection).toBe(prior.selection)
  state.inject = false
  state.name = 'Bob'
  expect((await run('scan', true)).selection).toBe(prior.selection)
  state.name = 'Alice'
  const result = await run('scan', true)
  expect(state.auth.has('trigger_onepick')).toBe(false)
  expect(state.auth.get('scope')).toBe('https://www.googleapis.com/auth/drive.readonly')
  expect(result.fullScan).toBe(true)
  expect(result.selection).not.toBe(prior.selection)
  expect(result.preview.entries.map(row => row.item)).toEqual(['first', 'second'])
  expect(state.saved.ids).toEqual(['root'])
  expect((await make().run('refresh')).preview).toEqual(result.preview)
  expect(request.mock.calls.every(([url]) => !url.includes('alt=media'))).toBe(true)
})

test('thumbnail links stay private and only selected revisions can load bounded Google images', async () => {
  const { run, thumbnail, state, request } = fixture()
  state.link = 'https://lh3.googleusercontent.com/private'
  const status = await run('connect')
  const target = { account: status.account, selection: status.selection, item: 'a', revision: '1' }
  expect(JSON.stringify(status)).not.toContain(state.link)
  request.mockClear()
  for (const bad of [{ item: 'outside' }, { account: 'other' }, { revision: '2' }, { selection: 'other' }]) {
    expect(await thumbnail({ ...target, ...bad })).toBeNull()
  }
  expect(request).not.toHaveBeenCalled()
  expect((await thumbnail(target)).bytes).toHaveLength(12)
  expect(request.mock.calls[0][1]).toMatchObject({ redirect: 'error', credentials: 'omit' })
  expect(request.mock.calls[0][1].headers).toBeUndefined()
  state.artSize = 2097153
  expect(await thumbnail(target)).toBeNull()
  state.link = 'https://lh3.googleusercontent.com.example.org/private'
  await run('refresh')
  request.mockClear()
  expect(await thumbnail(target)).toBeNull()
  expect(request).not.toHaveBeenCalled()
  await run('disconnect')
  expect(await thumbnail(target)).toBeNull()
})

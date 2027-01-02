import { clearTimeout, setTimeout } from 'node:timers'
import { URL, URLSearchParams } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import { Cancelled, readScope, scope, selectFiles } from './oauth.mjs'

const { AbortController, AbortSignal } = globalThis
class Expired extends Error {}
class InvalidSelection extends Error {}
class Unavailable extends Error {}
const folderType = 'application/vnd.google-apps.folder'
// Short-lived links stay in the main process and out of the saved index.
const thumbnails = new WeakMap()
const fields = 'id,name,thumbnailLink,mimeType,trashed,size,version,modifiedTime,capabilities(canDownload,canListChildren)'

function comic(file) {
  return file.capabilities?.canDownload && Number.isSafeInteger(Number(file.size)) && Number(file.size) > 0 &&
    !file.mimeType?.startsWith('application/vnd.google-apps.') && /\.(cbz|cbr|pdf)$/i.test(file.name)
}

// Only follow parent edges returned by Drive. No renderer-supplied queries, shortcuts or media.
async function inspect(ids, get, initial, retry = true) {
  const folders = new Map()
  const comics = new Map()
  let incomplete = false
  function add(file, prefix) {
    if (typeof file.id !== 'string' || !/^[\w-]+$/.test(file.id) || !file.name || file.trashed) return false
    const path = prefix + file.name
    if (file.mimeType === folderType) {
      if (!folders.has(file.id)) folders.set(file.id, { path, allowed: file.capabilities?.canListChildren !== false })
    } else if (comic(file)) {
      if (!comics.has(file.id)) comics.set(file.id, {
        item: file.id, path, name: file.name, size: Number(file.size),
        revision: file.version ?? file.modifiedTime ?? null,
      })
      if (file.thumbnailLink) thumbnails.set(comics.get(file.id), file.thumbnailLink)
    } else return false
    return true
  }
  for (const id of ids) {
    if (!/^[\w-]+$/.test(id)) throw new InvalidSelection()
    try {
      const file = await get('files/' + id + '?supportsAllDrives=true&fields=' + fields)
      if (file.id !== id || !add(file, '')) {
        if (initial) throw new InvalidSelection()
        incomplete = true
      }
    } catch (error) {
      if (!(error instanceof Unavailable) || initial) throw error
      incomplete = true
    }
  }
  // Map iteration includes newly discovered subfolders, once per ID.
  for (const [id, folder] of folders) {
    if (!folder.allowed) { incomplete = true; continue }
    const query = new URLSearchParams({
      q: `'${id}' in parents and trashed = false`, spaces: 'drive', pageSize: '1000',
      fields: 'nextPageToken,incompleteSearch,files(parents,' + fields + ')',
      supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
    })
    const tokens = new Set()
    try {
      while (true) {
        let page
        try { page = await get('files?' + query) }
        catch (error) {
          if (retry && query.has('pageToken') && error.status === 400) return inspect(ids, get, initial, false)
          throw error
        }
        if (!Array.isArray(page.files)) throw new Error('Invalid listing')
        if (page.incompleteSearch) incomplete = true
        for (const file of page.files) {
          if (file.parents?.includes(id)) add(file, folder.path + '/')
        }
        if (!page.nextPageToken) break
        if (tokens.has(page.nextPageToken)) throw new Error('Repeated page')
        tokens.add(page.nextPageToken)
        query.set('pageToken', page.nextPageToken)
      }
    } catch (error) {
      if (!(error instanceof Unavailable)) throw error
      incomplete = true
    }
  }
  const entries = [...comics.values()]
  return { folders: [...folders.values()].map(folder => folder.path), entries, incomplete }
}

export function driveAccount({ client, vault, launch, confirmSwitch, request = (...args) => globalThis.fetch(...args) }) {
  let session = vault.load()
  let pending
  function status(message = '') {
    return {
      fullScan: !!session?.fullScan, configured: !!client, canRemember: vault.available(), name: session?.name ?? '',
      count: session?.ids.length ?? 0, remembered: !!session?.refresh,
      account: session?.key && !session.expired ? createHash('sha256').update(session.key).digest('hex') : undefined,
      selection: session?.selection,
      preview: session?.preview,
      expired: !!session?.expired, message,
    }
  }

  async function send(url, options, signal, media = false) {
    signal.throwIfAborted()
    return request(url, { ...options, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(media ? 600000 : 20000)]) })
  }

  async function exchange(fields, signal, fullScan = false) {
    const response = await send('https://oauth2.googleapis.com/token', {
      method: 'POST', body: new URLSearchParams({ ...client, ...fields }),
    }, signal)
    const token = await response.json()
    if (token.error === 'invalid_grant') throw new Expired()
    if (!response.ok || !token.access_token || token.scope !== (fullScan ? readScope : scope)) throw new Error('Invalid grant')
    return token
  }

  async function get(path, account, signal, media = false) {
    const read = () => send('https://www.googleapis.com/drive/v3/' + path,
      { headers: { Authorization: 'Bearer ' + account.access } }, signal, media)
    let response = account.access ? await read() : null
    if (!response || response.status === 401) {
      if (!account.refresh) throw new Expired()
      const token = await exchange({ grant_type: 'refresh_token', refresh_token: account.refresh }, signal, account.fullScan)
      account.access = token.access_token
      response = await read()
      if (response.status === 401) throw new Expired()
    }
    if (response.status === 403 || response.status === 404) throw new Unavailable()
    if (!response.ok) throw Object.assign(new Error('Drive unavailable'), { status: response.status })
    return media ? response : response.json()
  }

  async function identify(account, signal) {
    const { user } = await get('about?fields=user(permissionId,displayName)', account, signal)
    if (!user?.permissionId || !user.displayName || (account.key && account.key !== user.permissionId)) throw new Expired()
    account.key = user.permissionId
    account.name = user.displayName
  }

  async function connect(remember, signal, fullScan = false) {
    const selection = await selectFiles(client.client_id, remember, launch, signal, fullScan)
    const token = await exchange({
      grant_type: 'authorization_code', code: selection.code,
      code_verifier: selection.verifier, redirect_uri: selection.redirect,
    }, signal, fullScan)
    const candidate = {
      fullScan, access: token.access_token, refresh: remember ? token.refresh_token : undefined,
      ids: fullScan ? session.ids : selection.ids, selection: randomUUID(),
    }
    await identify(candidate, signal)
    if (fullScan && session.key !== candidate.key) return status('Choose the same Google account to scan these folders.')
    if (session && session.key !== candidate.key && !await confirmSwitch(session.name, candidate.name)) throw new Cancelled()
    candidate.preview = await inspect(candidate.ids, path => get(path, candidate, signal), true)
    signal.throwIfAborted()
    vault.save(candidate)
    session = candidate
    return status(remember && !candidate.refresh ? 'Google did not issue a refresh token. Connected for this session only.' : 'Selection verified.')
  }

  // Pull one chunk per IPC call so a slow consumer cannot queue the entire archive.
  let transfer
  function stop() {
    clearTimeout(transfer?.timer)
    transfer?.controller.abort()
    transfer = undefined
  }

  async function* download(target, account, signal) {
    if (!account.preview) {
      await identify(account, signal)
      account.preview = await inspect(account.ids, path => get(path, account, signal), false)
    }
    const row = account.preview.entries.find(entry => entry.item === target.item)
    if (!row?.revision || row.revision !== target.revision || row.size !== target.size ||
        row.name !== target.name || row.size > 256 * 1024 ** 2) throw new InvalidSelection()
    const path = 'files/' + row.item + '?supportsAllDrives=true'
    async function verify() {
      const file = await get(path + '&fields=' + fields, account, signal)
      if (file.id !== row.item || file.trashed || !comic(file) || file.name !== row.name ||
          Number(file.size) !== row.size || (file.version ?? file.modifiedTime) !== row.revision) throw new InvalidSelection()
    }
    await verify()
    const response = await get(path + '&alt=media', account, signal, true)
    let size = 0
    for await (const bytes of response.body) {
      signal.throwIfAborted()
      size += bytes.length
      if (size > row.size) throw new InvalidSelection()
      for (let i = 0; i < bytes.length; i += 1048576) yield bytes.slice(i, i + 1048576)
    }
    if (size !== row.size) throw new InvalidSelection()
    await verify()
  }

  async function pull(target) {
    if (target && typeof target === 'object') {
      if (pending || transfer || !session?.selection || !target.account ||
          status().account !== target.account || session.selection !== target.selection) return { error: 'Refresh Drive and retry.' }
      const controller = new AbortController()
      const stream = download(target, session, controller.signal)
      transfer = { controller, stream, token: randomUUID() }
      controller.signal.addEventListener('abort', () => void stream.return().catch(() => {}))
      transfer.timer = setTimeout(stop, 600000)
      transfer.timer.unref()
    } else if (!transfer || target !== transfer.token) return { error: 'Transfer stopped.' }
    const job = transfer
    if (job.reading) return { error: 'Already reading.' }
    job.reading = true
    try {
      const { value, done } = await job.stream.next()
      job.controller.signal.throwIfAborted()
      if (done) {
        clearTimeout(job.timer)
        transfer = undefined
      }
      return { token: job.token, bytes: value, done }
    } catch (error) {
      if (transfer !== job) return { error: 'Transfer stopped.' }
      stop()
      if (error instanceof Expired) {
        session = { name: session.name, key: session.key, ids: [], expired: true }
        vault.clear()
        return { error: 'Access expired. Reconnect in Settings.', expired: true }
      }
      return { error: error instanceof InvalidSelection || error instanceof Unavailable
        ? 'This comic changed or is unavailable. Refresh Drive and retry.'
        : 'Transfer failed. Check your connection and retry.' }
    } finally { job.reading = false }
  }

  let artwork = new AbortController()
  async function thumbnail(target) {
    if (!session?.access || !session.preview || !target?.account || status().account !== target.account ||
        target.selection !== session.selection) return null
    const row = session.preview.entries.find(entry => entry.item === target.item && entry.revision === target.revision)
    const link = thumbnails.get(row)
    if (!link) return null
    const url = new URL(link)
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
        !/^lh[0-9]+\.googleusercontent\.com$/.test(url.hostname)) return null
    const signal = artwork.signal
    // D-04 keeps bearer tokens on the Drive API origin. Private art can fall back to page one.
    const response = await send(url.href, { credentials: 'omit' }, signal)
    const type = response.headers.get('content-type')?.split(';')[0]
    if (!response.ok || !['image/png', 'image/jpeg', 'image/webp'].includes(type)) {
      await response.body?.cancel()
      return null
    }
    const chunks = []
    let size = 0
    for await (const bytes of response.body) {
      size += bytes.length
      if (size > 2097152) return null
      chunks.push(bytes)
    }
    if (!size || signal.aborted) return null
    const result = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) {
      result.set(chunk, offset)
      offset += chunk.length
    }
    return { type, bytes: result }
  }

  async function run(action, option = false) {
    if (action === 'status') return status()
    if (transfer && ['cancel', 'disconnect', 'connect'].includes(action)) stop()
    if (transfer) return status('A transfer is running.')
    if (action === 'cancel') {
      pending?.abort()
      return status('Cancelled.')
    }
    if (pending) return status('A Drive operation is already running.')
    artwork.abort()
    artwork = new AbortController()
    const controller = new AbortController()
    pending = controller
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(180000)])
    try {
      if (action === 'disconnect') {
        const token = session?.refresh || session?.access
        vault.clear()
        session = undefined
        if (!option) return status('Disconnected on this device.')
        const warning = 'Disconnected locally. Revocation unconfirmed. Check myaccount.google.com/connections.'
        try {
          if (!token) return status(warning)
          const response = await send('https://oauth2.googleapis.com/revoke', {
            method: 'POST', body: new URLSearchParams({ token }),
          }, signal)
          return status(response.status === 200 ? 'Google access revoked.' : warning)
        } catch { return status(warning) }
      }
      if (!client) return status('Drive setup required.')
      if (action === 'scan' && session?.ids.length && !session.expired && !session.fullScan) {
        return await connect(option && vault.available(), signal, true)
      }
      if (action === 'connect') return await connect(option && vault.available(), signal)
      if (action === 'refresh' && session && !session.expired) {
        await identify(session, signal)
        const preview = await inspect(session.ids, path => get(path, session, signal), false)
        signal.throwIfAborted()
        if (!session.selection) {
          session.selection = randomUUID()
          vault.save(session)
        }
        session.preview = preview
        return status('Selection refreshed.')
      }
      if (action === 'check' && session && !session.expired) {
        await identify(session, signal)
        return status('Account verified.')
      }
      return status()
    } catch (error) {
      if (controller.signal.aborted || error instanceof Cancelled) return status('Selection cancelled or timed out.')
      if (error instanceof InvalidSelection) return status('Choose folders or downloadable CBZ, CBR or PDF files.')
      if (error instanceof Expired && (action === 'check' || action === 'refresh')) {
        session = { name: session.name, key: session.key, ids: [], expired: true }
        vault.clear()
        return status('Access expired. Reconnect to continue.')
      }
      return status('Drive operation failed. Check your connection and Google client setup.')
    } finally {
      pending = undefined
    }
  }
  return { run, pull, thumbnail }
}

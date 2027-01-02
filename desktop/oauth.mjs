import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { URL, URLSearchParams } from 'node:url'

export const scope = 'https://www.googleapis.com/auth/drive.file'
export const readScope = 'https://www.googleapis.com/auth/drive.readonly'
export class Cancelled extends Error {}

// The only browser destination is the Google authorization endpoint. Never
// expose the loopback URL, verifier, authorization code or tokens over IPC.
export async function selectFiles(clientId, remember, launch, signal, fullScan = false) {
  const requested = fullScan ? readScope : scope
  signal.throwIfAborted()
  const state = randomBytes(32).toString('base64url')
  const verifier = randomBytes(48).toString('base64url')
  const server = createServer()
  server.requestTimeout = 10000
  server.headersTimeout = 10000
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    const host = '127.0.0.1:' + server.address().port
    const redirect = 'http://' + host + '/oauth/callback'
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    url.search = new URLSearchParams({
      client_id: clientId, redirect_uri: redirect, response_type: 'code', state, scope: requested,
      prompt: 'consent',
      ...(!fullScan && { trigger_onepick: 'true', allow_multiple: 'true', allow_folder_selection: 'true' }),
      access_type: remember ? 'offline' : 'online', code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    }).toString()
    signal.throwIfAborted()
    return await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Cancelled()), { once: true })
      let used = false
      server.on('request', (req, res) => {
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.setHeader('Referrer-Policy', 'no-referrer')
        const [path, query] = req.url.split('?')
        const args = new URLSearchParams(query)
        if (used || req.method !== 'GET' || req.headers.host !== host || path !== '/oauth/callback' ||
            args.get('state') !== state || args.getAll('state').length !== 1) {
          res.writeHead(400).end('Invalid callback.')
          return
        }
        used = true
        res.end('Return to Panel Verse to see the result. You can close this tab.')
        if (args.has('error') || (!fullScan && !args.get('picked_file_ids'))) return reject(new Cancelled())
        const ids = fullScan ? [] : [...new Set(args.get('picked_file_ids').split(','))]
        if (!args.get('code') || (args.has('scope') ? args.get('scope') !== requested : !fullScan) ||
            (fullScan && args.has('picked_file_ids')) ||
            ['code', 'scope', 'picked_file_ids'].some(key => args.getAll(key).length > 1) ||
            ids.some(id => !/^[a-zA-Z0-9_-]+$/.test(id))) return reject(new Error('Invalid selection'))
        resolve({ ids, code: args.get('code'), redirect, verifier })
      })
      launch(url.href).catch(reject)
    })
  } finally {
    server.close()
    server.closeAllConnections()
  }
}

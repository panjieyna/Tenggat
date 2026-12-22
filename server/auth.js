import { randomBytes } from 'node:crypto'
import { OAuth2Client } from 'google-auth-library'
import { json } from './api.js'
import { boardCookieName, boardId, isSameOrigin, readBoardToken } from './boardSession.js'

const STATE_AGE = 10 * 60
const SESSION_AGE = 30 * 24 * 60 * 60
const randomToken = () => randomBytes(32).toString('hex')

function redirect(location, ...cookies) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
  for (const cookie of cookies) headers.append('Set-Cookie', cookie)
  return new Response(null, { status: 303, headers })
}

function setupGoogle(env, secureCookies) {
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret, GOOGLE_REDIRECT_URI: uri } = env
  if (!id || !secret || !uri) return null
  try {
    const callback = new URL(uri)
    const local = !secureCookies && ['localhost', '127.0.0.1'].includes(callback.hostname) && callback.protocol === 'http:'
    if ((callback.protocol !== 'https:' && !local) || callback.pathname !== '/api/auth-callback'
      || callback.search || callback.hash || callback.username || callback.password) return null
    return { id, callback, client: new OAuth2Client(id, secret, callback.href) }
  } catch {
    return null
  }
}

export function createAuth(execute, boards, {
  env = process.env,
  secureCookies = true,
  maxBoardBytes = 5_000_000,
  google = setupGoogle(env, secureCookies),
  now = Date.now,
} = {}) {
  const prefix = secureCookies ? '__Host-' : ''
  const stateCookie = `${prefix}tenggat_oauth`
  const sessionCookie = `${prefix}tenggat_session`
  const cookie = (name, value, age, sameSite) =>
    `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; SameSite=${sameSite}${secureCookies ? '; Secure' : ''}`
  let schemaReady

  function initialize() {
    schemaReady ??= (async () => {
      await execute(`CREATE TABLE IF NOT EXISTS auth_sessions (
        id TEXT PRIMARY KEY, board_id TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, expires_at INTEGER NOT NULL
      )`)
      await execute(`CREATE TABLE IF NOT EXISTS oauth_requests (
        id TEXT PRIMARY KEY, verifier TEXT NOT NULL, nonce TEXT NOT NULL, expires_at INTEGER NOT NULL
      )`)
    })().catch((error) => {
      schemaReady = undefined
      throw error
    })
    return schemaReady
  }

  async function getAccount(request) {
    const token = readBoardToken(request, sessionCookie)
    if (!token) return null
    await initialize()
    const [session] = await execute(`
      SELECT id AS session_id, board_id AS id, name, email FROM auth_sessions
      WHERE id = ? AND expires_at > ?
    `, [boardId(token), now()])
    return session ?? null
  }

  async function start(request) {
    if (!google) return redirect('/?masuk=1&login=belum-siap')
    if (new URL(request.url).origin !== google.callback.origin) {
      return redirect(new URL('/api/auth?action=start', google.callback.origin).href)
    }

    const state = randomToken()
    const nonce = randomToken()
    const { codeVerifier, codeChallenge } = await google.client.generateCodeVerifierAsync()
    await initialize()
    await execute('DELETE FROM oauth_requests WHERE expires_at <= ?', [now()])
    await execute('INSERT INTO oauth_requests (id, verifier, nonce, expires_at) VALUES (?, ?, ?, ?)',
      [boardId(state), codeVerifier, nonce, now() + STATE_AGE * 1000])
    const url = google.client.generateAuthUrl({
      scope: ['openid', 'email', 'profile'],
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    })
    return redirect(url, cookie(stateCookie, state, STATE_AGE, 'Lax'))
  }

  async function callback(request) {
    const failed = () => redirect('/?masuk=1&login=gagal', cookie(stateCookie, '', 0, 'Lax'))
    const url = new URL(request.url)
    if (!google || url.origin !== google.callback.origin) return failed()
    const state = readBoardToken(request, stateCookie)
    if (!state || state !== url.searchParams.get('state')) return failed()

    await initialize()
    const [attempt] = await execute('DELETE FROM oauth_requests WHERE id = ? AND expires_at > ? RETURNING verifier, nonce',
      [boardId(state), now()])
    const code = url.searchParams.get('code')
    if (!attempt || !code || url.searchParams.has('error')) return failed()

    let identity
    try {
      const { tokens } = await google.client.getToken({ code, codeVerifier: attempt.verifier })
      const ticket = await google.client.verifyIdToken({ idToken: tokens.id_token, audience: google.id })
      identity = ticket.getPayload()
    } catch {
      return failed()
    }
    if (!identity?.sub || !identity.email_verified || !identity.email || identity.nonce !== attempt.nonce) return failed()

    const session = randomToken()
    const accountId = boardId(`google:${identity.sub}`)
    const previousSession = readBoardToken(request, sessionCookie)
    await execute('INSERT INTO auth_sessions (id, board_id, name, email, expires_at) VALUES (?, ?, ?, ?, ?)',
      [boardId(session), accountId, identity.name || identity.email, identity.email, now() + SESSION_AGE * 1000])
    if (previousSession) await execute('DELETE FROM auth_sessions WHERE id = ?', [boardId(previousSession)])
    await execute('DELETE FROM auth_sessions WHERE expires_at <= ?', [now()])
    return redirect('/?login=berhasil', cookie(stateCookie, '', 0, 'Lax'), cookie(sessionCookie, session, SESSION_AGE, 'Lax'))
  }

  async function guestTasks(request) {
    const token = readBoardToken(request, boardCookieName(secureCookies))
    if (!token) return []
    const guest = await boards.load(boardId(token))
    return guest ? JSON.parse(guest.tasks) : []
  }

  function missingTasks(accountTasks, guest) {
    const known = new Set(accountTasks.map((task) => task.id))
    return guest.filter((task) => !known.has(task.id))
  }

  async function mergeGuest(request, account) {
    const guest = await guestTasks(request)
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const board = await boards.load(account.id)
      const current = board ? JSON.parse(board.tasks) : []
      const incoming = missingTasks(current, guest)
      if (!incoming.length) return json({ added: 0 })
      const tasks = JSON.stringify([...current, ...incoming])
      if (Buffer.byteLength(tasks) > maxBoardBytes) return json({ error: 'Gabungan tugas melebihi kapasitas papan.' }, 413)
      if (await boards.save(account.id, board?.revision ?? 0, tasks) !== null) return json({ added: incoming.length })
    }
    return json({ error: 'Papan sedang berubah. Coba gabungkan lagi.' }, 409)
  }

  async function handle(request, pathname) {
    if (pathname === '/api/auth-callback') {
      return request.method === 'GET' ? callback(request) : json({ error: 'Metode tidak diizinkan.' }, 405, { Allow: 'GET' })
    }
    if (!isSameOrigin(request)) return json({ error: 'Asal permintaan tidak diizinkan.' }, 403)
    const action = new URL(request.url).searchParams.get('action')
    if (request.method === 'GET') {
      if (action === 'start') return start(request)
      const account = await getAccount(request)
      if (!account) return json({ configured: !!google, user: null, guestTaskCount: 0 })
      const guest = await guestTasks(request)
      const board = guest.length ? await boards.load(account.id) : null
      const guestTaskCount = missingTasks(board ? JSON.parse(board.tasks) : [], guest).length
      const { id, name, email } = account
      return json({ configured: !!google, user: { id, name, email }, guestTaskCount })
    }

    if (request.method !== 'POST') return json({ error: 'Metode tidak diizinkan.' }, 405, { Allow: 'GET, POST' })
    if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return json({ error: 'Gunakan application/json.' }, 415)
    }
    const account = await getAccount(request)
    if (action === 'logout') {
      if (account) await execute('DELETE FROM auth_sessions WHERE id = ?', [account.session_id])
      return json({ ok: true }, 200, { 'Set-Cookie': cookie(sessionCookie, '', 0, 'Lax') })
    }
    if (action === 'merge-guest') {
      return account ? mergeGuest(request, account) : json({ error: 'Masuk untuk menggabungkan tugas.' }, 401)
    }
    return json({ error: 'Aksi tidak ditemukan.' }, 404)
  }

  return { getAccount, handle, initialize }
}

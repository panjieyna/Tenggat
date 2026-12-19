import { createHash, randomBytes } from 'node:crypto'
import { normalizeTask } from '../src/utils/storage.js'

export const MAX_BOARD_BYTES = 5_000_000
const COOKIE_AGE = 60 * 60 * 24 * 365

export function json(body, status = 200, headers = {}) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  })
}

function boardToken(request, name) {
  const prefix = `${name}=`
  const token = request.headers.get('cookie')?.split(';')
    .map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(prefix))?.slice(prefix.length)
  return /^[a-f0-9]{64}$/.test(token ?? '') ? token : undefined
}

const etag = (board, revision) => `"${board}:${revision}"`

export function createApi(boards, { secureCookies = true, maxBoardBytes = MAX_BOARD_BYTES } = {}) {
  const cookieName = secureCookies ? '__Host-tenggat_board' : 'tenggat_board'
  const stale = () => json({ error: 'Data papan sudah berubah. Muat data terbaru lalu coba lagi.' }, 412)

  return async (request, pathname) => {
    if (pathname === '/api/health' && request.method === 'GET') {
      await boards.check()
      return json({ ok: true })
    }
    if (pathname !== '/api/tasks') return json({ error: 'Endpoint tidak ditemukan.' }, 404)
    if (!['GET', 'PUT'].includes(request.method)) {
      return json({ error: 'Metode tidak diizinkan.' }, 405, { Allow: 'GET, PUT' })
    }
    const site = request.headers.get('sec-fetch-site')
    if (site && !['same-origin', 'none'].includes(site)) {
      return json({ error: 'Asal permintaan tidak diizinkan.' }, 403)
    }

    const token = boardToken(request, cookieName)
    if (!token && request.method === 'PUT') {
      return json({ error: 'Sesi papan tidak tersedia. Pastikan cookie diizinkan.' }, 401)
    }
    const session = token ?? randomBytes(32).toString('hex')
    const board = createHash('sha256').update(session).digest('hex')

    if (request.method === 'GET') {
      const stored = await boards.load(board)
      const version = etag(board, stored?.revision ?? 0)
      const headers = { ETag: version }
      if (!token) {
        headers['Set-Cookie'] = `${cookieName}=${session}; Path=/; Max-Age=${COOKIE_AGE}; HttpOnly; SameSite=Strict${secureCookies ? '; Secure' : ''}`
      }
      return json({ tasks: stored ? JSON.parse(stored.tasks) : [], initialized: !!stored, version }, 200, headers)
    }

    const version = request.headers.get('if-match')
    if (!version) return json({ error: 'Versi papan wajib disertakan.' }, 428)
    const revision = Number(/^"[a-f0-9]{64}:(0|[1-9]\d*)"$/.exec(version)?.[1])
    if (!Number.isSafeInteger(revision) || etag(board, revision) !== version) return stale()
    if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return json({ error: 'Gunakan application/json.' }, 415)
    }

    let incoming
    try {
      incoming = await request.json()
    } catch {
      return json({ error: 'Data JSON tidak valid.' }, 400)
    }
    if (!Array.isArray(incoming)) return json({ error: 'Daftar tugas tidak valid.' }, 422)

    const tasks = []
    const ids = new Set()
    for (const data of incoming) {
      const task = normalizeTask(data)
      if (!task?.id || ids.has(task.id)) {
        return json({ error: 'Ada tugas tidak valid atau duplikat. Perubahan belum disimpan.' }, 422)
      }
      ids.add(task.id)
      tasks.push(task)
    }

    const serialized = JSON.stringify(tasks)
    if (Buffer.byteLength(serialized) > maxBoardBytes) {
      return json({ error: `Ukuran papan melebihi batas ${maxBoardBytes / 1_000_000} MB.` }, 413)
    }

    const savedRevision = await boards.save(board, revision, serialized)
    if (savedRevision === null) return stale()
    const nextVersion = etag(board, savedRevision)
    return json({ tasks, version: nextVersion }, 200, { ETag: nextVersion })
  }
}

import { timingSafeEqual } from 'node:crypto'
import { sendNotification } from 'web-push'
import { json } from './api.js'
import { boardCookieName, boardId, isSameOrigin, readBoardToken } from './boardSession.js'

const REMINDER_OFFSETS = [60, 30, 20, 10, 5]
const DELIVERY_WINDOW = 120
const DELIVERY_LEASE = 30
const HISTORY_RETENTION = 86_400

function validPushEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return false
  let url
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash) return false

  return (url.hostname === 'fcm.googleapis.com' && /^\/(?:fcm\/send|wp)\/.+/.test(url.pathname))
    || (url.hostname === 'updates.push.services.mozilla.com' && url.pathname.startsWith('/wpush/'))
    || (url.hostname.endsWith('.push.apple.com') && url.pathname.length > 1)
}

function readSubscription(body) {
  const { endpoint, keys } = body ?? {}
  const { p256dh, auth } = keys ?? {}
  if (!validPushEndpoint(endpoint) || typeof p256dh !== 'string' || typeof auth !== 'string') return null
  if (!/^[A-Za-z0-9_-]{87}$/.test(p256dh) || !/^[A-Za-z0-9_-]{22}$/.test(auth)) return null
  return { endpoint, keys: { p256dh, auth } }
}

export function createReminderApi(execute, boards, {
  env = process.env,
  secureCookies = true,
  auth,
  send = sendNotification,
  now = () => new Date(),
} = {}) {
  const { WEB_PUSH_PUBLIC_KEY: publicKey, WEB_PUSH_PRIVATE_KEY: privateKey, WEB_PUSH_SUBJECT: subject, CRON_SECRET: cronSecret } = env
  const configured = !!(publicKey && privateKey && subject && cronSecret)
  const cookieName = boardCookieName(secureCookies)
  // Langganan akun berhenti ketika sesi tempat langganan dibuat berakhir.
  const activeSession = auth ? `AND (
    json_extract(s.subscription, '$.session_id') IS NULL OR EXISTS (
      SELECT 1 FROM auth_sessions AS a
      WHERE a.id = json_extract(s.subscription, '$.session_id') AND a.expires_at > ?
    )
  )` : ''
  let schemaReady

  function initialize() {
    schemaReady ??= (async () => {
      await execute(`
        CREATE TABLE IF NOT EXISTS reminder_subscriptions (
          endpoint TEXT PRIMARY KEY,
          board_id TEXT NOT NULL,
          subscription TEXT NOT NULL
        )
      `)
      await execute(`
        CREATE TABLE IF NOT EXISTS reminder_deliveries (
          id TEXT PRIMARY KEY,
          due_at INTEGER NOT NULL,
          claim_until INTEGER NOT NULL,
          sent INTEGER NOT NULL DEFAULT 0
        )
      `)
      await execute('CREATE INDEX IF NOT EXISTS reminder_deliveries_due_at ON reminder_deliveries(due_at)')
    })().catch((error) => {
      schemaReady = undefined
      throw error
    })
    return schemaReady
  }

  async function deliver(item, results) {
    const { endpoint, board_id: board, subscription, revision, task_id: taskId, title, deadline_time: time,
      deadline_at: deadline, minutes, due_at: dueAt } = item
    const timestamp = now().getTime()
    const current = Math.floor(timestamp / 1000)
    const ttl = dueAt + DELIVERY_WINDOW - current
    if (ttl <= 0) return

    const id = boardId(JSON.stringify([endpoint, board, taskId, deadline, minutes]))
    const lease = current + DELIVERY_LEASE
    const [claim] = await execute(`
      INSERT INTO reminder_deliveries (id, due_at, claim_until)
      SELECT ?, ?, ? WHERE EXISTS (
        SELECT 1 FROM reminder_subscriptions AS s JOIN boards AS b ON s.board_id = b.id
        WHERE s.endpoint = ? AND s.board_id = ? AND s.subscription = ? AND b.revision = ?
          ${activeSession}
      )
      ON CONFLICT (id) DO UPDATE SET claim_until = excluded.claim_until
      WHERE reminder_deliveries.sent = 0 AND reminder_deliveries.claim_until <= ?
      RETURNING id
    `, [id, dueAt, lease, endpoint, board, subscription, revision, ...(auth ? [timestamp] : []), current])
    if (!claim) return

    const minutesLeft = Math.ceil((deadline - current) / 60)
    const remaining = minutesLeft === 60 ? '1 jam' : `${minutesLeft} menit`
    const tag = `tenggat-${id.slice(0, 24)}`
    try {
      const target = readSubscription(JSON.parse(subscription))
      if (!target) throw new Error('Langganan pengingat tidak valid')
      await send(target, JSON.stringify({
        body: `${title} jatuh tempo ${remaining} lagi (pukul ${time} WIB).`,
        tag,
      }), {
        vapidDetails: { publicKey, privateKey, subject },
        TTL: ttl,
        timeout: 5000,
        topic: tag,
      })
    } catch (error) {
      await execute('DELETE FROM reminder_deliveries WHERE id = ? AND claim_until = ? AND sent = 0', [id, lease])
      if (error.statusCode === 404 || error.statusCode === 410) {
        await execute('DELETE FROM reminder_subscriptions WHERE endpoint = ? AND board_id = ? AND subscription = ?',
          [endpoint, board, subscription])
        results.expired += 1
      } else {
        results.failed += 1
      }
      return
    }
    await execute('UPDATE reminder_deliveries SET sent = 1 WHERE id = ? AND claim_until = ?', [id, lease])
    results.sent += 1
  }

  async function dispatch(request) {
    if (request.method !== 'GET') return json({ error: 'Metode tidak diizinkan.' }, 405, { Allow: 'GET' })
    if (!configured) return json({ configured: false }, 503)
    const supplied = Buffer.from(request.headers.get('authorization') ?? '')
    const expected = Buffer.from(`Bearer ${cronSecret}`)
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      return json({ error: 'Akses ditolak.' }, 401)
    }

    await boards.check()
    await auth?.initialize()
    await initialize()
    const timestamp = now().getTime()
    const current = Math.floor(timestamp / 1000)
    await execute('DELETE FROM reminder_deliveries WHERE due_at < ?', [current - HISTORY_RETENTION])
    const due = await execute(`
      WITH offsets(minutes) AS (VALUES ${REMINDER_OFFSETS.map((offset) => `(${offset})`).join(', ')}),
      timed_tasks AS (
        SELECT s.endpoint, s.board_id, s.subscription, b.revision,
          json_extract(t.value, '$.id') AS task_id, json_extract(t.value, '$.title') AS title,
          json_extract(t.value, '$.deadlineTime') AS deadline_time,
          unixepoch(json_extract(t.value, '$.deadline') || 'T' || json_extract(t.value, '$.deadlineTime') || ':00+07:00') AS deadline_at
        FROM reminder_subscriptions AS s
        JOIN boards AS b ON s.board_id = b.id
        JOIN json_each(b.tasks) AS t
        WHERE json_extract(t.value, '$.status') IN ('todo', 'doing')
          AND length(json_extract(t.value, '$.deadlineTime')) = 5
          ${activeSession}
      )
      SELECT timed_tasks.*, minutes, deadline_at - minutes * 60 AS due_at
      FROM timed_tasks CROSS JOIN offsets
      WHERE due_at > ? AND due_at <= ?
    `, [...(auth ? [timestamp] : []), current - DELIVERY_WINDOW, current])

    const results = { sent: 0, expired: 0, failed: 0 }
    // Batasi jumlah koneksi push yang berjalan bersamaan.
    for (let offset = 0; offset < due.length; offset += 10) {
      await Promise.all(due.slice(offset, offset + 10).map((item) => deliver(item, results)))
    }
    return json(results, results.failed ? 502 : 200)
  }

  return async (request, pathname) => {
    if (pathname === '/api/reminder-cron') return dispatch(request)
    if (!isSameOrigin(request)) return json({ error: 'Asal permintaan tidak diizinkan.' }, 403)
    if (request.method === 'GET') return json(configured ? { configured, publicKey } : { configured })
    if (!['POST', 'PATCH', 'DELETE'].includes(request.method)) {
      return json({ error: 'Metode tidak diizinkan.' }, 405, { Allow: 'GET, POST, PATCH, DELETE' })
    }

    const account = await auth?.getAccount(request)
    const token = readBoardToken(request, cookieName)
    if (!token && !account) return json({ error: 'Muat ulang papan sebelum mengatur pengingat.' }, 401)
    if (request.method === 'POST' && !configured) return json({ error: 'Pengingat belum tersedia di server.' }, 503)
    if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return json({ error: 'Gunakan application/json.' }, 415)
    }

    let body
    try {
      const text = await request.text()
      if (text.length > 8192) return json({ error: 'Data pengingat terlalu besar.' }, 413)
      body = JSON.parse(text)
    } catch {
      return json({ error: 'Data JSON tidak valid.' }, 400)
    }

    const board = account?.id ?? boardId(token)
    if (request.method === 'PATCH') {
      if (!validPushEndpoint(body?.endpoint)) return json({ error: 'Langganan pengingat tidak valid.' }, 422)
      await initialize()
      const [subscription] = await execute(`SELECT 1 FROM reminder_subscriptions
        WHERE endpoint = ? AND board_id = ? AND json_extract(subscription, '$.session_id') IS ?`,
      [body.endpoint, board, account?.session_id ?? null])
      return json({ enabled: !!subscription })
    }
    if (request.method === 'DELETE') {
      if (!validPushEndpoint(body?.endpoint)) return json({ error: 'Langganan pengingat tidak valid.' }, 422)
      await initialize()
      await execute('DELETE FROM reminder_subscriptions WHERE endpoint = ? AND board_id = ?', [body.endpoint, board])
      return json({ enabled: false })
    }

    const subscription = readSubscription(body)
    if (!subscription) return json({ error: 'Layanan push peramban ini tidak didukung.' }, 422)
    await initialize()
    await execute(`
      INSERT INTO reminder_subscriptions (endpoint, board_id, subscription) VALUES (?, ?, ?)
      ON CONFLICT (endpoint) DO UPDATE SET board_id = excluded.board_id, subscription = excluded.subscription
    `, [subscription.endpoint, board, JSON.stringify({ ...subscription, session_id: account?.session_id ?? null })])
    return json({ enabled: true })
  }
}

import { timingSafeEqual } from 'node:crypto'
import { sendNotification } from 'web-push'
import { json } from './api.js'
import { boardCookieName, boardId, isSameOrigin, readBoardToken } from './boardSession.js'
import { dateInJakarta, timeInJakarta } from '../src/utils/dates.js'

const ONE_DAY = 86_400_000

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
  let schemaReady

  function initialize() {
    schemaReady ??= Promise.resolve().then(() => execute(`
      CREATE TABLE IF NOT EXISTS reminder_subscriptions (
        endpoint TEXT PRIMARY KEY,
        board_id TEXT NOT NULL,
        subscription TEXT NOT NULL,
        last_sent_on TEXT
      )
    `)).catch((error) => {
      schemaReady = undefined
      throw error
    })
    return schemaReady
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
    const time = now()
    const today = dateInJakarta(time)
    const tomorrow = dateInJakarta(new Date(time.getTime() + ONE_DAY))
    // Langganan akun ikut berhenti ketika sesi tempat langganan dibuat berakhir.
    const activeSessions = auth ? `AND (
      json_extract(s.subscription, '$.session_id') IS NULL OR EXISTS (
        SELECT 1 FROM auth_sessions AS a
        WHERE a.id = json_extract(s.subscription, '$.session_id') AND a.expires_at > ?
      )
    )` : ''
    const due = await execute(`
      SELECT s.endpoint, s.board_id, s.subscription,
        SUM(json_extract(t.value, '$.deadline') = ?) AS due_today,
        SUM(json_extract(t.value, '$.deadline') = ?) AS due_tomorrow
      FROM reminder_subscriptions AS s
      JOIN boards AS b ON s.board_id = b.id
      JOIN json_each(b.tasks) AS t
      WHERE (s.last_sent_on IS NULL OR s.last_sent_on < ?)
        AND json_extract(t.value, '$.status') IN ('todo', 'doing')
        AND json_extract(t.value, '$.deadline') IN (?, ?)
        AND (json_extract(t.value, '$.deadline') = ?
          OR COALESCE(NULLIF(json_extract(t.value, '$.deadlineTime'), ''), '24:00') > ?)
        ${activeSessions}
      GROUP BY s.endpoint
    `, [today, tomorrow, today, today, tomorrow, tomorrow, timeInJakarta(time), ...(auth ? [time.getTime()] : [])])

    const results = { sent: 0, expired: 0, failed: 0 }
    // Batasi jumlah koneksi push yang berjalan bersamaan.
    for (let offset = 0; offset < due.length; offset += 10) {
      await Promise.all(due.slice(offset, offset + 10).map(async ({ endpoint, board_id: board, subscription, due_today: todayCount, due_tomorrow: tomorrowCount }) => {
        const [claim] = await execute(`
          UPDATE reminder_subscriptions SET last_sent_on = ?
          WHERE endpoint = ? AND board_id = ? AND (last_sent_on IS NULL OR last_sent_on < ?)
          RETURNING endpoint
        `, [today, endpoint, board, today])
        if (!claim) return

        const body = [
          todayCount && `${todayCount} tugas jatuh tempo hari ini.`,
          tomorrowCount && `${tomorrowCount} tugas jatuh tempo besok.`,
        ].filter(Boolean).join(' ')
        try {
          const target = readSubscription(JSON.parse(subscription))
          if (!target) throw new Error('Langganan pengingat tidak valid')
          await send(target, JSON.stringify({ body, date: today }), {
            vapidDetails: { publicKey, privateKey, subject },
            TTL: 3 * 60 * 60,
            timeout: 5000,
            topic: `tenggat-${today}`,
          })
          results.sent += 1
        } catch (error) {
          if (error.statusCode === 404 || error.statusCode === 410) {
            await execute('DELETE FROM reminder_subscriptions WHERE endpoint = ? AND board_id = ?', [endpoint, board])
            results.expired += 1
          } else {
            await execute('UPDATE reminder_subscriptions SET last_sent_on = NULL WHERE endpoint = ? AND board_id = ? AND last_sent_on = ?', [endpoint, board, today])
            results.failed += 1
          }
        }
      }))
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

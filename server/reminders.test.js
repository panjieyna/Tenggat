import { Database } from 'bun:sqlite'
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { boardId } from './boardSession.js'
import { createBoardStore } from './boards.js'
import { createReminderApi } from './reminders.js'

const path = '/api/reminders'
const cronPath = '/api/reminder-cron'
const token = 'a'.repeat(64)
const otherToken = 'b'.repeat(64)
const env = {
  WEB_PUSH_PUBLIC_KEY: 'test-public-key',
  WEB_PUSH_PRIVATE_KEY: 'test-private-key',
  WEB_PUSH_SUBJECT: 'mailto:test@example.com',
  CRON_SECRET: 'test-cron-secret',
}
const subscription = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/test-tenggat',
  keys: { p256dh: 'A'.repeat(87), auth: 'A'.repeat(22) },
}
let db, boards, api, send

beforeEach(() => {
  db = new Database(':memory:')
  const execute = (sql, args = []) => db.query(sql).all(...args)
  boards = createBoardStore(execute)
  send = mock(async () => {})
  api = createReminderApi(execute, boards, { env, send, now: () => new Date('2026-12-22T18:00:00Z') })
})
afterEach(() => db.close())

function settings(method, data, session = token, headers = {}) {
  return api(new Request(`https://tenggat.test${path}`, {
    method,
    headers: { Cookie: `__Host-tenggat_board=${session}`, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(data),
  }), path)
}

function cron(secret) {
  return api(new Request(`https://tenggat.test${cronPath}`, {
    headers: secret ? { Authorization: `Bearer ${secret}` } : {},
  }), cronPath)
}

describe('pengingat tenggat', () => {
  it('menghitung tugas aktif hari ini dan besok dalam WIB, lalu mengirim sekali per hari', async () => {
    await boards.save(boardId(token), 0, JSON.stringify([
      { status: 'doing', deadline: '2026-12-23' },
      { status: 'todo', deadline: '2026-12-23', deadlineTime: '00:30' },
      { status: 'todo', deadline: '2026-12-24' },
      { status: 'done', deadline: '2026-12-23' },
      { status: 'todo', deadline: '2026-12-25' },
    ]))
    expect((await settings('POST', subscription)).status).toBe(200)
    expect((await cron()).status).toBe(401)

    const [first, second] = await Promise.all([cron(env.CRON_SECRET), cron(env.CRON_SECRET)])
    const counts = await Promise.all([first.json(), second.json()])
    expect(counts.map(({ sent }) => sent).sort()).toEqual([0, 1])
    expect(send).toHaveBeenCalledTimes(1)
    expect(JSON.parse(send.mock.calls[0][1])).toEqual({
      body: '1 tugas jatuh tempo hari ini. 1 tugas jatuh tempo besok.', date: '2026-12-23',
    })
  })

  it('memisahkan langganan tiap papan dan menghapus langganan yang dinonaktifkan', async () => {
    expect((await settings('POST', { ...subscription, endpoint: 'https://example.org/notify' })).status).toBe(422)
    expect((await settings('POST', subscription, token, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403)
    expect((await settings('POST', subscription)).status).toBe(200)
    const info = { endpoint: subscription.endpoint }
    expect(await (await settings('PATCH', info, otherToken)).json()).toEqual({ enabled: false })
    await settings('DELETE', info, otherToken)
    expect(await (await settings('PATCH', info)).json()).toEqual({ enabled: true })
    await settings('DELETE', info)
    expect(await (await settings('PATCH', info)).json()).toEqual({ enabled: false })
  })

  it('menghapus langganan yang sudah tidak berlaku pada layanan push', async () => {
    await boards.save(boardId(token), 0, JSON.stringify([{ status: 'todo', deadline: '2026-12-23' }]))
    await settings('POST', subscription)
    send.mockRejectedValueOnce(Object.assign(new Error('Gone'), { statusCode: 410 }))
    expect(await (await cron(env.CRON_SECRET)).json()).toEqual({ sent: 0, expired: 1, failed: 0 })
    expect(await (await settings('PATCH', { endpoint: subscription.endpoint })).json()).toEqual({ enabled: false })
  })
})

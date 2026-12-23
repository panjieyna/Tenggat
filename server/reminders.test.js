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
const timedTask = { id: 'laporan', title: 'Laporan praktikum', status: 'doing', deadline: '2026-12-23', deadlineTime: '00:30' }
const deadlineAt = Date.parse('2026-12-23T00:30:00+07:00')
const minute = 60_000
const oneHourReminder = deadlineAt - 60 * minute
let db, boards, api, send, time

beforeEach(() => {
  db = new Database(':memory:')
  const execute = (sql, args = []) => db.query(sql).all(...args)
  boards = createBoardStore(execute)
  send = mock(async () => {})
  time = oneHourReminder
  api = createReminderApi(execute, boards, { env, send, now: () => new Date(time) })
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
  it('mengirim tujuh pengingat sesuai jam WIB, termasuk yang dimulai sehari sebelumnya', async () => {
    await boards.save(boardId(token), 0, JSON.stringify([
      timedTask,
      { ...timedTask, id: 'selesai', status: 'done' },
      { ...timedTask, id: 'tanpa-jam', deadlineTime: '' },
      { ...timedTask, id: 'tugas-lama', deadlineTime: undefined },
    ]))
    expect((await settings('POST', subscription)).status).toBe(200)
    expect((await cron()).status).toBe(401)
    time = deadlineAt - 181 * minute
    expect((await (await cron(env.CRON_SECRET)).json()).sent).toBe(0)

    time = deadlineAt - 180 * minute
    const [first, second] = await Promise.all([cron(env.CRON_SECRET), cron(env.CRON_SECRET)])
    const counts = await Promise.all([first.json(), second.json()])
    expect(counts.map(({ sent }) => sent).sort()).toEqual([0, 1])
    expect(send).toHaveBeenCalledTimes(1)
    for (const remaining of [120, 60, 30, 20, 10, 5]) {
      time = deadlineAt - remaining * minute
      expect((await (await cron(env.CRON_SECRET)).json()).sent).toBe(1)
    }
    time = deadlineAt
    expect((await (await cron(env.CRON_SECRET)).json()).sent).toBe(0)
    const notifications = send.mock.calls.map(([, json]) => JSON.parse(json))
    expect(notifications.map(({ body }) => body)).toEqual(['3 jam', '2 jam', '1 jam', '30 menit', '20 menit', '10 menit', '5 menit']
      .map((lead) => `Laporan praktikum jatuh tempo ${lead} lagi (pukul 00:30 WIB).`))
    expect(new Set(notifications.map(({ tag }) => tag)).size).toBe(7)
  })

  it('memisahkan pengiriman per perangkat dan menyesuaikan perubahan pada tugas', async () => {
    const phone = { ...subscription, endpoint: 'https://fcm.googleapis.com/fcm/send/phone' }
    const board = boardId(token)
    await boards.save(board, 0, JSON.stringify([timedTask]))
    await settings('POST', subscription)
    await settings('POST', phone)
    time = deadlineAt - 120 * minute
    send.mockRejectedValueOnce(Object.assign(new Error('Unavailable'), { statusCode: 503 }))
    expect(await (await cron(env.CRON_SECRET)).json()).toEqual({ sent: 1, expired: 0, failed: 1 })
    time += minute
    expect((await (await cron(env.CRON_SECRET)).json()).sent).toBe(1)
    expect(JSON.parse(send.mock.calls.at(-1)[1]).body).toContain('1 jam 59 menit lagi')

    await boards.save(board, 1, JSON.stringify([{ ...timedTask, deadlineTime: '00:35' }]))
    time = oneHourReminder + 5 * minute
    expect((await (await cron(env.CRON_SECRET)).json()).sent).toBe(2)
    await boards.save(board, 2, JSON.stringify([{ ...timedTask, deadlineTime: '00:35', status: 'done' }]))
    time = oneHourReminder + 35 * minute
    expect((await (await cron(env.CRON_SECRET)).json()).sent).toBe(0)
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
    await boards.save(boardId(token), 0, JSON.stringify([timedTask]))
    await settings('POST', subscription)
    send.mockRejectedValueOnce(Object.assign(new Error('Gone'), { statusCode: 410 }))
    expect(await (await cron(env.CRON_SECRET)).json()).toEqual({ sent: 0, expired: 1, failed: 0 })
    expect(await (await settings('PATCH', { endpoint: subscription.endpoint })).json()).toEqual({ enabled: false })
  })
})

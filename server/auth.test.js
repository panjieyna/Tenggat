import { Database } from 'bun:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { createApi } from './api.js'
import { createAuth } from './auth.js'
import { createBoardStore } from './boards.js'
import { createReminderApi } from './reminders.js'
import { createTaskStore } from '../src/composables/useTasks.js'
import { createTaskSync } from '../src/composables/useTaskSync.js'
import { createMemoryStorage } from '../src/utils/storage.js'

const origin = 'https://tenggat.test'
const unfinished = { id: 'second', title: 'Bahan presentasi', course: 'Basis Data', deadline: '2099-04-03', deadlineTime: '15:05' }
const finished = { ...unfinished, id: 'first', title: 'Catatan kuliah', status: 'done', completedAt: 12345, archived: true }
const testTime = new Date('2099-04-03T01:00:00Z')
let db, auth, tasksApi, remindersApi, attempts

beforeEach(() => {
  db = new Database(':memory:')
  const execute = (sql, params = []) => db.query(sql).all(...params)
  const boards = createBoardStore(execute)
  attempts = new Map()
  const client = {
    generateCodeVerifierAsync: async () => ({ codeVerifier: 'sample-verifier', codeChallenge: 'sample-challenge' }),
    generateAuthUrl: (params) => 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams(params),
    async getToken({ code, codeVerifier }) {
      expect(codeVerifier).toBe('sample-verifier')
      return { tokens: { id_token: code } }
    },
    async verifyIdToken({ idToken, audience }) {
      expect(audience).toBe('test-client')
      return { getPayload: () => attempts.get(idToken) }
    },
  }
  auth = createAuth(execute, boards, {
    google: { id: 'test-client', callback: new URL('/api/auth-callback', origin), client },
    now: () => testTime.getTime(),
  })
  tasksApi = createApi(boards, { getAccount: auth.getAccount })
  remindersApi = createReminderApi(execute, boards, {
    auth,
    env: { WEB_PUSH_PUBLIC_KEY: 'test', WEB_PUSH_PRIVATE_KEY: 'test', WEB_PUSH_SUBJECT: 'test', CRON_SECRET: 'test' },
    now: () => testTime,
    send: async () => { throw new Error('Subscription from logged out session must not dispatch') },
  })
})
afterEach(() => db.close())

function browser() {
  const jar = new Map()
  return async (path, options) => {
    const headers = new Headers(options?.headers)
    if (jar.size && !headers.has('Cookie')) {
      headers.set('Cookie', [...jar.entries()].map(([name, value]) => `${name}=${value}`).join('; '))
    }
    const url = new URL(path, origin)
    const request = new Request(url, { ...options, headers })
    const handler = url.pathname.startsWith('/api/auth') ? auth.handle
      : url.pathname.startsWith('/api/reminder') ? remindersApi : tasksApi
    const response = await handler(request, url.pathname)
    for (const value of response.headers.getSetCookie()) {
      const [name, token] = value.split(';', 1)[0].split('=')
      if (token) jar.set(name, token)
      else jar.delete(name)
    }
    return response
  }
}

async function signIn(request, sub, { nonceMatches = true } = {}) {
  const response = await request('/api/auth?action=start')
  const confirmation = new URL(response.headers.get('location'))
  expect(confirmation.origin).toBe('https://accounts.google.com')
  expect(confirmation.searchParams.get('code_challenge_method')).toBe('S256')
  const code = confirmation.searchParams.get('state')
  const nonce = nonceMatches ? confirmation.searchParams.get('nonce') : 'different-nonce'
  attempts.set(code, { sub, email: `${sub}@example.com`, email_verified: true, name: sub, nonce })
  return request(`/api/auth-callback?code=${code}&state=${code}`)
}

async function saveTasks(request, tasks) {
  const loaded = await request('/api/tasks')
  const { version } = await loaded.json()
  const response = await request('/api/tasks', {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'If-Match': version }, body: JSON.stringify(tasks),
  })
  expect(response.status).toBe(200)
}

function post(request, path, data = {}) {
  return request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
}

describe('akun Tenggat', () => {
  it('menggabungkan papan lama hanya atas pilihan pengguna dan menyinkronkan dua perangkat', async () => {
    const laptop = browser()
    await saveTasks(laptop, [finished])
    expect((await signIn(laptop, 'same-user')).headers.get('location')).toBe('/?login=berhasil')
    const session = (await (await laptop('/api/auth')).json())
    expect(session.guestTaskCount).toBe(1)
    expect((await (await laptop('/api/tasks')).json()).tasks).toEqual([])

    const imports = await Promise.all([
      post(laptop, '/api/auth?action=merge-guest'), post(laptop, '/api/auth?action=merge-guest'),
    ])
    expect((await Promise.all(imports.map((item) => item.json()))).map((item) => item.added).sort()).toEqual([0, 1])

    const phone = browser()
    await signIn(phone, 'same-user')
    const current = (await (await phone('/api/tasks')).json())
    expect(current.accountId).toBe(session.user.id)
    expect(current.tasks[0]).toMatchObject(finished)
    await saveTasks(phone, [...current.tasks, unfinished])
    expect((await (await laptop('/api/tasks')).json()).tasks.map((task) => task.id)).toEqual(['first', 'second'])
    expect((await (await laptop('/api/tasks')).json()).tasks[1].deadlineTime).toBe('15:05')

    const other = browser()
    await signIn(other, 'different-user')
    expect((await (await other('/api/tasks')).json()).tasks).toEqual([])

    await post(laptop, '/api/auth?action=logout')
    const guest = (await (await laptop('/api/tasks')).json())
    expect(guest.accountId).toBeNull()
    expect(guest.tasks[0]).toMatchObject(finished)
    expect(guest.tasks).toHaveLength(1)
  })

  it('menyimpan profil per akun, menggabungkan perubahan nama dan foto, serta mendukung hapus foto', async () => {
    const laptop = browser()
    const phone = browser()
    const guest = browser()
    const other = browser()
    const profile = '/api/auth?action=profile'
    const jpeg = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 224, 0, 2, 255, 217]).toString('base64')
    await signIn(laptop, 'profile-user')
    await signIn(phone, 'profile-user')
    await signIn(other, 'another-user')
    const { user } = await (await laptop('/api/auth')).json()
    expect(user).toMatchObject({ name: 'profile-user', avatar: null })

    const update = { accountId: user.id, name: '  Panji  Tenggat ' }
    expect((await post(guest, profile, update)).status).toBe(401)
    expect((await post(other, profile, update)).status).toBe(409)
    expect((await post(laptop, profile, { accountId: user.id, avatar: 'data:image/svg+xml;base64,YQ==' })).status).toBe(422)
    const updates = await Promise.all([post(laptop, profile, update), post(phone, profile, { accountId: user.id, avatar: jpeg })])
    expect(updates.map(({ status }) => status)).toEqual([200, 200])
    expect((await (await phone('/api/auth')).json()).user).toMatchObject({ name: 'Panji Tenggat', avatar: jpeg })
    expect((await (await other('/api/auth')).json()).user).toMatchObject({ name: 'another-user', avatar: null })

    const cleared = await post(phone, profile, { accountId: user.id, avatar: null })
    expect((await cleared.json()).user).toMatchObject({ name: 'Panji Tenggat', avatar: null })
    await post(laptop, '/api/auth?action=logout')
    await signIn(laptop, 'profile-user')
    expect((await (await laptop('/api/auth')).json()).user).toMatchObject({ name: 'Panji Tenggat', avatar: null })
  })

  it('menolak callback yang tidak terikat ke peramban, percobaan ulang, dan nonce berbeda', async () => {
    const original = browser()
    const start = await original('/api/auth?action=start')
    const cookie = start.headers.getSetCookie()[0].split(';', 1)[0]
    const { searchParams } = new URL(start.headers.get('location'))
    const state = searchParams.get('state')
    const callback = `/api/auth-callback?code=test&state=${state}`
    attempts.set('test', { sub: 'test', email_verified: true, email: 'test@example.com', nonce: searchParams.get('nonce') })

    expect((await browser()(callback)).headers.get('location')).toBe('/?masuk=1&login=gagal')
    expect((await original(callback)).headers.get('location')).toBe('/?login=berhasil')
    expect((await browser()(callback, { headers: { Cookie: cookie } })).headers.get('location')).toBe('/?masuk=1&login=gagal')
    expect((await signIn(browser(), 'wrong-nonce', { nonceMatches: false })).headers.get('location')).toBe('/?masuk=1&login=gagal')
  })

  it('tidak menyalin papan akun ke cache tamu ketika sesi berubah', async () => {
    const signedIn = browser()
    await signIn(signedIn, 'account-user')
    await saveTasks(signedIn, [unfinished])
    const guestStore = createTaskStore(createMemoryStorage())
    guestStore.addTask({ ...unfinished, title: 'Catatan tamu' })

    const sync = createTaskSync(guestStore, signedIn)
    await sync.connect()
    expect(sync.ready.value).toBe(false)
    expect(sync.needsReload.value).toBe(true)
    expect(guestStore.tasks.value.map((task) => task.title)).toEqual(['Catatan tamu'])
  })

  it('berhenti mengirim pengingat akun untuk sesi yang sudah keluar', async () => {
    const request = browser()
    await signIn(request, 'with-reminders')
    await saveTasks(request, [{ ...unfinished, deadlineTime: '09:00' }])
    const subscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/test-tenggat-account',
      keys: { p256dh: 'A'.repeat(87), auth: 'A'.repeat(22) },
    }
    expect((await post(request, '/api/reminders', subscription)).status).toBe(200)
    await post(request, '/api/auth?action=logout')
    const cron = await request('/api/reminder-cron', { headers: { Authorization: 'Bearer test' } })
    expect(await cron.json()).toEqual({ sent: 0, expired: 0, failed: 0 })
  })
})

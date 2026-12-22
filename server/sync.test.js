import { Database } from 'bun:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { createApi } from './api.js'
import { createSqliteBoardStore } from './boards.js'
import { createTaskSync } from '../src/composables/useTaskSync.js'
import { createTaskStore } from '../src/composables/useTasks.js'
import { createMemoryStorage, loadTasks } from '../src/utils/storage.js'

const input = { title: 'Tugas pengujian', course: 'Basis Data', deadline: '2099-04-03' }
const path = '/api/tasks'
let db, api

beforeEach(() => {
  db = new Database(':memory:')
  api = createApi(createSqliteBoardStore(db))
})
afterEach(() => db.close())

function browser({ weakEtags = false } = {}) {
  let cookie
  return async (pathname = path, options) => {
    const headers = new Headers(options?.headers)
    if (cookie) headers.set('Cookie', cookie)
    const response = await api(new Request(`https://tenggat.test${pathname}`, { ...options, headers }), pathname)
    cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie
    if (weakEtags && response.headers.has('etag')) response.headers.set('etag', `W/${response.headers.get('etag')}`)
    return response
  }
}

function connectStore(request, storage = createMemoryStorage()) {
  const store = createTaskStore(storage)
  return { store, sync: createTaskSync(store, request) }
}

describe('papan server', () => {
  it('memigrasikan tugas lokal sekali dan memuat tugas setelah aplikasi dibuka ulang', async () => {
    const storage = createMemoryStorage()
    createTaskStore(storage).addTask(input)
    const request = browser()
    const { sync } = connectStore(request, storage)
    await sync.connect()
    expect(sync.ready.value).toBe(true)
    const reopened = connectStore(request)
    await reopened.sync.connect()
    expect(reopened.store.tasks.value).toHaveLength(1)
    const id = reopened.store.tasks.value[0].id
    await reopened.sync.change('shiftStatus', id, 1)
    expect((await (await request()).json()).tasks[0].status).toBe('doing')

    await reopened.sync.change('clearAll')
    expect(loadTasks(storage)).toHaveLength(1)
    const staleCache = connectStore(request, storage)
    await staleCache.sync.connect()
    expect(staleCache.store.tasks.value).toEqual([])
  })

  it('menyimpan papan terpisah untuk setiap sesi peramban', async () => {
    const request = browser()
    const firstResponse = await request()
    expect(firstResponse.headers.get('set-cookie')).toMatch(/^__Host-tenggat_board=.*; HttpOnly; SameSite=Strict; Secure$/)
    const first = connectStore(request)
    await first.sync.connect()
    await first.sync.change('addTask', input)
    const second = connectStore(browser())
    await second.sync.connect()
    expect(first.store.tasks.value).toHaveLength(1)
    expect(second.store.tasks.value).toEqual([])
  })

  it('mempertahankan arsip saat dibuka kembali dan saat diekspor lalu diimpor', async () => {
    const request = browser()
    const { store, sync } = connectStore(request)
    await sync.connect()
    const { task } = await sync.change('addTask', input)
    expect(await sync.change('setArchived', task.id, true)).toBe(false)
    await sync.change('setStatus', task.id, 'done')
    const completedAt = store.completedTasks.value[0].completedAt
    expect(await sync.change('setArchived', task.id, true)).toBe(true)

    const reopened = connectStore(request)
    await reopened.sync.connect()
    expect(reopened.store.boardTasks.value).toEqual([])
    expect(reopened.store.completedTasks.value[0]).toMatchObject({ id: task.id, archived: true, completedAt })
    const imported = createTaskStore(createMemoryStorage())
    expect(imported.importJSON(reopened.store.exportJSON()).added).toBe(1)
    expect(imported.completedTasks.value[0].archived).toBe(true)

    expect(await reopened.sync.change('setArchived', task.id, false)).toBe(true)
    expect(reopened.store.columns.value.done[0]).toMatchObject({ id: task.id, completedAt })
    expect((await (await request()).json()).tasks[0].archived).toBeUndefined()
  })

  it('memuat versi terbaru ketika tab lama mencoba menimpa perubahan', async () => {
    const request = browser()
    const first = connectStore(request)
    const second = connectStore(request)
    await first.sync.connect()
    await second.sync.connect()
    await first.sync.change('addTask', input)
    await expect(second.sync.change('addTask', { ...input, title: 'Dari tab kedua' })).rejects.toThrow('Data papan sudah berubah')
    expect(second.store.tasks.value.map((task) => task.title)).toEqual([input.title])
    await second.sync.change('addTask', { ...input, title: 'Dari tab kedua' })
    expect((await (await request()).json()).tasks).toHaveLength(2)
  })

  it('menyimpan hanya satu perubahan saat dua penulisan memakai versi yang sama', async () => {
    const request = browser()
    const version = (await request()).headers.get('etag')
    const save = (id) => request(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'If-Match': version },
      body: JSON.stringify([{ ...input, id }]),
    })
    const results = await Promise.all([save('satu'), save('dua')])
    expect(results.map((result) => result.status).sort()).toEqual([200, 412])
    expect((await (await request()).json()).tasks).toHaveLength(1)
  })

  it('tetap menyimpan dan mengubah tugas ketika proxy mengubah ETag menjadi weak', async () => {
    const request = browser({ weakEtags: true })
    const { store, sync } = connectStore(request)
    await sync.connect()
    await sync.change('addTask', input)
    await sync.change('shiftStatus', store.tasks.value[0].id, 1)
    expect((await (await request()).json()).tasks[0].status).toBe('doing')
  })

  it('mempertahankan cache dan mengizinkan coba lagi jika koneksi gagal saat menyimpan', async () => {
    const storage = createMemoryStorage()
    const request = browser()
    let offline = false
    const { store, sync } = connectStore((...args) => {
      if (offline) return Promise.reject(new TypeError('Network error'))
      return request(...args)
    }, storage)
    await sync.connect()
    offline = true
    await expect(sync.change('addTask', input)).rejects.toThrow('Server tugas tidak dapat dihubungi')
    expect(store.tasks.value).toEqual([])
    expect(loadTasks(storage)).toEqual([])
    offline = false
    await sync.change('addTask', input)
    expect(loadTasks(storage)).toHaveLength(1)
  })

  it('menolak data tugas tidak valid tanpa mengubah versi papan', async () => {
    const request = browser()
    const version = (await request()).headers.get('etag')
    const response = await request(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'If-Match': version },
      body: JSON.stringify([{ ...input, id: 'tugas-1', status: 'salah' }]),
    })
    expect(response.status).toBe(422)
    expect((await request()).headers.get('etag')).toBe(version)
  })
})

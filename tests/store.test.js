import { beforeEach, describe, expect, it } from 'vitest'
import { createTaskStore } from '../src/composables/useTasks.js'
import { createMemoryStorage, STORAGE_KEY } from '../src/utils/storage.js'
import { toISODate } from '../src/utils/dates.js'

let storage
let store
const inDays = (n) => {
  const d = new Date()
  return toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))
}
const make = (over = {}) => ({ title: 'Tugas contoh', course: 'Basis Data', deadline: inDays(3), priority: 'sedang', ...over })

beforeEach(() => {
  storage = createMemoryStorage()
  store = createTaskStore(storage)
})

describe('createTaskStore', () => {
  it('menambah tugas valid dan menyimpannya ke storage', () => {
    const r = store.addTask(make())
    expect(r.ok).toBe(true)
    expect(store.tasks.value).toHaveLength(1)
    expect(JSON.parse(storage.getItem(STORAGE_KEY))).toHaveLength(1)
  })
  it('menolak tugas tidak valid tanpa mengubah data', () => {
    const r = store.addTask(make({ title: '' }))
    expect(r.ok).toBe(false)
    expect(r.errors.title).toBeDefined()
    expect(store.tasks.value).toHaveLength(0)
  })
  it('memuat ulang data dari storage dan membuang entri rusak', () => {
    store.addTask(make())
    storage.setItem(STORAGE_KEY, JSON.stringify([...JSON.parse(storage.getItem(STORAGE_KEY)), { title: 1 }, null]))
    expect(createTaskStore(storage).tasks.value).toHaveLength(1)
  })
  it('tidak crash bila isi storage bukan JSON', () => {
    storage.setItem(STORAGE_KEY, '{rusak')
    expect(createTaskStore(storage).tasks.value).toEqual([])
  })
  it('mengubah dan menghapus tugas', () => {
    const { task } = store.addTask(make())
    expect(store.updateTask(task.id, { ...task, title: 'Judul baru' }).ok).toBe(true)
    expect(store.tasks.value[0].title).toBe('Judul baru')
    expect(store.removeTask(task.id)).toBe(true)
    expect(store.removeTask(task.id)).toBe(false)
  })
  it('menggeser status dan mencatat waktu selesai', () => {
    const { task } = store.addTask(make())
    store.shiftStatus(task.id, 1)
    expect(store.tasks.value[0].status).toBe('doing')
    store.shiftStatus(task.id, 1)
    expect(store.tasks.value[0].status).toBe('done')
    expect(store.tasks.value[0].completedAt).toBeTypeOf('number')
    expect(store.shiftStatus(task.id, 1)).toBe(false)
    store.shiftStatus(task.id, -1)
    expect(store.tasks.value[0].completedAt).toBeNull()
  })
  it('menyaring dan mengurutkan', () => {
    store.addTask(make({ title: 'Alpha tugas', course: 'Basis Data', deadline: inDays(5), priority: 'rendah' }))
    store.addTask(make({ title: 'Beta tugas', course: 'Jaringan', deadline: inDays(1), priority: 'tinggi' }))
    expect(store.filteredTasks.value.map((t) => t.title)).toEqual(['Beta tugas', 'Alpha tugas'])
    store.filters.course = 'Basis Data'
    expect(store.filteredTasks.value).toHaveLength(1)
    store.resetFilters()
    store.filters.query = 'beta'
    expect(store.filteredTasks.value[0].title).toBe('Beta tugas')
    store.filters.query = 'tidak-ada'
    expect(store.filteredTasks.value).toHaveLength(0)
  })
  it('menghitung statistik', () => {
    store.loadSamples()
    const s = store.stats.value
    expect(s.total).toBe(5)
    expect(s.done).toBe(1)
    expect(s.overdue).toBe(1)
    expect(s.dueSoon).toBe(1)
    expect(s.progress).toBe(20)
  })
  it('mengurutkan jam pada tanggal yang sama dan menandai keterlambatan sesuai WIB', () => {
    store.today.value = new Date('2030-04-02T18:15:00Z')
    const deadline = '2030-04-03'
    store.addTask(make({ deadline, title: 'Tanpa jam' }))
    store.addTask(make({ deadline, title: 'Belum lewat', deadlineTime: '01:16' }))
    store.addTask(make({ deadline, title: 'Sudah lewat', deadlineTime: '01:15' }))
    expect(store.filteredTasks.value.map((task) => task.title)).toEqual(['Sudah lewat', 'Belum lewat', 'Tanpa jam'])
    expect(store.stats.value).toMatchObject({ overdue: 1, dueSoon: 2 })
    expect(store.addTask(make({ deadline, deadlineTime: '24:00' })).ok).toBe(false)

    const other = createTaskStore(createMemoryStorage())
    other.importJSON(store.exportJSON())
    expect(other.tasks.value.map((task) => task.deadlineTime)).toEqual(['', '01:16', '01:15'])
  })
  it('ekspor lalu impor ke store lain berhasil, duplikat dilewati', () => {
    store.loadSamples()
    const json = store.exportJSON()
    const other = createTaskStore(createMemoryStorage())
    expect(other.importJSON(json)).toMatchObject({ ok: true, added: 5, duplicates: 0 })
    expect(other.importJSON(json)).toMatchObject({ ok: true, added: 0, duplicates: 5 })
  })
  it('impor menolak berkas rusak dan melewati entri tidak valid', () => {
    expect(store.importJSON('bukan json').ok).toBe(false)
    expect(store.importJSON('{"foo":1}').ok).toBe(false)
    expect(store.importJSON('').ok).toBe(false)
    const mixed = JSON.stringify([make(), { title: '' }])
    expect(store.importJSON(mixed)).toMatchObject({ ok: true, added: 1, skipped: 1 })
  })
})

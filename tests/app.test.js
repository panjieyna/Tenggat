import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import App from '../src/App.vue'
import { createTaskSync } from '../src/composables/useTaskSync.js'
import { useTasks } from '../src/composables/useTasks.js'
import { dateInJakarta } from '../src/utils/dates.js'

beforeEach(() => {
  window.localStorage.clear()
  useTasks().clearAll()
  useTasks().resetFilters()
})

describe('App (integrasi)', () => {
  it('menampilkan keadaan kosong lalu memuat contoh data ke tiga kolom', async () => {
    const w = mount(App, { attachTo: document.body })
    expect(w.text()).toContain('Papan masih kosong')
    await w.findAll('button').find((b) => b.text() === 'Muat contoh data').trigger('click')
    expect(w.findAll('.column')).toHaveLength(3)
    expect(w.findAll('.card')).toHaveLength(5)
    expect(w.text()).toContain('melewati tenggat')
    w.unmount()
  })

  it('alur lengkap: tambah tugas, tandai selesai, kembalikan ke kolom awal, dan hapus', async () => {
    const w = mount(App, { attachTo: document.body })
    await w.findAll('button').find((b) => b.text() === 'Tambah tugas').trigger('click')
    const iso = dateInJakarta(new Date(Date.now() + 86_400_000))
    await w.find('#f-title').setValue('Uji integrasi')
    await w.find('#f-course').setValue('Rekayasa Perangkat Lunak')
    await w.find('#f-deadline').setValue(iso)
    await w.find('#f-deadline-time').setValue('23:59')
    await w.find('form.form').trigger('submit')
    await flushPromises()
    expect(w.findAll('.card')).toHaveLength(1)
    expect(w.find('.column--todo').text()).toContain('Uji integrasi')
    expect(w.find('.card__due').text()).toContain('Besok')
    expect(w.get('.card__due time').attributes('datetime')).toBe(`${iso}T23:59+07:00`)

    await w.findAll('.text-btn').find((b) => b.text() === 'Ubah').trigger('click')
    expect(w.get('#f-deadline-time').element.value).toBe('23:59')
    await w.get('#f-deadline-time').setValue('')
    await w.get('form.form').trigger('submit')
    await flushPromises()
    expect(w.get('.card__due time').attributes('datetime')).toBe(iso)

    await w.findAll('.column--todo .card__status-actions button').find((b) => b.text() === 'Selesai').trigger('click')
    expect(w.find('.column--done .card').text()).toContain('Uji integrasi')
    expect(w.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('100')

    await w.findAll('.column--done .card__status-actions button').find((b) => b.text() === 'Akan dikerjakan').trigger('click')
    expect(w.find('.column--todo .card').text()).toContain('Uji integrasi')
    expect(w.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('0')

    await w.findAll('.text-btn').find((b) => b.text() === 'Hapus').trigger('click')
    expect(w.find('[role="dialog"]').text()).toContain('Hapus tugas?')
    await w.find('.btn--danger').trigger('click')
    expect(w.findAll('.card')).toHaveLength(0)
    w.unmount()
  })

  it('filter pencarian menyaring kartu dan menampilkan pesan bila tidak ada hasil', async () => {
    const store = useTasks()
    store.loadSamples()
    const w = mount(App, { attachTo: document.body })
    await w.find('#q').setValue('proposal')
    expect(w.findAll('.card')).toHaveLength(1)
    await w.find('#q').setValue('zzz-tidak-ada')
    expect(w.text()).toContain('Tidak ada tugas yang cocok')
    w.unmount()
  })

  it('menampilkan tugas yang selesai di riwayat serta bisa mengarsipkan dan mengembalikannya', async () => {
    const store = useTasks()
    const { task } = store.addTask({ title: 'Laporan kuliah', course: 'Basis Data', deadline: '2099-04-03' })
    const w = mount(App, { attachTo: document.body })
    const historyButton = w.get('header button[aria-haspopup="dialog"]')

    await historyButton.trigger('click')
    expect(w.get('[role="dialog"]').text()).toContain('Tugas yang ditandai selesai akan muncul di sini.')
    await w.get('[aria-label="Tutup"]').trigger('click')
    store.setStatus(task.id, 'done')

    await historyButton.trigger('click')
    expect(w.get('[role="dialog"]').text()).toContain('Laporan kuliah')
    await w.get('[aria-label="Arsipkan Laporan kuliah"]').trigger('click')
    expect(w.get('#board').text()).toContain('Semua tugas sudah diarsipkan')
    expect(w.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('100')
    expect(w.get('[role="dialog"]').text()).toContain('Laporan kuliah')

    await w.get('[aria-label="Kembalikan ke papan Laporan kuliah"]').trigger('click')
    expect(w.get('.column--done').text()).toContain('Laporan kuliah')
    w.unmount()
  })

  it('menghapus satu tugas yang diarsipkan setelah konfirmasi dan kembali ke riwayat', async () => {
    const store = useTasks()
    const { task } = store.addTask({ title: 'Laporan arsip', course: 'Basis Data', deadline: '2099-04-03', status: 'done' })
    store.setArchived(task.id, true)
    store.addTask({ title: 'Laporan lain', course: 'Basis Data', deadline: '2099-04-04', status: 'done' })
    const w = mount(App, { attachTo: document.body })

    await w.get('header button[aria-haspopup="dialog"]').trigger('click')
    await w.get('[aria-label="Hapus Laporan arsip"]').trigger('click')
    expect(w.findAll('[role="dialog"]')).toHaveLength(1)
    expect(w.get('[role="dialog"]').text()).toContain('Laporan arsip')
    expect(store.tasks.value).toHaveLength(2)

    await w.get('.modal__actions .btn--ghost').trigger('click')
    await w.get('[role="dialog"][aria-label="Riwayat tugas"]').get('[aria-label="Hapus Laporan arsip"]').trigger('click')
    await w.get('.btn--danger').trigger('click')
    await flushPromises()

    const history = w.get('[role="dialog"][aria-label="Riwayat tugas"]')
    expect(history.text()).toContain('Laporan lain')
    expect(history.text()).not.toContain('Laporan arsip')
    expect(store.tasks.value.map((item) => item.title)).toEqual(['Laporan lain'])
    w.unmount()
  })

  it('menunggu konfirmasi server sebelum menampilkan data baru', async () => {
    let confirmSave
    const sync = createTaskSync(useTasks(), async (path, options) => {
      expect(path).toBe('/api/tasks')
      if (options.method !== 'PUT') {
        return Response.json({ tasks: [], initialized: false }, { headers: { ETag: '"1"' } })
      }
      expect(options.headers['If-Match']).toBe('"1"')
      return new Promise((resolve) => {
        confirmSave = () => resolve(Response.json({ tasks: JSON.parse(options.body) }, { headers: { ETag: '"2"' } }))
      })
    })
    const w = mount(App, { props: { sync }, attachTo: document.body })
    await flushPromises()
    await w.findAll('button').find((b) => b.text() === 'Muat contoh data').trigger('click')
    expect(w.findAll('.card')).toHaveLength(0)
    confirmSave()
    await flushPromises()
    expect(w.findAll('.card')).toHaveLength(5)
    expect(w.text()).toContain('Papan tersimpan di server')
    w.unmount()
  })
})

import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import TaskCard from '../src/components/TaskCard.vue'
import TaskForm from '../src/components/TaskForm.vue'
import SummaryPanel from '../src/components/SummaryPanel.vue'

const today = new Date(2026, 9, 17)
const task = { id: 'a1', title: 'Laporan', course: 'Basis Data', description: '', deadline: '2026-10-15', priority: 'tinggi', status: 'doing' }

describe('TaskCard', () => {
  it('menampilkan label terlambat dan nada overdue', () => {
    const w = mount(TaskCard, { props: { task, today } })
    expect(w.text()).toContain('Terlambat 2 hari')
    expect(w.classes()).toContain('card--overdue')
  })
  it('menampilkan "Selesai" untuk tugas selesai', () => {
    const w = mount(TaskCard, { props: { task: { ...task, status: 'done' }, today } })
    expect(w.text()).toContain('Selesai')
    expect(w.classes()).toContain('card--done')
  })
  it('memancarkan tujuan status dan tindakan hapus', async () => {
    const w = mount(TaskCard, { props: { task, today } })
    await w.findAll('.card__status-actions button').find((button) => button.text() === 'Selesai').trigger('click')
    expect(w.emitted('change-status')).toEqual([['done']])
    await w.findAll('.text-btn')[1].trigger('click')
    expect(w.emitted('remove')).toHaveLength(1)
  })
  it.each([
    ['todo', ['Sedang dikerjakan', 'Selesai'], ['doing', 'done']],
    ['doing', ['Akan dikerjakan', 'Selesai'], ['todo', 'done']],
    ['done', ['Akan dikerjakan', 'Sedang dikerjakan'], ['todo', 'doing']],
  ])('menampilkan dua tujuan langsung dari status %s', async (status, labels, destinations) => {
    const w = mount(TaskCard, { props: { task: { ...task, status }, today } })
    const buttons = w.findAll('.card__status-actions button')
    expect(buttons.map((button) => button.text())).toEqual(labels)
    for (const button of buttons) await button.trigger('click')
    expect(w.emitted('change-status')).toEqual(destinations.map((destination) => [destination]))
  })
  it('menonaktifkan tindakan status ketika perubahan belum bisa disimpan', () => {
    const w = mount(TaskCard, { props: { task: { ...task, status: 'todo' }, today, disabled: true } })
    expect(w.findAll('.card__status-actions button').every((button) => button.element.disabled)).toBe(true)
  })
})

describe('TaskForm', () => {
  it('menampilkan pesan galat dan tidak menyimpan saat input kosong', async () => {
    const w = mount(TaskForm, { props: { today }, attachTo: document.body })
    await w.find('form').trigger('submit')
    expect(w.emitted('save')).toBeUndefined()
    expect(w.text()).toContain('Judul tugas wajib diisi.')
    expect(w.text()).toContain('Mata kuliah wajib diisi.')
    expect(w.text()).toContain('Tenggat wajib diisi.')
    w.unmount()
  })
  it('memancarkan save dengan data bersih saat valid', async () => {
    const w = mount(TaskForm, { props: { today }, attachTo: document.body })
    await w.find('#f-title').setValue('  Proposal PABWE ')
    await w.find('#f-course').setValue('Pengembangan Aplikasi Berbasis Web')
    await w.find('#f-deadline').setValue('2026-10-24')
    await w.find('form').trigger('submit')
    const [payload] = w.emitted('save')[0]
    expect(payload.value.title).toBe('Proposal PABWE')
    expect(payload.id).toBeNull()
    w.unmount()
  })
  it('menghapus pesan galat otomatis setelah kolom diperbaiki', async () => {
    const w = mount(TaskForm, { props: { today }, attachTo: document.body })
    await w.find('form').trigger('submit')
    expect(w.text()).toContain('Judul tugas wajib diisi.')
    await w.find('#f-title').setValue('Proposal PABWE')
    expect(w.text()).not.toContain('Judul tugas wajib diisi.')
    expect(w.text()).toContain('Mata kuliah wajib diisi.')
    w.unmount()
  })
  it('menutup dengan tombol Escape', async () => {
    const w = mount(TaskForm, { props: { today }, attachTo: document.body })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
  })
})

describe('SummaryPanel', () => {
  const stats = (o) => ({ total: 4, done: 1, active: 3, overdue: 0, dueSoon: 0, progress: 25, ...o })
  it('memilih kalimat ringkasan sesuai kondisi', () => {
    expect(mount(SummaryPanel, { props: { stats: stats({ total: 0, active: 0, done: 0, progress: 0 }), today } }).text()).toContain('Belum ada tugas')
    expect(mount(SummaryPanel, { props: { stats: stats({ overdue: 2 }), today } }).text()).toContain('2 tugas melewati tenggat')
    expect(mount(SummaryPanel, { props: { stats: stats({ dueSoon: 1 }), today } }).text()).toContain('1 tugas jatuh tempo')
    expect(mount(SummaryPanel, { props: { stats: stats({ active: 0, done: 4, progress: 100 }), today } }).text()).toContain('Semua tugas sudah selesai')
  })
})

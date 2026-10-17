import { describe, expect, it } from 'vitest'
import { validateTask } from '../src/utils/validators.js'

const today = new Date(2026, 9, 17)
const base = { title: 'Laporan praktikum', course: 'Basis Data', deadline: '2026-10-20', priority: 'sedang' }

describe('validateTask', () => {
  it('menerima input yang valid dan merapikan spasi', () => {
    const r = validateTask({ ...base, title: '  Laporan   praktikum  ' }, { today })
    expect(r.valid).toBe(true)
    expect(r.value.title).toBe('Laporan praktikum')
    expect(r.value.status).toBe('todo')
  })
  it('menolak judul kosong, terlalu pendek, dan terlalu panjang', () => {
    expect(validateTask({ ...base, title: '   ' }, { today }).errors.title).toMatch(/wajib/)
    expect(validateTask({ ...base, title: 'ab' }, { today }).errors.title).toMatch(/minimal/)
    expect(validateTask({ ...base, title: 'a'.repeat(81) }, { today }).errors.title).toMatch(/maksimal/)
  })
  it('menolak mata kuliah kosong', () => {
    expect(validateTask({ ...base, course: '' }, { today }).errors.course).toBeDefined()
  })
  it('menolak tenggat kosong, tidak valid, dan masa lalu untuk tugas baru', () => {
    expect(validateTask({ ...base, deadline: '' }, { today }).errors.deadline).toMatch(/wajib/)
    expect(validateTask({ ...base, deadline: '2026-13-01' }, { today }).errors.deadline).toMatch(/tidak valid/)
    expect(validateTask({ ...base, deadline: '2026-10-16' }, { today }).errors.deadline).toMatch(/sebelum hari ini/)
  })
  it('mengizinkan tenggat lampau saat mengubah tugas lama', () => {
    expect(validateTask({ ...base, deadline: '2026-10-01' }, { today, isNew: false }).valid).toBe(true)
  })
  it('menolak prioritas, status, dan catatan yang tidak sah', () => {
    const r = validateTask({ ...base, priority: 'darurat', status: 'batal', description: 'x'.repeat(301) }, { today })
    expect(r.errors).toHaveProperty('priority')
    expect(r.errors).toHaveProperty('status')
    expect(r.errors).toHaveProperty('description')
  })
  it('tidak melempar galat untuk input bukan string', () => {
    expect(validateTask({ title: 123, course: null, deadline: 5 }, { today }).valid).toBe(false)
  })
})

import { daysUntil, isDeadlineTime, parseISODate } from './dates.js'

export const LIMITS = {
  title: { min: 3, max: 80 },
  course: { min: 2, max: 40 },
  description: { max: 300 },
}
export const PRIORITIES = ['rendah', 'sedang', 'tinggi']
export const STATUSES = ['todo', 'doing', 'done']

export const PRIORITY_LABEL = { rendah: 'Rendah', sedang: 'Sedang', tinggi: 'Tinggi' }
export const STATUS_LABEL = { todo: 'Akan dikerjakan', doing: 'Sedang dikerjakan', done: 'Selesai' }

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')

/**
 * Memvalidasi dan membersihkan input tugas.
 * @returns {{ valid: boolean, errors: Record<string,string>, value: object }}
 */
export function validateTask(input = {}, { isNew = true, today = new Date() } = {}) {
  const errors = {}
  const title = clean(input.title)
  const course = clean(input.course)
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  const priority = input.priority ?? 'sedang'
  const status = input.status ?? 'todo'
  const deadline = input.deadline ?? ''
  const deadlineTime = input.deadlineTime ?? ''

  if (!title) errors.title = 'Judul tugas wajib diisi.'
  else if (title.length < LIMITS.title.min) errors.title = `Judul minimal ${LIMITS.title.min} karakter.`
  else if (title.length > LIMITS.title.max) errors.title = `Judul maksimal ${LIMITS.title.max} karakter.`

  if (!course) errors.course = 'Mata kuliah wajib diisi.'
  else if (course.length < LIMITS.course.min) errors.course = `Nama mata kuliah minimal ${LIMITS.course.min} karakter.`
  else if (course.length > LIMITS.course.max) errors.course = `Nama mata kuliah maksimal ${LIMITS.course.max} karakter.`

  if (description.length > LIMITS.description.max) {
    errors.description = `Catatan maksimal ${LIMITS.description.max} karakter.`
  }

  if (!deadline) errors.deadline = 'Tenggat wajib diisi.'
  else if (!parseISODate(deadline)) errors.deadline = 'Format tanggal tidak valid.'
  else if (isNew && daysUntil(deadline, today) < 0) errors.deadline = 'Tenggat tugas baru tidak boleh sebelum hari ini.'
  if (deadlineTime !== '' && !isDeadlineTime(deadlineTime)) errors.deadlineTime = 'Gunakan jam yang valid (JJ:MM).'

  if (!PRIORITIES.includes(priority)) errors.priority = 'Prioritas tidak dikenal.'
  if (!STATUSES.includes(status)) errors.status = 'Status tidak dikenal.'

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    value: { title, course, description, deadline, deadlineTime, priority, status },
  }
}

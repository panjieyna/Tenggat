// Utilitas tanggal. Seluruh tenggat disimpan sebagai string "YYYY-MM-DD"
// (tanggal lokal) agar tidak terpengaruh pergeseran zona waktu.

const MS_PER_DAY = 86_400_000

export function toISODate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Mengurai "YYYY-MM-DD" menjadi Date lokal; mengembalikan null jika tidak valid. */
export function parseISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const sameDay = date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
  return sameDay ? date : null
}

/** Selisih hari antara tenggat dan hari ini (negatif = sudah lewat). */
export function daysUntil(deadline, today = new Date()) {
  const target = parseISODate(deadline)
  if (!target) return null
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((target - base) / MS_PER_DAY)
}

export function describeDeadline(days) {
  if (days === null || days === undefined) return 'Tanpa tenggat'
  if (days < 0) return `Terlambat ${Math.abs(days)} hari`
  if (days === 0) return 'Hari ini'
  if (days === 1) return 'Besok'
  return `${days} hari lagi`
}

/** Nada visual tenggat: done | overdue | soon | normal. */
export function deadlineTone(days, status) {
  if (status === 'done') return 'done'
  if (days === null || days === undefined) return 'normal'
  if (days < 0) return 'overdue'
  if (days <= 2) return 'soon'
  return 'normal'
}

export function formatDateID(value) {
  const date = parseISODate(value)
  if (!date) return '-'
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

export function formatLongDateID(date = new Date()) {
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}

const MS_PER_DAY = 86_400_000
const timeZone = 'Asia/Jakarta'
const jakartaDate = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' })
const jakartaTime = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const shortDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
const longDate = new Intl.DateTimeFormat('id-ID', { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export const dateInJakarta = (date) => jakartaDate.format(date)
export const timeInJakarta = (date) => jakartaTime.format(date)
export const isDeadlineTime = (time) => typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)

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

/** Selisih tanggal kalender di WIB, tanpa memperhitungkan jam. */
export function daysUntil(deadline, today = new Date()) {
  if (!parseISODate(deadline)) return null
  return (Date.parse(deadline) - Date.parse(dateInJakarta(today))) / MS_PER_DAY
}

export function isDeadlineOverdue(days, time, now) {
  return days < 0 || (days === 0 && !!time && time <= timeInJakarta(now))
}

export function compareDeadlines(a, b) {
  return a.deadline.localeCompare(b.deadline)
    || (a.deadlineTime || '24:00').localeCompare(b.deadlineTime || '24:00')
}

export function describeDeadline(days, overdue = days < 0) {
  if (days === null || days === undefined) return 'Tanpa tenggat'
  if (days < 0) return `Terlambat ${Math.abs(days)} hari`
  if (overdue) return 'Terlambat'
  if (days === 0) return 'Hari ini'
  if (days === 1) return 'Besok'
  return `${days} hari lagi`
}

/** Nada visual tenggat: done | overdue | soon | normal. */
export function deadlineTone(days, status, overdue = days < 0) {
  if (status === 'done') return 'done'
  if (days === null || days === undefined) return 'normal'
  if (overdue) return 'overdue'
  if (days <= 2) return 'soon'
  return 'normal'
}

export function formatDateID(value) {
  const date = parseISODate(value)
  if (!date) return '-'
  return shortDate.format(date)
}

export function formatDeadlineID(task) {
  const date = formatDateID(task.deadline)
  return task.deadlineTime ? `${date} · ${task.deadlineTime} WIB` : date
}

export function formatLongDateID(date = new Date()) {
  return longDate.format(date)
}

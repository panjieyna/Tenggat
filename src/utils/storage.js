import { validateTask } from './validators.js'

export const STORAGE_KEY = 'tenggat:tasks:v1'
export const MAX_IMPORT_BYTES = 1_000_000

/** Penyimpanan di memori; dipakai bila localStorage tidak tersedia (mode privat, pengujian). */
export function createMemoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => void data.set(key, String(value)),
    removeItem: (key) => void data.delete(key),
  }
}

export function getBrowserStorage() {
  try {
    const probe = '__tenggat_probe__'
    window.localStorage.setItem(probe, '1')
    window.localStorage.removeItem(probe)
    return window.localStorage
  } catch {
    return createMemoryStorage()
  }
}

/** Mengubah objek mentah menjadi tugas valid, atau null bila tidak layak dipakai. */
export function normalizeTask(raw) {
  if (!raw || typeof raw !== 'object') return null
  const { valid, value } = validateTask(raw, { isNew: false })
  if (!valid) return null
  const createdAt = Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now()
  const completedAt = value.status === 'done' && Number.isFinite(raw.completedAt) ? raw.completedAt : null
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : null,
    ...value,
    createdAt,
    completedAt,
    ...(value.status === 'done' && raw.archived === true ? { archived: true } : {}),
  }
}

export function loadTasks(storage) {
  try {
    const text = storage.getItem(STORAGE_KEY)
    if (!text) return []
    const parsed = JSON.parse(text)
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalizeTask).filter(Boolean)
  } catch {
    return []
  }
}

export function saveTasks(storage, tasks) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(tasks))
    return true
  } catch {
    return false
  }
}

/** Mengurai berkas impor JSON. Mengembalikan { tasks, skipped, error }. */
export function parseImport(text) {
  if (typeof text !== 'string' || !text.trim()) return { tasks: [], skipped: 0, error: 'Berkas kosong.' }
  if (text.length > MAX_IMPORT_BYTES) return { tasks: [], skipped: 0, error: 'Berkas terlalu besar (maksimal 1 MB).' }
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return { tasks: [], skipped: 0, error: 'Berkas bukan JSON yang valid.' }
  }
  const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.tasks) ? parsed.tasks : null
  if (!list) return { tasks: [], skipped: 0, error: 'Struktur berkas tidak dikenali. Gunakan berkas hasil ekspor Tenggat.' }
  const tasks = list.map(normalizeTask).filter(Boolean)
  return { tasks, skipped: list.length - tasks.length, error: null }
}

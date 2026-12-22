import { computed, reactive, ref } from 'vue'
import { compareDeadlines, daysUntil, isDeadlineOverdue } from '../utils/dates.js'
import { getBrowserStorage, loadTasks, parseImport, saveTasks } from '../utils/storage.js'
import { buildSampleTasks } from '../utils/samples.js'
import { validateTask } from '../utils/validators.js'

const PRIORITY_WEIGHT = { tinggi: 0, sedang: 1, rendah: 2 }
export const COLUMNS = ['todo', 'doing', 'done']

const makeId = () =>
  globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `t-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

/**
 * Membuat store tugas. Dibuat sebagai fungsi agar mudah diuji dengan
 * penyimpanan palsu; aplikasi memakai satu instans lewat useTasks().
 */
export function createTaskStore(storage = getBrowserStorage(), initialTasks = loadTasks(storage)) {
  const tasks = ref(
    initialTasks.map((task) => task.id ? task : { ...task, id: makeId() }),
  )
  const today = ref(new Date())
  const filters = reactive({ query: '', course: '', priority: '', sort: 'deadline' })
  const lastSaveFailed = ref(false)

  const persist = () => {
    lastSaveFailed.value = !saveTasks(storage, tasks.value)
  }

  function replaceTasks(nextTasks) {
    tasks.value = nextTasks
    persist()
  }

  const refreshToday = () => {
    today.value = new Date()
  }

  const boardTasks = computed(() => tasks.value.filter((task) => !task.archived))
  const completedTasks = computed(() => tasks.value.filter((task) => task.status === 'done').sort((a, b) =>
    (b.completedAt ?? 0) - (a.completedAt ?? 0) || b.createdAt - a.createdAt,
  ))
  const courses = computed(() => [...new Set(tasks.value.map((t) => t.course))].sort((a, b) => a.localeCompare(b, 'id')))

  const filteredTasks = computed(() => {
    const q = filters.query.trim().toLowerCase()
    const list = boardTasks.value.filter((t) => {
      if (filters.course && t.course !== filters.course) return false
      if (filters.priority && t.priority !== filters.priority) return false
      if (q && !`${t.title} ${t.course} ${t.description}`.toLowerCase().includes(q)) return false
      return true
    })
    const sorters = {
      deadline: (a, b) => compareDeadlines(a, b) || PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority],
      priority: (a, b) => PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority] || compareDeadlines(a, b),
      newest: (a, b) => b.createdAt - a.createdAt,
    }
    return [...list].sort(sorters[filters.sort] ?? sorters.deadline)
  })

  const columns = computed(() =>
    Object.fromEntries(COLUMNS.map((status) => [status, filteredTasks.value.filter((t) => t.status === status)])),
  )

  const stats = computed(() => {
    const all = tasks.value
    const active = all.filter((t) => t.status !== 'done')
    let overdue = 0
    let dueSoon = 0
    for (const task of active) {
      const days = daysUntil(task.deadline, today.value)
      if (isDeadlineOverdue(days, task.deadlineTime, today.value)) overdue += 1
      else if (days !== null && days <= 3) dueSoon += 1
    }
    const done = all.length - active.length
    return {
      total: all.length,
      done,
      active: active.length,
      overdue,
      dueSoon,
      progress: all.length ? Math.round((done / all.length) * 100) : 0,
    }
  })

  function addTask(input) {
    const result = validateTask(input, { isNew: true, today: today.value })
    if (!result.valid) return { ok: false, errors: result.errors }
    const task = {
      id: makeId(),
      ...result.value,
      createdAt: Date.now(),
      completedAt: result.value.status === 'done' ? Date.now() : null,
    }
    tasks.value.push(task)
    persist()
    return { ok: true, task }
  }

  function updateTask(id, input) {
    const index = tasks.value.findIndex((t) => t.id === id)
    if (index === -1) return { ok: false, errors: { _: 'Tugas tidak ditemukan.' } }
    const result = validateTask(input, { isNew: false, today: today.value })
    if (!result.valid) return { ok: false, errors: result.errors }
    const prev = tasks.value[index]
    const completedAt =
      result.value.status === 'done' ? (prev.status === 'done' ? prev.completedAt : Date.now()) : null
    const task = { ...prev, ...result.value, completedAt }
    if (task.status !== 'done') delete task.archived
    tasks.value[index] = task
    persist()
    return { ok: true, task: tasks.value[index] }
  }

  function setArchived(id, archived) {
    const index = tasks.value.findIndex((task) => task.id === id)
    const previous = tasks.value[index]
    if (previous?.status !== 'done' || !!previous.archived === archived) return false

    const task = { ...previous }
    if (archived) task.archived = true
    else delete task.archived
    tasks.value[index] = task
    persist()
    return true
  }

  function removeTask(id) {
    const before = tasks.value.length
    tasks.value = tasks.value.filter((t) => t.id !== id)
    if (tasks.value.length === before) return false
    persist()
    return true
  }

  function setStatus(id, status) {
    const task = tasks.value.find((t) => t.id === id)
    if (!task || !COLUMNS.includes(status) || task.status === status) return false
    return updateTask(id, { ...task, status }).ok
  }

  /** Geser tugas satu kolom: direction -1 (mundur) atau 1 (maju). */
  function shiftStatus(id, direction) {
    const task = tasks.value.find((t) => t.id === id)
    if (!task) return false
    const next = COLUMNS[COLUMNS.indexOf(task.status) + direction]
    return next ? setStatus(id, next) : false
  }

  function exportJSON() {
    return JSON.stringify({ app: 'tenggat', version: 1, exportedAt: new Date().toISOString(), tasks: tasks.value }, null, 2)
  }

  function importJSON(text) {
    const { tasks: incoming, skipped, error } = parseImport(text)
    if (error) return { ok: false, error }
    const known = new Set(tasks.value.map((t) => t.id))
    let added = 0
    let duplicates = 0
    for (const item of incoming) {
      if (item.id && known.has(item.id)) {
        duplicates += 1
        continue
      }
      const id = item.id ?? makeId()
      known.add(id)
      tasks.value.push({ ...item, id })
      added += 1
    }
    if (added) persist()
    return { ok: true, added, skipped, duplicates }
  }

  function loadSamples() {
    for (const sample of buildSampleTasks(today.value)) {
      tasks.value.push({
        id: makeId(),
        ...sample,
        createdAt: Date.now(),
        completedAt: sample.status === 'done' ? Date.now() : null,
      })
    }
    persist()
  }

  function clearAll() {
    replaceTasks([])
    return true
  }

  function resetFilters() {
    Object.assign(filters, { query: '', course: '', priority: '', sort: 'deadline' })
  }

  return {
    tasks, today, filters, courses, boardTasks, completedTasks, filteredTasks, columns, stats, lastSaveFailed,
    addTask, updateTask, removeTask, setStatus, shiftStatus, setArchived,
    exportJSON, importJSON, loadSamples, clearAll, resetFilters, refreshToday, replaceTasks,
  }
}

let shared
export function useTasks() {
  if (!shared) shared = createTaskStore()
  return shared
}

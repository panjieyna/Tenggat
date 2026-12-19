import { ref } from 'vue'
import { createMemoryStorage } from '../utils/storage.js'
import { createTaskStore } from './useTasks.js'

const CONNECTION_ERROR = 'Server tugas tidak dapat dihubungi. Coba lagi.'

export function createTaskSync(store, fetchBoard = fetch) {
  const ready = ref(false)
  const busy = ref(false)
  const loadError = ref('')
  let version

  async function requestBoard(options) {
    const response = await fetchBoard('/api/tasks', { ...options, signal: AbortSignal.timeout(10_000) })
    const body = await response.json().catch(() => null)
    if (!response.ok) {
      const fallback = response.status === 413 ? 'Ukuran papan melebihi batas penyimpanan.' : CONNECTION_ERROR
      const message = body?.error ?? fallback
      throw Object.assign(new Error(message), { status: response.status })
    }
    // Proxy dapat mengubah ETag menjadi weak saat mengompresi respons.
    const boardVersion = body?.version ?? response.headers.get('etag')
    if (typeof boardVersion !== 'string' || !boardVersion || !Array.isArray(body?.tasks)) throw new Error(CONNECTION_ERROR)
    return { ...body, version: boardVersion }
  }

  function saveBoard(tasks, boardVersion) {
    return requestBoard({
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'If-Match': boardVersion },
      body: JSON.stringify(tasks),
    })
  }

  function applyBoard(board) {
    store.replaceTasks(board.tasks)
    version = board.version
    ready.value = true
  }

  async function connect() {
    if (busy.value) return
    busy.value = true
    loadError.value = ''
    try {
      let board = await requestBoard()
      if (!board.initialized && store.tasks.value.length) {
        board = await saveBoard(store.tasks.value, board.version)
      }
      applyBoard(board)
    } catch (error) {
      ready.value = false
      loadError.value = error.status ? error.message : CONNECTION_ERROR
    } finally {
      busy.value = false
    }
  }

  async function change(action, ...args) {
    if (!ready.value || busy.value) return
    const before = store.tasks.value
    // Jalankan validasi dan perubahan yang sama, lalu terapkan setelah server menyimpan.
    const draft = createTaskStore(createMemoryStorage(), before)
    draft.today.value = store.today.value
    const result = draft[action](...args)
    const tasks = draft.tasks.value
    if (tasks.length === before.length && tasks.every((task, index) => task === before[index])) return result

    busy.value = true
    try {
      applyBoard(await saveBoard(tasks, version))
      return result
    } catch (error) {
      if (error.status === 412) {
        try {
          applyBoard(await requestBoard())
        } catch {
          ready.value = false
          loadError.value = CONNECTION_ERROR
        }
      }
      throw new Error(error.status ? error.message : CONNECTION_ERROR)
    } finally {
      busy.value = false
    }
  }

  return { ready, busy, loadError, connect, change }
}

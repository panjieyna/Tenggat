<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useTasks, COLUMNS } from './composables/useTasks.js'
import { useTheme } from './composables/useTheme.js'
import { MAX_IMPORT_BYTES } from './utils/storage.js'
import ConfirmDialog from './components/ConfirmDialog.vue'
import FilterBar from './components/FilterBar.vue'
import SummaryPanel from './components/SummaryPanel.vue'
import TaskColumn from './components/TaskColumn.vue'
import TaskForm from './components/TaskForm.vue'
import TaskHistory from './components/TaskHistory.vue'

const props = defineProps({ sync: { type: Object, default: null } })
const store = useTasks()
const { theme, toggle: toggleTheme } = useTheme()

const formTask = ref(null)
const showForm = ref(false)
const showHistory = ref(false)
const pendingDelete = ref(null)
const confirmClear = ref(false)
const fileInput = ref(null)
const toasts = ref([])
let timer
let toastId = 0

const filtersActive = computed(() => !!(store.filters.query || store.filters.course || store.filters.priority))
const isEmpty = computed(() => store.tasks.value.length === 0)
const hasBoardTasks = computed(() => store.boardTasks.value.length > 0)
const noResults = computed(() => hasBoardTasks.value && store.filteredTasks.value.length === 0)
const canChange = computed(() => !props.sync || (props.sync.ready.value && !props.sync.busy.value))

function notify(text, kind = 'ok') {
  const id = ++toastId
  toasts.value.push({ id, text, kind })
  setTimeout(() => { toasts.value = toasts.value.filter((t) => t.id !== id) }, 4000)
}

function openCreate() {
  formTask.value = null
  showForm.value = true
}
function openEdit(task) {
  formTask.value = task
  showForm.value = true
}
async function changeTasks(action, ...args) {
  if (!canChange.value) return
  try {
    return props.sync ? await props.sync.change(action, ...args) : store[action](...args)
  } catch (error) {
    notify(error.message, 'error')
  }
}
async function handleSave({ id, value }) {
  const result = id ? await changeTasks('updateTask', id, value) : await changeTasks('addTask', value)
  if (!result) return
  if (!result.ok) {
    notify(Object.values(result.errors)[0] ?? 'Tugas gagal disimpan.', 'error')
    return
  }
  showForm.value = false
  notify(id ? 'Perubahan tugas disimpan.' : 'Tugas ditambahkan.')
}
function handleShift({ id, direction }) {
  return changeTasks('shiftStatus', id, direction)
}
function handleDrop({ id, status }) {
  return changeTasks('setStatus', id, status)
}
async function toggleArchived(task) {
  const archived = !task.archived
  if (await changeTasks('setArchived', task.id, archived)) {
    notify(archived ? 'Tugas diarsipkan.' : 'Tugas dikembalikan ke papan.')
  }
}
async function confirmRemove() {
  if (!pendingDelete.value) return
  const removed = await changeTasks('removeTask', pendingDelete.value.id)
  if (removed === undefined) return
  if (removed) notify('Tugas dihapus.')
  pendingDelete.value = null
}
async function confirmClearAll() {
  if (!await changeTasks('clearAll')) return
  confirmClear.value = false
  notify('Semua tugas dihapus.')
}

function exportData() {
  const blob = new Blob([store.exportJSON()], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `tenggat-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  notify('Data diekspor ke berkas JSON.')
}
async function onImportFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (file.size > MAX_IMPORT_BYTES) {
    notify('Berkas terlalu besar (maksimal 1 MB).', 'error')
    return
  }
  const result = await changeTasks('importJSON', await file.text())
  if (!result) return
  if (!result.ok) {
    notify(result.error, 'error')
    return
  }
  const extra = [result.skipped && `${result.skipped} tidak valid`, result.duplicates && `${result.duplicates} sudah ada`].filter(Boolean)
  notify(`${result.added} tugas diimpor${extra.length ? ` (${extra.join(', ')} dilewati)` : ''}.`, result.added ? 'ok' : 'error')
}

onMounted(() => {
  props.sync?.connect()
  timer = setInterval(store.refreshToday, 60_000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <a class="skip" href="#board">Lewati ke papan tugas</a>
  <header class="topbar">
    <div class="brand">
      <svg class="brand__mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" /><path d="M18 22h28M32 22v26" /><circle cx="48" cy="46" r="5" /></svg>
      <div>
        <h1 class="brand__name">Tenggat</h1>
        <p class="brand__tag">Pengelola tugas kuliah</p>
      </div>
    </div>
    <div class="topbar__actions">
      <button class="btn btn--ghost" type="button" aria-haspopup="dialog" @click="showHistory = true">Riwayat tugas</button>
      <button class="btn btn--ghost" type="button" :aria-pressed="theme === 'dark'" @click="toggleTheme">
        {{ theme === 'dark' ? 'Mode terang' : 'Mode gelap' }}
      </button>
      <button class="btn btn--ghost" type="button" :disabled="isEmpty" @click="exportData">Ekspor</button>
      <button class="btn btn--ghost" type="button" :disabled="!canChange" @click="fileInput.click()">Impor</button>
      <input ref="fileInput" class="visually-hidden" type="file" accept="application/json,.json" aria-label="Pilih berkas JSON untuk diimpor" @change="onImportFile" />
      <button class="btn btn--primary" type="button" :disabled="!canChange" @click="openCreate">Tambah tugas</button>
    </div>
  </header>

  <main class="page">
    <div v-if="sync?.loadError.value" class="banner">
      <p role="alert">{{ sync.loadError.value }}</p>
      <button class="btn btn--ghost" type="button" @click="sync.connect">Coba lagi</button>
    </div>
    <p v-else-if="sync && !sync.ready.value" class="muted" role="status">Memuat papan dari server…</p>
    <p v-if="store.lastSaveFailed.value" class="banner" role="alert">
      {{ sync ? 'Salinan lokal tidak dapat disimpan di peramban ini.' : 'Data tidak dapat disimpan di peramban ini. Ekspor data secara berkala agar tidak hilang.' }}
    </p>

    <SummaryPanel :stats="store.stats.value" :today="store.today.value" />

    <FilterBar :filters="store.filters" :courses="store.courses.value" :active="filtersActive" @reset="store.resetFilters" />

    <section v-if="isEmpty && (!sync || sync.ready.value)" id="board" class="empty" tabindex="-1">
      <h2>Papan masih kosong</h2>
      <p>Tambahkan tugas pertamamu, atau muat contoh data untuk melihat cara kerja aplikasi.</p>
      <div class="empty__actions">
        <button class="btn btn--primary" type="button" :disabled="!canChange" @click="openCreate">Tambah tugas</button>
        <button class="btn btn--ghost" type="button" :disabled="!canChange" @click="changeTasks('loadSamples')">Muat contoh data</button>
      </div>
    </section>

    <template v-else-if="!isEmpty">
      <p v-if="noResults" class="no-results" role="status">Tidak ada tugas yang cocok dengan filter saat ini.</p>
      <div v-if="hasBoardTasks" id="board" class="board" tabindex="-1">
        <TaskColumn v-for="status in COLUMNS" :key="status" :status="status" :tasks="store.columns.value[status]"
          :today="store.today.value" :disabled="!canChange" @edit="openEdit" @remove="pendingDelete = $event" @shift="handleShift" @drop-task="handleDrop" />
      </div>
      <section v-else id="board" class="empty" tabindex="-1">
        <h2>Semua tugas sudah diarsipkan</h2>
        <button class="btn btn--ghost" type="button" aria-haspopup="dialog" @click="showHistory = true">Buka riwayat tugas</button>
      </section>
      <p class="footnote">
        <span v-if="sync?.ready.value">{{ sync.busy.value ? 'Menyimpan perubahan…' : 'Papan tersimpan di server untuk peramban ini.' }}</span>
        <span v-else-if="!sync">Data tersimpan di peramban ini.</span>
        <button class="text-btn text-btn--danger" type="button" :disabled="!canChange" @click="confirmClear = true">Hapus semua tugas</button>
      </p>
    </template>
  </main>

  <TaskHistory v-if="showHistory" :tasks="store.completedTasks.value" :disabled="!canChange"
    @toggle-archive="toggleArchived" @close="showHistory = false" />
  <TaskForm v-if="showForm" :task="formTask" :courses="store.courses.value" :today="store.today.value"
    :disabled="!canChange" @save="handleSave" @close="showForm = false" />
  <ConfirmDialog v-if="pendingDelete" title="Hapus tugas?" :message="`Tugas “${pendingDelete.title}” akan dihapus permanen.`"
    :disabled="!canChange" @confirm="confirmRemove" @cancel="pendingDelete = null" />
  <ConfirmDialog v-if="confirmClear" title="Hapus semua tugas?" message="Seluruh tugas, termasuk yang diarsipkan, akan dihapus permanen. Ekspor data lebih dulu bila perlu."
    confirm-label="Hapus semua" :disabled="!canChange" @confirm="confirmClearAll" @cancel="confirmClear = false" />

  <div class="toasts" role="status" aria-live="polite">
    <p v-for="t in toasts" :key="t.id" class="toast" :class="`toast--${t.kind}`">{{ t.text }}</p>
  </div>
</template>

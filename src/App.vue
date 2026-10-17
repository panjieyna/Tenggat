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

const store = useTasks()
const { theme, toggle: toggleTheme } = useTheme()

const formTask = ref(null)
const showForm = ref(false)
const pendingDelete = ref(null)
const confirmClear = ref(false)
const fileInput = ref(null)
const toasts = ref([])
let timer
let toastId = 0

const filtersActive = computed(() => !!(store.filters.query || store.filters.course || store.filters.priority))
const isEmpty = computed(() => store.tasks.value.length === 0)
const noResults = computed(() => !isEmpty.value && store.filteredTasks.value.length === 0)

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
function handleSave({ id, value }) {
  const result = id ? store.updateTask(id, value) : store.addTask(value)
  if (!result.ok) {
    notify(Object.values(result.errors)[0] ?? 'Tugas gagal disimpan.', 'error')
    return
  }
  showForm.value = false
  notify(id ? 'Perubahan tugas disimpan.' : 'Tugas ditambahkan.')
}
function handleShift({ id, direction }) {
  store.shiftStatus(id, direction)
}
function handleDrop({ id, status }) {
  store.setStatus(id, status)
}
function confirmRemove() {
  if (pendingDelete.value && store.removeTask(pendingDelete.value.id)) notify('Tugas dihapus.')
  pendingDelete.value = null
}
function confirmClearAll() {
  store.clearAll()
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
  const result = store.importJSON(await file.text())
  if (!result.ok) {
    notify(result.error, 'error')
    return
  }
  const extra = [result.skipped && `${result.skipped} tidak valid`, result.duplicates && `${result.duplicates} sudah ada`].filter(Boolean)
  notify(`${result.added} tugas diimpor${extra.length ? ` (${extra.join(', ')} dilewati)` : ''}.`, result.added ? 'ok' : 'error')
}

onMounted(() => { timer = setInterval(store.refreshToday, 60_000) })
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
      <button class="btn btn--ghost" type="button" :aria-pressed="theme === 'dark'" @click="toggleTheme">
        {{ theme === 'dark' ? 'Mode terang' : 'Mode gelap' }}
      </button>
      <button class="btn btn--ghost" type="button" :disabled="isEmpty" @click="exportData">Ekspor</button>
      <button class="btn btn--ghost" type="button" @click="fileInput.click()">Impor</button>
      <input ref="fileInput" class="visually-hidden" type="file" accept="application/json,.json" aria-label="Pilih berkas JSON untuk diimpor" @change="onImportFile" />
      <button class="btn btn--primary" type="button" @click="openCreate">Tambah tugas</button>
    </div>
  </header>

  <main class="page">
    <p v-if="store.lastSaveFailed.value" class="banner" role="alert">
      Data tidak dapat disimpan di peramban ini. Ekspor data secara berkala agar tidak hilang.
    </p>

    <SummaryPanel :stats="store.stats.value" :today="store.today.value" />

    <FilterBar :filters="store.filters" :courses="store.courses.value" :active="filtersActive" @reset="store.resetFilters" />

    <section v-if="isEmpty" class="empty">
      <h2>Papan masih kosong</h2>
      <p>Tambahkan tugas pertamamu, atau muat contoh data untuk melihat cara kerja aplikasi.</p>
      <div class="empty__actions">
        <button class="btn btn--primary" type="button" @click="openCreate">Tambah tugas</button>
        <button class="btn btn--ghost" type="button" @click="store.loadSamples">Muat contoh data</button>
      </div>
    </section>

    <template v-else>
      <p v-if="noResults" class="no-results" role="status">Tidak ada tugas yang cocok dengan filter saat ini.</p>
      <div id="board" class="board" tabindex="-1">
        <TaskColumn v-for="status in COLUMNS" :key="status" :status="status" :tasks="store.columns.value[status]"
          :today="store.today.value" @edit="openEdit" @remove="pendingDelete = $event" @shift="handleShift" @drop-task="handleDrop" />
      </div>
      <p class="footnote">
        Data tersimpan di peramban ini.
        <button class="text-btn text-btn--danger" type="button" @click="confirmClear = true">Hapus semua tugas</button>
      </p>
    </template>
  </main>

  <TaskForm v-if="showForm" :task="formTask" :courses="store.courses.value" :today="store.today.value"
    @save="handleSave" @close="showForm = false" />
  <ConfirmDialog v-if="pendingDelete" title="Hapus tugas?" :message="`Tugas “${pendingDelete.title}” akan dihapus permanen.`"
    @confirm="confirmRemove" @cancel="pendingDelete = null" />
  <ConfirmDialog v-if="confirmClear" title="Hapus semua tugas?" message="Seluruh tugas akan dihapus permanen. Ekspor data lebih dulu bila perlu."
    confirm-label="Hapus semua" @confirm="confirmClearAll" @cancel="confirmClear = false" />

  <div class="toasts" role="status" aria-live="polite">
    <p v-for="t in toasts" :key="t.id" class="toast" :class="`toast--${t.kind}`">{{ t.text }}</p>
  </div>
</template>

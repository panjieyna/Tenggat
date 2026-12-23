<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useTasks, COLUMNS } from './composables/useTasks.js'
import { useTheme } from './composables/useTheme.js'
import { logout, mergeGuestTasks, notifyIdentityChange, readAccount } from './utils/account.js'
import { MAX_IMPORT_BYTES } from './utils/storage.js'
import { STATUS_LABEL } from './utils/validators.js'
import ConfirmDialog from './components/ConfirmDialog.vue'
import FilterBar from './components/FilterBar.vue'
import ProfileAvatar from './components/ProfileAvatar.vue'
import ProfileDialog from './components/ProfileDialog.vue'
import SummaryPanel from './components/SummaryPanel.vue'
import TaskColumn from './components/TaskColumn.vue'
import TaskForm from './components/TaskForm.vue'
import TaskHistory from './components/TaskHistory.vue'
import TaskReminder from './components/TaskReminder.vue'

const props = defineProps({
  sync: { type: Object, default: null },
  store: { type: Object, default: null },
  auth: { type: Object, default: null },
})
const store = props.store ?? useTasks()
const { theme, toggle: toggleTheme } = useTheme()

const formTask = ref(null)
const showForm = ref(false)
const showHistory = ref(false)
const showAccount = ref(false)
const accountUser = ref(props.auth?.user ?? null)
const accountBusy = ref(false)
const guestTaskCount = ref(props.auth?.guestTaskCount ?? 0)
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
async function handleStatusChange({ id, status }) {
  if (await changeTasks('setStatus', id, status)) {
    notify(status === 'done' ? 'Tugas ditandai selesai.' : `Tugas dipindahkan ke kolom ${STATUS_LABEL[status]}.`)
  }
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

async function mergeOldBoard() {
  accountBusy.value = true
  try {
    const { added } = await mergeGuestTasks()
    await props.sync?.connect()
    guestTaskCount.value = 0
    notify(added ? `${added} tugas digabungkan ke akun.` : 'Semua tugas dari papan lama sudah ada di akun.')
  } catch (error) {
    notify(error.message, 'error')
  } finally {
    accountBusy.value = false
  }
}

async function signOut() {
  accountBusy.value = true
  try {
    await logout()
    notifyIdentityChange()
    window.location.assign('/')
  } catch (error) {
    notify(error.message, 'error')
    accountBusy.value = false
  }
}

function profileSaved(user) {
  accountUser.value = user
  showAccount.value = false
  notify('Profil disimpan.')
}

function refreshBoard() {
  if (props.sync?.needsReload?.value) window.location.reload()
  else return props.sync?.connect()
}

function refreshAccountBoard() {
  if (document.visibilityState !== 'visible') return
  refreshClock()
  if (!accountUser.value) return
  if (!showForm.value && !pendingDelete.value && !confirmClear.value) {
    props.sync?.connect()
  }
  if (!showAccount.value) {
    const current = accountUser.value
    readAccount().then(({ user }) => {
      if (!showAccount.value && accountUser.value === current && user?.id === current.id) accountUser.value = user
    }).catch(() => { /* Gunakan profil terakhir jika jaringan sedang bermasalah. */ })
  }
}

function refreshClock() {
  clearTimeout(timer)
  store.refreshToday()
  timer = setTimeout(refreshClock, 60_000 - Date.now() % 60_000)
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
  refreshClock()
  document.addEventListener('visibilitychange', refreshAccountBoard)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  document.removeEventListener('visibilitychange', refreshAccountBoard)
})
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
      <button class="btn btn--primary" type="button" :disabled="!canChange" @click="openCreate">Tambah tugas</button>
      <button class="btn btn--ghost" type="button" :disabled="isEmpty" @click="exportData">Ekspor</button>
      <button class="btn btn--ghost" type="button" :disabled="!canChange" @click="fileInput.click()">Impor</button>
      <input ref="fileInput" class="visually-hidden" type="file" accept="application/json,.json" aria-label="Pilih berkas JSON untuk diimpor" @change="onImportFile" />
    </div>
    <div class="topbar__utilities">
      <a v-if="auth && !accountUser" class="btn btn--ghost topbar__account" href="/?masuk=1">Masuk</a>
      <button class="icon-btn topbar__theme" type="button" aria-label="Mode gelap" :aria-pressed="theme === 'dark'"
        :title="theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'" @click="toggleTheme">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
          stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 18h6m-5 3h4m1-6v-1a3.5 3.5 0 0 1 1.12-2.46 5.5 5.5 0 1 0-8.24 0A3.5 3.5 0 0 1 9 14v1z" />
        </svg>
      </button>
      <template v-if="accountUser">
        <span class="topbar__divider" aria-hidden="true" />
        <button class="icon-btn topbar__profile" type="button" aria-label="Profil akun"
          aria-haspopup="dialog" :title="accountUser.name" @click="showAccount = true">
          <ProfileAvatar :photo="accountUser.avatar" />
        </button>
      </template>
    </div>
  </header>

  <main class="page">
    <div v-if="sync?.loadError.value" class="banner">
      <p role="alert">{{ sync.loadError.value }}</p>
      <button class="btn btn--ghost" type="button" @click="refreshBoard">{{ sync.needsReload?.value ? 'Muat ulang' : 'Coba lagi' }}</button>
    </div>
    <p v-else-if="sync && !sync.ready.value" class="muted" role="status">Memuat papan dari server…</p>
    <p v-if="store.lastSaveFailed.value" class="banner" role="alert">
      {{ sync ? 'Salinan lokal tidak dapat disimpan di peramban ini.' : 'Data tidak dapat disimpan di peramban ini. Ekspor data secara berkala agar tidak hilang.' }}
    </p>

    <SummaryPanel :stats="store.stats.value" :today="store.today.value">
      <TaskReminder />
    </SummaryPanel>

    <section v-if="guestTaskCount" class="account-transfer" aria-labelledby="account-transfer-title">
      <div>
        <h2 id="account-transfer-title">Bawa tugas dari papan lama</h2>
        <p class="muted">Ada {{ guestTaskCount }} tugas di peramban ini yang bisa ditambahkan ke akunmu.</p>
      </div>
      <button class="btn btn--ghost" type="button" :disabled="accountBusy || !canChange" @click="mergeOldBoard">Gabungkan tugas</button>
    </section>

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
          :today="store.today.value" :disabled="!canChange" @edit="openEdit" @remove="pendingDelete = $event"
          @change-status="handleStatusChange" />
      </div>
      <section v-else id="board" class="empty" tabindex="-1">
        <h2>Semua tugas sudah diarsipkan</h2>
        <button class="btn btn--ghost" type="button" aria-haspopup="dialog" @click="showHistory = true">Buka riwayat tugas</button>
      </section>
      <p class="footnote">
        <span v-if="sync?.ready.value && sync.busy.value">Menyimpan perubahan…</span>
        <span v-else-if="sync?.ready.value">{{ auth?.user ? 'Papan tersimpan di akunmu.' : 'Papan tersimpan di server untuk peramban ini.' }}</span>
        <span v-else-if="!sync">Data tersimpan di peramban ini.</span>
        <button class="text-btn text-btn--danger" type="button" :disabled="!canChange" @click="confirmClear = true">Hapus semua tugas</button>
      </p>
    </template>
  </main>

  <ProfileDialog v-if="showAccount && accountUser" :user="accountUser"
    :signing-out="accountBusy" :board-busy="sync?.busy.value"
    @close="showAccount = false" @saved="profileSaved" @sign-out="signOut" />
  <TaskHistory v-if="showHistory && !pendingDelete" :tasks="store.completedTasks.value" :disabled="!canChange"
    @toggle-archive="toggleArchived" @remove="pendingDelete = $event" @close="showHistory = false" />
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

<script setup>
import { ref } from 'vue'
import { formatReminderLead, REMINDER_OFFSETS } from '../utils/reminderTiming.js'
import ModalShell from './ModalShell.vue'

const open = ref(false)
const busy = ref(false)
const ready = ref(false)
const enabled = ref(false)
const message = ref('')
let registration
let publicKey

const CONNECTION_ERROR = 'Pengaturan pengingat gagal dimuat atau disimpan. Coba lagi.'
const reminderSchedule = new Intl.ListFormat('id-ID').format(REMINDER_OFFSETS.map(formatReminderLead))

async function requestReminder(method = 'GET', data) {
  const response = await fetch('/api/reminders', {
    method,
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout?.(10_000),
  })
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) throw new Error(body?.error ?? CONNECTION_ERROR)
  return body
}

async function showSettings() {
  open.value = true
  if (busy.value) return
  ready.value = false
  message.value = ''
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    message.value = 'Perangkat ini belum dapat menerima pengingat. Di iPhone, tambahkan Tenggat ke Layar Utama lalu buka dari ikonnya.'
    return
  }

  busy.value = true
  try {
    const config = await requestReminder()
    if (!config.configured) {
      message.value = 'Pengingat belum diaktifkan di server.'
      return
    }
    publicKey = config.publicKey
    await navigator.serviceWorker.register('/tenggat-sw.js')
    registration = await navigator.serviceWorker.ready
    const subscription = await registration.pushManager.getSubscription()
    enabled.value = subscription ? (await requestReminder('PATCH', { endpoint: subscription.endpoint })).enabled : false
    ready.value = true
  } catch {
    message.value = CONNECTION_ERROR
  } finally {
    busy.value = false
  }
}

async function toggleReminder() {
  if (!ready.value || busy.value) return
  busy.value = true
  message.value = ''
  try {
    if (enabled.value) {
      const subscription = await registration.pushManager.getSubscription()
      if (subscription) await requestReminder('DELETE', { endpoint: subscription.endpoint })
      enabled.value = false
      await subscription?.unsubscribe()
      return
    }

    // Minta izin langsung saat tombol ditekan agar Safari mengizinkan prompt.
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      message.value = 'Izinkan notifikasi Tenggat di pengaturan peramban atau perangkat, lalu coba lagi.'
      return
    }
    const key = Uint8Array.from(atob(publicKey.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0))
    const subscription = await registration.pushManager.getSubscription()
      ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
    await requestReminder('POST', subscription.toJSON())
    enabled.value = true
  } catch (error) {
    message.value = error.name === 'Error' ? error.message : CONNECTION_ERROR
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <button class="text-btn" type="button" aria-haspopup="dialog" @click="showSettings">Pengingat</button>
  <ModalShell v-if="open" title="Pengingat tenggat" @close="open = false">
    <p>Tenggat mengirim pengingat {{ reminderSchedule }} sebelum jam pengumpulan tugas aktif.</p>
    <p v-if="message" class="reminder-status" role="status">{{ message }}</p>
    <p v-else-if="busy" class="reminder-status" role="status">Memproses pengingat…</p>
    <p v-else-if="ready" class="reminder-status" role="status">
      {{ enabled ? 'Pengingat aktif di perangkat ini.' : 'Pengingat belum aktif di perangkat ini.' }}
    </p>
    <footer v-if="ready" class="modal__actions">
      <button class="btn" :class="enabled ? 'btn--ghost' : 'btn--primary'" type="button" :disabled="busy" @click="toggleReminder">
        {{ enabled ? 'Matikan pengingat' : 'Aktifkan pengingat' }}
      </button>
    </footer>
  </ModalShell>
</template>

<style scoped>
.reminder-status { margin-top: 0.75rem; color: var(--muted); }
</style>

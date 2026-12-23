<script setup>
import ModalShell from './ModalShell.vue'
import { formatDeadlineID } from '../utils/dates.js'

defineProps({
  tasks: { type: Array, required: true },
  disabled: Boolean,
})
const emit = defineEmits(['toggle-archive', 'remove', 'close'])
const dateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

function completionLabel(timestamp) {
  const date = new Date(timestamp ?? NaN)
  return Number.isNaN(date.getTime()) ? 'Tanggal selesai tidak tercatat' : `Selesai ${dateFormat.format(date)}`
}
</script>

<template>
  <ModalShell title="Riwayat tugas" @close="emit('close')">
    <ul v-if="tasks.length" class="history" role="list">
      <li v-for="task in tasks" :key="task.id" class="history__item">
        <div class="history__info">
          <h3>{{ task.title }}</h3>
          <p>{{ task.course }} · {{ completionLabel(task.completedAt) }}</p>
          <p v-if="task.deadlineTime">Tenggat {{ formatDeadlineID(task) }}</p>
        </div>
        <div class="history__actions">
          <button class="text-btn" type="button" :disabled="disabled"
            :aria-label="`${task.archived ? 'Kembalikan ke papan' : 'Arsipkan'} ${task.title}`"
            @click="emit('toggle-archive', task)">
            {{ task.archived ? 'Kembalikan ke papan' : 'Arsipkan' }}
          </button>
          <button class="text-btn text-btn--danger" type="button" :disabled="disabled"
            :aria-label="`Hapus ${task.title}`" @click="emit('remove', task)">Hapus</button>
        </div>
      </li>
    </ul>
    <p v-else class="muted">Tugas yang ditandai selesai akan muncul di sini.</p>
  </ModalShell>
</template>

<style scoped>
.history {
  margin: 0;
  padding: 0 3px;
  max-height: min(55dvh, 28rem);
  overflow-y: auto;
  overscroll-behavior: contain;
  list-style: none;
}
.history__item {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.25rem 0.75rem;
  padding: 0.875rem 0.25rem;
  border-top: 1px solid var(--line);
}
.history__info { flex: 1 1 12rem; min-width: 0; overflow-wrap: anywhere; }
.history__info h3 { font-size: 1rem; }
.history__info p { margin-top: 0.25rem; color: var(--muted); font-size: 0.875rem; }
.history__actions { display: flex; flex-wrap: wrap; gap: 0.375rem; }
.history__actions .text-btn { min-height: 2.75rem; }
</style>

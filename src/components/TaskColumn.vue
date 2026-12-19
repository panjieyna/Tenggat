<script setup>
import { ref } from 'vue'
import TaskCard from './TaskCard.vue'
import { STATUS_LABEL } from '../utils/validators.js'

const props = defineProps({
  status: { type: String, required: true },
  tasks: { type: Array, required: true },
  today: { type: Date, default: () => new Date() },
  disabled: Boolean,
})
const emit = defineEmits(['edit', 'remove', 'shift', 'drop-task'])
const over = ref(false)

function onDrop(event) {
  over.value = false
  if (props.disabled) return
  const id = event.dataTransfer.getData('text/plain')
  if (id) emit('drop-task', { id, status: props.status })
}
</script>

<template>
  <section class="column" :class="[`column--${status}`, { 'column--over': over }]"
    @dragover.prevent="over = !disabled" @dragleave="over = false" @drop.prevent="onDrop">
    <header class="column__head">
      <h2>{{ STATUS_LABEL[status] }}</h2>
      <span class="count" :aria-label="`${tasks.length} tugas`">{{ tasks.length }}</span>
    </header>
    <div class="column__body">
      <TaskCard v-for="t in tasks" :key="t.id" :task="t" :today="today" :disabled="disabled"
        @edit="emit('edit', t)" @remove="emit('remove', t)" @shift="(d) => emit('shift', { id: t.id, direction: d })" />
      <p v-if="!tasks.length" class="column__empty">Belum ada tugas di sini. Seret kartu ke kolom ini.</p>
    </div>
  </section>
</template>

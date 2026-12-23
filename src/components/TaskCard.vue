<script setup>
import { computed } from 'vue'
import { daysUntil, deadlineTone, describeDeadline, formatDeadlineID, isDeadlineOverdue } from '../utils/dates.js'
import { PRIORITY_LABEL, STATUS_LABEL } from '../utils/validators.js'

const props = defineProps({
  task: { type: Object, required: true },
  today: { type: Date, default: () => new Date() },
  disabled: Boolean,
})
const emit = defineEmits(['edit', 'remove', 'change-status'])

const statusActions = {
  todo: [
    { status: 'doing', label: 'Mulai kerjakan' },
    { status: 'done', label: 'Tandai selesai' },
  ],
  doing: [
    { status: 'todo', label: STATUS_LABEL.todo },
    { status: 'done', label: 'Tandai selesai' },
  ],
  done: [{ status: 'doing', label: 'Buka kembali' }],
}

const days = computed(() => daysUntil(props.task.deadline, props.today))
const overdue = computed(() => isDeadlineOverdue(days.value, props.task.deadlineTime, props.today))
const tone = computed(() => deadlineTone(days.value, props.task.status, overdue.value))
const label = computed(() => (props.task.status === 'done' ? 'Selesai' : describeDeadline(days.value, overdue.value)))
const deadline = computed(() => props.task.deadlineTime
  ? `${props.task.deadline}T${props.task.deadlineTime}+07:00` : props.task.deadline)

function onDragStart(event) {
  event.dataTransfer.setData('text/plain', props.task.id)
  event.dataTransfer.effectAllowed = 'move'
}
</script>

<template>
  <article class="card" :class="`card--${tone}`" :draggable="!disabled" @dragstart="onDragStart" :data-testid="`task-${task.id}`">
    <div class="card__top">
      <span class="chip">{{ task.course }}</span>
      <span class="prio" :class="`prio--${task.priority}`">{{ PRIORITY_LABEL[task.priority] }}</span>
    </div>
    <h3 class="card__title">{{ task.title }}</h3>
    <p v-if="task.description" class="card__desc">{{ task.description }}</p>
    <p class="card__due" :class="`due--${tone}`">
      <strong>{{ label }}</strong>
      <time class="muted" :datetime="deadline">{{ formatDeadlineID(task) }}</time>
    </p>
    <div class="card__actions">
      <div class="card__status-actions" role="group" aria-label="Ubah status tugas">
        <button v-for="action in statusActions[task.status]" :key="action.status" class="btn" type="button"
          :class="action.status === 'done' ? 'btn--primary' : 'btn--ghost'" :disabled="disabled"
          @click="emit('change-status', action.status)">{{ action.label }}</button>
      </div>
      <div class="card__edit-actions">
        <button class="text-btn" type="button" :disabled="disabled" @click="emit('edit')">Ubah</button>
        <button class="text-btn text-btn--danger" type="button" :disabled="disabled" @click="emit('remove')">Hapus</button>
      </div>
    </div>
  </article>
</template>

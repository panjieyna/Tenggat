<script setup>
import { computed, reactive, ref, watch } from 'vue'
import ModalShell from './ModalShell.vue'
import { dateInJakarta } from '../utils/dates.js'
import { LIMITS, PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL, validateTask } from '../utils/validators.js'

const props = defineProps({
  task: { type: Object, default: null },
  courses: { type: Array, default: () => [] },
  today: { type: Date, default: () => new Date() },
  disabled: Boolean,
})
const emit = defineEmits(['save', 'close'])

const isEdit = !!props.task
const form = reactive({
  title: props.task?.title ?? '',
  course: props.task?.course ?? '',
  description: props.task?.description ?? '',
  deadline: props.task?.deadline ?? '',
  deadlineTime: props.task?.deadlineTime ?? '',
  priority: props.task?.priority ?? 'sedang',
  status: props.task?.status ?? 'todo',
})
const errors = ref({})
const minDate = computed(() => isEdit ? undefined : dateInJakarta(props.today))

// Setelah pengguna pernah menekan simpan, galat dihapus begitu kolomnya diperbaiki.
watch(form, () => {
  if (!Object.keys(errors.value).length) return
  const fresh = validateTask(form, { isNew: !isEdit, today: props.today }).errors
  errors.value = Object.fromEntries(Object.entries(fresh).filter(([field]) => field in errors.value))
})

function submit() {
  const result = validateTask(form, { isNew: !isEdit, today: props.today })
  errors.value = result.errors
  if (!result.valid) return
  emit('save', { id: props.task?.id ?? null, value: result.value })
}
</script>

<template>
  <ModalShell :title="isEdit ? 'Ubah tugas' : 'Tugas baru'" @close="emit('close')">
    <form class="form" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="f-title">Judul tugas</label>
        <input id="f-title" v-model="form.title" type="text" :maxlength="LIMITS.title.max + 20" autocomplete="off"
          :aria-invalid="!!errors.title" aria-describedby="e-title" placeholder="Contoh: Laporan praktikum 3" />
        <p v-if="errors.title" id="e-title" class="field__error" role="alert">{{ errors.title }}</p>
      </div>

      <div class="field">
        <label for="f-course">Mata kuliah</label>
        <input id="f-course" v-model="form.course" type="text" list="course-list" autocomplete="off"
          :aria-invalid="!!errors.course" aria-describedby="e-course" placeholder="Contoh: Basis Data" />
        <datalist id="course-list"><option v-for="c in courses" :key="c" :value="c" /></datalist>
        <p v-if="errors.course" id="e-course" class="field__error" role="alert">{{ errors.course }}</p>
      </div>

      <div class="field-row">
        <div class="field">
          <label for="f-deadline">Tanggal tenggat</label>
          <input id="f-deadline" v-model="form.deadline" type="date" :min="minDate"
            :aria-invalid="!!errors.deadline" aria-describedby="e-deadline" />
          <p v-if="errors.deadline" id="e-deadline" class="field__error" role="alert">{{ errors.deadline }}</p>
        </div>
        <div class="field">
          <label for="f-deadline-time">Jam (WIB) <span class="muted">(opsional)</span></label>
          <input id="f-deadline-time" v-model="form.deadlineTime" type="time" step="60"
            :aria-invalid="!!errors.deadlineTime" :aria-describedby="errors.deadlineTime ? 'e-deadline-time' : undefined" />
          <p v-if="errors.deadlineTime" id="e-deadline-time" class="field__error" role="alert">{{ errors.deadlineTime }}</p>
        </div>
      </div>

      <div class="field-row">
        <div class="field">
          <label for="f-priority">Prioritas</label>
          <select id="f-priority" v-model="form.priority">
            <option v-for="p in PRIORITIES" :key="p" :value="p">{{ PRIORITY_LABEL[p] }}</option>
          </select>
        </div>
        <div v-if="isEdit" class="field">
          <label for="f-status">Status</label>
          <select id="f-status" v-model="form.status">
            <option v-for="s in STATUSES" :key="s" :value="s">{{ STATUS_LABEL[s] }}</option>
          </select>
        </div>
      </div>

      <div class="field">
        <label for="f-desc">Catatan <span class="muted">(opsional)</span></label>
        <textarea id="f-desc" v-model="form.description" rows="3" aria-describedby="e-desc c-desc" />
        <p id="c-desc" class="field__hint">{{ form.description.length }}/{{ LIMITS.description.max }}</p>
        <p v-if="errors.description" id="e-desc" class="field__error" role="alert">{{ errors.description }}</p>
      </div>

      <footer class="modal__actions">
        <button type="button" class="btn btn--ghost" @click="emit('close')">Batal</button>
        <button type="submit" class="btn btn--primary" :disabled="disabled">{{ isEdit ? 'Simpan perubahan' : 'Tambah tugas' }}</button>
      </footer>
    </form>
  </ModalShell>
</template>

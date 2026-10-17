<script setup>
import ModalShell from './ModalShell.vue'

defineProps({
  title: { type: String, required: true },
  message: { type: String, required: true },
  confirmLabel: { type: String, default: 'Hapus' },
})
const emit = defineEmits(['confirm', 'cancel'])
</script>

<template>
  <ModalShell :title="title" @close="emit('cancel')">
    <p class="confirm__text">{{ message }}</p>
    <footer class="modal__actions">
      <button type="button" class="btn btn--ghost" @click="emit('cancel')">Batal</button>
      <button type="button" class="btn btn--danger" @click="emit('confirm')">{{ confirmLabel }}</button>
    </footer>
  </ModalShell>
</template>

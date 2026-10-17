<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

defineProps({ title: { type: String, required: true } })
const emit = defineEmits(['close'])

const panel = ref(null)
let previouslyFocused = null
const FOCUSABLE = 'input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])'

function onKeydown(event) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    emit('close')
    return
  }
  if (event.key !== 'Tab' || !panel.value) return
  const items = [...panel.value.querySelectorAll(FOCUSABLE)].filter((el) => !el.disabled)
  if (!items.length) return
  const first = items[0]
  const last = items[items.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

onMounted(() => {
  previouslyFocused = document.activeElement
  document.addEventListener('keydown', onKeydown)
  panel.value?.querySelector('input, select, textarea, button')?.focus()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  previouslyFocused?.focus?.()
})
</script>

<template>
  <div class="backdrop" @mousedown.self="emit('close')">
    <section ref="panel" class="modal" role="dialog" aria-modal="true" :aria-label="title">
      <header class="modal__head">
        <h2>{{ title }}</h2>
        <button class="icon-btn" type="button" aria-label="Tutup" @click="emit('close')">✕</button>
      </header>
      <slot />
    </section>
  </div>
</template>

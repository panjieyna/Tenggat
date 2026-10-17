<script setup>
import { PRIORITIES, PRIORITY_LABEL } from '../utils/validators.js'

defineProps({
  filters: { type: Object, required: true },
  courses: { type: Array, default: () => [] },
  active: { type: Boolean, default: false },
})
const emit = defineEmits(['reset'])
</script>

<template>
  <form class="filters" role="search" @submit.prevent>
    <div class="field field--grow">
      <label for="q">Cari tugas</label>
      <input id="q" v-model="filters.query" type="search" placeholder="Judul, mata kuliah, atau catatan" autocomplete="off" />
    </div>
    <div class="field">
      <label for="fc">Mata kuliah</label>
      <select id="fc" v-model="filters.course">
        <option value="">Semua</option>
        <option v-for="c in courses" :key="c" :value="c">{{ c }}</option>
      </select>
    </div>
    <div class="field">
      <label for="fp">Prioritas</label>
      <select id="fp" v-model="filters.priority">
        <option value="">Semua</option>
        <option v-for="p in PRIORITIES" :key="p" :value="p">{{ PRIORITY_LABEL[p] }}</option>
      </select>
    </div>
    <div class="field">
      <label for="fs">Urutkan</label>
      <select id="fs" v-model="filters.sort">
        <option value="deadline">Tenggat terdekat</option>
        <option value="priority">Prioritas tertinggi</option>
        <option value="newest">Terbaru ditambahkan</option>
      </select>
    </div>
    <button v-if="active" type="button" class="btn btn--ghost" @click="emit('reset')">Hapus filter</button>
  </form>
</template>

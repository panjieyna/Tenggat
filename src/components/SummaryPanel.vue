<script setup>
import { computed } from 'vue'
import { formatLongDateID } from '../utils/dates.js'

const props = defineProps({
  stats: { type: Object, required: true },
  today: { type: Date, default: () => new Date() },
})

const headline = computed(() => {
  const { total, active, overdue, dueSoon } = props.stats
  if (!total) return 'Belum ada tugas. Mulai dengan menambahkan satu.'
  if (!active) return 'Semua tugas sudah selesai.'
  if (overdue) return `${overdue} tugas melewati tenggat dan perlu segera diselesaikan.`
  if (dueSoon) return `${dueSoon} tugas jatuh tempo dalam tiga hari ke depan.`
  return 'Tidak ada tenggat yang mendesak. Jaga ritme belajarmu.'
})
</script>

<template>
  <section class="summary" aria-labelledby="summary-title">
    <p class="summary__date">{{ formatLongDateID(today) }}</p>
    <h2 id="summary-title" class="summary__headline" :class="{ 'summary__headline--alert': stats.overdue }">{{ headline }}</h2>
    <div class="progress" role="progressbar" aria-label="Progres penyelesaian tugas"
      :aria-valuenow="stats.progress" aria-valuemin="0" aria-valuemax="100">
      <div class="progress__bar" :style="{ width: stats.progress + '%' }" />
    </div>
    <dl class="summary__stats">
      <div><dt>Selesai</dt><dd>{{ stats.done }} dari {{ stats.total }} ({{ stats.progress }}%)</dd></div>
      <div><dt>Masih aktif</dt><dd>{{ stats.active }}</dd></div>
      <div><dt>Mendesak (≤ 3 hari)</dt><dd>{{ stats.dueSoon }}</dd></div>
      <div><dt>Terlambat</dt><dd :class="{ 'is-danger': stats.overdue }">{{ stats.overdue }}</dd></div>
    </dl>
  </section>
</template>

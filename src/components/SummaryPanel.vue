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
    <div class="summary__top">
      <p class="summary__date">{{ formatLongDateID(today) }}</p>
      <slot />
    </div>
    <h2 id="summary-title" class="summary__headline" :class="{ 'summary__headline--alert': stats.overdue }">{{ headline }}</h2>
    <div class="summary__progress-heading">
      <p id="summary-progress-label">Progres penyelesaian tugas</p>
      <span class="summary__percent" aria-hidden="true">{{ stats.progress }}%</span>
    </div>
    <div class="progress" role="progressbar" aria-labelledby="summary-progress-label"
      :aria-valuenow="stats.progress" aria-valuemin="0" aria-valuemax="100">
      <div class="progress__bar" :style="{ width: stats.progress + '%' }" />
    </div>
    <dl class="summary__stats">
      <div>
        <dt>Selesai</dt>
        <dd>{{ stats.done }} <span class="summary__total">dari {{ stats.total }}</span></dd>
      </div>
      <div>
        <dt>Masih aktif</dt>
        <dd>{{ stats.active }}</dd>
      </div>
      <div>
        <dt>Mendesak (≤ 3 hari)</dt>
        <dd :class="{ 'summary__value--soon': stats.dueSoon }">{{ stats.dueSoon }}</dd>
      </div>
      <div>
        <dt>Terlambat</dt>
        <dd :class="{ 'summary__value--overdue': stats.overdue }">{{ stats.overdue }}</dd>
      </div>
    </dl>
  </section>
</template>

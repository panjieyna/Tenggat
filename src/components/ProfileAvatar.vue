<script setup>
defineProps({ photo: { type: String, default: null } })
</script>

<template>
  <span class="profile-avatar" aria-hidden="true">
    <img v-if="photo" :src="photo" alt="" draggable="false" />
    <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round">
      <circle cx="12" cy="8" r="3.25" />
      <path d="M5.25 19v-1a4.5 4.5 0 0 1 4.5-4.5h4.5a4.5 4.5 0 0 1 4.5 4.5v1" />
    </svg>
  </span>
</template>

<style scoped>
.profile-avatar {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 50%;
  color: var(--brand);
}
.profile-avatar img { width: 100%; height: 100%; object-fit: cover; }
.profile-avatar svg { width: 56%; height: 56%; }
</style>

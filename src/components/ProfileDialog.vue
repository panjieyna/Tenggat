<script setup>
import { computed, ref } from 'vue'
import { updateProfile } from '../utils/account.js'
import { cleanProfileName, MAX_AVATAR_LENGTH, MAX_PROFILE_NAME } from '../utils/profile.js'
import ModalShell from './ModalShell.vue'
import ProfileAvatar from './ProfileAvatar.vue'

const props = defineProps({
  user: { type: Object, required: true },
  signingOut: Boolean,
  boardBusy: Boolean,
})
const emit = defineEmits(['close', 'saved', 'sign-out'])

const name = ref(props.user.name)
const photo = ref(props.user.avatar ?? null)
const initialPhoto = photo.value
const initialName = cleanProfileName(name.value)
const saving = ref(false)
const processing = ref(false)
const photoError = ref('')
const saveError = ref('')
const busy = computed(() => props.signingOut || saving.value || processing.value)
const changedName = computed(() => cleanProfileName(name.value) !== initialName)
const changedPhoto = computed(() => photo.value !== initialPhoto)
const maxSourceSize = 10 * 1024 * 1024

async function choosePhoto(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || busy.value) return
  saveError.value = ''
  photoError.value = ''
  if (file.size > maxSourceSize) {
    photoError.value = 'Pilih foto dengan ukuran maksimal 10 MB.'
    return
  }

  processing.value = true
  let url
  try {
    url = URL.createObjectURL(file)
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const context = canvas.getContext('2d', { alpha: false })
    const side = Math.min(image.naturalWidth, image.naturalHeight)
    context.fillStyle = '#fff'
    context.fillRect(0, 0, 256, 256)
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256)
    const encoded = canvas.toDataURL('image/jpeg', 0.8)
    if (!encoded.startsWith('data:image/jpeg;base64,') || encoded.length > MAX_AVATAR_LENGTH) throw new Error()
    photo.value = encoded
  } catch {
    photoError.value = 'Foto tidak dapat dibaca. Coba JPG, PNG, atau WebP lain.'
  } finally {
    if (url) URL.revokeObjectURL(url)
    processing.value = false
  }
}

function removePhoto() {
  photo.value = null
  photoError.value = ''
  saveError.value = ''
}

async function submit() {
  if (busy.value || (!changedName.value && !changedPhoto.value)) return
  const displayName = cleanProfileName(name.value)
  if (changedName.value && !displayName) {
    saveError.value = 'Nama tampilan wajib diisi.'
    return
  }

  saving.value = true
  saveError.value = ''
  try {
    const { user } = await updateProfile({
      accountId: props.user.id,
      ...(changedName.value ? { name: displayName } : {}),
      ...(changedPhoto.value ? { avatar: photo.value } : {}),
    })
    emit('saved', user)
  } catch (error) {
    saveError.value = error.message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <ModalShell title="Profil Tenggat" @close="!busy && emit('close')">
    <form class="form" :aria-busy="busy" @submit.prevent="submit">
      <div class="profile-photo">
        <div class="profile-photo__preview"><ProfileAvatar :photo="photo" /></div>
        <div class="profile-photo__controls">
          <div class="profile-photo__actions">
            <input id="profile-photo" class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp"
              :disabled="busy" aria-describedby="profile-photo-hint" @change="choosePhoto" />
            <label class="btn btn--ghost" for="profile-photo">{{ processing ? 'Memproses foto…' : 'Ganti foto' }}</label>
            <button v-if="photo" class="text-btn" type="button" :disabled="busy" @click="removePhoto">Hapus foto</button>
          </div>
          <p id="profile-photo-hint" class="muted">JPG, PNG, atau WebP. Maksimal 10 MB.</p>
        </div>
      </div>
      <p v-if="photoError" class="field__error" role="alert">{{ photoError }}</p>

      <div class="field">
        <label for="profile-name">Nama tampilan</label>
        <input id="profile-name" v-model="name" :maxlength="MAX_PROFILE_NAME" autocomplete="nickname"
          :disabled="busy" @input="saveError = ''" />
      </div>
      <div class="profile-email">
        <p>Akun Google</p>
        <p class="muted">{{ user.email }}</p>
      </div>
      <p v-if="saveError" class="field__error" role="alert">{{ saveError }}</p>

      <footer class="modal__actions profile-actions">
        <button class="btn btn--ghost" type="button" :disabled="busy || boardBusy" @click="emit('sign-out')">Keluar</button>
        <button class="btn btn--primary" type="submit" :disabled="busy || (!changedName && !changedPhoto)">
          {{ saving ? 'Menyimpan…' : 'Simpan profil' }}
        </button>
      </footer>
    </form>
  </ModalShell>
</template>

<style scoped>
.profile-photo { display: flex; flex-wrap: wrap; align-items: center; gap: 0.875rem; }
.profile-photo__preview {
  width: 4.5rem;
  height: 4.5rem;
  flex: none;
  border: 1px solid var(--line);
  border-radius: 50%;
  background: var(--surface-2);
}
.profile-photo__controls { min-width: 0; }
.profile-photo__actions { display: flex; flex-wrap: wrap; gap: 0.25rem 0.5rem; align-items: center; }
.profile-photo__actions label { display: inline-flex; align-items: center; }
.profile-photo__actions input:focus-visible + label { outline: 3px solid var(--focus); outline-offset: 2px; }
.profile-photo__actions input:disabled + label { opacity: 0.45; cursor: not-allowed; }
.profile-photo__controls p, .profile-email { font-size: 0.875rem; }
.profile-photo__controls p { margin-top: 0.375rem; }
.profile-email { overflow-wrap: anywhere; }
.profile-actions { justify-content: space-between; flex-wrap: wrap; border-top: 1px solid var(--line); margin-top: 0; padding-top: 1rem; }
</style>

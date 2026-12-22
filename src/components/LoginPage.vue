<script setup>
import { useTheme } from '../composables/useTheme.js'

defineProps({
  auth: { type: Object, required: true },
  result: { type: String, default: null },
})

useTheme()
</script>

<template>
  <main class="login">
    <aside class="login__visual">
      <img class="login__image" src="/tenggat-login.jpg" alt="" />
      <a class="login__brand" href="/">
        <img src="/icon-192.png" width="44" height="44" alt="" />
        Tenggat
      </a>
      <p class="login__headline">Tugas dan tenggat dalam satu papan.</p>
    </aside>

    <section class="login__panel" aria-labelledby="login-title">
      <div class="login__content">
        <h1 id="login-title">Masuk ke Tenggat</h1>
        <p class="login__intro">Gunakan akun Google yang sama untuk melanjutkan tugasmu di laptop atau HP.</p>

        <p v-if="auth.unavailable" class="banner" role="status">Server akun sedang tidak dapat dihubungi.</p>
        <p v-else-if="!auth.configured" class="banner" role="status">Login Google belum diaktifkan di server.</p>
        <p v-else-if="result === 'gagal'" class="banner" role="alert">Proses masuk tidak selesai. Coba lagi dari tombol di bawah.</p>

        <a v-if="auth.configured" class="login__google" href="/api/auth?action=start">
          <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
            <path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.71-.36-4.03H24v7.63h11a9.4 9.4 0 0 1-4.07 6.17v5.07h6.55c3.82-3.53 6.13-8.71 6.13-14.84z" />
            <path fill="#34A853" d="M24 44c5.47 0 10.06-1.8 13.42-4.9l-6.55-5.06c-1.82 1.22-4.15 1.94-6.87 1.94-5.29 0-9.77-3.57-11.37-8.37H5.87v5.23A20 20 0 0 0 24 44z" />
            <path fill="#FBBC05" d="M12.63 27.61a12 12 0 0 1 0-7.22v-5.23H5.87a20 20 0 0 0 0 17.68z" />
            <path fill="#EA4335" d="M24 12.02c2.98 0 5.66 1.03 7.77 3.04l5.83-5.83C34.05 5.93 29.45 4 24 4A20 20 0 0 0 5.87 15.16l6.76 5.23c1.6-4.8 6.08-8.37 11.37-8.37z" />
          </svg>
          Masuk dengan Google
        </a>
        <button v-else class="login__google" type="button" disabled>Masuk dengan Google</button>
        <a class="login__guest" href="/">Lanjut tanpa akun</a>
      </div>
    </section>
  </main>
</template>

<style scoped>
.login { min-height: 100svh; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.login__visual {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: clamp(2rem, 8vh, 6rem);
  padding: clamp(2rem, 6vw, 6rem);
  background: #12392e;
  color: #fff;
}
.login__visual::after, .login__image { position: absolute; inset: 0; width: 100%; height: 100%; }
.login__visual::after { content: ''; z-index: -1; background: linear-gradient(160deg, #09231dec, #09231d84 58%, #09231d16); }
.login__image { z-index: -2; object-fit: cover; object-position: 55% 55%; }
.login__brand { display: inline-flex; align-items: center; gap: 0.75rem; color: inherit; text-decoration: none; font: 700 1.375rem var(--font-display); }
.login__brand img { border-radius: 10px; box-shadow: 0 0 0 1px #ffffff44; }
.login__headline { max-width: 11ch; font: 650 clamp(2.25rem, 5vw, 5rem) / 1.02 var(--font-display); letter-spacing: -0.045em; }
.login__panel { display: grid; place-items: center; min-width: 0; padding: clamp(1.5rem, 6vw, 5rem); }
.login__content { display: grid; gap: 1rem; width: min(100%, 24rem); }
.login__content h1 { font-size: clamp(2rem, 4vw, 3.1rem); letter-spacing: -0.035em; }
.login__intro { color: var(--muted); max-width: 36ch; }
.login__google {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 3rem;
  gap: 0.75rem;
  margin-top: 0.5rem;
  padding: 0.625rem 1rem;
  border: 1px solid #747775;
  border-radius: 8px;
  background: #fff;
  color: #1f1f1f;
  text-decoration: none;
  font-weight: 600;
}
a.login__google:hover { background: #f1f5fa; }
.login__google:disabled { opacity: 0.6; cursor: not-allowed; }
.login__guest { justify-self: center; padding: 0.5rem; color: var(--brand); font-weight: 500; text-underline-offset: 0.2em; }
@media (max-width: 680px) {
  .login { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; }
  .login__visual { gap: 1.25rem; padding: 1.5rem; }
  .login__headline { max-width: 15ch; font-size: clamp(1.875rem, 7vw, 2.75rem); }
  .login__panel { place-items: start center; padding-block: 2rem; }
}
</style>

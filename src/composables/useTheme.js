import { ref, watchEffect } from 'vue'

const KEY = 'tenggat:theme'
const theme = ref('light')

function initialTheme() {
  try {
    const saved = window.localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch { /* abaikan: penyimpanan tidak tersedia */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function useTheme() {
  if (!useTheme.ready) {
    theme.value = initialTheme()
    watchEffect(() => {
      document.documentElement.dataset.theme = theme.value
      try { window.localStorage.setItem(KEY, theme.value) } catch { /* abaikan */ }
    })
    useTheme.ready = true
  }
  const toggle = () => { theme.value = theme.value === 'dark' ? 'light' : 'dark' }
  return { theme, toggle }
}

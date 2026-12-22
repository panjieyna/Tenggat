import { createApp } from 'vue'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import './styles/main.css'
import App from './App.vue'
import LoginPage from './components/LoginPage.vue'
import { createTaskSync } from './composables/useTaskSync.js'
import { createTaskStore, useTasks } from './composables/useTasks.js'
import { createMemoryStorage } from './utils/storage.js'
import { IDENTITY_CHANGE_KEY, notifyIdentityChange, readAccount } from './utils/account.js'

async function start() {
  const params = new URLSearchParams(window.location.search)
  const auth = await readAccount().catch(() => ({ configured: false, user: null, unavailable: true }))
  if (params.get('masuk') === '1' && !auth.user) {
    createApp(LoginPage, { auth, result: params.get('login') }).mount('#app')
    return
  }

  if (auth.user && params.get('login') === 'berhasil') notifyIdentityChange()
  if (auth.user && (params.has('login') || params.has('masuk'))) window.history.replaceState(null, '', '/')
  window.addEventListener('storage', (event) => {
    if (event.key === IDENTITY_CHANGE_KEY) window.location.reload()
  })

  const store = auth.user ? createTaskStore(createMemoryStorage()) : useTasks()
  const sync = createTaskSync(store, fetch, { accountId: auth.user?.id })
  createApp(App, { auth, store, sync }).mount('#app')
}

start()

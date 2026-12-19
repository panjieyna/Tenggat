import { createApp } from 'vue'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import './styles/main.css'
import App from './App.vue'
import { createTaskSync } from './composables/useTaskSync.js'
import { useTasks } from './composables/useTasks.js'

const sync = createTaskSync(useTasks())
createApp(App, { sync }).mount('#app')

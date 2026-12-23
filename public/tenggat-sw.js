self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('push', (event) => {
  let payload = {}
  try { payload = event.data?.json() ?? {} } catch { /* Tampilkan pengingat umum. */ }
  const { body, tag, date } = payload
  event.waitUntil(self.registration.showNotification('Pengingat Tenggat', {
    body: body || 'Buka Tenggat untuk melihat tugas yang mendekati tenggat.',
    icon: '/icon-192.png',
    tag: tag || (date ? `tenggat-${date}` : 'tenggat'),
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const url = self.registration.scope
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const app = windows.find((window) => window.url.startsWith(url))
    if (app) return app.focus()
    return self.clients.openWindow(url)
  })())
})

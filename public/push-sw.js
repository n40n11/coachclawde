self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const tag = data.tag || 'rest-timer'
  event.waitUntil(
    self.registration.showNotification(data.title || 'Rest over', {
      body: data.body || 'Time for your next set.',
      tag,
      renotify: true,
      silent: tag === 'rest-timer',
      icon: '/icons/icon-192.png',
      data: { url: typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find((w) => w.url.startsWith(self.location.origin))
      if (open) {
        const focused = await open.focus()
        ;(focused || open).postMessage({ type: 'open-url', url: new URL(url).pathname })
        return
      }
      return self.clients.openWindow(url)
    })(),
  )
})

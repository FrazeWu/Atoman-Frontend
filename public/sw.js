/* Push-only service worker. Deliberately avoids fetch caching so SPA updates remain immediate. */
self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data ? event.data.text() : '' }
  }

  const title = typeof payload.title === 'string' && payload.title.trim()
    ? payload.title.trim()
    : 'Atoman 新通知'
  const body = typeof payload.body === 'string' ? payload.body : ''
  const rawUrl = typeof payload.url === 'string' ? payload.url.trim() : '/inbox'
  const targetUrl = /^\/(?!\/)/.test(rawUrl) ? rawUrl : '/inbox'
  const tag = typeof payload.tag === 'string' && payload.tag.trim() ? payload.tag.trim() : 'atoman-notification'

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      data: { url: targetUrl },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const rawUrl = event.notification?.data?.url
  const targetUrl = typeof rawUrl === 'string' && /^\/(?!\/)/.test(rawUrl) ? rawUrl : '/inbox'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          if ('navigate' in client) {
            return client.navigate(targetUrl).then(() => client.focus())
          }
          return client.focus()
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
      return undefined
    }),
  )
})

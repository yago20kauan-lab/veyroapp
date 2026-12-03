/* Toque na notificação: abre (ou traz para frente) o VEYRO na tela certa. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of all) {
      if ('focus' in c) {
        await c.focus()
        if (url !== '/' && 'navigate' in c) c.postMessage({ type: 'veyro-open', url })
        return
      }
    }
    await self.clients.openWindow(url.startsWith('#') ? '/' + url : url)
  })())
})

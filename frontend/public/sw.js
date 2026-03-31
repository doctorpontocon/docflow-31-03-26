// doc.flow Service Worker — notificações de SLA em tempo real
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Notificação disparada pelo próprio app via postMessage
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SLA_EXPIRED') {
    self.registration.showNotification('🚨 Atendimento ATRASADO — doc.flow', {
      body: event.data.body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: event.data.tag,
      requireInteraction: true,
      vibrate: [300, 100, 300, 100, 600],
      data: { url: '/crm' },
    });
  }
});

// Clique na notificação → abre /crm
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/crm';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          client.postMessage({ type: 'NAVIGATE', url });
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});

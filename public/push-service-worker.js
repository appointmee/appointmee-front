self.addEventListener('push', (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(self.registration.showNotification(data.titulo || 'AppointMee', {
    body: data.mensaje || '',
    icon: '/favicon.ico',
    data: data.destinoId ? { destinoId: data.destinoId, destinoTipo: data.destinoTipo } : {},
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/notificaciones'));
});

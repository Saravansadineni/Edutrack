// Service Worker for EduTrack
// Handles background notification actions (e.g. Present / Absent buttons)

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action; // 'present' | 'absent'
  const data = event.notification.data || {};

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If a window is already open, notify it via postMessage and focus it
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({
            type: 'NOTIFICATION_ATTENDANCE_ACTION',
            action: action || 'present',
            payload: data,
          });
          return client.focus();
        }
      }

      // If no window is currently open, open the app with deep link parameters
      if (self.clients.openWindow) {
        const query = action
          ? `?attendance_action=${encodeURIComponent(action)}&subject_id=${encodeURIComponent(data.subjectId || '')}&code=${encodeURIComponent(data.courseCode || '')}`
          : '/';
        return self.clients.openWindow(query);
      }
    })
  );
});

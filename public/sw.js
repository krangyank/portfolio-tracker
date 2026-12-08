// Service Worker ของเป๋าตุง Family — ใช้รับ "แจ้งเตือนบนหน้าจอมือถือ" (Web Push) อย่างเดียว
// ⚠️ ตั้งใจไม่มี fetch handler / ไม่แคชไฟล์แอป เพื่อไม่ให้เกิดปัญหาเปิดแอปแล้วได้โค้ดเก่า
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : '' }; }
  const title = data.title || 'เป๋าตุง Family';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || undefined,
    renotify: !!data.tag,
    data: { url: data.url || '/' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin) { await w.focus(); return; }
    }
    await self.clients.openWindow(url);
  })());
});

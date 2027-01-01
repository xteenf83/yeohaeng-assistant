/* 여행비서 2.0(v5)은 서비스 워커를 쓰지 않습니다.
   이전 버전 여행비서가 등록해 둔 서비스 워커와 캐시('travel-...')를 지우고,
   열려 있는 화면을 새 앱으로 다시 불러오게 하는 정리용 스크립트입니다. */
const OLD_PREFIX = 'travel-';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => k.startsWith(OLD_PREFIX)).map(k => caches.delete(k)));
    } catch (_) {}
    try {
      await self.registration.unregister();
    } catch (_) {}
    try {
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const c of clients) {
        try { c.navigate(c.url); } catch (_) {}
      }
    } catch (_) {}
  })());
});

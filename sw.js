// 설교 텔레프롬프터 — 오프라인 실행용 서비스 워커
// 앱 화면(index.html)은 인터넷이 되면 항상 최신 버전을 받아 오고 (3초 안에 안 오면 저장본 사용),
// 아이콘 등 나머지 파일은 저장본을 먼저 보여 준 뒤 조용히 갱신합니다.
// (음성인식 자체는 인터넷이 필요합니다)
const CACHE = 'sermon-prompter-v4';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function withTimeout(promise, ms) {
  return new Promise(resolve => {
    const t = setTimeout(() => resolve(null), ms);
    promise.then(v => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve(null); });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // 앱 화면: 최신 버전 우선
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const net = fetch(req, { cache: 'no-cache' }).then(res => {
        if (res && res.ok) cache.put('./index.html', res.clone());
        return res;
      });
      e.waitUntil(net.catch(() => {}));
      const res = await withTimeout(net, 3000);
      if (res && res.ok) return res;
      return (await cache.match('./index.html')) || (await cache.match('./')) || res || Response.error();
    })());
    return;
  }

  // 나머지 파일: 저장본 먼저, 뒤에서 갱신
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    const fromNet = fetch(req)
      .then(res => { if (res && res.ok) cache.put(req, res.clone()); return res; })
      .catch(() => null);
    if (cached) {
      e.waitUntil(fromNet);
      return cached;
    }
    return (await fromNet) || Response.error();
  })());
});

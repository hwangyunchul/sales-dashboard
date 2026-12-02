/* 황윤철 팀장 영업 대시보드 — 범위 한정 서비스 워커
 *
 * 원칙
 *  1) 업무 데이터·토큰·인증/API 응답은 절대 캐시하지 않는다.
 *     - Supabase(다른 오리진) 요청은 fetch 단계에서 즉시 통과시킨다.
 *     - Authorization 헤더가 붙은 요청, GET 이 아닌 요청도 통과.
 *  2) HTML(앱 문서)은 캐시하지 않는다 → 항상 네트워크. 오래된 화면이 고정되지 않는다.
 *  3) 캐시하는 것은 아이콘·매니페스트 같은 정적 자산뿐이며, 이마저도 네트워크 우선으로 갱신한다.
 */
const SCOPE = '/sales-dashboard/';
const CACHE = 'sales-dashboard-static-v1';
const PRECACHE = [
  SCOPE + 'manifest.webmanifest',
  SCOPE + 'icons/icon-192.png',
  SCOPE + 'icons/icon-512.png',
  SCOPE + 'icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;

  /* 1) 정적 자산 외에는 손대지 않는다 (HTML·API·인증 응답은 브라우저 기본 동작) */
  if (req.method !== 'GET') return;
  if (req.headers.has('authorization')) return;

  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;            /* Supabase 등 외부 API */
  if (url.pathname.indexOf(SCOPE) !== 0) return;              /* /sales-dashboard/ 밖 */
  if (req.mode === 'navigate') return;                        /* 앱 문서(HTML)는 캐시 금지 */
  if (/\.html?$/i.test(url.pathname)) return;
  if (url.pathname === SCOPE || url.pathname === SCOPE + 'index.html') return;

  const isStatic = /\.(?:png|jpg|jpeg|svg|webp|ico|css|js|webmanifest|json|woff2?|ttf)$/i.test(url.pathname);
  if (!isStatic) return;

  /* 2) 정적 자산만: 네트워크 우선, 실패 시 캐시 */
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || Response.error()))
  );
});

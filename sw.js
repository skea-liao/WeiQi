/* 发版约定：每次发布需同步递增 CACHE_VERSION（与 js/app.js 的 APP_VERSION、
 * js/changelog.js 最新条目保持一致），旧缓存会在 activate 时清理。 */
const CACHE_VERSION = 'v168';
const CACHE_NAME = 'weiqi-first-step-' + CACHE_VERSION;
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'js/store.js',
  'js/cloudsync.js',
  'js/engine.js',
  'js/ai.js',
  'js/board.js',
  'js/lessons.js',
  'js/levels.js',
  'js/coach.js',
  'js/review-book.js',
  'js/mistake-trend.js',
  'js/sgf.js',
  'js/board-scan.js',
  'js/templates.js',
  'js/changelog.js',
  'js/proverbs.js',
  'js/classics.js',
  'js/core.js',
  'js/tree.js',
  'js/review.js',
  'js/level.js',
  'js/game.js',
  'js/classic-ui.js',
  'js/home-ui.js',
  'js/app.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  /* 逐文件预缓存：单个资源失败不阻断安装，缺失项运行时再走网络；
   * 安装整体失败时浏览器保留旧 SW，天然回退。 */
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.all(
      ASSETS.map((asset) => fetch(asset).then((res) => {
        if (res && res.status === 200) cache.put(asset, res.clone());
      }).catch(() => {})
    ))
  ).then(() => self.skipWaiting())
);
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

/* 页面请求立即应用新版本（skipWaiting） */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'weiqi-skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  /* 云同步：GitHub OAuth / API 请求直连放行，绝不缓存（避免 SW 缓存住旧 token 响应或旧存档） */
  if (url.hostname === 'github.com' || url.hostname === 'api.github.com') return;
  if (url.origin !== self.location.origin) return;

  /* 导航请求（打开 / 刷新页面）：优先网络，保证拿到最新 HTML；失败回退缓存 */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => {
        return caches.match(req).then((hit) => hit || caches.match('./index.html'));
      })
    );
    return;
  }

  /* 静态资源：优先缓存，命中即返回；未命中再走网络并写入缓存 */
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});

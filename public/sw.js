const CACHE_NAME = 'cryptoanlais-v2.89.0';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/css/styles.css',
  '/css/mtf.css',
  '/css/mtfpro.css',
  '/css/chart-analysis.css',
  '/favicon.svg',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/js/app.js',
  '/js/api.js',
  '/js/coins.js',
  '/js/indicators.js',
  '/js/mtf.js',
  '/js/mtfpro.js',
  '/js/smctd.js',
  '/js/smctrend.js',
  '/js/msnrtd.js',
  '/js/fibtd.js',
  '/js/verdict.js',
  '/js/mtfx.js',
  '/js/consensus.js',
  '/js/staged.js',
  '/js/mtfview.js',
  '/js/intelligence.js',
  '/js/backtest.js',
  '/js/charts.js',
  '/js/chart-analysis.js',
  '/js/theories.js',
  '/js/orderflow.js',
  '/js/of-chart.js',
  '/js/of-detect.js',
  '/js/of-pro.js',
  '/js/of-extra.js',
  '/js/of-adv.js',
  '/js/of-flow.js',
  '/js/of-store.js',
  '/js/of-trade.js',
  '/js/of-setup.js',
  '/js/methods5.js',
  '/js/learn.js',
  '/js/deep.js',
  '/js/quant.js',
  '/js/m5pages.js',
  '/js/idea.js',
  '/js/ideaview.js',
  '/js/chartdata.js',
  '/js/levels.js',
  '/js/past.js',
  '/js/charttools.js',
  '/js/shot.js',
  '/js/voice.js',
  '/js/range.js',
  '/js/linked.js',
  '/js/today.js',
  '/js/pastview.js',
  '/js/levelsview.js',
  '/js/fullscreen.js',
  '/css/methods5.css',
  '/css/learn.css',
  '/css/orderflow.css',
  '/js/risk.js',
  '/js/pages.js',
  '/js/ui.js',
  '/js/tested.js',
  '/js/tradeplan.js',
  '/js/results.js',
  '/css/ui.css',
  '/js/reliability.js',
  '/js/forecast.js',
  '/js/forecastlog.js',
  '/js/alignscan.js',
  '/journal.html',
  '/js/journal.js',
  '/js/events.js',
  '/js/datetime.js',
  '/js/theoryforecast.js',
  '/js/online.js',
  '/js/ai.js',
  '/js/aiplan.js',
  '/js/m5kit.js',
  '/js/m5more.js',
  '/js/hours.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.allSettled(STATIC_ASSETS.map((a) => cache.add(a)))).catch(() => {})   // one missing file must not lose the rest
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api/') || url.origin !== self.location.origin) {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(event.request, { ignoreSearch: true });
        if (hit) return hit;
        if (event.request.mode === 'navigate') return caches.match('/index.html');
        return Response.error();
      })
  );
});

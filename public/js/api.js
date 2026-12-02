import { mergeLiveTickers, getCoinByPair, sanitizeUrl } from './coins.js';

const TF_MAP = {
  '15m': '15m',
  '1H': '1h',
  '4H': '4h',
  '1D': '1d'
};

const TF_MS = {
  '15m': 15 * 60 * 1000,
  '1H': 60 * 60 * 1000,
  '4H': 4 * 60 * 60 * 1000,
  '1D': 24 * 60 * 60 * 1000
};

const SYMBOL_REGEX = /^[A-Z0-9]{2,20}USDT$/;
const klineCache = new Map();

async function fetchWithTimeout(url, ms = 7000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'Accept': 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}

async function fetchWithRetry(url, ms = 7000, retries = 1) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fetchWithTimeout(url, ms);
    } catch (err) {
      lastErr = err;
      if (i < retries) await new Promise(r => setTimeout(r, 300 * (i + 1)));
    }
  }
  throw lastErr;
}

function validateCandle(c) {
  if (!c) return false;
  const nums = [c.time, c.open, c.high, c.low, c.close, c.volume];
  if (!nums.every(Number.isFinite)) return false;
  if (c.open <= 0 || c.high <= 0 || c.low <= 0 || c.close <= 0 || c.volume < 0) return false;
  if (c.high < Math.max(c.open, c.close) || c.low > Math.min(c.open, c.close)) return false;
  return true;
}

export async function loadAllTickers() {
  // Architecture: Browser -> /api/tickers -> Binance (with direct fallback only if proxy unavailable)
  const endpoints = [
    '/api/tickers',
    'https://data-api.binance.vision/api/v3/ticker/24hr',
    'https://api.binance.com/api/v3/ticker/24hr'
  ];
  for (const url of endpoints) {
    try {
      const data = await fetchWithRetry(url, 7500, 1);
      if (Array.isArray(data) && data.length > 50) {
        const valid = data.filter(t => t && typeof t.symbol === 'string' && Number.isFinite(parseFloat(t.lastPrice)) && parseFloat(t.lastPrice) > 0);
        if (valid.length > 50) {
          mergeLiveTickers(valid);
          return { ok: true, source: url.startsWith('/api/') ? 'proxy' : 'direct' };
        }
      }
    } catch (_) {}
  }
  return { ok: false, source: 'offline' };
}

// Deterministic fallback candles ONLY when live Binance API is unreachable (clearly labeled as Simulated)
function generateSimulatedCandles(pair, tf, count = 250) {
  const coin = getCoinByPair(pair);
  const targetClose = coin.price || 67420;
  let seed = 0;
  const key = `${pair}_${tf}`;
  for (let i = 0; i < key.length; i++) seed = (seed * 31 + key.charCodeAt(i)) >>> 0;
  const rand = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const stepMs = TF_MS[tf] || TF_MS['4H'];
  const now = Date.now();
  const alignedEnd = Math.floor(now / stepMs) * stepMs;

  const raw = [];
  let p = targetClose * (0.9 + rand() * 0.12);
  const volScale = tf === '15m' ? 0.005 : tf === '1H' ? 0.009 : tf === '4H' ? 0.015 : 0.026;

  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i / 14) * volScale * 0.35 + Math.cos(i / 29) * volScale * 0.25;
    const drift = (rand() - 0.485) * volScale + wave;
    const open = p;
    const close = Math.max(open * (1 + drift), open * 0.5);
    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);
    const high = bodyMax * (1 + rand() * volScale * 0.55);
    const low = bodyMin * (1 - rand() * volScale * 0.55);
    const volume = (500 + rand() * 4500) * (1 + Math.abs(drift) * 40);
    raw.push({
      time: alignedEnd - (count - i) * stepMs,
      closeTime: alignedEnd - (count - i - 1) * stepMs - 1,
      open, high, low, close, volume
    });
    p = close;
  }

  const scale = targetClose / raw[raw.length - 1].close;
  return raw.map(c => ({
    time: c.time,
    closeTime: c.closeTime,
    open: c.open * scale,
    high: c.high * scale,
    low: c.low * scale,
    close: c.close * scale,
    volume: c.volume
  }));
}

// Fetch CLOSED candles (drops the currently forming last live candle for Closed Candle Rule)
export async function fetchCandles(pair, tf = '4H', limit = 250) {
  const cleanPair = String(pair || 'BTCUSDT').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!SYMBOL_REGEX.test(cleanPair)) {
    return { candles: [], livePrice: 0, isLive: false, isStale: false, dataSource: 'invalid', error: 'Invalid symbol', ts: Date.now() };
  }
  const interval = TF_MAP[tf];
  if (!interval) {
    return { candles: [], livePrice: 0, isLive: false, isStale: false, dataSource: 'invalid', error: 'Invalid timeframe', ts: Date.now() };
  }

  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 250, 50), 500);
  const cacheKey = `${cleanPair}_${interval}_${safeLimit}`;
  const cached = klineCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 25000) {
    return cached;
  }

  // Architecture: Browser -> /api/klines -> Binance (with direct fallback only if proxy fails)
  const urls = [
    `/api/klines?symbol=${cleanPair}&interval=${interval}&limit=${safeLimit}`,
    `https://data-api.binance.vision/api/v3/klines?symbol=${cleanPair}&interval=${interval}&limit=${safeLimit}`,
    `https://api.binance.com/api/v3/klines?symbol=${cleanPair}&interval=${interval}&limit=${safeLimit}`
  ];

  for (const url of urls) {
    try {
      const data = await fetchWithRetry(url, 7000, 1);
      if (Array.isArray(data) && data.length >= 40) {
        const all = data.map(k => ({
          time: Number(k[0]),
          open: parseFloat(k[1]),
          high: parseFloat(k[2]),
          low: parseFloat(k[3]),
          close: parseFloat(k[4]),
          volume: parseFloat(k[5]),
          closeTime: Number(k[6])
        })).filter(validateCandle);

        if (all.length >= 40) {
          const liveCandle = all[all.length - 1];
          const closed = all.slice(0, -1);
          const stepMs = TF_MS[tf] || TF_MS['4H'];
          const lastClosed = closed[closed.length - 1];
          // Stale check: if latest closed candle is older than 2.5x timeframe duration
          const isStale = Date.now() - lastClosed.closeTime > stepMs * 2.5;
          const result = {
            candles: closed,
            livePrice: liveCandle.close,
            isLive: true,
            isStale,
            dataSource: url.startsWith('/api/') ? 'binance-proxy' : 'binance-direct',
            ts: Date.now()
          };
          klineCache.set(cacheKey, result);
          return result;
        }
      }
    } catch (_) {}
  }

  const sim = generateSimulatedCandles(cleanPair, tf, safeLimit);
  const result = {
    candles: sim,
    livePrice: sim[sim.length - 1].close,
    isLive: false,
    isStale: false,
    dataSource: 'simulated-fallback',
    ts: Date.now()
  };
  klineCache.set(cacheKey, result);
  return result;
}

let cachedNews = null;

// Authentic CryptoCompare news only — NEVER returns fabricated sample headlines
export async function fetchCryptoNews() {
  if (cachedNews && Date.now() - cachedNews.ts < 180000) return cachedNews;

  const sources = [
    async () => {
      const r = await fetchWithRetry('/api/news', 6000, 1);
      if (r && r.ok && Array.isArray(r.news)) return r.news;
      throw new Error(r?.error || 'Proxy news unavailable');
    },
    async () => {
      const r = await fetchWithRetry('https://min-api.cryptocompare.com/data/v2/news/?lang=EN', 6500, 0);
      if (r && Array.isArray(r.Data) && r.Data.length) {
        return r.Data.slice(0, 12).map(n => ({
          id: String(n.id || ''),
          title: String(n.title || '').trim(),
          body: String(n.body || '').trim().slice(0, 180),
          url: String(n.url || '').trim(),
          source: String(n.source_info?.name || n.source || 'CryptoCompare').trim(),
          published_on: Number(n.published_on) || Math.floor(Date.now() / 1000),
          categories: String(n.categories || 'BTC').split('|')[0].trim() || 'BTC'
        }));
      }
      throw new Error('CryptoCompare unavailable');
    }
  ];

  for (const fn of sources) {
    try {
      const rawItems = await fn();
      const validItems = rawItems
        .filter(n => n && n.title && sanitizeUrl(n.url))
        .map(n => ({ ...n, url: sanitizeUrl(n.url) }));
      if (validItems.length > 0) {
        cachedNews = { ok: true, items: validItems, ts: Date.now(), error: null };
        return cachedNews;
      }
    } catch (_) {}
  }

  return { ok: false, items: [], ts: Date.now(), error: 'Live crypto news feed is currently unavailable.' };
}


// =========================================================================
// LIVE BINANCE WEBSOCKET PRICE STREAM (Auto-reconnect + Clean teardown)
// =========================================================================
export function connectLivePriceStream(pair, onTick) {
  const clean = String(pair || 'BTCUSDT').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean.endsWith('usdt') || typeof WebSocket === 'undefined') {
    return () => {};
  }

  let ws = null;
  let closed = false;
  let reconnectTimer = null;
  const endpoints = [
    `wss://stream.binance.com:9443/ws/${clean}@miniTicker`,
    `wss://data-stream.binance.vision/ws/${clean}@miniTicker`
  ];
  let epIdx = 0;

  const connect = () => {
    if (closed) return;
    try {
      ws = new WebSocket(endpoints[epIdx % endpoints.length]);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          const price = parseFloat(msg.c);
          const open = parseFloat(msg.o);
          const high = parseFloat(msg.h);
          const low = parseFloat(msg.l);
          const vol = parseFloat(msg.q);
          if (Number.isFinite(price) && price > 0) {
            const change = Number.isFinite(open) && open > 0 ? ((price - open) / open) * 100 : null;
            onTick({ pair: clean.toUpperCase(), price, change, high, low, vol });
          }
        } catch (_) {}
      };
      ws.onerror = () => {
        try { ws.close(); } catch (_) {}
      };
      ws.onclose = () => {
        if (!closed) {
          epIdx++;
          reconnectTimer = setTimeout(connect, 4000);
        }
      };
    } catch (_) {
      if (!closed) {
        epIdx++;
        reconnectTimer = setTimeout(connect, 5000);
      }
    }
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws) {
      try { ws.close(); } catch (_) {}
    }
  };
}

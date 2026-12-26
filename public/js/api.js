import { mergeLiveTickers, getCoinByPair, sanitizeUrl } from './coins.js';

export const TF_MAP = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '30m': '30m',
  '1H': '1h',
  '2H': '2h',
  '4H': '4h',
  '6H': '6h',
  '12H': '12h',
  '1D': '1d',
  '3D': '3d',
  '1W': '1w'
};

export const TF_MS = {
  '1m': 60 * 1000,
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '30m': 30 * 60 * 1000,
  '1H': 60 * 60 * 1000,
  '2H': 2 * 60 * 60 * 1000,
  '4H': 4 * 60 * 60 * 1000,
  '6H': 6 * 60 * 60 * 1000,
  '12H': 12 * 60 * 60 * 1000,
  '1D': 24 * 60 * 60 * 1000,
  '3D': 3 * 24 * 60 * 60 * 1000,
  '1W': 7 * 24 * 60 * 60 * 1000
};

const SYMBOL_REGEX = /^[A-Z0-9]{2,20}USDT$/;
const klineCache = new Map();
const klineInflight = new Map();
// v2.42.0 (scale): cache time depends on the timeframe, and a cached list is dropped the moment a new candle has closed.
// Many parallel callers asking for the same pair + timeframe share ONE request (in-flight dedupe).
function klineTtlMs(tf) {
  const ms = TF_MS[tf] || 0;
  return ms <= 5 * 60 * 1000 ? 15000 : (ms <= 60 * 60 * 1000 ? 30000 : 60000);
}
function klineCacheFresh(entry, tf, now = Date.now()) {
  if (!entry || now - entry.ts >= klineTtlMs(tf)) return false;
  const ms = TF_MS[tf] || 0;
  if (ms > 0 && ms <= 12 * 60 * 60 * 1000 && Math.floor(entry.ts / ms) !== Math.floor(now / ms)) return false;   // a candle closed since
  return true;
}
// Keep the candle cache small: drop expired entries first, then the oldest ones (the MTF scan touches many pairs x timeframes).
function pruneKlineCache(now = Date.now(), max = 120) {
  if (klineCache.size <= max) return;
  for (const [k, v] of klineCache) if (now - v.ts > 60000) klineCache.delete(k);
  while (klineCache.size > max) klineCache.delete(klineCache.keys().next().value);
}

// Gives up waiting after ms, so one slow coin cannot hold up a whole scan.
export function within(promise, ms) {
  let id;
  return Promise.race([promise, new Promise((_, no) => { id = setTimeout(() => no(new Error('timeout')), ms); })]).finally(() => clearTimeout(id));
}

async function fetchWithTimeout(url, ms = 7500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'Accept': 'application/json' } });
    if (res.status === 429 || res.status === 418) {
      const retryAfter = parseInt(res.headers.get('retry-after') || '2', 10);
      const err = new Error(`RATE_LIMIT_${res.status}`);
      err.retryAfterMs = Math.min(Math.max(retryAfter, 1), 10) * 1000;
      throw err;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}

// Same as fetchWithTimeout but also returns which exchange the /api/klines proxy used (X-Kline-Source header).
async function fetchJsonWithSource(url, ms = 7500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'Accept': 'application/json' } });
    if (res.status === 429 || res.status === 418) {
      const err = new Error(`RATE_LIMIT_${res.status}`);
      err.retryAfterMs = Math.min(Math.max(parseInt(res.headers.get('retry-after') || '2', 10), 1), 10) * 1000;
      throw err;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { data, source: (res.headers && typeof res.headers.get === 'function' ? res.headers.get('x-kline-source') : null) || null };
  } finally {
    clearTimeout(id);
  }
}

async function fetchWithBackoff(url, ms = 7500, retries = 2) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fetchWithTimeout(url, ms);
    } catch (err) {
      lastErr = err;
      if (i < retries) {
        const delay = err.retryAfterMs || (300 * Math.pow(2, i));
        await new Promise(r => setTimeout(r, delay));
      }
    }
  }
  throw lastErr;
}

export function validateCandle(c) {
  if (!c) return false;
  const nums = [c.time, c.open, c.high, c.low, c.close, c.volume];
  if (!nums.every(Number.isFinite)) return false;
  if (c.open <= 0 || c.high <= 0 || c.low <= 0 || c.close <= 0 || c.volume < 0) return false;
  if (c.high < Math.max(c.open, c.close) || c.low > Math.min(c.open, c.close)) return false;
  if (c.closeTime != null && (!Number.isFinite(c.closeTime) || c.closeTime < c.time)) return false;
  return true;
}

/**
 * Cleans, sorts, deduplicates, and audits a candle series for gaps, duplicates, and staleness.
 */
export function sanitizeAndAuditCandles(rawCandles, tf = '4H', nowMs = Date.now()) {
  const stepMs = TF_MS[tf] || TF_MS['4H'];
  if (!Array.isArray(rawCandles) || rawCandles.length === 0) {
    return {
      candles: [],
      invalidCount: 0,
      duplicateCount: 0,
      missingCount: 0,
      hasGaps: false,
      hasDuplicates: false,
      isStale: true,
      valid: false
    };
  }

  let invalidCount = 0;
  const validRows = [];
  for (const c of rawCandles) {
    if (validateCandle(c)) validRows.push(c);
    else invalidCount++;
  }

  validRows.sort((a, b) => a.time - b.time);

  // Deduplicate by open timestamp
  const deduped = [];
  let duplicateCount = 0;
  for (const c of validRows) {
    if (deduped.length && deduped[deduped.length - 1].time === c.time) {
      duplicateCount++;
      deduped[deduped.length - 1] = c; // keep latest revision
    } else {
      deduped.push(c);
    }
  }

  // Detect missing / gapped candles
  let missingCount = 0;
  for (let i = 1; i < deduped.length; i++) {
    const diff = deduped[i].time - deduped[i - 1].time;
    if (diff > stepMs * 1.5) {
      missingCount += Math.max(1, Math.round(diff / stepMs) - 1);
    }
  }

  const lastCandle = deduped[deduped.length - 1];
  const lastCloseTime = lastCandle ? (lastCandle.closeTime || (lastCandle.time + stepMs)) : 0;
  const isStale = !lastCandle || (nowMs - lastCloseTime > stepMs * 2.5);

  return {
    candles: deduped,
    invalidCount,
    duplicateCount,
    missingCount,
    hasGaps: missingCount > 0,
    hasDuplicates: duplicateCount > 0,
    isStale,
    valid: deduped.length >= 40
  };
}

export async function loadAllTickers() {
  const endpoints = [
    '/api/tickers',
    'https://data-api.binance.vision/api/v3/ticker/24hr',
    'https://api.binance.com/api/v3/ticker/24hr'
  ];
  for (const url of endpoints) {
    try {
      const data = await fetchWithBackoff(url, 7500, 1);
      if (Array.isArray(data) && data.length > 50) {
        const valid = data.filter(
          t => t && typeof t.symbol === 'string' && Number.isFinite(parseFloat(t.lastPrice)) && parseFloat(t.lastPrice) > 0
        );
        if (valid.length > 50) {
          mergeLiveTickers(valid);
          return { ok: true, source: url.startsWith('/api/') ? 'proxy' : 'direct' };
        }
      }
    } catch (_) {}
  }
  return { ok: false, source: 'offline', error: 'Unable to load live 24h tickers from Binance.' };
}

// Deterministic fallback candles ONLY when live Binance API is unreachable.
// All trade signals are HARD-DISABLED when simulated fallback data is active.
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
  const volScale = Math.min(0.06, 0.003 * Math.pow(stepMs / (5 * 60 * 1000), 0.38));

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

// which exchange the candles really came from (the server falls back to Bybit / OKX when Binance does not answer)
export function sourceName(ds) {
  const s = String(ds || '');
  return s.startsWith('bybit') ? 'Bybit' : (s.startsWith('okx') ? 'OKX' : 'Binance');
}

// Fetch CLOSED candles (drops the currently forming last live candle for Closed Candle Rule)
export function fetchCandles(pair, tf = '4H', limit = 250, opts = null) {
  const key = `${String(pair || '').toUpperCase()}|${tf}|${limit}`;
  if (!(opts && opts.fresh) && klineInflight.has(key)) return klineInflight.get(key);
  const p = fetchCandlesImpl(pair, tf, limit, opts).finally(() => { if (klineInflight.get(key) === p) klineInflight.delete(key); });
  if (!(opts && opts.fresh)) klineInflight.set(key, p);
  return p;
}

async function fetchCandlesImpl(pair, tf = '4H', limit = 250, opts = null) {
  const cleanPair = String(pair || 'BTCUSDT').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!SYMBOL_REGEX.test(cleanPair)) {
    return {
      candles: [],
      livePrice: 0,
      isLive: false,
      isStale: true,
      dataSource: 'invalid',
      dataQuality: { isLive: false, isStale: true, hasGaps: false, hasDuplicates: false, valid: false, reason: 'Invalid symbol' },
      error: 'Invalid symbol parameter',
      ts: Date.now()
    };
  }
  const interval = TF_MAP[tf];
  if (!interval) {
    return {
      candles: [],
      livePrice: 0,
      isLive: false,
      isStale: true,
      dataSource: 'invalid',
      dataQuality: { isLive: false, isStale: true, hasGaps: false, hasDuplicates: false, valid: false, reason: 'Invalid timeframe' },
      error: 'Invalid timeframe parameter',
      ts: Date.now()
    };
  }

  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 250, 50), 1000);
  const cacheKey = `${cleanPair}_${interval}_${safeLimit}`;
  const cached = klineCache.get(cacheKey);
  if (!(opts && opts.fresh) && klineCacheFresh(cached, tf)) {
    return cached;
  }

  const urls = [
    `/api/klines?symbol=${cleanPair}&interval=${interval}&limit=${safeLimit}${opts && opts.fresh ? '&_=' + Date.now() : ''}`,
    `https://data-api.binance.vision/api/v3/klines?symbol=${cleanPair}&interval=${interval}&limit=${safeLimit}`,
    `https://api.binance.com/api/v3/klines?symbol=${cleanPair}&interval=${interval}&limit=${safeLimit}`
  ];

  let lastErr = null;
  for (const url of urls) {
    try {
      let got;
      try { got = await fetchJsonWithSource(url, 7500); }
      catch (e1) {
        if (e1 && e1.name === 'AbortError') throw e1;   // already waited the full time: try the next source instead
        if (e1 && e1.retryAfterMs) await new Promise(r => setTimeout(r, Math.min(e1.retryAfterMs, 3000)));
        got = await fetchJsonWithSource(url, 7500);   // one retry, same as before
      }
      const data = got.data;
      if (Array.isArray(data) && data.length >= 40) {
        const mapped = data.map(k => ({
          time: Number(k[0]),
          open: parseFloat(k[1]),
          high: parseFloat(k[2]),
          low: parseFloat(k[3]),
          close: parseFloat(k[4]),
          volume: parseFloat(k[5]),
          closeTime: Number(k[6])
        }));

        const audit = sanitizeAndAuditCandles(mapped, tf, Date.now());
        if (audit.valid && audit.candles.length >= 40) {
          const liveCandle = audit.candles[audit.candles.length - 1];
          // Drop currently forming candle so indicators & signals never repaint
          const closed = audit.candles.slice(0, -1);
          const closedAudit = sanitizeAndAuditCandles(closed, tf, Date.now());
          const dataQuality = {
            isLive: true,
            isStale: closedAudit.isStale,
            hasGaps: closedAudit.hasGaps,
            hasDuplicates: audit.hasDuplicates,
            duplicateCount: audit.duplicateCount,
            missingCount: closedAudit.missingCount,
            valid: !closedAudit.isStale && closed.length >= 40,
            reason: closedAudit.isStale ? 'Stale market data detected' : (closedAudit.hasGaps ? `Detected ${closedAudit.missingCount} missing candle(s)` : 'OK')
          };
          const result = {
            candles: closed,
            liveCandle: { ...liveCandle },
            livePrice: liveCandle.close,
            isLive: true,
            isStale: closedAudit.isStale,
            dataSource: url.startsWith('/api/') ? (got.source && got.source !== 'binance' ? `${got.source}-proxy` : 'binance-proxy') : 'binance-direct',
            dataQuality,
            error: null,
            ts: Date.now()
          };
          klineCache.set(cacheKey, result);
          pruneKlineCache();
          return result;
        }
      }
    } catch (err) {
      lastErr = err;
    }
  }

  const sim = generateSimulatedCandles(cleanPair, tf, safeLimit);
  const result = {
    candles: sim,
    livePrice: sim[sim.length - 1].close,
    isLive: false,
    isStale: false,
    dataSource: 'simulated-fallback',
    dataQuality: {
      isLive: false,
      isStale: false,
      hasGaps: false,
      hasDuplicates: false,
      duplicateCount: 0,
      missingCount: 0,
      valid: false,
      reason: 'Simulated fallback data — live Binance API unreachable; trade signals disabled.'
    },
    error: lastErr ? lastErr.message : 'Live Binance API unreachable',
    ts: Date.now()
  };
  // Kept for 5 seconds only (parallel callers share it), so real candles come back as soon as the API does.
  klineCache.set(cacheKey, { ...result, ts: Date.now() - klineTtlMs(tf) + 5000 });
  return result;
}

let cachedNews = null;

export async function fetchCryptoNews() {
  if (cachedNews && Date.now() - cachedNews.ts < 180000) return cachedNews;

  const detectTag = (txt) => {
    const u = String(txt || '').toUpperCase();
    if (/\b(ETH|ETHEREUM)\b/.test(u)) return 'ETH';
    if (/\b(SOL|SOLANA)\b/.test(u)) return 'SOL';
    if (/\b(XRP|RIPPLE)\b/.test(u)) return 'XRP';
    if (/\bBNB\b/.test(u)) return 'BNB';
    if (/\b(DOGE|DOGECOIN)\b/.test(u)) return 'DOGE';
    return 'BTC';
  };

  const sources = [
    async () => {
      const r = await fetchWithBackoff('/api/news', 6500, 0);
      if (r && r.ok && Array.isArray(r.news) && r.news.length) return { items: r.news, source: r.source || 'Live News' };
      throw new Error(r?.error || 'Proxy news unavailable');
    },
    async () => {
      const r = await fetchWithBackoff('https://cryptocurrency.cv/api/news?limit=12', 6000, 0);
      const list = Array.isArray(r?.articles) ? r.articles : (Array.isArray(r) ? r : []);
      if (list.length) {
        return {
          source: 'Live Crypto Feed',
          items: list.slice(0, 12).map(n => ({
            id: String(n.link || n.url || ''),
            title: String(n.title || '').trim(),
            body: String(n.description || n.summary || '').replace(/<[^>]+>/g, ' ').trim().slice(0, 170),
            url: String(n.link || n.url || '').trim(),
            source: String(n.source || 'Crypto News').trim(),
            published_on: Math.floor(Date.parse(n.pubDate || n.publishedAt || '') / 1000) || Math.floor(Date.now() / 1000),
            categories: detectTag(n.title),
            imageurl: String(n.image || n.imageUrl || n.thumbnail || '').trim()
          }))
        };
      }
      throw new Error('cryptocurrency.cv empty');
    },
    async () => {
      const r = await fetchWithBackoff('https://api.rss2json.com/v1/api.json?rss_url=https://cointelegraph.com/rss', 6000, 0);
      if (r && r.status === 'ok' && Array.isArray(r.items) && r.items.length) {
        return {
          source: 'Cointelegraph',
          items: r.items.slice(0, 12).map(n => ({
            id: String(n.guid || n.link || ''),
            title: String(n.title || '').trim(),
            body: String(n.description || '').replace(/<[^>]+>/g, ' ').trim().slice(0, 170),
            url: String(n.link || '').trim(),
            source: 'Cointelegraph',
            published_on: Math.floor(Date.parse(n.pubDate || '') / 1000) || Math.floor(Date.now() / 1000),
            categories: detectTag(n.title),
            imageurl: String(n.thumbnail || n.enclosure?.link || '').trim()
          }))
        };
      }
      throw new Error('rss2json empty');
    },
    async () => {
      const r = await fetchWithBackoff('https://min-api.cryptocompare.com/data/v2/news/?lang=EN', 6000, 0);
      if (r && Array.isArray(r.Data) && r.Data.length) {
        return {
          source: 'CryptoCompare',
          items: r.Data.slice(0, 12).map(n => ({
            id: String(n.id || ''),
            title: String(n.title || '').trim(),
            body: String(n.body || '').trim().slice(0, 170),
            url: String(n.url || '').trim(),
            source: String(n.source_info?.name || n.source || 'CryptoCompare').trim(),
            published_on: Number(n.published_on) || Math.floor(Date.now() / 1000),
            categories: String(n.categories || 'BTC').split('|')[0].trim() || detectTag(n.title),
            imageurl: String(n.imageurl || '').trim()
          }))
        };
      }
      throw new Error('CryptoCompare unavailable');
    }
  ];

  for (const fn of sources) {
    try {
      const res = await fn();
      const validItems = res.items
        .filter(n => n && n.title && sanitizeUrl(n.url))
        .map(n => ({ ...n, url: sanitizeUrl(n.url), imageurl: sanitizeUrl(n.imageurl) || '' }));
      if (validItems.length > 0) {
        cachedNews = { ok: true, source: res.source, items: validItems, ts: Date.now(), error: null };
        return cachedNews;
      }
    } catch (_) {}
  }

  return { ok: false, source: 'none', items: [], ts: Date.now(), error: 'Live crypto news feed is currently unavailable.' };
}

// =========================================================================
// LIVE BINANCE WEBSOCKET STREAM (Exponential Backoff Reconnect + Status)
// =========================================================================
export function connectLivePriceStream(pair, onTick, onStatus = () => {}) {
  const clean = String(pair || 'BTCUSDT').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean.endsWith('usdt') || typeof WebSocket === 'undefined') {
    onStatus('unavailable');
    return () => {};
  }

  let ws = null;
  let closed = false;
  let reconnectTimer = null;
  let attempt = 0;
  const endpoints = [
    `wss://stream.binance.com:9443/ws/${clean}@miniTicker`,
    `wss://data-stream.binance.vision/ws/${clean}@miniTicker`
  ];

  const connect = () => {
    if (closed) return;
    onStatus('connecting');
    try {
      ws = new WebSocket(endpoints[attempt % endpoints.length]);
      ws.onopen = () => {
        attempt = 0;
        onStatus('connected');
      };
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
            onTick({ pair: clean.toUpperCase(), price, change, high, low, vol, ts: Date.now() });
          }
        } catch (_) {}
      };
      ws.onerror = () => {
        try { ws.close(); } catch (_) {}
      };
      ws.onclose = () => {
        if (!closed) {
          onStatus('disconnected');
          attempt++;
          const backoff = Math.min(30000, 1500 * Math.pow(2, Math.min(attempt, 4)));
          reconnectTimer = setTimeout(connect, backoff);
        }
      };
    } catch (_) {
      if (!closed) {
        onStatus('disconnected');
        attempt++;
        const backoff = Math.min(30000, 2000 * Math.pow(2, Math.min(attempt, 4)));
        reconnectTimer = setTimeout(connect, backoff);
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

// ---------------------------------------------------------------------------
// Update 2: Binance Futures Metrics (Funding Rate, Open Interest, L/S Ratio)
// ---------------------------------------------------------------------------
const futuresCache = new Map();
export async function fetchFuturesMetrics(pair) {
  const sym = String(pair || 'BTCUSDT').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!sym.endsWith('USDT')) return { ok: false };
  const cached = futuresCache.get(sym);
  if (cached && Date.now() - cached.ts < 30000) return cached.data;
  try {
    const r = await fetch(`/api/futures?symbol=${sym}`, { signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const data = await r.json();
      if (data && data.ok) {
        futuresCache.set(sym, { ts: Date.now(), data });
        return data;
      }
    }
  } catch (_) {}
  try {
    const [pRes, oRes] = await Promise.all([
      fetch(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${sym}`, { signal: AbortSignal.timeout(4000) }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${sym}`, { signal: AbortSignal.timeout(4000) }).then(r => r.ok ? r.json() : null).catch(() => null)
    ]);
    if (pRes || oRes) {
      const data = {
        ok: true, symbol: sym,
        fundingRate: pRes && pRes.lastFundingRate != null ? Number(pRes.lastFundingRate) : null,
        markPrice: pRes && pRes.markPrice != null ? Number(pRes.markPrice) : null,
        openInterest: oRes && oRes.openInterest != null ? Number(oRes.openInterest) : null,
        longShortRatio: null
      };
      futuresCache.set(sym, { ts: Date.now(), data });
      return data;
    }
  } catch (_) {}
  return { ok: false };
}

// ---------------------------------------------------------------------------
// Update 5: WebSocket Kline Stream (Auto-Refresh on Candle Close)
// ---------------------------------------------------------------------------
export function connectKlineStream(pair, tf, onCandleClose) {
  const clean = String(pair || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const interval = String(tf || '4H').toLowerCase();
  if (!clean.endsWith('usdt') || typeof WebSocket === 'undefined') return () => {};
  let ws = null;
  let closed = false;
  let attempt = 0;
  let timer = null;
  const endpoints = [
    `wss://stream.binance.com:9443/ws/${clean}@kline_${interval}`,
    `wss://data-stream.binance.vision/ws/${clean}@kline_${interval}`
  ];
  const open = () => {
    if (closed) return;
    try {
      ws = new WebSocket(endpoints[attempt % endpoints.length]);
      ws.onopen = () => { attempt = 0; };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg && msg.k && msg.k.x === true && typeof onCandleClose === 'function') {
            onCandleClose({ pair: clean.toUpperCase(), tf, closeTime: msg.k.T, close: Number(msg.k.c) });
          }
        } catch (_) {}
      };
      ws.onerror = () => { try { ws.close(); } catch (_) {} };
      ws.onclose = () => {
        if (closed) return;
        attempt++;
        timer = setTimeout(open, Math.min(30000, 1500 * Math.pow(1.6, Math.min(attempt, 6))));
      };
    } catch (_) {}
  };
  open();
  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    if (ws) { try { ws.close(); } catch (_) {} }
  };
}

// ---------------------------------------------------------------------------
// Update 7: Telegram Alert Sender
// ---------------------------------------------------------------------------
export async function sendTelegramAlert(token, chatId, text) {
  // token / chatId may be empty: the server then uses the Vercel env vars.
  if (!text) return { ok: false, error: 'Missing alert text' };
  try {
    const payload = { text };
    if (token && chatId) { payload.token = token; payload.chatId = chatId; }
    else { try { payload.key = localStorage.getItem('ca_tg_key') || ''; } catch (_) {} }
    const r = await fetch('/api/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000)
    });
    const data = await r.json().catch(() => ({}));
    return r.ok && data.ok ? { ok: true } : { ok: false, error: data.error || 'Telegram send failed' };
  } catch (err) {
    return { ok: false, error: err.message || 'Network error' };
  }
}

export async function fetchTelegramStatus() {
  try {
    const r = await fetch('/api/telegram?status=1', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    const data = await r.json().catch(() => ({}));
    return r.ok && data.ok ? !!data.envConfigured : null;
  } catch (_) {
    return null;      // not known: asked again next time
  }
}

// ---------------------------------------------------------------------------
// Real-time Kline Stream for TradingView-style Chart Analysis (emits every tick + candle close)
// ---------------------------------------------------------------------------
export function connectLiveKlineStream(pair, tf, onKlineTick, onStatus) {
  const clean = String(pair || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const interval = (TF_MAP[tf] || String(tf || '1h').toLowerCase());
  if (!clean.endsWith('usdt') || typeof WebSocket === 'undefined') return () => {};
  let ws = null;
  let closed = false;
  let attempt = 0;
  let timer = null;
  const endpoints = [
    `wss://stream.binance.com:9443/ws/${clean}@kline_${interval}`,
    `wss://stream.binance.com/ws/${clean}@kline_${interval}`,
    `wss://data-stream.binance.vision/ws/${clean}@kline_${interval}`
  ];
  const open = () => {
    if (closed) return;
    try {
      ws = new WebSocket(endpoints[attempt % endpoints.length]);
      ws.onopen = () => {
        attempt = 0;
        if (typeof onStatus === 'function') onStatus(true);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg && msg.k && typeof onKlineTick === 'function') {
            const k = msg.k;
            onKlineTick({
              time: Number(k.t),
              closeTime: Number(k.T),
              open: parseFloat(k.o),
              high: parseFloat(k.h),
              low: parseFloat(k.l),
              close: parseFloat(k.c),
              volume: parseFloat(k.v),
              isClosed: !!k.x
            });
          }
        } catch (_) {}
      };
      ws.onerror = () => { try { ws.close(); } catch (_) {} };
      ws.onclose = () => {
        if (typeof onStatus === 'function') onStatus(false);
        if (closed) return;
        attempt++;
        timer = setTimeout(open, Math.min(20000, 1200 * Math.pow(1.5, Math.min(attempt, 6))));
      };
    } catch (_) {}
  };
  open();
  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    if (ws) { try { ws.close(); } catch (_) {} }
  };
}

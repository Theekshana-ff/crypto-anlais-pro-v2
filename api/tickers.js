const globalLimits = require('../lib/global-limits');
// 24h tickers for the coin directory.
// v2.54.0: the list is now the UNION of Binance spot + Binance futures + Bybit spot + Bybit perpetuals,
// so coins that are not on Binance spot (Bybit-only listings, new perps, 1000PEPE-style contracts) also appear.
// Every row keeps the Binance ticker shape; `src` says where it came from (bn = Binance spot, bnf = Binance futures, bb = Bybit spot, bbp = Bybit perp).
const SYMBOL_REGEX = /^[A-Z0-9]{2,20}USDT$/;

async function fetchWithTimeout(url, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'CryptoAnlaisPro/2.54', 'Accept': 'application/json' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}

function num(v) { const n = parseFloat(v); return Number.isFinite(n) ? n : NaN; }

function normalizeBinance(data, src) {
  if (!Array.isArray(data)) return [];
  return data
    .filter(t => t && typeof t.symbol === 'string' && SYMBOL_REGEX.test(t.symbol))
    .map(t => ({
      symbol: t.symbol,
      lastPrice: t.lastPrice,
      priceChangePercent: t.priceChangePercent,
      quoteVolume: t.quoteVolume,
      highPrice: t.highPrice,
      lowPrice: t.lowPrice,
      src
    }))
    .filter(t => num(t.lastPrice) > 0);
}

// Bybit v5 /market/tickers -> Binance ticker shape (price24hPcnt is a fraction, turnover24h is in quote currency)
function normalizeBybit(data, src) {
  const list = data && data.result && Array.isArray(data.result.list) ? data.result.list : [];
  return list
    .filter(t => t && typeof t.symbol === 'string' && SYMBOL_REGEX.test(t.symbol))
    .map(t => ({
      symbol: t.symbol,
      lastPrice: t.lastPrice,
      priceChangePercent: String(num(t.price24hPcnt) * 100),
      quoteVolume: t.turnover24h,
      highPrice: t.highPrice24h,
      lowPrice: t.lowPrice24h,
      src
    }))
    .filter(t => num(t.lastPrice) > 0);
}

// Binance spot wins (most complete), then Binance futures, Bybit spot, Bybit perp. A symbol is listed once.
function mergeSources(groups) {
  const map = new Map();
  for (const group of groups) {
    for (const t of group) {
      const ex = map.get(t.symbol);
      if (!ex) map.set(t.symbol, { ...t });
      if (t.src === 'bbp') map.get(t.symbol).bbp = 1;   // this symbol also trades as a Bybit perpetual (the Order Flow feed needs that)
    }
  }
  return Array.from(map.values());
}

async function firstOk(urls, budgetMs) {
  const deadline = Date.now() + budgetMs;
  for (const u of urls) {
    const left = deadline - Date.now();
    if (left < 500) break;
    try { return await fetchWithTimeout(u, Math.min(4000, left)); } catch (_) { /* try next mirror */ }
  }
  return null;
}

async function handler(req, res) {
  if (!await globalLimits.enforce(req, res, { scope: 'api', limit: Number(process.env.API_RATE_LIMIT) || 140, windowSec: 60 })) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  // All sources run in parallel; one failing source never blocks the others.
  const [bnSpot, bnFut, bbSpot, bbPerp] = await Promise.all([
    firstOk([
      'https://data-api.binance.vision/api/v3/ticker/24hr',
      'https://api.binance.com/api/v3/ticker/24hr',
      'https://api1.binance.com/api/v3/ticker/24hr'
    ], 8000).then(d => normalizeBinance(d, 'bn')),
    firstOk(['https://fapi.binance.com/fapi/v1/ticker/24hr'], 6000).then(d => normalizeBinance(d, 'bnf')),
    firstOk(['https://api.bybit.com/v5/market/tickers?category=spot'], 6000).then(d => normalizeBybit(d, 'bb')),
    firstOk(['https://api.bybit.com/v5/market/tickers?category=linear'], 6000).then(d => normalizeBybit(d, 'bbp'))
  ]);

  const merged = mergeSources([bnSpot, bnFut, bbSpot, bbPerp]);
  if (merged.length > 50) {
    res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=30');
    res.setHeader('X-Ticker-Sources', [bnSpot, bnFut, bbSpot, bbPerp].map(g => g.length).join(','));
    return res.status(200).json(merged);
  }

  return res.status(502).json({ ok: false, error: 'Upstream tickers unavailable' });
}

module.exports = handler;
module.exports.normalizeBinance = normalizeBinance;
module.exports.normalizeBybit = normalizeBybit;
module.exports.mergeSources = mergeSources;

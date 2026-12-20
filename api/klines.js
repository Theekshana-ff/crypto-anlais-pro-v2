const globalLimits = require('../lib/global-limits');
const VALID_INTERVALS = new Set(['1m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1d', '3d', '1w']);
const SYMBOL_REGEX = /^[A-Z0-9]{2,20}USDT$/;

function validateKlineRow(k) {
  if (!Array.isArray(k) || k.length < 7) return false;
  const openTime = Number(k[0]);
  const open = parseFloat(k[1]);
  const high = parseFloat(k[2]);
  const low = parseFloat(k[3]);
  const close = parseFloat(k[4]);
  const vol = parseFloat(k[5]);
  const closeTime = Number(k[6]);
  if (![openTime, open, high, low, close, vol, closeTime].every(Number.isFinite)) return false;
  if (open <= 0 || high <= 0 || low <= 0 || close <= 0 || vol < 0) return false;
  if (high < Math.max(open, close) || low > Math.min(open, close)) return false;
  if (closeTime < openTime) return false;
  return true;
}

// Vercel kills functions around 10s on the default plan, so the whole handler works inside one budget
// and answers with a clean 502 instead of a platform timeout.
const TOTAL_BUDGET_MS = 8500;
const GEO_BLOCKED = new Set([403, 451]);

// v2.42.0 (scale): the CDN answers repeated requests for the same pair + interval, so thousands of users cost one upstream call.
// Short intervals get short cache times, long intervals longer ones. Always shorter than the candle itself.
const EDGE_TTL = { '1m': 8, '5m': 15, '15m': 20, '30m': 30, '1h': 30 };
function edgeCache(interval) {
  const s = EDGE_TTL[interval] || 45;
  return `public, s-maxage=${s}, stale-while-revalidate=${s * 2}`;
}

async function fetchWithTimeout(url, timeoutMs = 7500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'CryptoAnlaisPro/2.5', 'Accept': 'application/json' }
    });
    if (res.status === 429 || res.status === 418) {
      const retryAfter = parseInt(res.headers.get('retry-after') || '2', 10);
      const err = new Error(`RATE_LIMIT_${res.status}`);
      err.retryAfterMs = Math.min(Math.max(retryAfter, 1), 10) * 1000;
      throw err;
    }
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}

module.exports = async function handler(req, res) {
  if (!await globalLimits.enforce(req, res, { scope: 'api', limit: Number(process.env.API_RATE_LIMIT) || 140, windowSec: 60 })) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const symbol = String(req.query.symbol || 'BTCUSDT').toUpperCase().trim();
  if (!SYMBOL_REGEX.test(symbol)) {
    return res.status(400).json({ ok: false, error: 'Invalid symbol parameter. Expected USDT pair.' });
  }

  const interval = String(req.query.interval || '4h').toLowerCase().trim();
  if (!VALID_INTERVALS.has(interval)) {
    return res.status(400).json({ ok: false, error: 'Invalid interval parameter. Allowed: ' + [...VALID_INTERVALS].join(', ') + '.' });
  }

  const parsedLimit = parseInt(String(req.query.limit || '250'), 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 50), 1000) : 250;

  const urls = [
    `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
    `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
    `https://api1.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`
  ];

  const started = Date.now();
  const remaining = () => TOTAL_BUDGET_MS - (Date.now() - started);

  outer:
  for (const u of urls) {
    for (let attempt = 0; attempt <= 1; attempt++) {
      if (remaining() < 800) break outer;
      try {
        const data = await fetchWithTimeout(u, Math.min(4000, remaining()));
        if (Array.isArray(data) && data.length >= 40) {
          const valid = data.filter(validateKlineRow);
          if (valid.length >= 40) {
            res.setHeader('Cache-Control', edgeCache(interval));
            res.setHeader('X-Kline-Source', 'binance');
            return res.status(200).json(valid);
          }
        }
      } catch (err) {
        if (GEO_BLOCKED.has(err.status)) break; // region-blocked host: retrying will not help, try the next one
        if (attempt < 1) {
          const backoff = Math.min(err.retryAfterMs || 300, Math.max(0, remaining() - 1000));
          if (backoff > 0) await new Promise(r => setTimeout(r, backoff));
        }
      }
    }
  }

    // Multi-exchange fallback: Bybit v5 & OKX v5 (normalized to Binance kline array format)
  const BYBIT_INT = { '1m': '1', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '2h': '120', '4h': '240', '6h': '360', '12h': '720', '1d': 'D', '3d': 'D', '1w': 'W' };
  // OKX opens 6H and longer bars at 00:00 UTC+8 by default. The "utc" variants line up with Binance (00:00 UTC), so the
  // fallback gives the same candles and the same higher-timeframe bias.
  const OKX_INT = { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '2h': '2H', '4h': '4H', '6h': '6Hutc', '12h': '12Hutc', '1d': '1Dutc', '3d': '3Dutc', '1w': '1Wutc' };
  const STEP_MS = { '1m': 60000, '5m': 300000, '15m': 900000, '30m': 1800000, '1h': 3600000, '2h': 7200000, '4h': 14400000, '6h': 21600000, '12h': 43200000, '1d': 86400000, '3d': 259200000, '1w': 604800000 };
  const stepMs = STEP_MS[interval] || 14400000;

  // v2.54.0: Bybit spot first, then Bybit perpetuals, so coins that only trade on Bybit (or only as a perp) still get candles.
  if (BYBIT_INT[interval] && interval !== '3d') {
    for (const category of ['spot', 'linear']) {
      if (remaining() < 600) break;
      try {
        const bUrl = `https://api.bybit.com/v5/market/kline?category=${category}&symbol=${symbol}&interval=${BYBIT_INT[interval]}&limit=${Math.min(limit, 1000)}`;
        const bData = await fetchWithTimeout(bUrl, Math.min(4000, remaining()));
        const list = bData && bData.result && Array.isArray(bData.result.list) ? bData.result.list : [];
        if (list.length >= 40) {
          const norm = list.slice().reverse().map(r => [Number(r[0]), r[1], r[2], r[3], r[4], r[5], Number(r[0]) + stepMs - 1]).filter(validateKlineRow);
          if (norm.length >= 40) { res.setHeader('Cache-Control', edgeCache(interval)); res.setHeader('X-Kline-Source', category === 'spot' ? 'bybit' : 'bybit-perp'); return res.status(200).json(norm); }
        }
      } catch (_) {}
    }
  }

  if (OKX_INT[interval] && remaining() > 600) {
    try {
      const instId = symbol.replace(/USDT$/, '-USDT');
      const oUrl = `https://www.okx.com/api/v5/market/candles?instId=${instId}&bar=${OKX_INT[interval]}&limit=${Math.min(limit, 300)}`;
      const oData = await fetchWithTimeout(oUrl, Math.min(4000, remaining()));
      const list = oData && Array.isArray(oData.data) ? oData.data : [];
      if (list.length >= 40) {
        const norm = list.slice().reverse().map(r => [Number(r[0]), r[1], r[2], r[3], r[4], r[5], Number(r[0]) + stepMs - 1]).filter(validateKlineRow);
        if (norm.length >= 40) { res.setHeader('Cache-Control', edgeCache(interval)); res.setHeader('X-Kline-Source', 'okx'); return res.status(200).json(norm); }
      }
    } catch (_) {}
  }

  return res.status(502).json({ ok: false, error: 'Upstream klines unavailable' });
}

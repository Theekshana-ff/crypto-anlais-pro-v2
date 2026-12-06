const VALID_INTERVALS = new Set(['5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1d', '3d', '1w']);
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
  res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=20');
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
    return res.status(400).json({ ok: false, error: 'Invalid interval parameter. Allowed: 5m, 15m, 1h, 4h, 1d.' });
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

  return res.status(502).json({ ok: false, error: 'Upstream klines unavailable' });
}

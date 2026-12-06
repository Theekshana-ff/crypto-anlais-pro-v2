const VALID_INTERVALS = new Set(['5m', '15m', '1h', '4h', '1d']);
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

async function fetchWithTimeout(url, timeoutMs = 7500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'CryptoAnlaisPro/2.3', 'Accept': 'application/json' }
    });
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

  for (const u of urls) {
    for (let attempt = 0; attempt <= 2; attempt++) {
      try {
        const data = await fetchWithTimeout(u, 7500);
        if (Array.isArray(data) && data.length >= 40) {
          const valid = data.filter(validateKlineRow);
          if (valid.length >= 40) {
            return res.status(200).json(valid);
          }
        }
      } catch (err) {
        if (attempt < 2) {
          const backoff = err.retryAfterMs || (300 * Math.pow(2, attempt));
          await new Promise(r => setTimeout(r, backoff));
        }
      }
    }
  }

  return res.status(502).json({ ok: false, error: 'Upstream klines unavailable' });
}

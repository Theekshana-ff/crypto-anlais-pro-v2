const SYMBOL_REGEX = /^[A-Z0-9]{2,20}USDT$/;

async function fetchWithTimeout(url, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'CryptoAnlaisPro/2.5', 'Accept': 'application/json' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const urls = [
    'https://data-api.binance.vision/api/v3/ticker/24hr',
    'https://api.binance.com/api/v3/ticker/24hr',
    'https://api1.binance.com/api/v3/ticker/24hr'
  ];

  const deadline = Date.now() + 8500;
  for (const u of urls) {
    for (let attempt = 0; attempt <= 1; attempt++) {
      const left = deadline - Date.now();
      if (left < 800) break;
      try {
        const data = await fetchWithTimeout(u, Math.min(4000, left));
        if (Array.isArray(data) && data.length > 50) {
          const usdt = data
            .filter(t => t && typeof t.symbol === 'string' && SYMBOL_REGEX.test(t.symbol))
            .map(t => ({
              symbol: t.symbol,
              lastPrice: t.lastPrice,
              priceChangePercent: t.priceChangePercent,
              quoteVolume: t.quoteVolume,
              highPrice: t.highPrice,
              lowPrice: t.lowPrice
            }))
            .filter(t => Number.isFinite(parseFloat(t.lastPrice)) && parseFloat(t.lastPrice) > 0);
          res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=30');
          return res.status(200).json(usdt);
        }
      } catch (_) {
        if (attempt === 0) await new Promise(r => setTimeout(r, 250));
      }
    }
  }

  return res.status(502).json({ ok: false, error: 'Upstream tickers unavailable' });
}

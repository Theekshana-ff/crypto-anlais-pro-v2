export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate');

  const symbol = String(req.query.symbol || 'BTCUSDT').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const rawInterval = String(req.query.interval || '4h');
  const interval = ['15m', '1h', '4h', '1d'].includes(rawInterval) ? rawInterval : '4h';
  const limit = Math.min(Math.max(parseInt(req.query.limit || '210', 10) || 210, 40), 300);

  const urls = [
    `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
    `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
    `https://api1.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`
  ];

  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (r.ok) {
        const data = await r.json();
        if (Array.isArray(data) && data.length > 0) {
          return res.status(200).json(data);
        }
      }
    } catch (_) {}
  }

  return res.status(502).json({ error: 'Upstream klines unavailable' });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=25, stale-while-revalidate');

  const urls = [
    'https://data-api.binance.vision/api/v3/ticker/24hr',
    'https://api.binance.com/api/v3/ticker/24hr',
    'https://api1.binance.com/api/v3/ticker/24hr'
  ];

  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (r.ok) {
        const data = await r.json();
        if (Array.isArray(data) && data.length > 50) {
          const usdt = data
            .filter(t => t.symbol && t.symbol.endsWith('USDT'))
            .map(t => ({
              symbol: t.symbol,
              lastPrice: t.lastPrice,
              priceChangePercent: t.priceChangePercent,
              quoteVolume: t.quoteVolume,
              highPrice: t.highPrice,
              lowPrice: t.lowPrice
            }));
          return res.status(200).json(usdt);
        }
      }
    } catch (_) {}
  }

  return res.status(502).json({ error: 'Upstream tickers unavailable' });
}

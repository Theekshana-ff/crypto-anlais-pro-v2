function isSafeHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (_) {
    return false;
  }
}

async function fetchWithTimeout(url, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'CryptoAnlaisPro/2.1', 'Accept': 'application/json' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=120');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  try {
    const data = await fetchWithTimeout('https://min-api.cryptocompare.com/data/v2/news/?lang=EN', 7000);
    if (!data || !Array.isArray(data.Data)) {
      throw new Error('Invalid CryptoCompare payload');
    }
    const items = data.Data
      .filter(n => n && typeof n.title === 'string' && n.title.trim() && isSafeHttpUrl(n.url))
      .slice(0, 12)
      .map(n => ({
        id: String(n.id || ''),
        title: n.title.trim(),
        body: String(n.body || '').trim().slice(0, 180),
        url: n.url.trim(),
        source: String(n.source_info?.name || n.source || 'CryptoCompare').trim(),
        published_on: Number(n.published_on) || Math.floor(Date.now() / 1000),
        categories: String(n.categories || 'BTC').split('|')[0].trim() || 'BTC',
        imageurl: isSafeHttpUrl(n.imageurl) ? n.imageurl.trim() : ''
      }));
    return res.status(200).json({ ok: true, source: 'cryptocompare', fetchedAt: Date.now(), news: items });
  } catch (_) {
    return res.status(502).json({ ok: false, source: 'cryptocompare', error: 'Live crypto news unavailable', news: [] });
  }
}

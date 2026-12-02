function isSafeHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (_) {
    return false;
  }
}

function stripTags(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssItems(xml, sourceName) {
  const items = [];
  const itemRegex = /<item[\s\S]*?<\/item>/gi;
  const matches = xml.match(itemRegex) || [];
  for (const block of matches.slice(0, 10)) {
    const titleM = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkM = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const descM = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const dateM = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);

    const title = stripTags(titleM ? titleM[1] : '');
    const url = stripTags(linkM ? linkM[1] : '');
    const body = stripTags(descM ? descM[1] : '').slice(0, 170);
    const pubTs = dateM ? Math.floor(Date.parse(stripTags(dateM[1])) / 1000) : Math.floor(Date.now() / 1000);

    if (title && isSafeHttpUrl(url)) {
      let cat = 'BTC';
      const uTitle = title.toUpperCase();
      if (uTitle.includes('ETH') || uTitle.includes('ETHEREUM')) cat = 'ETH';
      else if (uTitle.includes('SOL') || uTitle.includes('SOLANA')) cat = 'SOL';
      else if (uTitle.includes('XRP') || uTitle.includes('RIPPLE')) cat = 'XRP';
      else if (uTitle.includes('BNB')) cat = 'BNB';

      items.push({
        id: url,
        title,
        body,
        url,
        source: sourceName,
        published_on: Number.isFinite(pubTs) ? pubTs : Math.floor(Date.now() / 1000),
        categories: cat,
        imageurl: ''
      });
    }
  }
  return items;
}

async function fetchText(url, timeoutMs = 6500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CryptoAnlaisPro/2.2)',
        'Accept': 'application/json, application/rss+xml, application/xml, text/xml'
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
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

  // 1. Primary: CryptoCompare API
  try {
    const raw = await fetchText('https://min-api.cryptocompare.com/data/v2/news/?lang=EN', 6500);
    const data = JSON.parse(raw);
    if (data && Array.isArray(data.Data) && data.Data.length > 0) {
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
      if (items.length > 0) {
        return res.status(200).json({ ok: true, source: 'cryptocompare', fetchedAt: Date.now(), news: items });
      }
    }
  } catch (_) {}

  // 2. Authentic Live RSS Fallbacks (if CryptoCompare rate-limits Vercel IP)
  const rssSources = [
    { name: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
    { name: 'CoinDesk', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
    { name: 'Decrypt', url: 'https://decrypt.co/feed' }
  ];

  for (const src of rssSources) {
    try {
      const xml = await fetchText(src.url, 6000);
      const items = parseRssItems(xml, src.name);
      if (items.length > 0) {
        return res.status(200).json({ ok: true, source: src.name, fetchedAt: Date.now(), news: items });
      }
    } catch (_) {}
  }

  return res.status(502).json({ ok: false, source: 'none', error: 'Live crypto news unavailable', news: [] });
}

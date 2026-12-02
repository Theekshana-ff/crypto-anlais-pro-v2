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

function detectCoinTag(text) {
  const u = String(text || '').toUpperCase();
  if (u.includes('ETH') || u.includes('ETHEREUM')) return 'ETH';
  if (u.includes('SOL') || u.includes('SOLANA')) return 'SOL';
  if (u.includes('XRP') || u.includes('RIPPLE')) return 'XRP';
  if (u.includes('BNB') || u.includes('BINANCE')) return 'BNB';
  if (u.includes('DOGE') || u.includes('DOGECOIN')) return 'DOGE';
  if (u.includes('ADA') || u.includes('CARDANO')) return 'ADA';
  if (u.includes('TON') || u.includes('TONCOIN')) return 'TON';
  if (u.includes('SUI')) return 'SUI';
  return 'BTC';
}

function extractImageFromRss(block) {
  const patterns = [
    /<media:content[^>]+url=["']([^"']+)["']/i,
    /<media:thumbnail[^>]+url=["']([^"']+)["']/i,
    /<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image/i,
    /<enclosure[^>]+type=["']image[^>]+url=["']([^"']+)["']/i,
    /<img[^>]+src=["']([^"']+)["']/i
  ];
  for (const re of patterns) {
    const m = block.match(re);
    if (m && isSafeHttpUrl(m[1])) return m[1].trim();
  }
  return '';
}

function parseRssItems(xml, defaultSource) {
  const items = [];
  const matches = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const block of matches.slice(0, 12)) {
    const titleM = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkM = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const descM = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const dateM = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);
    const sourceM = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i);

    const title = stripTags(titleM ? titleM[1] : '');
    const url = stripTags(linkM ? linkM[1] : '');
    const body = stripTags(descM ? descM[1] : '').slice(0, 160);
    const pubTs = dateM ? Math.floor(Date.parse(stripTags(dateM[1])) / 1000) : Math.floor(Date.now() / 1000);
    const source = stripTags(sourceM ? sourceM[1] : '') || defaultSource;
    const imageurl = extractImageFromRss(block);

    if (title && isSafeHttpUrl(url)) {
      items.push({
        id: url,
        title,
        body: body && body !== title ? body : '',
        url,
        source,
        published_on: Number.isFinite(pubTs) ? pubTs : Math.floor(Date.now() / 1000),
        categories: detectCoinTag(title),
        imageurl
      });
    }
  }
  return items;
}

async function fetchText(url, timeoutMs = 4500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'application/json, application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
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

  // 1. CoinMarketCap Live News API (includes cover images & source info)
  try {
    const raw = await fetchText('https://api.coinmarketcap.com/content/v3/news?coins=&page=1&size=12', 4500);
    const data = JSON.parse(raw);
    const list = Array.isArray(data?.data) ? data.data : [];
    const items = list
      .filter(n => n?.meta?.title && isSafeHttpUrl(n?.meta?.sourceUrl))
      .slice(0, 12)
      .map(n => {
        const m = n.meta;
        const pubTs = m.releasedAt ? Math.floor(Date.parse(m.releasedAt) / 1000) : Math.floor(Date.now() / 1000);
        return {
          id: String(m.id || m.sourceUrl),
          title: String(m.title).trim(),
          body: String(m.subtitle || '').trim().slice(0, 170),
          url: m.sourceUrl.trim(),
          source: String(m.sourceName || 'CoinMarketCap').trim(),
          published_on: Number.isFinite(pubTs) ? pubTs : Math.floor(Date.now() / 1000),
          categories: detectCoinTag(m.title),
          imageurl: isSafeHttpUrl(n.cover) ? n.cover.trim() : ''
        };
      });
    if (items.length > 0) {
      return res.status(200).json({ ok: true, source: 'CoinMarketCap', fetchedAt: Date.now(), news: items });
    }
  } catch (_) {}

  // 2. CryptoCompare API (includes article thumbnails)
  try {
    const raw = await fetchText('https://min-api.cryptocompare.com/data/v2/news/?lang=EN', 4500);
    const data = JSON.parse(raw);
    if (data && Array.isArray(data.Data) && data.Data.length > 0) {
      const items = data.Data
        .filter(n => n && typeof n.title === 'string' && n.title.trim() && isSafeHttpUrl(n.url))
        .slice(0, 12)
        .map(n => ({
          id: String(n.id || ''),
          title: n.title.trim(),
          body: String(n.body || '').trim().slice(0, 170),
          url: n.url.trim(),
          source: String(n.source_info?.name || n.source || 'CryptoCompare').trim(),
          published_on: Number(n.published_on) || Math.floor(Date.now() / 1000),
          categories: String(n.categories || 'BTC').split('|')[0].trim() || detectCoinTag(n.title),
          imageurl: isSafeHttpUrl(n.imageurl) ? n.imageurl.trim() : ''
        }));
      if (items.length > 0) {
        return res.status(200).json({ ok: true, source: 'CryptoCompare', fetchedAt: Date.now(), news: items });
      }
    }
  } catch (_) {}

  // 3. Authentic Live RSS Feeds (Cointelegraph, Decrypt, CoinDesk, Google News Crypto)
  const rssSources = [
    { name: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
    { name: 'Decrypt', url: 'https://decrypt.co/feed' },
    { name: 'CoinDesk', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
    { name: 'Google News', url: 'https://news.google.com/rss/search?q=cryptocurrency+OR+bitcoin+when:1d&hl=en-US&gl=US&ceid=US:en' }
  ];

  for (const src of rssSources) {
    try {
      const xml = await fetchText(src.url, 4000);
      const items = parseRssItems(xml, src.name);
      if (items.length > 0) {
        return res.status(200).json({ ok: true, source: src.name, fetchedAt: Date.now(), news: items });
      }
    } catch (_) {}
  }

  return res.status(502).json({ ok: false, source: 'none', error: 'Live crypto news unavailable', news: [] });
}

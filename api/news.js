const globalLimits = require('../lib/global-limits');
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
    // Decode entities in ONE pass so "&amp;lt;" becomes "&lt;" (not "<"), and handle numeric entities like &#8217;
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
      const k = e.toLowerCase();
      if (k === 'amp') return '&';
      if (k === 'lt') return '<';
      if (k === 'gt') return '>';
      if (k === 'quot') return '"';
      if (k === 'apos') return "'";
      if (k === 'nbsp') return ' ';
      const cp = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

// Whole-word matching: "Canada" must not tag ADA, "solution" must not tag SOL, "method" must not tag ETH.
const COIN_TAG_RULES = [
  ['ETH', /\b(ETH|ETHEREUM)\b/],
  ['SOL', /\b(SOL|SOLANA)\b/],
  ['XRP', /\b(XRP|RIPPLE)\b/],
  ['BNB', /\b(BNB|BINANCE)\b/],
  ['DOGE', /\b(DOGE|DOGECOIN)\b/],
  ['ADA', /\b(ADA|CARDANO)\b/],
  ['TON', /\b(TON|TONCOIN)\b/],
  ['SUI', /\bSUI\b/]
];

function detectCoinTag(text) {
  const u = String(text || '').toUpperCase();
  for (const [tag, re] of COIN_TAG_RULES) {
    if (re.test(u)) return tag;
  }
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

async function fetchCoinMarketCap() {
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
  if (!items.length) throw new Error('CMC empty');
  return { source: 'CoinMarketCap', news: items };
}

async function fetchCryptoCompare() {
  const raw = await fetchText('https://min-api.cryptocompare.com/data/v2/news/?lang=EN', 4500);
  const data = JSON.parse(raw);
  if (!data || !Array.isArray(data.Data) || !data.Data.length) throw new Error('CC empty');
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
  if (!items.length) throw new Error('CC no valid items');
  return { source: 'CryptoCompare', news: items };
}

async function fetchRss(name, url) {
  const xml = await fetchText(url, 4500);
  const items = parseRssItems(xml, name);
  if (!items.length) throw new Error(`${name} empty`);
  return { source: name, news: items };
}


async function fetchCryptoCurrencyCv() {
  const raw = await fetchText('https://cryptocurrency.cv/api/news?limit=12', 4500);
  const data = JSON.parse(raw);
  const list = Array.isArray(data?.articles) ? data.articles : (Array.isArray(data) ? data : []);
  const items = list
    .filter(n => n && n.title && isSafeHttpUrl(n.link || n.url))
    .slice(0, 12)
    .map(n => {
      const url = (n.link || n.url).trim();
      const pubRaw = n.pubDate || n.publishedAt || n.date;
      const pubTs = pubRaw ? Math.floor(Date.parse(pubRaw) / 1000) : Math.floor(Date.now() / 1000);
      return {
        id: url,
        title: String(n.title).trim(),
        body: stripTags(n.description || n.summary || '').slice(0, 170),
        url,
        source: String(n.source || n.sourceName || 'Crypto News').trim(),
        published_on: Number.isFinite(pubTs) ? pubTs : Math.floor(Date.now() / 1000),
        categories: detectCoinTag(n.title),
        imageurl: isSafeHttpUrl(n.image || n.imageUrl || n.thumbnail) ? String(n.image || n.imageUrl || n.thumbnail).trim() : ''
      };
    });
  if (!items.length) throw new Error('cryptocurrency.cv empty');
  return { source: 'Live Aggregator', news: items };
}

function fetchLiveNews() {
  return Promise.any([
    fetchCryptoCurrencyCv(),
    fetchCoinMarketCap(),
    fetchCryptoCompare(),
    fetchRss('Cointelegraph', 'https://cointelegraph.com/rss'),
    fetchRss('Decrypt', 'https://decrypt.co/feed'),
    fetchRss('CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/'),
    fetchRss('Google News', 'https://news.google.com/rss/search?q=cryptocurrency+OR+bitcoin+when:1d&hl=en-US&gl=US&ceid=US:en')
  ]);
}

module.exports = async function handler(req, res) {
  if (!await globalLimits.enforce(req, res, { scope: 'api', limit: Number(process.env.API_RATE_LIMIT) || 140, windowSec: 60 })) return;
  // Failures must never be cached by the CDN: only the success path below sets a shared-cache lifetime.
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  // Race all authentic live news sources in parallel: the fastest valid feed wins.
  try {
    const result = await fetchLiveNews();
    res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=120');
    return res.status(200).json({ ok: true, source: result.source, fetchedAt: Date.now(), news: result.news });
  } catch (_) {
    return res.status(502).json({ ok: false, source: 'none', error: 'Live crypto news unavailable', news: [] });
  }
};

module.exports.detectCoinTag = detectCoinTag;
module.exports.parseRssItems = parseRssItems;
module.exports.fetchLiveNews = fetchLiveNews;

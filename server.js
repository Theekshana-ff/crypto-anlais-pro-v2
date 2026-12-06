const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.resolve(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

const VALID_INTERVALS = new Set(['5m', '15m', '1h', '4h', '1d']);
const SYMBOL_REGEX = /^[A-Z0-9]{2,20}USDT$/;
const IP_REGEX = /^[0-9a-fA-F:.]{3,45}$/;

// Sliding-window in-memory rate limiter for /api/*
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 140;
const rateStore = new Map();

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string') {
    const candidate = xff.split(',')[0].trim();
    if (IP_REGEX.test(candidate)) return candidate;
  }
  const remote = String(req.socket?.remoteAddress || 'local').replace(/^::ffff:/, '');
  return IP_REGEX.test(remote) ? remote : 'local';
}

function checkRateLimit(req, res) {
  const ip = getClientIp(req);
  const now = Date.now();
  let bucket = rateStore.get(ip);
  if (!bucket || now - bucket.start > RATE_LIMIT_WINDOW_MS) {
    bucket = { start: now, count: 0 };
  }
  bucket.count += 1;
  rateStore.set(ip, bucket);
  if (rateStore.size > 2000) {
    for (const [k, v] of rateStore.entries()) {
      if (now - v.start > RATE_LIMIT_WINDOW_MS) rateStore.delete(k);
    }
  }
  res.setHeader('X-RateLimit-Limit', String(RATE_LIMIT_MAX));
  res.setHeader('X-RateLimit-Remaining', String(Math.max(0, RATE_LIMIT_MAX - bucket.count)));
  if (bucket.count > RATE_LIMIT_MAX) {
    res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8', 'Retry-After': '60' });
    res.end(JSON.stringify({ ok: false, error: 'Too many requests. Please slow down.' }));
    return false;
  }
  return true;
}

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://data-api.binance.vision https://api.binance.com https://api1.binance.com https://min-api.cryptocompare.com https://cryptocurrency.cv https://api.rss2json.com wss://stream.binance.com:9443 wss://data-stream.binance.vision; frame-ancestors 'none';"
  );
}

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
  const matches = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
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

function fetchRaw(url, timeoutMs = 7500) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: { 'User-Agent': 'CryptoAnlaisPro/2.3', 'Accept': 'application/json, application/rss+xml, text/xml' },
      timeout: timeoutMs
    }, (res) => {
      if (res.statusCode === 429 || res.statusCode === 418) {
        const retryAfter = parseInt(res.headers['retry-after'] || '2', 10);
        res.resume();
        const err = new Error(`RATE_LIMIT_${res.statusCode}`);
        err.retryAfterMs = Math.min(Math.max(retryAfter, 1), 10) * 1000;
        return reject(err);
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      let data = '';
      res.on('data', chunk => {
        data += chunk;
        if (data.length > 15 * 1024 * 1024) {
          req.destroy();
          reject(new Error('Response too large'));
        }
      });
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
  });
}

async function fetchJsonWithBackoff(urls, validator, retriesPerUrl = 2) {
  let lastErr;
  for (const u of urls) {
    for (let attempt = 0; attempt <= retriesPerUrl; attempt++) {
      try {
        const raw = await fetchRaw(u, 7500);
        const data = JSON.parse(raw);
        if (!validator || validator(data)) return data;
        throw new Error('Upstream validation failed');
      } catch (e) {
        lastErr = e;
        if (attempt < retriesPerUrl) {
          const delay = e.retryAfterMs || (300 * Math.pow(2, attempt));
          await new Promise(r => setTimeout(r, delay));
        }
      }
    }
  }
  throw lastErr || new Error('All upstreams failed');
}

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

const server = http.createServer(async (req, res) => {
  setSecurityHeaders(res);

  let urlObj;
  try {
    urlObj = new URL(req.url, `http://localhost:${PORT}`);
  } catch (_) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  const pathname = urlObj.pathname;

  if (pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Method Not Allowed' }));
      return;
    }
    if (!checkRateLimit(req, res)) return;
  }

  // 1. Live Crypto News Proxy (CryptoCompare + authentic live RSS fallback)
  if (pathname === '/api/news') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=180');
    try {
      const data = await fetchJsonWithBackoff(
        ['https://min-api.cryptocompare.com/data/v2/news/?lang=EN'],
        (d) => d && Array.isArray(d.Data) && d.Data.length > 0,
        1
      );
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
        res.writeHead(200);
        res.end(JSON.stringify({ ok: true, source: 'cryptocompare', fetchedAt: Date.now(), news: items }));
        return;
      }
    } catch (_) {}

    const rssSources = [
      { name: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
      { name: 'CoinDesk', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
      { name: 'Decrypt', url: 'https://decrypt.co/feed' },
      { name: 'Google News', url: 'https://news.google.com/rss/search?q=cryptocurrency+OR+bitcoin+when:1d&hl=en-US&gl=US&ceid=US:en' }
    ];
    for (const src of rssSources) {
      try {
        const xml = await fetchRaw(src.url, 6000);
        const items = parseRssItems(xml, src.name);
        if (items.length > 0) {
          res.writeHead(200);
          res.end(JSON.stringify({ ok: true, source: src.name, fetchedAt: Date.now(), news: items }));
          return;
        }
      } catch (_) {}
    }

    res.writeHead(502);
    res.end(JSON.stringify({ ok: false, source: 'none', error: 'Live crypto news unavailable', news: [] }));
    return;
  }

  // 2. Live Binance 24h Tickers Proxy
  if (pathname === '/api/tickers') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=20');
    try {
      const data = await fetchJsonWithBackoff([
        'https://data-api.binance.vision/api/v3/ticker/24hr',
        'https://api.binance.com/api/v3/ticker/24hr',
        'https://api1.binance.com/api/v3/ticker/24hr'
      ], (d) => Array.isArray(d) && d.length > 50, 1);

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

      res.writeHead(200);
      res.end(JSON.stringify(usdt));
    } catch (_) {
      res.writeHead(502);
      res.end(JSON.stringify({ ok: false, error: 'Tickers unavailable' }));
    }
    return;
  }

  // 3. Live Binance Klines Proxy
  if (pathname === '/api/klines') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=15');

    const rawSymbol = (urlObj.searchParams.get('symbol') || 'BTCUSDT').toUpperCase().trim();
    if (!SYMBOL_REGEX.test(rawSymbol)) {
      res.writeHead(400);
      res.end(JSON.stringify({ ok: false, error: 'Invalid symbol parameter. Expected USDT pair (e.g., BTCUSDT).' }));
      return;
    }

    const rawInterval = (urlObj.searchParams.get('interval') || '4h').toLowerCase().trim();
    if (!VALID_INTERVALS.has(rawInterval)) {
      res.writeHead(400);
      res.end(JSON.stringify({ ok: false, error: 'Invalid interval parameter. Allowed: 5m, 15m, 1h, 4h, 1d.' }));
      return;
    }

    const parsedLimit = parseInt(urlObj.searchParams.get('limit') || '250', 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 50), 1000) : 250;

    try {
      const data = await fetchJsonWithBackoff([
        `https://data-api.binance.vision/api/v3/klines?symbol=${rawSymbol}&interval=${rawInterval}&limit=${limit}`,
        `https://api.binance.com/api/v3/klines?symbol=${rawSymbol}&interval=${rawInterval}&limit=${limit}`,
        `https://api1.binance.com/api/v3/klines?symbol=${rawSymbol}&interval=${rawInterval}&limit=${limit}`
      ], (d) => Array.isArray(d) && d.length >= 40 && d.filter(validateKlineRow).length >= 40, 2);

      res.writeHead(200);
      res.end(JSON.stringify(data.filter(validateKlineRow)));
    } catch (_) {
      res.writeHead(502);
      res.end(JSON.stringify({ ok: false, error: 'Klines unavailable' }));
    }
    return;
  }

  // 4. Static files from /public (Strict path traversal prevention)
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch (_) {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  const relPath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  let filePath = path.resolve(PUBLIC_DIR, relPath);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      filePath = path.join(PUBLIC_DIR, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    fs.readFile(filePath, (readErr, content) => {
      if (readErr) {
        res.writeHead(500);
        res.end('Server Error');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(content);
    });
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n================================================`);
  console.log(`  CryptoAnlais Pro v2.3 is running!`);
  console.log(`  Local / Termux URL : http://localhost:${PORT}`);
  console.log(`  Press CTRL + C to stop`);
  console.log(`================================================\n`);
});

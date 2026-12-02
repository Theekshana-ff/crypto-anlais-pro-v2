const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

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

function fetchJson(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: { 'User-Agent': 'CryptoAnlaisPro/2.0' },
      timeout: timeoutMs
    }, (res) => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
  });
}

async function fetchFirstJson(urls) {
  let lastErr;
  for (const u of urls) {
    try { return await fetchJson(u, 7500); }
    catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('All upstreams failed');
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  // 1. Live Crypto News Proxy
  if (pathname === '/api/news') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const data = await fetchJson('https://min-api.cryptocompare.com/data/v2/news/?lang=EN');
      const items = (data && data.Data ? data.Data : []).slice(0, 12).map(n => ({
        id: n.id,
        title: n.title,
        body: (n.body || '').slice(0, 160),
        url: n.url,
        source: n.source_info?.name || n.source || 'Crypto News',
        published_on: n.published_on,
        categories: n.categories || 'BTC',
        imageurl: n.imageurl || ''
      }));
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true, news: items }));
    } catch (_) {
      res.writeHead(200);
      res.end(JSON.stringify({ ok: false, news: [] }));
    }
    return;
  }

  // 2. Live Binance 24h Tickers Proxy (All USDT Coins)
  if (pathname === '/api/tickers') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const data = await fetchFirstJson([
        'https://data-api.binance.vision/api/v3/ticker/24hr',
        'https://api.binance.com/api/v3/ticker/24hr',
        'https://api1.binance.com/api/v3/ticker/24hr'
      ]);
      const usdt = (Array.isArray(data) ? data : [])
        .filter(t => t.symbol && t.symbol.endsWith('USDT'))
        .map(t => ({
          symbol: t.symbol,
          lastPrice: t.lastPrice,
          priceChangePercent: t.priceChangePercent,
          quoteVolume: t.quoteVolume,
          highPrice: t.highPrice,
          lowPrice: t.lowPrice
        }));
      res.writeHead(200);
      res.end(JSON.stringify(usdt));
    } catch (_) {
      res.writeHead(502);
      res.end(JSON.stringify({ error: 'Tickers unavailable' }));
    }
    return;
  }

  // 3. Live Binance Klines Proxy
  if (pathname === '/api/klines') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const symbol = (urlObj.searchParams.get('symbol') || 'BTCUSDT').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const rawInterval = urlObj.searchParams.get('interval') || '4h';
    const interval = ['15m', '1h', '4h', '1d'].includes(rawInterval) ? rawInterval : '4h';
    const limit = Math.min(Math.max(parseInt(urlObj.searchParams.get('limit') || '210', 10) || 210, 40), 300);
    try {
      const data = await fetchFirstJson([
        `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
        `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
        `https://api1.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`
      ]);
      res.writeHead(200);
      res.end(JSON.stringify(data));
    } catch (_) {
      res.writeHead(502);
      res.end(JSON.stringify({ error: 'Klines unavailable' }));
    }
    return;
  }

  // 4. Static files from /public
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  filePath = path.normalize(filePath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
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
  console.log(`  CryptoAnlais Pro v2 is running!`);
  console.log(`  Local / Termux URL : http://localhost:${PORT}`);
  console.log(`  Press CTRL + C to stop`);
  console.log(`================================================\n`);
});

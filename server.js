// CryptoAnlais Pro: local / Termux server.
// The /api/* routes reuse the exact same handlers Vercel runs (api/*.js), so local and
// deployed behaviour can no longer drift apart. Requires Node 18+ (global fetch).
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');


// Tiny .env loader (no dependency): lets a local / Termux run read AI_API_KEY, CRAWL4AI_KEY ... from a .env file.
// Real environment variables always win. The .env file is git-ignored; never commit it.
(function loadDotEnv() {
  try {
    const raw = require('fs').readFileSync(require('path').join(__dirname, '.env'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
      if (!m || m[1].startsWith('#')) continue;
      let v = m[2];
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[m[1]] === undefined) process.env[m[1]] = v;
    }
  } catch (_) { /* no .env file: fine */ }
})();

const PKG_VERSION = (() => { try { return require('./package.json').version; } catch (_) { return ''; } })();
const PORT = Number(process.env.PORT) || 3000;
// Safer default: only this device. Use HOST=0.0.0.0 to open it to your Wi-Fi network.
const HOST = process.env.HOST || '127.0.0.1';
// Only trust X-Forwarded-For when you really run behind your own reverse proxy.
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const PUBLIC_DIR = path.resolve(__dirname, 'public');

const API_HANDLERS = {
  '/api/news': require('./api/news.js'),
  '/api/tickers': require('./api/tickers.js'),
  '/api/klines': require('./api/klines.js'),
  '/api/trades': require('./api/trades.js'),
  '/api/trades-history': require('./api/trades-history.js'),
  '/api/futures': require('./api/futures.js'),
  '/api/telegram': require('./api/telegram.js'),
  '/api/fng': require('./api/fng.js'),
  '/api/deep': require('./api/deep.js'),
  '/api/online': require('./api/online.js'),
  '/api/ai': require('./api/ai.js')
};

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

const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://api.bybit.com wss://stream.bybit.com https://data-api.binance.vision https://api.binance.com https://api1.binance.com https://fapi.binance.com https://min-api.cryptocompare.com https://cryptocurrency.cv https://api.rss2json.com wss://stream.binance.com:9443 wss://stream.binance.com wss://data-stream.binance.vision wss://stream.bybit.com; frame-ancestors 'none';";

// ---- sliding-window rate limiter for /api/* ----
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 140;
const IP_REGEX = /^[0-9a-fA-F:.]{3,45}$/;
const rateStore = new Map();

function getClientIp(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string') {
      const candidate = xff.split(',')[0].trim();
      if (IP_REGEX.test(candidate)) return candidate;
    }
  }
  const remote = String(req.socket?.remoteAddress || 'local').replace(/^::ffff:/, '');
  return IP_REGEX.test(remote) ? remote : 'local';
}

function checkRateLimit(req, res) {
  const ip = getClientIp(req);
  const now = Date.now();
  let bucket = rateStore.get(ip);
  if (!bucket || now - bucket.start > RATE_LIMIT_WINDOW_MS) bucket = { start: now, count: 0 };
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
  res.setHeader('Content-Security-Policy', CSP);
}

// Give the Vercel-style handlers (req.query, res.status().json()) a Node http shape.
function adaptForHandler(req, res, urlObj) {
  req.query = Object.fromEntries(urlObj.searchParams.entries());
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => {
    if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(obj));
    return res;
  };
}

// Vercel parses JSON bodies for us; locally we do it ourselves (bounded to 8 KB).
function readJsonBody(req, limit = 8 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        const err = new Error('Request body too large');
        err.statusCode = 413;
        reject(err);
        req.removeAllListeners('data');   // stop storing it, but let the 413 answer reach the client
        req.resume();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch (_) { const err = new Error('Invalid JSON body'); err.statusCode = 400; reject(err); }
    });
    req.on('error', reject);
  });
}

const gzCache = new Map();

function sendStatic(req, pathname, res) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch (_) {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  if (decodedPath.includes('\0')) {   // a NUL byte makes fs.stat throw synchronously and would crash the server
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  const relPath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC_DIR, relPath);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    let target = filePath;
    if (err || !stats.isFile()) {
      // A missing asset (anything with a file extension) is a real 404, not the app shell.
      if (path.extname(relPath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      target = path.join(PUBLIC_DIR, 'index.html');
    }
    const ext = path.extname(target).toLowerCase();
    fs.readFile(target, (readErr, content) => {
      if (readErr) {
        res.writeHead(500);
        res.end('Server Error');
        return;
      }
      // v2.42.0 (scale): ETag + gzip. Repeat visits get a tiny 304, first visits download ~4x less (app code is ~1.2 MB of text).
      const etag = '"' + crypto.createHash('md5').update(content).digest('hex') + '"';
      const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300', 'ETag': etag, 'Vary': 'Accept-Encoding' };
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
      const textual = ['.html', '.css', '.js', '.json', '.svg'].includes(ext);
      if (textual && content.length > 1024 && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) {
        let gz = gzCache.get(etag);
        if (!gz) { gz = zlib.gzipSync(content, { level: 6 }); gzCache.set(etag, gz); if (gzCache.size > 200) gzCache.delete(gzCache.keys().next().value); }
        headers['Content-Encoding'] = 'gzip';
        headers['Content-Length'] = gz.length;
        res.writeHead(200, headers);
        res.end(gz);
        return;
      }
      res.writeHead(200, headers);
      res.end(content);
    });
  });
}

const server = http.createServer(async (req, res) => {
  try {
    await handleRequest(req, res);
  } catch (_) {
    // Last safety net: one bad request must never stop the whole server.
    try {
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Server Error');
    } catch (__) { /* connection already gone */ }
  }
});

async function handleRequest(req, res) {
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
    const handler = API_HANDLERS[pathname];
    if (!handler) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Unknown API route' }));
      return;
    }
    const allowPost = pathname === '/api/telegram' || pathname === '/api/ai';
    const methodOk = allowPost ? (req.method === 'POST' || req.method === 'GET') : (req.method === 'GET' || req.method === 'HEAD');
    if (!methodOk) {
      res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8', 'Allow': allowPost ? 'GET, POST' : 'GET, HEAD' });
      res.end(JSON.stringify({ ok: false, error: 'Method Not Allowed' }));
      return;
    }
    if (!checkRateLimit(req, res)) return;
    adaptForHandler(req, res, urlObj);
    if (allowPost && req.method === 'POST') {
      try {
        req.body = await readJsonBody(req, pathname === '/api/ai' ? 24 * 1024 : undefined);
      } catch (e) {
        if (e.statusCode === 413) res.setHeader('Connection', 'close');
        res.status(e.statusCode || 400).json({ ok: false, error: e.message || 'Bad request body' });
        return;
      }
    }
    try {
      await handler(req, res);
    } catch (_) {
      if (!res.headersSent) res.status(502).json({ ok: false, error: 'Upstream error' });
      else res.end();
    }
    return;
  }

  sendStatic(req, pathname, res);
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use. Stop the other server or run: PORT=${PORT + 1} node server.js`);
  else console.error(`Server could not start: ${err.message}`);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`\n================================================`);
  console.log(`  CryptoAnlais Pro v${PKG_VERSION} is running!`);
  console.log(`  URL : http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  if (HOST === '127.0.0.1') console.log(`  (this device only. Use HOST=0.0.0.0 to share on your network)`);
  console.log(`  Press CTRL + C to stop`);
  console.log(`================================================\n`);
});

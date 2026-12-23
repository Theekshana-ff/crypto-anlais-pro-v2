'use strict';
const globalLimits = require('../lib/global-limits');
// Real executed trades for a time window (used to fill the footprint of candles that closed BEFORE the page was opened).
// Source: Binance USDT-M futures aggTrades (public, has the aggressor side). Paged forward by aggregate id inside one time budget;
// the client keeps calling with `fromId` until `done` is true. Nothing is synthesized: if the exchange is unreachable the answer is a clean error.
const BUDGET_MS = 7000;
// perp first (same instrument as the live Bybit perp tape), then spot mirrors that are not region-blocked (the klines API already uses them)
const SOURCES = [
  { name: 'binance-futures-aggTrades', url: (sym, q) => `https://fapi.binance.com/fapi/v1/aggTrades?symbol=${sym}&${q}&limit=1000` },
  { name: 'binance-spot-aggTrades', url: (sym, q) => `https://data-api.binance.vision/api/v3/aggTrades?symbol=${sym}&${q}&limit=1000` },
  { name: 'binance-spot-aggTrades', url: (sym, q) => `https://api.binance.com/api/v3/aggTrades?symbol=${sym}&${q}&limit=1000` }
];
const MAX_WINDOW_MS = 3 * 3600e3;

async function getJson(url, ms) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json', 'User-Agent': 'CryptoAnlaisPro/2.5' } });
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    return await r.json();
  } finally { clearTimeout(id); }
}

module.exports = async function handler(req, res) {
  if (!await globalLimits.enforce(req, res, { scope: 'api', limit: Number(process.env.API_RATE_LIMIT) || 140, windowSec: 60 })) return;
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  const symbol = String(req.query.symbol || '').toUpperCase();
  if (!/^[A-Z0-9]{2,30}$/.test(symbol)) return res.status(400).json({ ok: false, error: 'Invalid symbol.' });
  const startTime = Math.floor(Number(req.query.startTime));
  const endTime = Math.floor(Number(req.query.endTime));
  const fromId = req.query.fromId === undefined || req.query.fromId === '' ? null : Math.floor(Number(req.query.fromId));
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || startTime <= 0 || endTime <= startTime || endTime - startTime > MAX_WINDOW_MS || (fromId !== null && !(fromId >= 0))) {
    return res.status(400).json({ ok: false, error: 'Invalid time window (max 3h).' });
  }
  const started = Date.now();
  const preferred = String(req.query.src || '');
  let chunk = startTime, rows = [], cursor = fromId, done = false, lastId = fromId, error = null, used = null;
  const order = SOURCES.filter((x) => x.name === preferred).concat(SOURCES.filter((x) => x.name !== preferred || false));
  const seen = new Set();
  for (const src of order) {
    const key = src.url('X', 'Y'); if (seen.has(key)) continue; seen.add(key);
    if (Date.now() - started > BUDGET_MS - 900) break;
    try {
      while (Date.now() - started < BUDGET_MS - 700) {
        const q = cursor === null ? `startTime=${chunk}&endTime=${Math.min(endTime - 1, chunk + 3599e3)}` : `fromId=${cursor}`;
        const list = await getJson(src.url(symbol, q), Math.max(800, BUDGET_MS - (Date.now() - started)));
        if (!Array.isArray(list)) throw new Error('bad response');
        used = src.name;
        if (!list.length) { if (cursor === null && chunk + 3599e3 < endTime - 1) { chunk += 3599e3 + 1; continue; } done = true; break; }
        let reached = false;
        for (const x of list) {
          const t = Number(x.T), p = Number(x.p), v = Number(x.q);
          if (t >= endTime) { reached = true; break; }
          if (Number.isFinite(t) && p > 0 && v > 0) rows.push([t, p, v, x.m ? 0 : 1]);   // m = buyer is the maker -> the aggressor SOLD
          lastId = Number(x.a);
        }
        if (!reached && list.length < 1000 && cursor === null && chunk + 3599e3 < endTime - 1) { chunk += 3599e3 + 1; continue; }
        if (reached || list.length < 1000) { done = true; break; }
        cursor = lastId + 1;
      }
      error = null;
      break;                                    // this source answered: stay on it (ids differ between sources)
    } catch (e) {
      error = e && e.status ? `Exchange HTTP ${e.status}` : 'Exchange request failed';
      if (rows.length || fromId !== null) break;   // never switch source in the middle of an id cursor
    }
  }
  if (error && !rows.length) return res.status(502).json({ ok: false, error });
  return res.status(200).json({ ok: true, symbol, trades: rows, count: rows.length, done, nextFromId: done ? null : (lastId === null ? null : lastId + 1), source: used, note: error ? 'partial: ' + error : undefined });
};

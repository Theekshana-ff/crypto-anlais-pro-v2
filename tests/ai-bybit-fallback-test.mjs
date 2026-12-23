// v2.54.0: the AI Analyst can analyse a coin that is NOT on Binance spot (Bybit-only listing).
import assert from 'assert';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const deps = require('../lib/ai-deps.js');
const market = require('../lib/ai-market.js');
const realFetch = deps.fetch;

const now = Date.UTC(2026, 11, 20, 12, 0, 0);
const step = 3600000;
// Bybit returns newest first: [startTime, open, high, low, close, volume, turnover]
const list = Array.from({ length: 120 }, (_, i) => { const t = now - (i + 2) * step; const c = 1 + (120 - i) * 0.001; return [String(t), String(c), String(c + 0.01), String(c - 0.01), String(c + 0.002), '1000', '1000']; });

const calls = [];
deps.fetch = async (url) => {
  const u = String(url); calls.push(u);
  const json = (b) => ({ ok: true, json: async () => b });
  if (u.includes('binance')) return { ok: false, json: async () => ({}) };           // not listed on Binance
  if (u.includes('/v5/market/kline') && u.includes('category=spot')) return json({ result: { list } });
  if (u.includes('/v5/market/tickers') && u.includes('category=spot')) return json({ result: { list: [{ symbol: 'NEWUSDT', lastPrice: '1.12' }] } });
  if (u.includes('/v5/market/orderbook') && u.includes('category=spot')) return json({ result: { b: [['1.11', '500']], a: [['1.13', '400']] } });
  return { ok: false, json: async () => ({}) };
};

const c = await market.getBybitKlines('NEWUSDT', '1H', 300, now);
assert.ok(c && c.length >= 100, 'Bybit candles parsed');
assert.ok(c[0].time < c[c.length - 1].time, 'oldest first');
assert.ok(c.every((x) => x.takerBuy === null || x.takerBuy === undefined || Number.isNaN(x.takerBuy)), 'no fake taker data');
assert.strictEqual(await market.getPrice('NEWUSDT'), 1.12, 'price falls back to Bybit');
const d = await market.getDepth('NEWUSDT');
assert.deepStrictEqual(d, { bids: [[1.11, 500]], asks: [[1.13, 400]] });

// Binance is still tried first for a normal coin
calls.length = 0;
deps.fetch = async (url) => { calls.push(String(url)); return { ok: true, json: async () => ({ price: '100' }) }; };
assert.strictEqual(await market.getPrice('BTCUSDT'), 100);
assert.ok(calls.every((u) => u.includes('binance')), 'Binance first, no Bybit call needed');

// both exchanges down -> null, never invented data
deps.fetch = async () => { throw new Error('down'); };
assert.strictEqual(await market.getBybitKlines('NEWUSDT', '1H', 300, now), null);
assert.strictEqual(await market.getPrice('NEWUSDT'), null);
assert.strictEqual(await market.getDepth('NEWUSDT'), null);

deps.fetch = realFetch;
console.log('ai-bybit-fallback-test OK');

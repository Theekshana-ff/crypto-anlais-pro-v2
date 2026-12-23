// v2.54.0: ticker union (Binance spot + futures, Bybit spot + perp) with mocked upstreams.
import assert from 'assert';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const handler = require('../api/tickers.js');

const bnSpot = [{ symbol: 'BTCUSDT', lastPrice: '100', priceChangePercent: '1', quoteVolume: '9', highPrice: '101', lowPrice: '99' },
                { symbol: 'ETHBTC', lastPrice: '1', priceChangePercent: '1', quoteVolume: '1', highPrice: '1', lowPrice: '1' }];
const bbPerp = { result: { list: [
  { symbol: 'BTCUSDT', lastPrice: '99', price24hPcnt: '0.02', turnover24h: '5', highPrice24h: '100', lowPrice24h: '98' },
  { symbol: '1000PEPEUSDT', lastPrice: '0.012', price24hPcnt: '-0.035', turnover24h: '7000000', highPrice24h: '0.013', lowPrice24h: '0.011' },
  { symbol: 'BADUSDT', lastPrice: '0', price24hPcnt: '0', turnover24h: '0' }
] } };

// pure helpers
const nb = handler.normalizeBinance(bnSpot, 'bn');
assert.strictEqual(nb.length, 1, 'non-USDT pair is dropped');
const bp = handler.normalizeBybit(bbPerp, 'bbp');
assert.strictEqual(bp.length, 2, 'zero-price row is dropped');
assert.ok(Math.abs(parseFloat(bp[1].priceChangePercent) + 3.5) < 1e-9, 'Bybit fraction becomes percent');
const merged = handler.mergeSources([nb, bp]);
assert.strictEqual(merged.length, 2);
assert.strictEqual(merged.find(t => t.symbol === 'BTCUSDT').src, 'bn', 'Binance wins a duplicate');
assert.strictEqual(merged.find(t => t.symbol === '1000PEPEUSDT').src, 'bbp');

// handler: 120 Binance rows + one Bybit-only coin, Bybit spot down
const many = Array.from({ length: 120 }, (_, i) => ({ symbol: `C${i}USDT`, lastPrice: '1', priceChangePercent: '0', quoteVolume: '1', highPrice: '1', lowPrice: '1' }));
global.fetch = async (url) => {
  const u = String(url);
  if (u.includes('binance.vision')) return { ok: true, json: async () => many };
  if (u.includes('fapi.binance.com')) throw new Error('down');
  if (u.includes('category=linear')) return { ok: true, json: async () => bbPerp };
  throw new Error('down');
};
let status = 0, body = null; const headers = {};
await handler({ method: 'GET' }, { setHeader: (k, v) => { headers[k] = v; }, status(c) { status = c; return this; }, json(b) { body = b; return this; } });
assert.strictEqual(status, 200);
assert.strictEqual(body.length, 122, '120 Binance + BTC + 1000PEPE from Bybit perp');
assert.ok(body.some(t => t.symbol === '1000PEPEUSDT'));

// everything down -> 502, never a fake list
global.fetch = async () => { throw new Error('down'); };
await handler({ method: 'GET' }, { setHeader() {}, status(c) { status = c; return this; }, json(b) { body = b; return this; } });
assert.strictEqual(status, 502);
console.log('tickers-merge-test OK');

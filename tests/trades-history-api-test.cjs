'use strict';
const assert = require('node:assert/strict');
const handler = require('../api/trades-history');
(async () => {
  const orig = global.fetch; const oV = process.env.VERCEL;
  try {
    delete process.env.VERCEL;
    let status = 200, payload; const res = { setHeader() {}, status(n) { status = n; return this; }, json(v) { payload = v; return this; } };
    const req = (q) => ({ method: 'GET', query: q, headers: {}, socket: { remoteAddress: '127.0.0.1' } });
    let calls = 0;
    global.fetch = async (url) => { calls++; assert.match(url, /fapi\/v1\/aggTrades/); return { ok: true, json: async () => (calls === 1
      ? Array.from({ length: 1000 }, (_, i) => ({ a: i, T: 1000 + i, p: '100', q: '1', m: i % 2 === 0 }))
      : [{ a: 1000, T: 2500, p: '101', q: '2', m: false }, { a: 1001, T: 9999999, p: '102', q: '2', m: false }]) }; };
    await handler(req({ symbol: 'BTCUSDT', startTime: '1000', endTime: '5000' }), res);
    assert.equal(status, 200); assert.equal(payload.done, true); assert.equal(payload.count, 1001);
    assert.equal(payload.trades[0][3], 0); assert.equal(payload.trades[1][3], 1);   // m=true -> aggressor sold
    await handler(req({ symbol: 'BTC<x>', startTime: '1', endTime: '2' }), res); assert.equal(status, 400);
    await handler(req({ symbol: 'BTCUSDT', startTime: '1', endTime: String(5 * 3600e3) }), res); assert.equal(status, 400);
    global.fetch = async (url) => { if (/fapi\.binance\.com/.test(url)) return { ok: false, status: 451, json: async () => ({}) }; return { ok: true, json: async () => [{ a: 1, T: 1500, p: '100', q: '1', m: false }] }; };
    await handler(req({ symbol: 'BTCUSDT', startTime: '1000', endTime: '5000' }), res);
    assert.equal(status, 200); assert.equal(payload.source, 'binance-spot-aggTrades'); assert.equal(payload.count, 1);   // perp blocked -> spot mirror
    global.fetch = async () => ({ ok: false, status: 451, json: async () => ({}) });
    await handler(req({ symbol: 'BTCUSDT', startTime: '1000', endTime: '5000' }), res); assert.equal(status, 502);
    console.log('trades-history-api-test OK');
  } finally { global.fetch = orig; if (oV !== undefined) process.env.VERCEL = oV; }
})().catch((e) => { console.error(e); process.exit(1); });

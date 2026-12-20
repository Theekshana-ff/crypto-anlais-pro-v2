'use strict';
const assert = require('node:assert/strict');
const handler = require('../api/futures');
(async () => {
  const old = global.fetch; const oldV = process.env.VERCEL;
  delete process.env.VERCEL;
  const mk = () => { let status = 200, body, h = {}; return { setHeader(k, v) { h[k] = v; }, status(n) { status = n; return this; }, json(v) { body = v; return this; }, get out() { return { status, body, h }; } }; };
  try {
    // Binance blocked (451) -> Bybit answers.
    global.fetch = async (url) => {
      if (String(url).includes('binance.com')) return { ok: false, status: 451, json: async () => ({}) };
      if (String(url).includes('/tickers')) return { ok: true, json: async () => ({ retCode: 0, result: { list: [{ fundingRate: '0.0001', markPrice: '100.5', openInterest: '5000', nextFundingTime: '1700000000000' }] } }) };
      if (String(url).includes('/account-ratio')) return { ok: true, json: async () => ({ retCode: 0, result: { list: [{ buyRatio: '0.6', sellRatio: '0.4' }] } }) };
      return { ok: false, status: 404, json: async () => ({}) };
    };
    let res = mk();
    await handler({ method: 'GET', query: { symbol: 'FUTFBUSDT' }, headers: {}, socket: { remoteAddress: '1.1.1.1' } }, res);
    assert.equal(res.out.status, 200);
    assert.equal(res.out.body.ok, true);
    assert.equal(res.out.body.fundingRate, 0.0001);
    assert.equal(res.out.body.openInterest, 5000);
    assert.ok(Math.abs(res.out.body.longShortRatio - 1.5) < 1e-9);
    assert.equal(res.out.h['X-Futures-Source'], 'bybit');
    // Everything down -> clean 502.
    global.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    res = mk();
    await handler({ method: 'GET', query: { symbol: 'FUTFBUSDT' }, headers: {}, socket: { remoteAddress: '1.1.1.2' } }, res);
    assert.equal(res.out.status, 502);
    console.log('futures-fallback-test OK');
  } finally { global.fetch = old; if (oldV !== undefined) process.env.VERCEL = oldV; }
})().catch(e => { console.error(e); process.exit(1); });

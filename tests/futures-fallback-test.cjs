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
    // Bybit refused as well (US server) -> OKX, newest first in its answers.
    const okx = (u) => u.includes('funding-rate-history') ? [{ fundingRate: '0.0003' }, { fundingRate: '0.0001' }] : u.includes('funding-rate') ? [{ fundingRate: '0.0002' }]
      : u.includes('mark-price') ? [{ markPx: '101' }] : u.includes('open-interest-history') ? Array.from({ length: 25 }, (_, i) => [String(1e12 - i * 36e5), '1', String(1100 - i * 4), '9'])
      : u.includes('open-interest') ? [{ oiCcy: '1100' }] : u.includes('long-short') ? [['2', '1.5'], ['1', '9']] : [['2', '100', '120'], ['1', '100', '100']];
    global.fetch = async (url) => (String(url).includes('okx.com') ? { ok: true, json: async () => ({ code: '0', data: okx(String(url)) }) } : { ok: false, status: 403, json: async () => ({}) });
    res = mk();
    await handler({ method: 'GET', query: { symbol: 'OKXUSDT' }, headers: {}, socket: { remoteAddress: '1.1.1.3' } }, res);
    assert.deepEqual([res.out.body.source, res.out.body.fundingRate, res.out.body.openInterest, res.out.body.longShortRatio, res.out.body.markPrice], ['okx', 0.0002, 1100, 1.5, 101]);
    const f = await require('../lib/futures-data').other((u) => fetch(u).then((r) => (r.ok ? r.json() : null)), 'OKXUSDT');
    const d = require('../lib/ai-market').derivsOf(f, Array.from({ length: 30 }, (_, i) => ({ close: 100 + i })));
    assert.equal(d.source, 'okx'); assert.equal(d.fundingPct, 0.02); assert.equal(d.oiChange4hPct, 1.48); assert.equal(d.takerBuySellRatio6h, 1.1); assert.equal(d.oiRead4h, 'OI up + price up: new longs');
    // Everything down -> clean 502.
    global.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    res = mk();
    await handler({ method: 'GET', query: { symbol: 'FUTFBUSDT' }, headers: {}, socket: { remoteAddress: '1.1.1.2' } }, res);
    assert.equal(res.out.status, 502);
    console.log('futures-fallback-test OK');
  } finally { global.fetch = old; if (oldV !== undefined) process.env.VERCEL = oldV; }
})().catch(e => { console.error(e); process.exit(1); });

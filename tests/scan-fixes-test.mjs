// v2.30.0 regression tests for the full-project scan fixes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// 1) every makeLogEntry call in app.js passes the timeframe length (the live-record safety check needs it)
const app = read('public/js/app.js');
const calls = app.match(/makeLogEntry\(\{[^}]*\}\)/g) || [];
assert.ok(calls.length >= 2, 'app.js should call makeLogEntry');
for (const c of calls) assert.match(c, /tfMs:/, 'makeLogEntry call without tfMs: ' + c);

// 2) the 45 s background refresh must not rebuild the Chart Analysis page
const m = app.match(/setInterval\(async \(\) => \{[\s\S]*?await loadAllTickers\(\);[\s\S]*?\}, 45000\);/);
assert.ok(m, '45 s refresh block not found');
const self = app.match(/const selfRefreshing = .*/)[0];
assert.match(m[0], /if \(!selfRefreshing\(\)\) await loadAndRender\(true\)/, 'the refresh must skip pages that refresh themselves');
for (const r of ['chart-analysis', 'theory-orderflow', 'results', 'scanner', 'backtest', 'ai']) assert.ok(self.includes(`'${r}'`), `${r} must not be rebuilt every 45 s`);

// 3) version strings agree everywhere
const pkg = JSON.parse(read('package.json')).version;
assert.match(read('public/sw.js'), new RegExp(`cryptoanlais-v${pkg.replace(/\./g, '\\.')}`), 'sw.js cache name');
const html = read('public/index.html');
assert.ok(html.includes(`v${pkg}`), 'index.html menu version');
assert.ok(!/\?v=(?!\d)/.test(html));
for (const v of html.match(/\?v=[0-9.]+/g) || []) assert.equal(v, `?v=${pkg}`, 'stylesheet cache-bust');

// 4) Telegram: a long text is cut cleanly (no half HTML entity / tag) and still accepted
const tg = require('../api/telegram.js');
let sent = null;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => { sent = JSON.parse(opts.body); return { ok: true, json: async () => ({ ok: true }) }; };
const mkRes = () => { const r = { code: 200, body: null, setHeader() {}, status(c) { r.code = c; return r; }, json(o) { r.body = o; return r; } }; return r; };
const token = '123456789:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const long = 'x'.repeat(3797) + '&amp; tail';           // cut would land inside "&amp;"
const res = mkRes();
await tg({ method: 'POST', headers: {}, query: {}, socket: { remoteAddress: '9.9.9.9' }, body: { token, chatId: '123456', text: long } }, res);
globalThis.fetch = realFetch;
assert.equal(res.code, 200);
assert.ok(sent.text.length <= 3800);
assert.ok(!/&[a-zA-Z0-9#]{0,8}$/.test(sent.text), 'telegram text ends with half an entity');

// v2.82.1: no inline event handlers (the site's security policy blocks them, so such a button does nothing)
for (const f of fs.readdirSync(new URL('../public/js/', import.meta.url))) assert.ok(!/<[a-z][^<>`]*\son[a-z]+=\\?["']/.test(read('public/js/' + f)), `${f}: inline event handler`);
// v2.82.1: SHIB trades as SHIB1000USDT on Bybit and 1000SHIBUSDT on Binance futures
const { perpNames } = await import('../public/js/of-detect.js'), { binanceName } = await import('../public/js/of-setup.js');
assert.deepEqual(perpNames('SHIBUSDT').map((x) => x[0]), ['SHIBUSDT', '1000SHIBUSDT', 'SHIB1000USDT']);
assert.deepEqual(['SHIB1000USDT', '1000PEPEUSDT', 'BTCUSDT'].map(binanceName), ['1000SHIBUSDT', '1000PEPEUSDT', 'BTCUSDT']);
console.log('SCAN FIX TESTS PASSED');

// v2.82.2: faults found by reading every file
{
  const { liquidity } = await import('../public/js/smctd.js');
  const DAY = 86400000, H = 3600000, t0 = Date.UTC(2026, 0, 5);
  const mk = (n, step, start, hi) => Array.from({ length: n }, (_, i) => { const time = start + i * step, h = hi(time); return { time, open: h - 1, close: h - 1, high: h, low: h - 2, volume: 1 }; });
  // every day is lower than the one before, so its high is never taken
  const hi = (t) => 200 - Math.floor((t - t0) / DAY) * 5;
  const pdh = (c) => liquidity(c, 1).find(x => x.t === 'PDH')?.p;
  assert.equal(pdh(mk(10, DAY, t0, hi)), 155, '1D: previous day = the last closed daily candle');
  assert.equal(pdh(mk(72, H, t0, hi)), 190, '1H, first candle after midnight: yesterday, not the day before');
  assert.equal(pdh(mk(70, H, t0, hi)), 195, '1H, during the day: yesterday');
  assert.equal(pdh(mk(30, H, t0 + 12 * H, hi)), undefined, 'previous day only partly loaded: no PDH');

  const { computeBTCCorrelation } = await import('../public/js/indicators.js');
  let x = 100, r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647 - .5;
  const btc = Array.from({ length: 80 }, (_, i) => ({ time: i * H, close: (x *= 1 + rnd() * .02) }));
  const alt = btc.map(c => ({ time: c.time, close: c.close * 2 }));
  assert.equal(computeBTCCorrelation(alt, btc).corr, 1);
  assert.equal(computeBTCCorrelation(alt.slice(0, -1), btc).corr, 1, 'one list ends a candle earlier');
  assert.equal(computeBTCCorrelation(alt.filter((_, i) => i !== 60), btc).corr > .95, true, 'gap in one list');

  const { createRequire: cr } = await import('node:module');
  const mkt = cr(import.meta.url)('../lib/ai-market.js');
  assert.equal(mkt.sessionLevels([], Date.UTC(2026, 6, 15, 6, 30)).killzone, 'London killzone', 'summer: 06:30 UTC');
  assert.equal(mkt.sessionLevels([], Date.UTC(2026, 0, 15, 6, 30)).killzone, null, 'winter: starts 07:00 UTC');
  assert.equal(mkt.sessionLevels([], Date.UTC(2026, 6, 15, 14, 30)).killzone, null);
  assert.equal(mkt.sessionLevels([], Date.UTC(2026, 0, 15, 14, 30)).killzone, 'New York killzone');

  const { sourceName } = await import('../public/js/api.js');
  assert.deepEqual(['binance-direct', 'bybit-perp-proxy', 'okx-proxy', undefined].map(sourceName), ['Binance', 'Bybit', 'OKX', 'Binance']);
  console.log('v2.82.2 fixes ok');
}

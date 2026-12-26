import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { btcLead, H4, harmonics, lastClosed, loadMarket, marketOf, rankAt, strengthAt, supertrend, swings } from '../public/js/methods5.js';
import { fearPage, harmonicPage, M5, rankingPage, scanHtml, strengthPage, supertrendPage } from '../public/js/m5pages.js';
import { MENU_ITEMS } from '../public/js/pages.js';
import { COINS } from '../public/js/tested.js';
import { entryText, newState, step } from '../scripts/telegram-signals.mjs';
const bar = (i, c, w = 1) => ({ t: i * H4, o: c, h: c + w, l: c - w, c });
const trend = (g, n = 400) => Array.from({ length: n }, (_, i) => bar(i, 100 * (1 + g * i / n) + Math.sin(i / 5)));
// 14 rise, 6 fall; BTC rises
const lists = Object.fromEntries(COINS.map((c, i) => [c, trend(i < 14 ? 0.5 + i / 100 : -0.3 - i / 100)])), m = marketOf(lists), t = 399 * H4;
{ const s = strengthAt(m, t); assert.deepEqual([s.n, s.of, s.btc, s.side], [14, 20, 1, 1]);
  assert.equal(strengthAt(m, t + H4), null, 'no candle, no answer'); assert.equal(strengthAt(marketOf(Object.fromEntries(COINS.slice(0, 10).map(c => [c, lists[c]]))), t), null, 'half the market is not the market');
  assert.equal(strengthAt(marketOf({ ...lists, BTC: trend(-0.5) }), t).side, 0, 'coins up but BTC down: no side');
  // later candles change nothing
  const cut = marketOf(Object.fromEntries(COINS.map(c => [c, lists[c].slice(0, 350)]))); assert.deepEqual(strengthAt(cut, 340 * H4), strengthAt(m, 340 * H4)); }
{ const r = rankAt(m, t); assert.equal(r.length, 20); assert(r.every((x, i) => !i || r[i - 1].r >= x.r)); assert.equal(r[0].coin, COINS[13]); assert(Number.isFinite(btcLead(m, t))); }
{ const up = Array.from({ length: 60 }, (_, i) => bar(i, 100 + i * 2)), dn = Array.from({ length: 60 }, (_, i) => bar(60 + i, 218 - i * 3)), k = [...up, ...dn], s = supertrend(k);
  assert.equal(s[59][0], 1); assert(s[59][1] < k[59].c); assert.equal(s.at(-1)[0], -1); assert(s.at(-1)[1] > k.at(-1).c); assert.deepEqual(supertrend(k.slice(0, 80)), s.slice(0, 80)); }
// a drawn Gartley: X 100, A 200, B 138, C 176, D 122 -> bullish, known only after price turned up again
const legs = [150, 100, 200, 138, 176, 122, 170], path = legs.slice(1).flatMap((p, j) => Array.from({ length: 20 }, (_, i) => legs[j] + (p - legs[j]) * (i + 1) / 20)), gk = path.map((c, i) => bar(i, c, 0.5));
{ const h = harmonics(gk); assert.equal(h.length, 1); assert.deepEqual([h[0].name, h[0].d], ['Gartley', 1]); assert(h[0].seen > h[0].pts[4].i); assert.equal(harmonics(gk.slice(0, h[0].seen)).length, 0, 'not before its confirmation');
  for (const q of swings(gk)) assert(Math.abs(q.p - (q.side > 0 ? gk[q.i].h : gk[q.i].l)) < 1e-9); }
// pages: every method has a menu entry and draws without NaN, in a phone and a desktop width
const data = { t, m }, k = lists.ETH, days = Array.from({ length: 70 }, (_, i) => ({ ...bar(0, 100 + i), t: i * 864e5 }));
for (const id of Object.keys(M5)) assert(MENU_ITEMS.some(x => x.id === id), id);
for (const W of [280, 520]) for (const [n, p] of Object.entries({ strength: strengthPage(W, data), rank: rankingPage(W, data), fear: fearPage(W, { fng: days.map((d, i) => ({ t: d.t, v: 20 + i })), k: days, market: data }), fearNone: fearPage(W, { fng: null, k: days, market: null }), st: supertrendPage(W, { k, tf: '1H' }), harm: harmonicPage(W, { k: gk, tf: '4H' }), none: harmonicPage(W, { k: k.slice(0, 80), tf: '4H' }) })) {
  const html = p.chart.html + p.after; assert.doesNotMatch(html, /NaN|undefined|Infinity/, n + W); assert.match(html, /<svg/); if (p.chart.info) for (const i of [0, p.chart.n - 1]) assert.doesNotMatch(p.chart.info(i), /NaN|undefined/, n); }
assert.match(harmonicPage(300, { k: gk, tf: '4H' }).after, /Gartley/); assert.match(fearPage(300, { fng: null, k: days, market: null }).after, /data නැහැ/); assert.match(scanHtml(data), /scan/);
// loader: running candle dropped, second source used, kept until the next candle closes, bad load tried again only after a minute
{ const now = 1000 * H4 + 5e3, asked = [], raw = c => Array.from({ length: 500 }, (_, i) => [(501 + i) * H4, 1, 3, 1, 2 + i / 500, 1]);
  const bad = await loadMarket(now, async () => { throw new Error('down'); }); assert.equal(bad, null);
  assert.equal(await loadMarket(now + 30e3, async u => { asked.push(u); return { ok: true, json: async () => raw() }; }), null); assert.equal(asked.length, 0);
  const g = async u => { asked.push(u); if (/binance/.test(u) && /ETHUSDT/.test(u)) return { ok: false }; return { ok: true, json: async () => /bybit/.test(u) ? { result: { list: raw().reverse() } } : raw() }; };
  const r = await loadMarket(now + 61e3, g); assert.equal(r.t, lastClosed(now)); assert.equal(Object.keys(r.m).length, 20); assert.equal(r.m.ETH.k.at(-1).t, 999 * H4); assert.equal(asked.length, 21);
  await loadMarket(now + 200e3, g); assert.equal(asked.length, 21, 'one load per candle'); }
// Telegram: a line for and against, none without the market; still short enough for the picture's caption
{ const s = { d: 1, entry: 10, sl: 9, tp: 11, strong: false, steps: 2 };
  assert.match(entryText('BTC', { ...s, market: { side: 1, n: 14, of: 20 } }, 10, 'x', 0), /✅ Market/); const w = entryText('BTC', { ...s, market: { side: 0, n: 9, of: 20 } }, 10, 'Binance', 12); assert.match(w, /⚠ Market/); assert(w.length <= 1024); assert.doesNotMatch(entryText('BTC', s, 10, 'x', 0), /Market/);
  assert.equal(await step(newState(), 'BTC', [], 'x', 0, async () => {}, m), false); }
// Fear & Greed endpoint
{ const f = createRequire(import.meta.url)('../api/fng.js'); assert.deepEqual(f.clean({ data: [{ timestamp: '1700086400', value: '60' }, { timestamp: '1700000000', value: '40' }, { timestamp: 'x', value: '1' }, { timestamp: '1700000000', value: '400' }] }), [{ t: 17e11, v: 40 }, { t: 1700086400000, v: 60 }]); assert.deepEqual(f.clean(null), []);
  const real = globalThis.fetch, call = async () => { const o = {}; await f({ method: 'GET', headers: {}, socket: {} }, { setHeader() {}, status(c) { o.c = c; return this; }, json(j) { o.j = j; } }); return o; };
  globalThis.fetch = async () => { throw new Error('down'); }; assert.equal((await call()).c, 502);
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ data: Array.from({ length: 60 }, (_, i) => ({ timestamp: 17e8 + i * 86400, value: 50 })) }) }); const o = await call(); assert.equal(o.c, 200); assert.equal(o.j.items.length, 60);
  globalThis.fetch = async () => { throw new Error('down'); }; assert.equal((await call()).c, 200, 'keeps the last good list'); globalThis.fetch = real; }
// a network that blocks both exchanges: results and the delta step read the site's own server
{ const { book, loadResults } = await import('../public/js/results.js'), { loadTaker } = await import('../public/js/of-setup.js'), real = globalThis.fetch, now = Date.now(), last = Math.floor(now / H4) * H4;
  const rows = b => Array.from({ length: 1000 }, (_, i) => { const x = [last - (999 - i) * H4, '1', '3', '1', '2', '5', 0, 0, 0]; if (b) x.push('2'); return x; });
  const own = b => async u => { if (!String(u).startsWith('/api/klines?')) throw new Error('blocked'); return { ok: true, json: async () => rows(b) }; };
  globalThis.fetch = own(true); await loadResults(); assert.equal(book.coins, COINS.length); assert.equal(book.error, false);
  const k = await loadTaker('1000PEPEUSDT', now); assert.equal(k.src, 'Binance spot'); assert.equal(k.k.at(-1).c, 2000); assert.equal(k.k.at(-1).b, 2);
  globalThis.fetch = own(false); assert.equal(await loadTaker('BTCUSDT', now), null, 'candles without buy volume are no delta');
  globalThis.fetch = real; }
// ---- v2.82.0: heatmap, funding, divergence, best time
{ const X = await import('../public/js/m5more.js'), { HOURS } = await import('../public/js/hours.js'), bad = /NaN|undefined|Infinity/;
  const { axisPrice } = await import('../public/js/m5kit.js'); assert.deepEqual([0.00000389, 0.0000123, 0.00009996, 49360.4].map(axisPrice), ['0.0₅389', '0.0₄123', '0.0₄1000', '49,360']);
  // treemap fills the box exactly, areas follow the values
  const it = Array.from({ length: 30 }, (_, i) => ({ v: 100 / (i + 1) })), b = X.treemap(it, 0, 0, 360, 400), tot = it.reduce((a, q) => a + q.v, 0);
  assert.equal(b.length, 30); for (const q of b) { assert(Math.abs(q.w * q.h - q.v / tot * 144000) < 1e-3); assert(q.x >= -1e-6 && q.y >= -1e-6 && q.x + q.w <= 360.001 && q.y + q.h <= 400.001); }
  for (const p of b) for (const q of b) if (p !== q) assert(Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) < 1e-6 || Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y) < 1e-6, 'no overlap');
  const coins = it.map((q, i) => ({ n: 'C' + i, p: i % 2 ? -i : i, vol: q.v * 1e7 }));
  // divergence: second top higher with weaker momentum, known five candles after the top, never earlier
  const up = (n, a, z) => Array.from({ length: n }, (_, i) => a + (z - a) * (i + 1) / n), path = [...up(30, 100, 95), ...up(12, 95, 140), ...up(8, 140, 120), ...up(25, 120, 143), ...up(10, 143, 125)], dk = path.map((c, i) => bar(i, c, 0.5));
  const d = X.divergences(dk); assert.equal(d.length, 1); assert.equal(d[0].d, -1); assert.equal(d[0].seen, d[0].b + 5); assert.equal(X.divergences(dk.slice(0, d[0].seen)).length, 0); assert.equal(X.divergences(dk.slice(0, d[0].seen + 1)).length, 1);
  const mirror = dk.map(q => ({ t: q.t, o: 300 - q.o, h: 300 - q.l, l: 300 - q.h, c: 300 - q.c })); assert.deepEqual(X.divergences(mirror).map(q => q.d), [1]);
  assert.match(X.divScanHtml({ m: { BTC: { k: dk } } }), /data-m5-coin="BTCUSDT"/);
  // best time: every tested coin has a full table; a coin that only moves on Wednesday evening is found there
  for (const c of COINS) { const v = HOURS[c].split(' ').map(Number); assert.equal(v.length, 84); assert(v.every(q => q > 5 && q < 1000)); }
  const wed = Date.UTC(2026, 0, 7, 14, 30), h1 = Array.from({ length: 1000 }, (_, i) => { const t = Date.UTC(2026, 0, 1) + i * 36e5, on = (Math.floor(t / 36e5) - Math.floor(wed / 36e5)) % 168 === 0; return { t, o: 100, h: on ? 110 : 101, l: 100, c: 100 }; }), g = X.grid(h1);
  assert.equal(g.indexOf(Math.max(...g)), 2 * 12 + 9, 'the 14:00 UTC candle opens 19:30 in Sri Lanka'); assert.equal(X.grid(h1.slice(0, 50)), null);
  assert.match(X.timePage(360, await X.timeData('BTCUSDT')).after, /6 PM – 10 PM/);
  const kk = lists.BTC.slice(-60), F = { source: 'okx', now: 0.03, fund: kk.filter((_, i) => i % 2).map(q => [q.t, 0.01]), oi: kk.map((q, i) => [q.t, 1000 + i]), ls: kk.map(q => [q.t, 1.5]), all: COINS.map((c, i) => [c, i / 100]) };
  for (const W of [280, 520]) for (const p of [X.heatPage(W, { coins }), X.divergencePage(W, { k: dk, tf: '4H' }), X.divergencePage(W, { k: lists.ETH.slice(0, 70), tf: '1H' }), X.timePage(W, { base: 'BTC', g, long: false }), X.fundingPage(W, { pair: 'BTCUSDT', k: kk, f: F }), X.fundingPage(W, { pair: 'BTCUSDT', k: kk, f: { ...F, now: null, fund: [], oi: [], ls: [], all: [] } }), X.fundingPage(W, { pair: 'XUSDT', k: kk, f: null })]) { assert.doesNotMatch(p.chart.html + p.after, bad); if (p.chart.info) assert.doesNotMatch(p.chart.info(0) + p.chart.info(p.chart.n - 1), bad); }
  assert.match(X.fundingPage(360, { pair: 'BTCUSDT', k: kk, f: F }).after, /LONG පිරිලා[\s\S]*60% \/ 40%/);
  assert.match(X.crowdText(0.02, 0.05), /අලුත්.*උඩට/); assert.match(X.crowdText(0.02, -0.05), /SHORT වහනවා/); assert.match(X.crowdText(-0.02, -0.05), /LONG වහනවා/); assert.match(X.crowdText(0, 0.5), /නැහැ/);
  // futures history: Bybit, then OKX, none; a 4-hour rate is doubled to the 8-hour scale
  const { history, per8h } = createRequire(import.meta.url)('../lib/futures-history.js'), T0 = 17e11;
  assert.deepEqual(per8h([[T0 + 288e5, '0.0001'], [T0, '0.0001'], [T0 + 144e5, '0.0001']]).map(q => q[1].toFixed(3)), ['0.020', '0.020', '0.020']);
  const okx = async u => (/bybit/.test(u) ? null : { code: '0', data: /ANY/.test(u) ? [{ instId: 'BTC-USDT-SWAP', fundingRate: '0.0001', fundingTime: `${T0}`, nextFundingTime: `${T0 + 288e5}` }] : /rate-history/.test(u) ? [{ fundingTime: `${T0}`, realizedRate: '0.0002' }] : /interest/.test(u) ? [[`${T0 + 144e5}`, '1', '7', '9'], [`${T0}`, '1', '6', '9']] : [[`${T0}`, '1.5']] });
  const o = await history(okx, 'BTCUSDT'); assert.equal(o.source, 'okx'); assert.deepEqual(o.oi, [[T0, 6], [T0 + 144e5, 7]]); assert(Math.abs(o.now - 0.01) < 1e-9); assert.deepEqual(o.all.map(q => q[0]), ['BTC']);
  const by = async u => ({ retCode: 0, result: { list: /tickers/.test(u) ? [{ symbol: '1000PEPEUSDT', fundingRate: '0.0001', fundingIntervalHour: '4' }] : /open-interest/.test(u) ? [{ timestamp: `${T0}`, openInterest: '5' }] : /ratio/.test(u) ? [{ timestamp: `${T0}`, buyRatio: '0.6', sellRatio: '0.4' }] : [] } });
  const y = await history(by, 'PEPEUSDT'); assert.equal(y.source, 'bybit'); assert.deepEqual(y.oi, [[T0, 5000]]); assert(Math.abs(y.ls[0][1] - 1.5) < 1e-9); assert(Math.abs(y.now - 0.02) < 1e-9);
  assert.equal(await history(async () => null, 'BTCUSDT'), null); }
console.log('METHODS5 TESTS PASSED');

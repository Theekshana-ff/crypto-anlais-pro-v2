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
console.log('METHODS5 TESTS PASSED');

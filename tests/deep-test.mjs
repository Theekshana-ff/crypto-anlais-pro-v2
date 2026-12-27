import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bins, macroPage, optionsPage, pick, quantPage, upcoming } from '../public/js/deep.js';
import { H4, marketOf } from '../public/js/methods5.js';
import { moveAt, moveCheck, movesNow, pairAt, pairsNow, sizeOf, spreadRows } from '../public/js/quant.js';
import { COINS } from '../public/js/tested.js';
const require = createRequire(import.meta.url), O = require('../lib/options-data.js'), M = require('../lib/macro-data.js');
const bad = /NaN|undefined|Infinity|\[object/, near = (a, b, e = 1e-6) => assert(Math.abs(a - b) < e, `${a} ${b}`), DAY = 864e5, now = Date.UTC(2026, 11, 27, 3);

// ---- options ----
assert.deepEqual(O.deribitName('BTC-1JAN27-50000-P'), { e: Date.UTC(2027, 0, 1, 8), k: 50000, c: false }); assert.deepEqual(O.okxName('ETH-USD-270326-900-C'), { e: Date.UTC(2027, 2, 26, 8), k: 900, c: true });
for (const s of ['BTC_USDC-1JAN27-50000-P', 'BTC-PERPETUAL', '', null]) assert.equal(O.deribitName(s), null);
near(O.gamma(100, 100, 0.5, 1), 0.0077334, 1e-6);      // d1 = 0.25: 0.386668 / 50
assert.equal(O.gamma(100, 100, 0, 1), 0);
{ const r = (k, c, oi) => ({ k, c, oi }); assert.equal(O.maxPain([r(90, false, 1), r(100, true, 5), r(100, false, 5), r(110, true, 1)]), 100); assert.equal(O.maxPain([r(90, true, 0)]), null); }
const strikes = Array.from({ length: 31 }, (_, i) => 35000 + i * 1000), dates = ['29DEC26', '29JAN27', '26MAR27'];
const book = { result: dates.flatMap((d, j) => strikes.flatMap(k => ['C', 'P'].map(c => ({ instrument_name: `BTC-${d}-${k}-${c}`, open_interest: c === 'C' ? (k > 50000 ? 30 : 5) : k < 50000 ? 20 : 5, volume: d === '29JAN27' && k === 60000 && c === 'C' ? 90 : 1, mark_iv: 60, underlying_price: 50100 + j, estimated_delivery_price: 50000 })))) };
const der = u => (/book_summary/.test(u) ? book : /last_trades/.test(u) ? { result: { trades: [{ instrument_name: 'BTC-29JAN27-60000-C', timestamp: now - 1e6, direction: 'buy', amount: 10, price: 0.01, index_price: 50000 }] } } : { result: { data: [[1, 50, 60, 40, 45], [2, 45, 60, 40, 55]] } });
const o = await O.options(async u => (u.includes('deribit') ? der(u) : null), 'BTC', now);
assert.equal(o.source, 'Deribit'); assert.equal(o.exp.length, 3); assert.equal(o.all.call, o.exp.reduce((a, x) => a + x.call, 0)); assert.deepEqual(o.dvol, { now: 55, lo: 45, hi: 55 }); assert.equal(o.big[0].usd, 5000);
assert.deepEqual([o.hot.length, o.hot[0].k, o.hot[0].v], [1, 60000, 90]); assert(o.all.flip > 35000 && o.all.flip < 65000); near(o.exp[1].move, 0.6 * Math.sqrt((o.exp[1].e - now) / (365 * DAY)), 1e-5);
near(o.all.gex, o.all.k.reduce((a, q) => a + q[3], 0), Math.abs(o.all.gex) * 1e-3 + 50);
// Deribit down: OKX in the same shape; both down: nothing
{ const ids = dates.flatMap((_, j) => strikes.flatMap(k => ['C', 'P'].map(c => `BTC-USD-${['261229', '270129', '270326'][j]}-${k}-${c}`))), okx = u => ({ code: '0', data: /opt-summary/.test(u) ? ids.map(i => ({ instId: i, markVol: '0.6', fwdPx: '50100' })) : /open-interest/.test(u) ? ids.map(i => ({ instId: i, oiCcy: '7' })) : /option-trades/.test(u) ? [{ instId: ids[0], sz: '100', px: '0.02', idxPx: '50000', side: 'sell', ts: String(now) }] : /index-tickers/.test(u) ? [{ idxPx: '50000' }] : [] });
  const x = await O.options(async u => (u.includes('okx') ? okx(u) : null), 'BTC', now); assert.equal(x.source, 'OKX'); assert.equal(x.all.call, 7 * 93); assert.equal(x.big[0].usd, 1000); assert.equal(x.dvol, null); assert.equal(await O.options(async () => null, 'BTC', now), null);
  const real = Date.now; Date.now = () => now; for (const W of [280, 520]) for (const e of ['all', String(x.exp[1].e), '5']) { pick.exp = e; const p = optionsPage(W, { BTC: x, ETH: null }), h = p.chart.top + p.chart.html + p.after; assert.doesNotMatch(h, bad); for (const i of [0, p.chart.n - 1]) assert.doesNotMatch(p.chart.info(i), bad); } Date.now = real; pick.exp = 'all'; }
{ const b = bins(o.all.k, 50000, 0.45, 20); assert(b.length <= 21 && b.length > 5); near(b.reduce((a, q) => a + q[1], 0), o.all.call, 0.01); assert.deepEqual(bins([], 50000, 0.4, 20), []); }

// ---- macro ----
assert.deepEqual(M.csv('observation_date,X\n2026-01-01,3.5\n2026-02-01,\n2026-03-01,.\n'), [['2026-01-01', 3.5], ['2026-02-01', null], ['2026-03-01', null]]);
const monthly = f => Array.from({ length: 60 }, (_, i) => [`${2022 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}-01`, f(i)]);
const rows = { cpi: monthly(i => (i === 45 ? null : 300 * 1.03 ** (i / 12))), jobs: monthly(i => 150000 + i * 100), un: monthly(() => 4), hi: monthly(i => (i < 50 ? 4 : i < 58 ? 4.25 : 4.5)), lo: monthly(i => (i < 50 ? 3.75 : i < 58 ? 4 : 4.25)), ecb: [], y10: [], ny: [] };
const d = M.build(rows); assert.equal(d.months.length, 36); assert.deepEqual(d.months.at(-1), { m: '2026-12', cpi: 3, jobs: 100, un: 4, rate: 4.5 }); assert.equal(d.months.find(x => x.m === '2025-10').cpi, null); assert.deepEqual(d.rate, { lo: 4.25, hi: 4.5 }); assert.deepEqual(d.moves.map(x => x.by), [0.25, 0.25]);
const only = M.build({ cpi: [], jobs: [], un: [], hi: [], lo: [], ecb: [], y10: [], ny: [['2026-12-08', 3.75, 4], ['2026-12-10', 4, 4.25]] }); assert.deepEqual(only.rate, { lo: 4, hi: 4.25 }); assert.equal(M.build({ cpi: [], jobs: [], un: [], hi: [], lo: [], ecb: [], y10: [], ny: [] }), null);
{ // BLS first; FRED when BLS refuses; the saved copy when both do, and never over live numbers
  const bl = JSON.stringify({ Results: { series: [['CUUR0000SA0', 300], ['CES0000000001', 150000], ['LNS14000000', 4]].map(([seriesID, v]) => ({ seriesID, data: Array.from({ length: 48 }, (_, i) => ({ year: String(2026 - Math.floor(i / 12)), period: `M${String(12 - i % 12).padStart(2, '0')}`, value: i === 3 ? '-' : String(v - i) })).concat({ year: '2025', period: 'M13', value: '1' }) })) } });
  assert.deepEqual(M.bls(bl).cpi.at(-1), ['2026-12-01', 300]); assert.equal(M.bls(bl).cpi.length, 48); assert.equal(M.bls(bl).cpi.at(-4)[1], null); for (const x of ['', null, '{}', '{"Results":{}}']) assert.deepEqual(M.bls(x), { cpi: [], jobs: [], un: [] });
  const saved = require('../lib/macro-saved.json'), ny = JSON.stringify({ refRates: [{ effectiveDate: '2026-12-10', targetRateFrom: 4, targetRateTo: 4.25 }] }), asked = [];
  const get = (...on) => async (u, body) => { asked.push(u); return on.includes('bls') && /bls/.test(u) && body.seriesid.length === 3 ? bl : on.includes('ny') && /newyork/.test(u) ? ny : on.includes('fred') && /fred/.test(u) ? 'd,v\n2026-11-01,5\n' : null; };
  const a = await M.macro(get('bls', 'ny'), now, saved); assert.equal(a.saved, null); assert.equal(a.months.at(-1).un, 4); assert.equal(a.rate.hi, 4.25); assert(!asked.some(u => /CPIAUCNS/.test(u)));
  const f = await M.macro(get('fred'), now, saved); assert.equal(f.saved, null); assert.equal(f.months.find(x => x.m === '2026-11').un, 5);
  const s = await M.macro(get('ny'), now, saved); assert.equal(s.saved, saved.at); assert(s.months.filter(x => x.cpi != null).length > 30); assert.doesNotMatch(macroPage(300, { d: s, btc: null }, now).after, bad); assert.match(macroPage(300, { d: s, btc: null }, now).after, new RegExp(saved.at)); assert.equal(await M.macro(get(), now), null); }
const btc = Array.from({ length: 800 }, (_, i) => ({ t: now - now % DAY - (800 - i) * DAY, o: 100 + i, h: 103 + i, l: 99 + i, c: 101 + i }));
for (const W of [280, 520]) for (const x of [{ d, btc }, { d: only, btc: null }]) for (const at of [now, Date.UTC(2030, 0, 1)]) { const p = macroPage(W, x, at); assert.doesNotMatch(p.head.join() + p.chart.html + p.after, bad); for (const i of [0, 35]) assert.doesNotMatch(p.chart.info(i), bad); }
assert.match(macroPage(300, { d, btc }, now).after, /පොලිය නගිනවා/);
{ const u = upcoming(now, 50); assert.equal(u[0].name, 'Jobs (NFP)'); assert(u.every((x, i) => Number.isFinite(x.t) && (!i || x.t >= u[i - 1].t))); assert.equal(upcoming(Date.UTC(2030, 0, 1)).length, 0); }

// ---- quants ----
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5, base = [0]; for (let i = 1; i < 500; i++) base.push(base[i - 1] + rnd() * 0.02);
const T0 = Math.floor(now / H4) * H4 - 500 * H4, lists = Object.fromEntries(COINS.map((c, n) => [c, base.map((b, i) => { const p = 100 * Math.exp(b + rnd() * 0.004 + (n === 1 && i > 480 ? 0.05 : 0)), w = p * (0.004 + 0.004 * Math.abs(rnd())); return { t: T0 + i * H4, o: p, h: p + w, l: p - w, c: p }; })])), m = marketOf(lists), t = T0 + 499 * H4;
{ const p = pairAt(m, t, 'BTC', 'ETH', 60); assert.equal(p.list.length, 60); assert.equal(p.z, p.list.at(-1)); near(pairAt(m, t, 'ETH', 'BTC').z, -p.z, 1e-9); near(pairAt(m, t - 5 * H4, 'BTC', 'ETH').z, p.list.at(-6), 1e-9);
  assert.equal(pairAt(m, t, 'BTC', 'NOPE'), null); assert.equal(pairAt(m, t + H4, 'BTC', 'ETH'), null); const l = pairsNow(m, t); assert(l.length); assert(l.every((x, i) => x.corr > 0.75 && (!i || Math.abs(l[i - 1].z) >= Math.abs(x.z)))); assert(l[0].a === 'ETH' || l[0].b === 'ETH', 'the coin that ran away is found'); }
{ const x = moveAt(m, 'BTC', t); assert(x.lo < x.guess && x.guess < x.hi && x.usual > 0); assert.equal(moveAt(m, 'BTC', T0 + 300 * H4), null);
  const cut = marketOf(Object.fromEntries(COINS.map(c => [c, lists[c].slice(0, 450)]))), a = moveAt(cut, 'BTC', T0 + 449 * H4), b = moveAt(m, 'BTC', T0 + 449 * H4); assert.deepEqual(a, b, 'later candles change nothing');
  assert.equal(movesNow(m, t).length, 20); const c = moveCheck(m, t); assert(c.n > 100 && c.right >= 0 && c.right <= 100); assert.deepEqual([0.2, 0, -0.2].map(sizeOf), [1, 0, -1]); }
{ const s = spreadRows([{ symbol: 'BTCUSDT', bidPrice: '100', askPrice: '100.1' }, { symbol: 'ETHUSDT', bid1Price: '10', ask1Price: '10.001' }, { symbol: 'SOLUSDT', bidPrice: '0', askPrice: '1' }], ['BTC', 'ETH', 'SOL']); assert.deepEqual(s.map(x => x.coin), ['ETH', 'BTC']); near(s[1].s, 0.09995, 1e-4); }
const full = { m, t, pairs: pairsNow(m, t), moves: movesNow(m, t), check: moveCheck(m, t), book: COINS.map((c, i) => ({ coin: c, s: i / 100 })) };
for (const W of [280, 520]) for (const v of ['pairs', 'ml', 'hft', 'test', 'zzz']) for (const x of [full, { ...full, pairs: [] }, { pairs: null, moves: [], check: null, book: null }]) { pick.view = v; const p = quantPage(W, x); assert.doesNotMatch(p.head.join() + p.chart.top + p.chart.html + p.after, bad, v); if (p.chart.info) assert.doesNotMatch(p.chart.info(0), bad); }

// ---- the function ----
{ const h = require('../api/deep.js'), old = globalThis.fetch, call = async q => { const r = { h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.c = c; return this; }, json(j) { this.j = j; return this; } }; await h({ method: 'GET', query: q, headers: {}, socket: {} }, r); return r; };
  let n = 0, up = true; globalThis.fetch = async u => { n++; if (!up || !/deribit/.test(u)) throw new Error('down'); return { ok: true, json: async () => { const j = structuredClone(der(u)); if (/book/.test(u)) j.result.forEach(x => { x.instrument_name = x.instrument_name.replace(/DEC26|JAN27|MAR27/, y => y.slice(0, 3) + '40'); }); return j; }, text: async () => '' }; };
  try { for (const q of [{}, { kind: 'x' }, { kind: 'constructor' }, { kind: 'options', coin: 'SOL' }]) assert.equal((await call(q)).c, 400);
    const a = await Promise.all([call({ kind: 'options', coin: 'BTC' }), call({ kind: 'options', coin: 'btc' })]); assert.deepEqual(a.map(x => x.c), [200, 200]); assert.equal(n, 3, 'two readers, one question'); assert.match(a[0].h['Cache-Control'], /s-maxage=60/);
    up = false; assert.equal((await call({ kind: 'options', coin: 'BTC' })).c, 200); const e = await call({ kind: 'macro' }); assert.equal(e.c, 200); assert(e.j.saved); assert.match(e.h['Cache-Control'], /s-maxage=1800,/); const g = await call({ kind: 'options', coin: 'ETH' }); assert.equal(g.c, 502); assert.equal(g.h['Cache-Control'], 'no-store'); } finally { globalThis.fetch = old; } }
console.log('deep ok');

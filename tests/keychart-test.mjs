// v2.53.0: Order Flow Key Levels chart (pure functions + a fake canvas, no browser).
globalThis.localStorage = { getItem: () => null, setItem() {} };
import { createFlowStore, addTrade } from '../public/js/orderflow-engine.js';
import { buildSeries, findZones, pickZones, findRetests, buildProfile, deltaMarkers, niceStep, zoneName, zoneLabel, createKcState, mountKeyChart } from '../public/js/of-keychart.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };

const tf = 300e3, t0 = Math.floor(Date.now() / tf) * tf - 12 * tf, tick = 0.5;
const store = createFlowStore({ tfMs: tf, tick });
// bar 3: sellers heavy on 4 neighbouring rows (stacked sell imbalance), bar 5: buyers heavy on 4 rows (stacked buy imbalance)
for (let b = 0; b < 12; b++) {
  for (let i = 0; i < 60; i++) addTrade(store, { t: t0 + b * tf + i * 4000, p: 100 + (i % 9) * 0.5 + b * 0.1, v: 0.3, side: i % 2 ? 'buy' : 'sell' });
  if (b === 3) for (let r = 0; r < 4; r++) { addTrade(store, { t: t0 + b * tf + 1000 + r, p: 104 + r * 0.5, v: 9, side: 'sell' }); addTrade(store, { t: t0 + b * tf + 1100 + r, p: 104 + r * 0.5, v: 0.5, side: 'buy' }); }
  if (b === 5) for (let r = 0; r < 4; r++) { addTrade(store, { t: t0 + b * tf + 1000 + r, p: 98 + r * 0.5, v: 9, side: 'buy' }); addTrade(store, { t: t0 + b * tf + 1100 + r, p: 98 + r * 0.5, v: 0.5, side: 'sell' }); }
}
const hist = Array.from({ length: 40 }, (_, i) => ({ time: t0 - (40 - i) * tf, open: 100, high: 101 + (i % 3) * 0.2, low: 99, close: 100.4, volume: 50 }));
// a displacement candle (big green body, heavy volume) and a bearish one in the history -> estimated imbalance zones
hist[12] = { time: hist[12].time, open: 98.6, high: 102.5, low: 98.5, close: 102.4, volume: 160 };
hist[22] = { time: hist[22].time, open: 102.4, high: 102.5, low: 98.5, close: 98.6, volume: 160 };
// one heavy rejection candle in the history (long lower wick, big volume) -> estimated absorption support
hist[30] = { time: hist[30].time, open: 100, high: 100.8, low: 97.6, close: 100.6, volume: 400 };
const series = buildSeries(store, hist);
ok(series.length === 40 + 12 && series.filter((s) => s.live).length === 12 && series.slice(0, 40).every((s) => !s.live && s.bar === null), 'series = history candles + live bars');
ok(series.every((s, i, a) => i === 0 || s.t > a[i - 1].t), 'series sorted by time');

const zones = findZones(series, store, { atr: 1 });
const stackSell = zones.filter((z) => z.kind === 'stack' && z.dir === 'sell'), stackBuy = zones.filter((z) => z.kind === 'stack' && z.dir === 'buy');
ok(stackSell.length >= 1 && stackSell.some((z) => z.n >= 3 && z.lo < z.hi), 'stacked selling imbalance found');
ok(stackBuy.length >= 1 && stackBuy.some((z) => z.n >= 3), 'stacked buying imbalance found');
ok(zones.some((z) => z.est && z.dir === 'buy' && z.kind === 'abs'), 'estimated absorption support from heavy wick candle');
ok(zones.some((z) => z.est && z.kind === 'stack' && z.dir === 'buy') && zones.some((z) => z.est && z.kind === 'stack' && z.dir === 'sell'), 'estimated imbalance zones from old displacement candles (both sides)');
ok(zones.filter((z) => z.est).every((z) => zoneName(z).includes('Key Level') && !/^\d+x \| /.test(zoneLabel(z))), 'estimated zones are named / labelled without fake row counts');
ok(zones.every((z) => Number.isFinite(z.lo) && Number.isFinite(z.hi) && z.hi > z.lo && Number.isFinite(z.vol)), 'zones finite');
const picked = pickZones(zones);
ok(pickZones(zones, { lo: 1000, hi: 1001 }).length === 0 && pickZones(zones, { lo: 90, hi: 110 }).length > 0, 'pickZones keeps only zones in the visible price range');
ok(pickZones(zones.filter((z) => z.est)).length >= 1 && pickZones(zones.filter((z) => z.est)).every((z) => z.est && z.brokenAt == null), 'old (estimated) key levels are picked when unbroken (broken one dropped)');
ok(picked.length > 0 && picked.every((z) => z.brokenAt == null), 'only unbroken zones are drawn');
ok(picked.every((a, i) => picked.every((b, j) => i === j || a.dir !== b.dir || !(a.lo < b.hi && a.hi > b.lo))), 'no two zones of the same side overlap');
ok(zoneName(stackSell[0]) === 'Stacked Selling Imbalance Key Level' && /^\d+x \| /.test(zoneLabel(stackSell[0])), 'zone name + "Nx | volume" label');

// mitigation + retest: a candle closes through a support zone, price comes back and is rejected
const sup = { kind: 'stack', dir: 'buy', lo: 98, hi: 99, bi: 2, t: 0, n: 3, vol: 5, est: false };
const sr = Array.from({ length: 8 }, (_, i) => ({ t: i, o: 100, h: 100.5, l: 99.5, c: 100, v: 1, live: false, bar: null, delta: null }));
sr[4] = { ...sr[4], o: 99.5, h: 99.6, l: 97, c: 97.5 };           // close below the zone = broken
sr[6] = { ...sr[6], o: 97.6, h: 98.6, l: 97.4, c: 97.8 };         // back into the zone, closes under its middle = retest
const z2 = findZones(sr, store, { atr: 1 }); void z2;
sup.brokenAt = 4;
const rt = findRetests(sr, [sup]);
ok(rt.length === 1 && rt[0].k === 6 && rt[0].dir === 'sell', 'break & retest found');
ok(findRetests(sr, [{ ...sup, brokenAt: null }]).length === 0, 'no retest without a break');

const lo = Math.min(...series.map((s) => s.l)), hi = Math.max(...series.map((s) => s.h));
const prof = buildProfile(series, 0, series.length - 1, 0.5, tick);
ok(prof && prof.rows.length > 4 && prof.poc >= lo && prof.poc <= hi && prof.val <= prof.poc && prof.vah >= prof.poc, 'profile + POC / VAH / VAL');
ok(prof.rows.some((r) => r.n > 0) && prof.rows.some((r) => r.b + r.s > 0), 'profile mixes neutral history and real buy / sell rows');
ok(buildProfile(series, 5, 2, 0.5, tick) === null && buildProfile(series, 0, 3, 0, tick) === null, 'profile guards');

const dm = deltaMarkers(series, 0, series.length - 1);
ok(dm.every((m) => series[m.i].bar && Math.abs(m.dp) >= 0.2) && dm.length <= 14, 'delta circles only on live bars with real delta');
ok(niceStep(0.37) === 0.5 && niceStep(1234) === 2000 && niceStep(0) === 1, 'niceStep');

// drawing with a fake canvas: no throw, no NaN, layers and zoom work, and an empty store shows a message instead of NaN
let bad = 0, calls = 0, texts = [];
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { calls++; if (k === 'fillText') texts.push(String(a[0])); if (a.some((v) => typeof v === 'number' && !Number.isFinite(v))) bad++; if (k === 'measureText') return { width: 40 }; }), set: (t, k, v) => { t[k] = v; return true; } });
const mkEl = () => ({ innerHTML: '', textContent: '', style: {}, clientWidth: 360, dataset: {}, classList: { toggle() {} }, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ width: 360, left: 0, top: 0 }), getContext: () => ctx });
const host = { innerHTML: '', classList: { toggle() {} }, addEventListener() {}, getBoundingClientRect: () => ({ width: 360 }), querySelector(sel) { return sel === '#kc-sub' ? { textContent: '' } : mkEl(); }, querySelectorAll: () => [] };
const st = createKcState();
const api = mountKeyChart(host, st);
ok(api && /Order Flow Key Levels/.test(host.innerHTML) && /data-kc-layer="stack"/.test(host.innerHTML) && /data-kc="full"/.test(host.innerHTML), 'toolbar rendered');
const plan = { entry: 100, sl: 98, tp1: 102, tp2: 104, signal: 'LONG' };
const g = api.draw({ store, candles: hist, price: 100.2, atr: 1, dark: true, pair: 'BTCUSDT', tf: '5m', plan, pnl: { inst: 'BTC', side: 'LONG', openR: 0.4, closedR: 1.2, n: 3 } });
ok(g && g.n === 52 && g.i1 === 51, 'chart drawn');
ok(calls > 200 && bad === 0, `no NaN (${bad}) in ${calls} canvas calls`);
ok(texts.some((t) => /^\d+x \| /.test(t)), 'zone label drawn');
ok(texts.some((t) => /Key Level/.test(t)), 'callout drawn');
ok(texts.some((t) => /TP1/.test(t)) && texts.some((t) => /Entry/.test(t)) && texts.some((t) => /SL/.test(t)), 'plan tags drawn');
st.layers.stack = false; st.layers.abs = false; st.layers.vp = false; st.layers.delta = false; st.layers.plan = false; st.layers.labels = false;
texts = []; api.draw({ store, candles: hist, price: 100.2, atr: 1, dark: false, pair: 'BTCUSDT', tf: '5m', plan, pnl: null });
ok(!texts.some((t) => /Key Level|^\d+x \|/.test(t)) && bad === 0, 'layers switch off cleanly');
st.layers = { stack: true, abs: true, vp: true, delta: true, labels: true, plan: true };
st.barW = 30; st.off = 9999; ok(api.draw({ store, candles: hist, price: 100.2, atr: 1, dark: true, pair: 'BTCUSDT', tf: '5m', plan: null, pnl: null }) !== null && st.off <= 47 && bad === 0, 'scrolled far back is clamped');
st.barW = 3; st.off = 0; st.hover = { x: 100, y: 150 }; ok(api.draw({ store, candles: hist, price: 100.2, atr: 1, dark: true, pair: 'BTCUSDT', tf: '5m', plan: null, pnl: null }) !== null && bad === 0, 'zoomed out + crosshair');
const empty = createFlowStore({ tfMs: tf, tick });
ok(api.draw({ store: empty, candles: [], price: 100, atr: 1, dark: true, pair: 'X', tf: '5m' }) === null && bad === 0, 'no data: message, no NaN');
ok(api.draw({ store: empty, candles: hist, price: 100, atr: 0, dark: true, pair: 'X', tf: '5m' }) !== null && bad === 0, 'history only (no live trades yet) still draws');
if (fails) { console.log(fails + ' FAIL'); process.exit(1); }
console.log('keychart-test OK');

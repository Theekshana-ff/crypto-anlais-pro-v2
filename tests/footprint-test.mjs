// v2.52.0: footprint layout + extra order-flow charts (pure functions and a fake canvas, no browser).
import { createFlowStore, addTrade, setBook } from '../public/js/orderflow-engine.js';
import { buildLayout, createFpState } from '../public/js/footprint.js';
import { profileRows, depthSeries, volumeZ } from '../public/js/of-charts.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const tf = 60e3, t0 = Math.floor(Date.now() / tf) * tf - 5 * tf;
const store = createFlowStore({ tfMs: tf, tick: 0.5 });
for (let b = 0; b < 6; b++) for (let i = 0; i < 80; i++) addTrade(store, { t: t0 + b * tf + i * 600, p: 100 + Math.sin(i / 7 + b) * 3, v: 0.2 + (i % 5) * 0.1, side: i % 3 ? 'buy' : 'sell' });
setBook(store, { bids: Array.from({ length: 50 }, (_, i) => [99.9 - i * 0.05, 1 + (i % 4)]), asks: Array.from({ length: 50 }, (_, i) => [100.1 + i * 0.05, 1 + (i % 3)]) });
const st = createFpState();
const d = { store, candles: [], price: 100, plan: { entry: 100, sl: 98, tp1: 102, tp2: 103 }, res: { profile: { poc: 100, vah: 101, val: 99 }, vwap: 100.2 }, dark: false };
const L = buildLayout(st, d, 340);
ok(L.slots.filter((s) => s.bar).length === 6, 'one column per live bar');
ok(L.rowH >= 12 && L.nRows >= 8 && L.H > 100 && Number.isFinite(L.yOfPrice(100)), 'rows readable: rowH ' + L.rowH + ' rows ' + L.nRows);
ok(L.slots.every((s, i, a) => i === 0 || s.x >= a[i - 1].x + a[i - 1].w), 'columns do not overlap');
const z = createFpState(); z.zoom = 2; ok(buildLayout(z, d, 340).colW > L.colW, 'zoom in widens columns');
const g = createFpState(); g.mult = 5; ok(buildLayout(g, d, 340).m === 5 && buildLayout(g, d, 340).nRows < L.nRows * 1.01, 'tick grouping x5');
const empty = buildLayout(createFpState(), { store: createFlowStore({ tfMs: tf, tick: 0.5 }), candles: [{ time: t0, open: 1, high: 2, low: 0.5, close: 1.5 }], price: 1, res: null }, 340);
ok(!empty.hasBars && empty.slots.length === 1 && Number.isFinite(empty.H), 'no live bars yet: candle-only context, no NaN');
const pr = profileRows(store, 'delta'); ok(pr && pr.rows.length > 3 && pr.rows.every((r) => Number.isFinite(r.val)), 'volume profile rows');
const ds = depthSeries(store.book, 100); ok(ds && ds.bidTot > 0 && ds.askTot > 0 && ds.lo < 100 && ds.hi > 100, 'depth series');
ok(volumeZ(store).length === 60 && volumeZ(store).every((x) => Number.isFinite(x.z)), 'volume z-score finite');
if (fails) { console.log(fails + ' FAIL'); process.exit(1); }
console.log('footprint-test OK');

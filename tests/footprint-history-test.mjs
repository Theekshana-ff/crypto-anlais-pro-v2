// v2.56: history backfill for the footprint, HVN zones, liquidity heatmap (pure logic, no browser).
import { createFlowStore, addTrade, addHistTrade, addEstimatedBars, estSourceInterval, histWindow, setBook, sessionProfile } from '../public/js/orderflow-engine.js';
import { buildLayout, createFpState, hvnZones } from '../public/js/footprint.js';
import { buildLiquidity } from '../public/js/of-liquidity.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const tf = 300e3, now = Math.floor(Date.now() / tf) * tf + 100e3;
const store = createFlowStore({ tfMs: tf, tick: 0.5 });
// live trades: only the current bar
for (let i = 0; i < 50; i++) addTrade(store, { t: now - 60e3 + i * 1000, p: 100 + (i % 6) * 0.5, v: 1 + (i % 4), side: i % 2 ? 'buy' : 'sell' });
const win = histWindow(store, now);
ok(win && win.nBars === 12 && win.endMs === store.liveFirstT - 1500 && win.startMs % tf === 0, 'history window: 12 bars of 5m, ends right before first live print');
ok(histWindow(createFlowStore({ tfMs: 14400e3, tick: 1 }), now) === null, '4H has no 1h backfill window');
const before = store.nTrades, live0 = store.trades.length;
let added = 0;
for (let b = 1; b <= 4; b++) for (let i = 0; i < 40; i++) added += addHistTrade(store, { t: now - 100e3 - b * tf + i * 5000, p: 100 + Math.sin(i / 5 + b) * 2, v: 0.5 + (i % 3), side: i % 3 ? 'buy' : 'sell' }) ? 1 : 0;
ok(added === 160, 'history trades fill past bars: ' + added);
ok(store.nTrades === before && store.trades.length === live0, 'history never touches live counters / tape / detectors');
const hb = [...store.bars.values()].filter((b) => b.hist);
ok(hb.length >= 4 && hb.every((b) => b.levels.size > 3), 'history bars carry bid x ask rows');
const liveBar = store.bars.get(Math.floor(now / tf) * tf);
const liveBuy = liveBar.buy;
ok(addHistTrade(store, { t: store.liveFirstT + 2000, p: 100, v: 5, side: 'buy' }) === false && liveBar.buy === liveBuy, 'no double counting inside the live bar');
ok(addHistTrade(store, { t: store.liveFirstT - 3000, p: 100, v: 5, side: 'buy' }) === true && liveBar.buy === liveBuy + 5, 'missing start of the first live bar can be filled');
const L = buildLayout(createFpState(), { store, candles: [], price: 100, res: null }, 340);
ok(L.slots.filter((s) => s.bar).length >= 5, 'footprint now has numbers on older columns too: ' + L.slots.filter((s) => s.bar).length);
const z = hvnZones(store, L);
ok(z.length >= 1 && z.every((q) => Number.isFinite(q.vol) && q.pct >= 50 && q.pct <= 100 && (q.side === 'buy' || q.side === 'sell')), 'HVN zones');
// heatmap
const hs = createFlowStore({ tfMs: 60e3, tick: 0.5 });
for (let i = 0; i < 90; i++) {
  const mid = 100 + (i > 50 ? -0.045 * Math.min(i - 50, 20) : 0);
  const wall = i < 70 ? 40 : 3;      // a 40-size bid wall at 99.0 that gets eaten after 70s
  const top = Math.floor((mid - 0.01) / 0.04) * 0.04;
  setBook(hs, { bids: Array.from({ length: 30 }, (_, k) => [top - k * 0.04, Math.abs(top - k * 0.04 - 99.12) < 0.01 ? wall : 1 + (k % 3)]), asks: Array.from({ length: 30 }, (_, k) => [top + 0.04 + k * 0.04, 1 + (k % 3)]) }, 1e12 + i * 1000);
}
const hd = buildLiquidity(hs, { windowMs: 600e3, price: 99.15, now: 1e12 + 90e3 });
ok(hd.ok && hd.cols >= 80 && hd.grid.length === hd.cols * hd.nRows && hd.maxV > 0, 'heatmap grid');
ok(hd.events.length >= 1 && Math.abs(hd.events[0].price - 99.1) < 0.1 && hd.events[0].side === 'bid', 'wall eaten at price -> PRICE COLLECTS LIQUIDITY event');
ok(buildLiquidity(createFlowStore({ tfMs: 60e3, tick: 1 }), {}).ok === false, 'no book yet -> collecting, no crash');
// estimated footprint for ~120 older candles (klines with taker-buy volume)
const es = createFlowStore({ tfMs: 300e3, tick: 0.5 });
addTrade(es, { t: now, p: 100, v: 1, side: 'buy' });
const liveBarT = Math.floor(now / 300e3) * 300e3, kl = [];
for (let i = 1; i <= 600; i++) { const t = liveBarT - i * 60e3; kl.push([t, 100, 101 + (i % 5) * 0.2, 99 - (i % 3) * 0.2, 100.4, 10, t + 59999, 0, 0, 7]); }
kl.reverse();
ok(estSourceInterval(300e3) === '1m' && estSourceInterval(86400e3) === '4h', 'estimate source interval');
const made = addEstimatedBars(es, kl);
const eb = [...es.bars.values()].filter((b) => b.est);
ok(made === 600 && eb.length === 120, 'estimated bars: ' + eb.length);
ok(eb.every((b) => b.hist && Math.abs(b.buy / (b.buy + b.sell) - 0.7) < 1e-9 && b.levels.size > 2), 'est uses taker buy split, flagged hist + est');
ok(!es.bars.get(liveBarT).est, 'live bar never replaced by an estimate');
ok(sessionProfile(es) && sessionProfile(es).total <= 1.0001, 'estimates stay out of the session profile');
const Le = buildLayout(createFpState(), { store: es, candles: [], price: 100, res: null }, 340);
ok(Le.slots.filter((q) => q.bar).length >= 100, 'footprint shows 100+ columns: ' + Le.slots.filter((q) => q.bar).length);
ok(hvnZones(es, Le).length === 0, 'no HVN from estimates');
const lz1 = buildLiquidity(hs, { windowMs: 3600e3, price: 99.15, now: 1e12 + 90e3 });
ok(lz1.ok === false || lz1.cols > 0, '1H window does not crash with the 30s buffer');
const zin = buildLiquidity(hs, { windowMs: 600e3, price: 99.15, zoom: 2, now: 1e12 + 90e3 }), zout = buildLiquidity(hs, { windowMs: 600e3, price: 99.15, zoom: 0.5, now: 1e12 + 90e3 });
ok(zin.ok && zout.ok && (zin.hi - zin.lo) < (hd.hi - hd.lo) && (zout.hi - zout.lo) > (hd.hi - hd.lo), 'zoom + narrows, zoom - widens the price range');
// v2.56.2 heatmap: fits the data that exists, separate time / price zoom, pan
const yg = buildLiquidity(hs, { windowMs: 86400e3, price: 99.15, now: 1e12 + 90e3 });
ok(yg.ok && yg.viewMs < 120e3, '1D button on a young session fits the data (view ' + (yg.viewMs / 1000) + 's), not 24h squeezed');
const tz = buildLiquidity(hs, { windowMs: 600e3, price: 99.15, zt: 2, now: 1e12 + 90e3 }), pz = buildLiquidity(hs, { windowMs: 600e3, price: 99.15, zp: 2, now: 1e12 + 90e3 });
const base = buildLiquidity(hs, { windowMs: 600e3, price: 99.15, now: 1e12 + 90e3 });
ok(tz.viewMs < base.viewMs * 0.6 && Math.abs((tz.hi - tz.lo) - (base.hi - base.lo)) < 1e-9, 'time zoom only changes the time span');
ok(pz.viewMs === base.viewMs && (pz.hi - pz.lo) < (base.hi - base.lo) * 0.6, 'price zoom only changes the price span');
const pan = buildLiquidity(hs, { windowMs: 600e3, price: 99.15, zt: 3, panT: 20e3, panP: 0.1, now: 1e12 + 90e3 });
ok(pan.ok && pan.t1 < base.t1 && !pan.atLive && pan.lo > buildLiquidity(hs, { windowMs: 600e3, price: 99.15, zt: 3, now: 1e12 + 90e3 }).lo, 'pan back in time and up in price');
ok(base.times.every((t, i, a) => !i || t >= a[i - 1]) && base.cw.every((c) => c >= 0 && c < base.cols), 'columns inside the grid');
if (fails) { console.log(fails + ' FAIL'); process.exit(1); }
console.log('footprint-history-test OK (events: ' + hd.events.length + ')');

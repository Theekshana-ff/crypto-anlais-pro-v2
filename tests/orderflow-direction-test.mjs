// v2.50.0: Market Direction (live candle footprint, verdict, guide table, 6 steps). Synthetic streams, no throw / NaN, directions follow the data.
import { createFlowStore, addTrade, addSpotTrade, setBook, analyzeFlow, liveCandleView, marketDirection, flowGuide, flowSteps } from '../public/js/orderflow-engine.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const T0 = Math.floor(1_800_000_000_000 / 300e3) * 300e3;
const candles = Array.from({ length: 40 }, (_, i) => ({ time: i * 300e3, open: 100, high: 100.8, low: 99.2, close: 100, volume: 100 }));
const bookOf = (mid) => { const bids = [], asks = []; for (let i = 1; i <= 50; i++) { bids.push([Number((mid - i * 0.01).toFixed(2)), i === 8 ? 40 : 1]); asks.push([Number((mid + i * 0.01).toFixed(2)), 1]); } return { bids, asks }; };

function run(biasBuy, seconds = 150) {
  const st = createFlowStore({ tfMs: 300e3, tick: 0.01 });
  let price = 100; setBook(st, bookOf(price));
  for (let s = 0; s < seconds; s++) for (let k = 0; k < 6; k++) {
    const buy = rnd() < biasBuy, t = T0 + s * 1000 + k * 100, v = (rnd() < 0.02 ? 12 : 0.2) * (0.5 + rnd());
    addTrade(st, { t, p: Number(price.toFixed(2)), v, side: buy ? 'buy' : 'sell' });
    addSpotTrade(st, { t, p: Number(price.toFixed(2)), v: v * 3, side: buy ? 'buy' : 'sell' });
    price += (buy ? 1 : -1) * 0.0004 * (rnd() < 0.5 ? 1 : 0);
  }
  const p = st.trades[st.trades.length - 1].p;
  const res = analyzeFlow(st, { price: p, atr: 1.6, candles, tfMinutes: 5, feedLive: true });
  const view = liveCandleView(st, p, 9);
  const md = marketDirection(st, res, view);
  return { st, p, res, view, md, guide: flowGuide(st, res, view, p, md), steps: flowSteps(st, res, view, p, md) };
}
const hasBad = (o) => /NaN|undefined|Infinity/.test(JSON.stringify(o));

function runBalanced(seconds = 150) {
  const st = createFlowStore({ tfMs: 300e3, tick: 0.01 });
  setBook(st, bookOf(100));
  for (let s = 0; s < seconds; s++) for (let k = 0; k < 6; k++) addTrade(st, { t: T0 + s * 1000 + k * 100, p: 100 + (k % 2) * 0.01, v: 0.3, side: k % 2 ? 'buy' : 'sell' });
  const p = st.trades[st.trades.length - 1].p;
  const res = analyzeFlow(st, { price: p, atr: 1.6, candles, tfMinutes: 5, feedLive: true });
  const view = liveCandleView(st, p, 9), md = marketDirection(st, res, view);
  return { st, p, res, view, md, guide: flowGuide(st, res, view, p, md), steps: flowSteps(st, res, view, p, md) };
}
const bull = run(0.8), bear = run(0.2), flat = runBalanced();
ok(bull.md.dir === 1 && /Buyers/.test(bull.md.label), 'buy-heavy => Buyers: ' + bull.md.label);
ok(bear.md.dir === -1 && /Sellers/.test(bear.md.label), 'sell-heavy => Sellers: ' + bear.md.label);
ok(bull.md.cvd.state === 'rising' && bear.md.cvd.state === 'falling', 'cvd state follows the flow');
ok(bull.view && bull.view.rows.length > 0 && bull.view.rows.length <= 9, 'live candle rows capped at 9: ' + (bull.view && bull.view.rows.length));
const v = bull.view;
ok(v.rows.every((r, i) => i === 0 || r.price < v.rows[i - 1].price), 'rows go high price to low price');
ok(v.rows.every((r) => Math.abs(r.delta - (r.ask - r.bid)) < 1e-9), 'row delta = ask - bid');
ok(Math.abs(v.bar.delta - (v.bar.buy - v.bar.sell)) < 1e-9 && v.bar.deltaPct > 0, 'candle delta positive for buy-heavy');
ok(v.rows.filter((r) => r.isPoc).length <= 1 && v.pocPrice > 0, 'one POC at most');
ok(v.closesInMs >= 0 && v.closesInMs <= 300e3, 'candle countdown inside the timeframe');
ok(bull.guide.length === 6 && ['delta', 'cvd', 'footprint', 'absorption', 'iceberg', 'poc'].every((id, i) => bull.guide[i].id === id), 'guide has the 6 rows in order');
ok(bull.guide.every((g) => g.reading && g.meaning), 'every guide row has a live reading');
ok(bull.steps.steps.length === 6 && bull.steps.agree >= 0 && bull.steps.agree <= 5, 'six steps, agree count 0-5');
ok(bull.steps.steps[0].state === 'ok' && bear.steps.steps[0].state === 'ok', 'step 1 agrees with its own direction');
ok(flat.md.dir === 0 && /පැහැදිලි නෑ/.test(flat.md.label) && flat.steps.steps.slice(0, 5).every((x) => x.state !== 'against'), 'perfectly balanced flow => no direction, nothing marked against: ' + flat.md.label);
for (const [n, r] of [['bull', bull], ['bear', bear], ['flat', flat]]) ok(!hasBad(r.md) && !hasBad(r.guide) && !hasBad(r.steps) && !hasBad(r.view), n + ': no NaN/undefined in outputs');

// empty store: nothing throws, nothing is invented
const e = createFlowStore({ tfMs: 300e3, tick: 0.01 });
ok(liveCandleView(e, 100) === null, 'no trades => no candle view');
const emd = marketDirection(e, null, null);
ok(emd.dir === 0 && emd.ready === false, 'no trades => no direction');

// wide candle: rows are windowed around the price, ladder stays continuous
const w = createFlowStore({ tfMs: 300e3, tick: 0.01 });
for (let i = 0; i < 40; i++) addTrade(w, { t: T0 + i * 100, p: 100 + (i % 20) * 0.01, v: 1 + i % 3, side: i % 2 ? 'buy' : 'sell' });
const wv = liveCandleView(w, 100.1, 7);
ok(wv.rows.length === 7 && wv.clipped, 'wide candle is clipped to maxRows');
ok(wv.rows.some((r) => r.isPrice), 'current price row stays inside the window');

if (fails) { console.log(fails + ' failure(s)'); process.exit(1); }
console.log('orderflow-direction-test OK (bull ' + bull.md.label + ', bear ' + bear.md.label + ', agree ' + bull.steps.agree + '/5)');

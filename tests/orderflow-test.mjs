// v2.49.0: live Order Flow engine. Synthetic trade streams: bullish absorption, bearish flow, warm-up, plan invariants, fuzz (no throw / NaN).
import { createFlowStore, addTrade, addHistTrade, addSpotTrade, addLiquidation, setBook, analyzeFlow, niceTick, atrOf, imbalanceOf, sessionProfile, bookMetrics } from '../public/js/orderflow-engine.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

ok(niceTick(0.3) === 0.2 && niceTick(12) === 10 && niceTick(0) === 0.01, 'niceTick');
ok(imbalanceOf([1, 4], 3) === 'buy' && imbalanceOf([5, 1], 3) === 'sell' && imbalanceOf([2, 3], 3) === null, 'imbalanceOf');

// Reject malformed feed rows before they can corrupt live state with NaN / Infinity.
{
  const st = createFlowStore({ tfMs: 300e3, tick: 0.01 });
  const before = { nTrades: st.nTrades, nSpot: st.nSpot, sumV: st.sumV };
  for (const bad of [
    { t: NaN, p: 100, v: 1, side: 'buy' },
    { t: 0, p: 100, v: 1, side: 'buy' },
    { t: Date.now(), p: Infinity, v: 1, side: 'buy' },
    { t: Date.now(), p: 100, v: Infinity, side: 'buy' },
    { t: Date.now(), p: 100, v: 1, side: 'unknown' }
  ]) {
    ok(addTrade(st, bad) === false, 'invalid live trade rejected');
    ok(addHistTrade(st, bad) === false, 'invalid historical trade rejected');
    ok(addSpotTrade(st, bad) === false, 'invalid spot trade rejected');
  }
  ok(addLiquidation(st, { t: NaN, p: 100, v: 1, longLiquidated: true }) === false, 'invalid liquidation rejected');
  ok(st.nTrades === before.nTrades && st.nSpot === before.nSpot && st.sumV === before.sumV, 'invalid feed does not mutate store');
  ok(st.bars.size === 0 && st.trades.length === 0 && st.spot.length === 0 && st.liqs.length === 0, 'invalid feed leaves collections clean');
}


const candles = Array.from({ length: 40 }, (_, i) => ({ time: i * 300e3, open: 100 + i * 0.01, high: 100.8 + i * 0.01, low: 99.2 + i * 0.01, close: 100 + i * 0.01, volume: 100 }));
const atr = atrOf(candles); ok(atr > 1.5 && atr < 1.7, 'atr ' + atr);
const book = (mid, bidBias) => {
  const bids = [], asks = [];
  for (let i = 1; i <= 50; i++) { bids.push([Number((mid - i * 0.01).toFixed(2)), (i === 8 ? 40 : 1) * bidBias]); asks.push([Number((mid + i * 0.01).toFixed(2)), i === 12 ? 6 : 1]); }
  return { bids, asks };
};

function run(biasBuy, seconds = 150, withBook = true, spot = true) {
  const st = createFlowStore({ tfMs: 300e3, tick: 0.01 });
  const t0 = 1_800_000_000_000;
  let price = 100;
  if (withBook) setBook(st, book(price, biasBuy > 0.5 ? 3 : (biasBuy < 0.5 ? 0.2 : 1)));
  for (let s = 0; s < seconds; s++) {
    for (let k = 0; k < 6; k++) {
      const buy = rnd() < biasBuy;
      const t = t0 + s * 1000 + k * 100;
      const v = (rnd() < 0.02 ? 12 : 0.2) * (0.5 + rnd());
      addTrade(st, { t, p: Number(price.toFixed(2)), v, side: buy ? 'buy' : 'sell' });
      if (spot) addSpotTrade(st, { t, p: Number(price.toFixed(2)), v: v * 3, side: buy ? 'buy' : 'sell' });
      price += (buy ? 1 : -1) * 0.0004 * (rnd() < 0.5 ? 1 : 0);
    }
    if (s % 5 === 0 && withBook) setBook(st, book(price, biasBuy > 0.5 ? 3 : (biasBuy < 0.5 ? 0.2 : 1)));
  }
  addLiquidation(st, { t: t0 + seconds * 1000, p: price, v: 5, longLiquidated: false });
  return { st, price };
}

// warm-up: too little data must WAIT and say why
{
  const st = createFlowStore({ tfMs: 300e3, tick: 0.01 });
  setBook(st, book(100, 1));
  for (let i = 0; i < 10; i++) addTrade(st, { t: 1e12 + i * 100, p: 100, v: 1, side: 'buy' });
  const r = analyzeFlow(st, { price: 100, atr, candles });
  ok(r.signal === 'WAIT' && !r.ready && /45s/.test(r.reason), 'warm-up WAIT');
}
// feed down => WAIT, never a plan
{
  const { st, price } = run(0.8);
  const r = analyzeFlow(st, { price, atr, candles, feedLive: false });
  ok(r.signal === 'WAIT' && r.plan.signal === 'WAIT' && r.plan.entry == null, 'feed down => WAIT, no plan');
}
// strong buyers => LONG with valid levels
let longs = 0, shorts = 0, plans = 0;
for (let k = 0; k < 30; k++) {
  for (const bias of [0.8, 0.2, 0.5]) {
    const { st, price } = run(bias, 120 + Math.floor(rnd() * 120));
    const r = analyzeFlow(st, { price, atr, candles });
    ok(r.ok && Number.isFinite(r.score) && r.confidence >= 50 && r.confidence <= 88, 'shape');
    if (r.signal === 'LONG') longs++; if (r.signal === 'SHORT') shorts++;
    const p = r.plan;
    if (r.signal !== 'WAIT') {
      plans++;
      const L = r.signal === 'LONG', sgn = L ? 1 : -1;
      ok([p.entry, p.sl, p.tp1, p.tp2, p.rr1, p.rr2].every(Number.isFinite), 'plan numbers finite');
      ok(sgn * (p.tp1 - p.entry) > 0 && sgn * (p.tp2 - p.tp1) > 0 && sgn * (p.entry - p.sl) > 0, 'SL < entry < TP1 < TP2 order (' + r.signal + ')');
      ok(p.rr1 >= 0.95, 'TP1 pays about 1:1 after fees ' + p.rr1);
      ok(Math.abs(p.entry - p.sl) >= atr * 0.8 - 1e-9 && Math.abs(p.entry - p.sl) <= atr * 3.5 + 1e-9, 'SL within 0.8..3.5 ATR');
    } else ok(p.entry == null && p.sl == null, 'WAIT has no levels');
  }
}
ok(longs > 0 && shorts > 0, `both directions reachable (long ${longs}, short ${shorts})`);
ok(plans > 0, 'some plans produced');

// profile / book helpers
{
  const { st } = run(0.6, 100);
  const pr = sessionProfile(st); ok(pr && pr.val <= pr.poc && pr.poc <= pr.vah, 'value area order');
  const bm = bookMetrics(book(100, 3), 100); ok(bm.ok && bm.bidWall && bm.bidWall.p < 100 && bm.askWall && bm.askWall.p > 100, 'walls found on the right sides');
  ok(!bookMetrics(null, 100).ok && !bookMetrics({ bids: [], asks: [] }, 100).ok, 'empty book safe');
}
// garbage input must not throw or poison the store
{
  const st = createFlowStore({ tfMs: 60e3, tick: 0.01 });
  for (const bad of [null, {}, { t: 1, p: NaN, v: 1, side: 'buy' }, { t: 1, p: 1, v: -1, side: 'buy' }, { t: 1, p: 1, v: 1, side: 'x' }]) addTrade(st, bad);
  addLiquidation(st, null); addSpotTrade(st, undefined);
  ok(st.nTrades === 0 && st.bars.size === 0, 'garbage ignored');
  const r = analyzeFlow(st, { price: 100, atr: 0, candles: [] }); ok(r.signal === 'WAIT', 'empty store WAIT');
}
if (fails) { console.log(fails + ' failure(s)'); process.exit(1); }
console.log('orderflow-test OK: long ' + longs + ', short ' + shorts + ', plans ' + plans);

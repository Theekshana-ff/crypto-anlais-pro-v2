// 10,000 replays of one plan (v2.72.0). Idea from github.com/Jakeschincariol/day-trader-skill (MIT), trader-timemachine.
// Every replay starts at the live price and builds a possible future out of the coin's own recent candles, drawn at random.
// Difference on purpose: the recent drift is taken out. Measured on 1h candles of 10 coins (2023 - Nov 2026), odds with the drift
// left in said 66% TP for 2,241 breakout trades and 53% came true; without it 49%. On 9,140 random trades: said 36.3%, real 35.8%.
// The odds are honest but they do NOT pick winners: plans with better odds did not earn more in that test.
const REPLAYS = 10000;
const MIN_CANDLES = 100;
const BARS = { Scalp: 144, Day: 192, Swing: 240 };   // lower-timeframe candles a trade may stay open: 12 h, 2 days, 10 days

function rng(seed) {      // mulberry32: same plan + same candles = same numbers
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// candles: closed, oldest first, { h, l, c }. plan: { d, orderType, entry, sl, tp1, tp2 }. fee: round trip, share of the entry price.
// Stop first when one candle touches both; the candle that fills a waiting order cannot also score a target.
function replayPlan(candles, plan, { price, bars, fillBars = bars, fee = 0.001, replays = REPLAYS, seed = 19 }) {
  const k = (candles || []).filter((x) => x && x.h > 0 && x.l > 0 && x.c > 0);
  const { d, orderType, entry, sl, tp1 } = plan;
  const tp2 = plan.tp2 == null ? null : plan.tp2;
  if (k.length < MIN_CANDLES || !(price > 0) || !(bars > 0) || !(Math.abs(entry - sl) > 0)) return null;
  const n = k.length - 1;
  const drift = Math.exp(-Math.log(k[n].c / k[0].c) / n);
  const H = new Float64Array(n), L = new Float64Array(n), C = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = k[i].c / drift, x = k[i + 1];
    H[i] = x.h / p; L[i] = x.l / p; C[i] = x.c / p;
  }
  const rnd = rng(seed), risk = Math.abs(entry - sl), cost = entry * fee / risk;
  let filled = 0, win1 = 0, win2 = 0, loss = 0, sumR = 0;
  for (let r = 0; r < replays; r++) {
    let p = price, inTrade = orderType === 'market', from = 0, one = false, done = false;
    if (inTrade) filled++;
    for (let b = 0; b < from + bars; b++) {
      const i = (rnd() * n) | 0, hi = p * H[i], lo = p * L[i];
      p *= C[i];
      const stop = d > 0 ? lo <= sl : hi >= sl;
      if (!inTrade) {
        if (b >= fillBars || (d > 0 ? hi >= tp1 : lo <= tp1)) break;     // order cancelled, or the move ran without us
        if (!((orderType === 'limit') === (d > 0) ? lo <= entry : hi >= entry)) continue;
        inTrade = true; filled++; from = b;
        if (stop) { loss++; sumR--; done = true; break; }
        continue;
      }
      if (stop) { if (!one) { loss++; sumR--; } done = true; break; }
      if (!one && (d > 0 ? hi >= tp1 : lo <= tp1)) { one = true; win1++; sumR += Math.abs(tp1 - entry) / risk; }
      if (tp2 == null ? one : (d > 0 ? hi >= tp2 : lo <= tp2)) { if (tp2 != null) win2++; done = true; break; }
    }
    if (inTrade && !done && !one) sumR += (p - entry) * d / risk;
  }
  if (!filled) return { replays, filled: 0, fillPct: 0 };
  const pct = (x) => Math.round(x / filled * 1000) / 10;
  const rr = Math.abs(tp1 - entry) / risk;
  return {
    replays, filled, fillPct: Math.round(filled / replays * 1000) / 10,
    tp1Pct: pct(win1), slPct: pct(loss), openPct: pct(filled - win1 - loss), tp2Pct: tp2 == null ? null : pct(win2),
    needPct: Math.round((1 + cost) / (1 + rr) * 1000) / 10,        // TP1 share (of TP1 + SL) that only pays the losses and the fees
    avgR: Math.round((sumR / filled - cost) * 100) / 100,          // everything closed at TP1, after fees
    feeR: Math.round(cost * 100) / 100, candles: n
  };
}

module.exports = { replayPlan, REPLAYS, BARS };

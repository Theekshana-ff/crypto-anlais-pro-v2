// MTF Forecast engine (pure logic, no DOM).
//
// What it is: a probabilistic outlook for the next few candles of each timeframe, built only from closed candles,
// plus an Entry / SL / TP plan derived from that outlook.
// What it is NOT: a promise. Probabilities are kept in a narrow band (35% to 65%) because a rule-based read of past
// candles never knows the future. Every timeframe also reports how often the same signal was right on this coin's own
// history, and the plan reports how often the same stop / target distances worked on that history.
import { weightOf, tfUsability, tfMinutes, planGeometryOk, pickBestPlan } from './mtf.js';
import { wilsonInterval } from './reliability.js';
import { theoryConsensus, theoryReasons, theoryForecast } from './theoryforecast.js';

export const FORECAST_HORIZON = 6;      // candles ahead, per timeframe
const MIN_SIGNAL = 0.3;                 // |score| needed to count a past signal in the track record
const MIN_SAMPLES = 20;                 // fewer NON-overlapping past signals than this = track record not reliable
const HIST_MIN = 30;                    // fewer resolved past setups than this = plan history not reliable
const START = 55;                       // first candle that has every indicator ready
const ER_PERIOD = 20, ER_TREND = 0.22;  // Kaufman efficiency ratio: below ER_TREND the market is ranging (trend signals fail there)
const SPLIT = 0.6;                      // walk-forward: first 60% = learn, last 40% = test
const SHRINK = 30;                      // pseudo-samples that pull a track record towards 50 % (a lucky streak must not become a big edge)
const FUNDING_EXTREME = 0.0005;         // 0.05 % per 8 h = a crowded side
const OVERLAY_CAP = 0.15;               // funding + BTC can move the score by this much at most
const W = { trend: 0.26, structure: 0.24, position: 0.12, momentum: 0.12, macd: 0.12, volume: 0.14 };
const P_MIN = 0.35, P_MAX = 0.65;
const EXTRA_NUDGE = 0.08;              // RSI divergence + Bollinger squeeze breakout nudge the score by this much at most (zones: 0.15)
const PLAN_FEE_RT = 0.0011;             // round-trip fee + slippage allowance (same as the other plan methods)

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round2 = (v) => Math.round(v * 100) / 100;
const netRR = (entry, risk, tp) => (Math.abs(tp - entry) - entry * PLAN_FEE_RT) / (risk + entry * PLAN_FEE_RT);

// Inverse normal CDF (Abramowitz & Stegun 26.2.23, error < 5e-4): turns a probability into a z-score.
function invNorm(p) {
  const q = Math.min(p, 1 - p);
  const t = Math.sqrt(-2 * Math.log(q));
  const z = t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t);
  return p >= 0.5 ? z : -z;
}

function emaArr(values, period) {
  const out = new Array(values.length).fill(NaN);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let prev = sum / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) { prev = values[i] * k + prev * (1 - k); out[i] = prev; }
  return out;
}

function rsiArr(closes, period = 14) {
  const out = new Array(closes.length).fill(NaN);
  if (closes.length <= period) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d; else loss -= d;
  }
  gain /= period; loss /= period;
  out[period] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

function macdHistArr(closes) {
  const e12 = emaArr(closes, 12), e26 = emaArr(closes, 26);
  const line = closes.map((_, i) => (Number.isFinite(e12[i]) && Number.isFinite(e26[i]) ? e12[i] - e26[i] : NaN));
  const first = line.findIndex(Number.isFinite);
  const hist = new Array(closes.length).fill(NaN);
  if (first < 0) return hist;
  const sig = emaArr(line.slice(first), 9);
  for (let i = 0; i < sig.length; i++) if (Number.isFinite(sig[i])) hist[first + i] = line[first + i] - sig[i];
  return hist;
}

// Confirmed swing points: a pivot at index i is only known after `right` more candles have closed.
function findSwings(candles, left = 3, right = 3) {
  const out = [];
  for (let i = left; i < candles.length - right; i++) {
    let isHigh = true, isLow = true;
    for (let j = 1; j <= left; j++) {
      if (candles[i - j].high >= candles[i].high) isHigh = false;
      if (candles[i - j].low <= candles[i].low) isLow = false;
    }
    for (let j = 1; j <= right; j++) {
      if (candles[i + j].high > candles[i].high) isHigh = false;
      if (candles[i + j].low < candles[i].low) isLow = false;
    }
    if (isHigh) out.push({ idx: i, conf: i + right, type: 'high', price: candles[i].high });
    if (isLow) out.push({ idx: i, conf: i + right, type: 'low', price: candles[i].low });
  }
  return out;
}

// ATR at every candle (simple average of the true range over `period` candles).
function atrArr(candles, period = 14) {
  const tr = candles.map((c, i) => (i === 0 ? c.high - c.low : Math.max(c.high - c.low, Math.abs(c.high - candles[i - 1].close), Math.abs(c.low - candles[i - 1].close))));
  const out = new Array(candles.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < tr.length; i++) {
    sum += tr[i];
    if (i >= period) sum -= tr[i - period];
    if (i >= period) out[i] = sum / period;
  }
  return out;
}

function stdev(arr) {
  if (arr.length < 2) return NaN;
  const m = arr.reduce((a, b) => a + b, 0) / arr.length;
  return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / (arr.length - 1));
}


// Kaufman efficiency ratio: net move / total path over `period` candles (1 = straight line, 0 = pure chop).
function efficiencyArr(closes, period = ER_PERIOD) {
  const out = new Array(closes.length).fill(NaN);
  for (let i = period; i < closes.length; i++) {
    let path = 0;
    for (let j = i - period + 1; j <= i; j++) path += Math.abs(closes[j] - closes[j - 1]);
    out[i] = path > 0 ? Math.abs(closes[i] - closes[i - period]) / path : 0;
  }
  return out;
}

// On-balance volume: volume that agrees with the candle direction. An independent input (not derived from price alone).
function obvArr(candles) {
  const out = new Array(candles.length).fill(0);
  for (let i = 1; i < candles.length; i++) {
    const v = Number(candles[i].volume) || 0;
    out[i] = out[i - 1] + (candles[i].close > candles[i - 1].close ? v : (candles[i].close < candles[i - 1].close ? -v : 0));
  }
  return out;
}

// Bollinger bands (population stdev) and bandwidth at every candle.
function bollArr(closes, period = 20, mult = 2) {
  const n = closes.length;
  const mid = new Array(n).fill(NaN), up = new Array(n).fill(NaN), lo = new Array(n).fill(NaN), bw = new Array(n).fill(NaN);
  for (let i = period - 1; i < n; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += closes[j];
    const m = sum / period;
    let v = 0;
    for (let j = i - period + 1; j <= i; j++) v += (closes[j] - m) * (closes[j] - m);
    const sd = Math.sqrt(v / period);
    mid[i] = m; up[i] = m + mult * sd; lo[i] = m - mult * sd; bw[i] = m > 0 ? (2 * mult * sd) / m : NaN;
  }
  return { mid, up, lo, bw };
}

// Builds the score function once for a candle series: score(i) in [-1, 1] using only data up to candle i.
const ZONE_NUDGE = 0.15, ZONE_LOOK = 40;

// Simplified SMC / ICT / Fibonacci check at candle i. Uses only candles up to i (no look-ahead).
// Each vote is +1 (price at a bullish zone), -1 (bearish zone) or 0.
function zonesAt(candles, atrs, swings, i) {
  const price = candles[i].close;
  let fvg = 0, ob = 0, fib = 0;
  for (let k = i - 1; k >= Math.max(2, i - ZONE_LOOK) && !(fvg && ob); k--) {
    const a = candles[k - 2], b = candles[k - 1], c = candles[k], atr = atrs[k];
    if (!Number.isFinite(atr) || atr <= 0) continue;
    const after = candles.slice(k + 1, i + 1);
    for (const dir of [1, -1]) {
      // ICT fair value gap, price back inside it and no close through it
      const lo = dir > 0 ? a.high : c.high, hi = dir > 0 ? c.low : a.low;
      if (!fvg && hi > lo && price >= lo && price <= hi && after.every(x => (dir > 0 ? x.close >= lo : x.close <= hi))) fvg = dir;
      // SMC order block: opposite candle followed by a displacement candle
      const moved = dir * (c.close - c.open) > 1.5 * atr && dir * (b.close - b.open) < 0;
      if (!ob && moved && price >= b.low && price <= b.high && after.every(x => (dir > 0 ? x.close >= b.low : x.close <= b.high))) ob = dir;
    }
  }
  // Fibonacci 0.5 - 0.786 retracement of the last confirmed swing leg
  let high = null, low = null;
  for (const s of swings) {
    if (s.conf > i) break;
    if (s.type === 'high') high = s; else low = s;
  }
  if (high && low && high.price > low.price && high.idx !== low.idx) {
    const up = high.idx > low.idx;
    const r = (up ? high.price - price : price - low.price) / (high.price - low.price);
    if (r >= 0.5 && r <= 0.786) fib = up ? 1 : -1;
  }
  return { fvg, ob, fib, score: (fvg + ob + fib) / 3 };
}

export function makeScorer(candles, zoneNudge = ZONE_NUDGE, extraNudge = EXTRA_NUDGE) {
  const zoneAtr = atrArr(candles, 14);
  const closes = candles.map(c => c.close);
  const ema20 = emaArr(closes, 20), ema50 = emaArr(closes, 50);
  const rsi = rsiArr(closes, 14);
  const hist = macdHistArr(closes);
  const swings = findSwings(candles, 3, 3);
  const eff = efficiencyArr(closes);
  const vols = candles.map(c => Number(c.volume) || 0);
  const vsd = stdev(vols);
  const hasVol = Number.isFinite(vsd) && vsd > 0;
  const obv = obvArr(candles);
  const obvEma = hasVol ? emaArr(obv, 20) : [];
  const bb = bollArr(closes, 20, 2);

  const structureAt = (i) => {
    const highs = [], lows = [];
    for (const s of swings) {
      if (s.conf > i) break;
      (s.type === 'high' ? highs : lows).push(s.price);
    }
    if (highs.length < 2 || lows.length < 2) return 0;
    const hh = highs[highs.length - 1] > highs[highs.length - 2];
    const hl = lows[lows.length - 1] > lows[lows.length - 2];
    if (hh && hl) return 1;
    if (!hh && !hl) return -1;
    return 0;
  };

  // RSI divergence: price makes a lower low (higher high) but RSI does not. Only confirmed swings known at candle i, and
  // only when the second swing is recent (30 candles), so it uses no future data.
  const divergenceAt = (i) => {
    let l1 = null, l2 = null, h1 = null, h2 = null;
    for (const s of swings) {
      if (s.conf > i) break;
      if (s.type === 'low') { l1 = l2; l2 = s; } else { h1 = h2; h2 = s; }
    }
    let d = 0;
    if (l1 && l2 && i - l2.idx <= 30 && l2.price < l1.price && Number.isFinite(rsi[l1.idx]) && Number.isFinite(rsi[l2.idx]) && rsi[l2.idx] > rsi[l1.idx] + 2) d += 1;
    if (h1 && h2 && i - h2.idx <= 30 && h2.price > h1.price && Number.isFinite(rsi[h1.idx]) && Number.isFinite(rsi[h2.idx]) && rsi[h2.idx] < rsi[h1.idx] - 2) d -= 1;
    return d;
  };
  // Bollinger squeeze breakout: the bands were among the tightest 20% of the last 100 candles within the last 6 candles,
  // they are now widening, and the close is outside a band. Direction = the side of the breakout.
  const squeezeAt = (i) => {
    if (i < 110 || !Number.isFinite(bb.bw[i]) || !Number.isFinite(bb.bw[i - 1])) return 0;
    const win = [];
    for (let j = i - 100; j <= i; j++) if (Number.isFinite(bb.bw[j])) win.push(bb.bw[j]);
    if (win.length < 60) return 0;
    win.sort((a, b) => a - b);
    const q20 = win[Math.floor(win.length * 0.2)];
    let prevMin = Infinity;
    for (let j = i - 6; j < i; j++) if (Number.isFinite(bb.bw[j]) && bb.bw[j] < prevMin) prevMin = bb.bw[j];
    if (!(prevMin <= q20 && bb.bw[i] > bb.bw[i - 1])) return 0;
    return closes[i] > bb.up[i] ? 1 : (closes[i] < bb.lo[i] ? -1 : 0);
  };

  const parts = (i) => {
    if (!Number.isFinite(ema50[i]) || !Number.isFinite(rsi[i]) || !Number.isFinite(hist[i]) || !Number.isFinite(eff[i])) return null;
    return {
      zones: zonesAt(candles, zoneAtr, swings, i),
      div: divergenceAt(i),
      squeeze: squeezeAt(i),
      trend: ema20[i] > ema50[i] ? 1 : -1,
      structure: structureAt(i),
      position: closes[i] > ema50[i] ? 1 : -1,
      momentum: rsi[i] > 55 ? 1 : (rsi[i] < 45 ? -1 : 0),
      macd: hist[i] > 0 ? 1 : -1,
      volume: hasVol && Number.isFinite(obvEma[i]) ? (obv[i] > obvEma[i] ? 1 : (obv[i] < obvEma[i] ? -1 : 0)) : 0,
      efficiency: eff[i],
      trending: eff[i] >= ER_TREND,
      hasVolume: hasVol,
      rsiValue: rsi[i],
      ema20: ema20[i], ema50: ema50[i]
    };
  };
  const scoreOf = (p) => {
    if (!p) return null;
    const wsum = 1 - (p.hasVolume ? 0 : W.volume);
    const base = (W.trend * p.trend + W.structure * p.structure + W.position * p.position + W.momentum * p.momentum + W.macd * p.macd + (p.hasVolume ? W.volume * p.volume : 0)) / wsum;
    // zones nudge the score, so the track record, plan history and TP1 time window all include them
    const ex = Math.max(-1, Math.min(1, 0.6 * (p.div || 0) + 0.4 * (p.squeeze || 0)));
    return Math.max(-1, Math.min(1, base + zoneNudge * p.zones.score + extraNudge * ex));
  };
  return { parts, scoreOf, swings };
}

// Past signals that count: only in a trending regime, NON-overlapping (we jump `horizon` candles after each one), so the
// same price move is never counted twice.
function collectSignals(candles, scorer, horizon) {
  const sigs = [];
  for (let i = START; i < candles.length - horizon; i++) {
    const p = scorer.parts(i);
    if (!p || !p.trending) continue;
    const s = scorer.scoreOf(p);
    if (Math.abs(s) < MIN_SIGNAL) continue;
    sigs.push({ i, s, up: candles[i + horizon].close > candles[i].close });
    i += Math.max(0, horizon - 1);
  }
  return sigs;
}

const accOf = (arr) => (arr.length ? arr.filter(x => (x.s > 0) === x.up).length / arr.length : null);
// Calibrated step: a signal of average strength must move the odds by exactly the (shrunk) edge the history proved, so
// k = shrunk edge / average |score|. No proven edge (accuracy near 50 %) gives k = 0, i.e. an honest 50 / 50.
const kFrom = (hits, n, meanAbs) => clamp(((hits + 0.5 * SHRINK) / (n + SHRINK) - 0.5) / Math.max(0.3, meanAbs || 0.5), 0, 0.16);
const meanAbsOf = (arr) => (arr.length ? arr.reduce((a, x) => a + Math.abs(x.s), 0) / arr.length : 0.5);

// Walk-forward track record + calibration.
//  1. k (how far a signal may move the odds) is learned on the first 60 % only;
//  2. it is then judged on the last 40 % (Brier score vs. always saying 50 %), so a rule that stopped working is caught;
//  3. the final k uses everything, shrunk towards 50 % when there are few signals; the Wilson interval says if it is proven.
function trackRecord(candles, scorer, horizon) {
  const sigs = collectSignals(candles, scorer, horizon);
  const n = sigs.length;
  const hits = sigs.filter(x => (x.s > 0) === x.up).length;
  const wil = wilsonInterval(hits, n);
  const split = Math.floor(candles.length * SPLIT);
  const train = sigs.filter(x => x.i < split), test = sigs.filter(x => x.i >= split);
  const kTrain = train.length ? kFrom(train.filter(x => (x.s > 0) === x.up).length, train.length, meanAbsOf(train)) : 0.03;
  let brier = null, skill = null;
  if (test.length) {
    brier = test.reduce((a, x) => a + (clamp(0.5 + x.s * kTrain, P_MIN, P_MAX) - (x.up ? 1 : 0)) ** 2, 0) / test.length;
    skill = (0.25 - brier) / 0.25;
  }
  const testAcc = accOf(test);
  const decay = test.length >= 8 && testAcc != null && testAcc < 0.5;
  // The step is the middle between the shrunk edge and the pessimistic end (Wilson lower bound): the best-looking coins and
  // timeframes are partly lucky, so the odds never follow the best case alone.
  const mAll = meanAbsOf(sigs);
  const kAll = n >= MIN_SAMPLES ? (kFrom(hits, n, mAll) + clamp((wil.low - 0.5) / Math.max(0.3, mAll), 0, 0.16)) / 2 : 0.03;
  const bins = [];
  for (let lo = P_MIN; lo < P_MAX - 1e-9; lo += 0.05) {
    const rows = sigs.filter(x => { const p = clamp(0.5 + x.s * kAll, P_MIN, P_MAX); return p >= lo && p < lo + 0.05 + (lo + 0.05 >= P_MAX - 1e-9 ? 1e-9 : 0); });
    bins.push({ lo: round2(lo), hi: round2(lo + 0.05), n: rows.length, upRate: rows.length ? rows.filter(x => x.up).length / rows.length : null });
  }
  return {
    samples: n, hits, accuracy: n ? hits / n : null, wilsonLow: wil.low, wilsonHigh: wil.high,
    testSamples: test.length, testAccuracy: testAcc, decay,
    brier, skill, kAll, bins,
    reliable: n >= MIN_SAMPLES && wil.low > 0.5 && !decay
  };
}

// EWMA volatility (recent candles count more) + EMPIRICAL quantiles of past standardised returns instead of a normal
// curve, because crypto has fat tails: real 68 % / 95 % ranges are wider than the textbook ones.
function volModel(closes) {
  const n = closes.length;
  const rets = [];
  for (let i = Math.max(1, n - 250); i < n; i++) rets.push(Math.log(closes[i] / closes[i - 1]));
  if (rets.length < 40) return null;
  const lam = 0.94;
  let v = rets.slice(0, 20).reduce((a, r) => a + r * r, 0) / 20;
  const zs = [];
  for (let t = 0; t < rets.length; t++) {
    if (t >= 20 && v > 0) zs.push(rets[t] / Math.sqrt(v));
    v = lam * v + (1 - lam) * rets[t] * rets[t];
  }
  const sigma1 = Math.sqrt(v);
  if (!Number.isFinite(sigma1) || sigma1 <= 0 || zs.length < 20) return null;
  zs.sort((a, b) => a - b);
  const q = (p) => zs[Math.min(zs.length - 1, Math.max(0, Math.floor(p * zs.length)))];
  const qa = Math.max(1, (q(0.84) - q(0.16)) / 2);
  const qb = Math.max(1.96, (q(0.975) - q(0.025)) / 2, qa * 1.5);
  return { sigma1, qa, qb };
}

// BTC trend (1 up, -1 down, 0 unclear) from a candle list, used as a market filter for altcoins.
export function btcTrendOf(candles) {
  if (!Array.isArray(candles) || candles.length < 60) return 0;
  const closes = candles.map(c => c.close);
  const e20 = emaArr(closes, 20), e50 = emaArr(closes, 50);
  const i = closes.length - 1;
  if (!Number.isFinite(e20[i]) || !Number.isFinite(e50[i])) return 0;
  const up = e20[i] > e50[i] && closes[i] > e50[i], down = e20[i] < e50[i] && closes[i] < e50[i];
  return up ? 1 : (down ? -1 : 0);
}

// Outside information that price alone does not carry. Only a small push, never more than OVERLAY_CAP.
function overlayOf(tf, ctx) {
  let adj = 0;
  const notes = [];
  const fr = ctx && ctx.futures ? Number(ctx.futures.fundingRate) : NaN;
  if (Number.isFinite(fr)) {
    if (fr >= FUNDING_EXTREME) { adj -= 0.10; notes.push(`Funding rate ${(fr * 100).toFixed(3)}%: longs are crowded, so a long is riskier`); }
    else if (fr <= -FUNDING_EXTREME) { adj += 0.10; notes.push(`Funding rate ${(fr * 100).toFixed(3)}%: shorts are crowded, so a short is riskier`); }
  }
  if (ctx && ctx.btcDir && ctx.isAlt && tfMinutes(tf) >= 15) {
    adj += 0.06 * ctx.btcDir;
    notes.push(ctx.btcDir > 0 ? 'BTC trend is up (helps altcoin longs)' : 'BTC trend is down (hurts altcoin longs)');
  }
  return { adj: clamp(adj, -OVERLAY_CAP, OVERLAY_CAP), notes };
}

// Plan history: take every past (trending, non-overlapping) signal that pointed the same way and replay the SAME plan:
//   - a LIMIT order `offset` ATR from the close, waiting up to `horizon` candles to be touched (no touch = no trade, counted in fillRate);
//   - the stop is checked on the fill candle itself, the target only from the next candle; a candle that touches both = a loss;
//   - costs (fee + slippage) are taken off every trade.
function planHistory(candles, scorer, atrs, long, geo, horizon) {
  const look = horizon * 2;
  const { offset, slMult, tpMult } = geo;
  let timeouts = 0, timeoutR = 0, signals = 0, filled = 0, wins = 0, losses = 0, sumR = 0, sumWinR = 0, sumLossR = 0;
  const winBars = [];   // candles from the signal to TP1, winning setups only
  for (let i = START; i + horizon + look < candles.length; i++) {
    const p = scorer.parts(i);
    if (!p || !p.trending) continue;
    const s = scorer.scoreOf(p);
    if (s == null || (long ? s < MIN_SIGNAL : s > -MIN_SIGNAL)) continue;
    const a = atrs[i];
    if (!Number.isFinite(a) || a <= 0) continue;
    signals++;
    const e = long ? candles[i].close - offset * a : candles[i].close + offset * a;
    const sl = long ? e - slMult * a : e + slMult * a;
    const tp = long ? e + tpMult * a : e - tpMult * a;
    let fillAt = -1;
    for (let j = i + 1; j <= i + horizon; j++) {
      if (long ? candles[j].low <= e : candles[j].high >= e) { fillAt = j; break; }
    }
    if (fillAt < 0) { i += Math.max(0, horizon - 1); continue; }
    filled++;
    let res = 0;
    const fc = candles[fillAt];
    if (long ? fc.low <= sl : fc.high >= sl) res = -1;
    else {
      for (let j = fillAt + 1; j <= fillAt + look; j++) {
        const c = candles[j];
        if (long ? c.low <= sl : c.high >= sl) { res = -1; break; }
        if (long ? c.high >= tp : c.low <= tp) { res = 1; winBars.push(j - i); break; }
      }
    }
    if (res !== 0) {
      const risk = slMult * a, cost = e * PLAN_FEE_RT;
      const r = res === 1 ? (tpMult * a - cost) / risk : -(1 + cost / risk);
      sumR += r;
      if (res === 1) { wins++; sumWinR += r; } else { losses++; sumLossR += -r; }
    } else {
      // neither level hit in time: close at the last candle's price, fees included
      const move = (long ? 1 : -1) * (candles[fillAt + look].close - e);
      timeouts++;
      timeoutR += (move - e * PLAN_FEE_RT) / (slMult * a);
    }
    i += Math.max(0, horizon - 1);
  }
  winBars.sort((a, b) => a - b);
  const q = (x) => winBars[Math.round((winBars.length - 1) * x)];
  const eta = winBars.length >= 10 ? { fast: q(0.25), mid: q(0.5), slow: q(0.75), samples: winBars.length } : null;
  const resolved = wins + losses;
  const winRate = resolved ? wins / resolved : null;
  const wil = wilsonInterval(wins, resolved);
  const avgWin = wins ? sumWinR / wins : 0, avgLoss = losses ? sumLossR / losses : 1;
  const breakEven = avgWin + avgLoss > 0 ? avgLoss / (avgWin + avgLoss) : 0.5;
  return {
    eta, signals, filled, fillRate: signals ? filled / signals : null,
    resolved, wins, losses, winRate, wilsonLow: wil.low, wilsonHigh: wil.high, breakEven,
    timeouts, expR: resolved + timeouts ? (sumR + timeoutR) / (resolved + timeouts) : null,
    reliable: resolved >= HIST_MIN
  };
}

function horizonLabel(tf, horizon) {
  const mins = tfMinutes(tf) * horizon;
  if (!mins) return `${horizon} candles`;
  if (mins < 120) return `${mins} min`;
  if (mins < 2880) return `${Math.round(mins / 60)} h`;
  return `${Math.round(mins / 1440)} days`;
}

const noPlan = (tf, reason, extra = {}) => ({ tf, ok: false, tier: 'none', method: 'fc', reason, ...extra });

// Entry / SL / TP from the forecast. Entry = a pullback zone next to price (limit order), stop = beyond the last swing
// (or 1.5 x ATR), targets = the nearest swing level and the expected-move edges. TP1 must pay at least 1:1 after costs.
// A plan is only "detected" (good) when its replayed history is long enough AND clearly beats break-even (Wilson lower bound).
function buildForecastPlan(o) {
  const { tf, candles, price, bias, atr, atrs, support, resistance, range1, range2, parts, horizon, scorer, muted, signalReliable } = o;
  if (muted) return noPlan(tf, 'Live check: the last forecasts on this coin and timeframe were mostly wrong, so the plan is hidden until they recover.', { muted: true });
  if (bias === 'Neutral') return noPlan(tf, parts && !parts.trending ? 'The market is ranging (no clear trend), so trend signals are unreliable. No Entry / SL / TP. Wait for a trend.' : 'The forecast has no clear direction, so there is no Entry / SL / TP. Wait for a clearer bias.');
  if (!Number.isFinite(atr) || atr <= 0) return noPlan(tf, 'No volatility data for a stop distance.');
  const long = bias === 'Bullish';

  const entryHigh = long ? price : price + 0.4 * atr;
  const entryLow = long ? price - 0.4 * atr : price;
  const entryMid = (entryLow + entryHigh) / 2;

  const swing = long ? support : resistance;
  const swingDist = swing != null ? Math.abs(price - swing) / atr : null;
  let sl, slSource;
  if (swingDist != null && swingDist >= 1.0 && swingDist <= 3.0) {
    sl = long ? swing - 0.25 * atr : swing + 0.25 * atr; slSource = 'beyond the last swing';
  } else {
    sl = long ? price - 1.5 * atr : price + 1.5 * atr; slSource = '1.5 x ATR';
  }
  const risk = Math.abs(entryMid - sl);

  const raw = long ? [resistance, range1.hi, range2.hi] : [support, range1.lo, range2.lo];
  const cands = raw.filter(v => Number.isFinite(v) && (long ? v > entryHigh : v < entryLow)).sort((a, b) => (long ? a - b : b - a));
  const tps = [];
  for (const v of cands) {
    if (tps.length && Math.abs(v - tps[tps.length - 1]) < 0.3 * atr) continue;
    if (!tps.length && netRR(entryMid, risk, v) < 1.0) continue;     // a first target under 1:1 after costs is dropped
    tps.push(v);
    if (tps.length === 3) break;
  }
  const slPct = round2(risk / entryMid * 100);
  if (!tps.length) return noPlan(tf, `The expected move is too small for the risk: no target pays 1:1 after costs (stop would be about ${slPct}% away).`);

  const rr = tps.map(v => round2(netRR(entryMid, risk, v)));
  const keys = parts.hasVolume ? ['trend', 'structure', 'position', 'momentum', 'macd', 'volume'] : ['trend', 'structure', 'position', 'momentum', 'macd'];
  const checksOk = keys.filter(k => parts[k] === (long ? 1 : -1)).length;
  const plan = {
    tf, ok: true, method: 'fc', tier: 'plan',
    direction: long ? 'LONG' : 'SHORT',
    status: 'FORECAST SETUP',
    entryType: 'LIMIT',
    entrySource: `Pullback zone (0.4 x ATR next to price), stop ${slSource}`,
    entryLow, entryHigh, entryPrice: entryMid,
    stopLoss: sl, slPct, riskInAtr: round2(risk / atr),
    tp1: tps[0], tp2: tps[1] != null ? tps[1] : null, tp3: tps[2] != null ? tps[2] : null,
    rr1: rr[0], rr2: rr[1] != null ? rr[1] : rr[0], rr3: rr[2] != null ? rr[2] : null,
    checksOk, checksTotal: keys.length, distancePct: 0, why: [], highQuality: false
  };
  if (!planGeometryOk(plan)) return noPlan(tf, 'The levels failed the geometry check (stop on the loss side, targets in order, TP1 at least 1:1 after costs).');

  const hist = planHistory(candles, scorer, atrs, long, {
    offset: Math.abs(price - entryMid) / atr, slMult: risk / atr, tpMult: Math.abs(tps[0] - entryMid) / atr
  }, horizon);
  plan.history = hist;
  // TP1 time window, counted from the last closed candle. null = too few past wins to say.
  const t0 = candles[candles.length - 1].closeTime || candles[candles.length - 1].time;
  const step = tfMinutes(tf) * 60000;
  plan.eta = hist.eta && step ? { ...hist.eta, from: t0 + hist.eta.fast * step, to: t0 + hist.eta.slow * step, label: `~${horizonLabel(tf, hist.eta.mid)}` } : null;
  const good = hist.reliable && hist.expR > 0.1 && hist.wilsonLow > hist.breakEven;
  plan.tier = good ? 'detected' : 'plan';
  plan.highQuality = !!(good && signalReliable);
  if (!good) {
    plan.status = 'FORECAST · WEAK EDGE';
    plan.why = [hist.reliable
      ? `On this coin, similar setups (limit fill, fees included) hit TP1 before the stop ${Math.round(hist.winRate * 100)}% of the time (about ${round2(hist.expR)}R per trade); even the pessimistic end ${Math.round(hist.wilsonLow * 100)}% does not clearly beat the ${Math.round(hist.breakEven * 100)}% needed to break even.`
      : `Only ${hist.resolved} similar past setups on this coin (need ${HIST_MIN}): too few to trust these levels.`];
  }
  return plan;
}

export function forecastTimeframe(tf, entry, horizon = FORECAST_HORIZON, ctx = {}) {
  const gate = tfUsability(entry);
  if (!gate.usable) return { tf, ok: false, reason: gate.reason };
  const candles = entry.candles;
  const n = candles.length;
  if (n < 80) return { tf, ok: false, reason: `Only ${n} closed candles (min 80 for a forecast)` };

  const closes = candles.map(c => c.close);
  const price = closes[n - 1];
  const scorer = makeScorer(candles, ctx.zoneNudge, ctx.extraNudge);
  const parts = scorer.parts(n - 1);
  const baseScore = scorer.scoreOf(parts);
  if (baseScore == null) return { tf, ok: false, reason: 'Indicators need more history' };

  const rec = trackRecord(candles, scorer, horizon);
  const muted = !!(ctx.logStats && ctx.logStats[tf] && ctx.logStats[tf].muted);
  const reliable = rec.reliable && !muted;
  // How far the signal may move the odds: 0 to 16% per unit of score. A short, decayed, muted or unproven record shrinks it.
  const k = reliable ? rec.kAll : (rec.decay || muted ? 0 : Math.min(rec.kAll, 0.03));

  // Outside information (funding, BTC) + regime: in a ranging market trend signals are switched off.
  const ov = overlayOf(tf, ctx);
  const trending = parts.trending;
  // The 11 market theories (opt-in with ctx.theories): a small nudge weighted by each theory's PROVEN edge on this coin.
  let th = null;
  if (ctx.theories === true) { try { th = theoryConsensus(candles, horizon); } catch (_) { th = null; } }
  const score = trending ? clamp(baseScore + ov.adj + (th ? th.adj : 0), -1, 1) : 0;
  const upProb = clamp(0.5 + score * k, P_MIN, P_MAX);
  const bias = !trending ? 'Neutral' : (score >= 0.3 ? 'Bullish' : (score <= -0.3 ? 'Bearish' : 'Neutral'));

  // Expected range: EWMA volatility scaled by sqrt(time), with empirical (fat-tailed) multipliers.
  const vm = volModel(closes);
  if (!vm) return { tf, ok: false, reason: 'No volatility data' };
  const sigmaN = vm.sigma1 * Math.sqrt(horizon);
  // Centre of the range: the shift that makes P(up) equal upProb for a normal distribution (small, max 0.39 sigma).
  const mu = sigmaN * invNorm(upProb);

  // Nearest confirmed swing levels around price (last 120 candles).
  const lookFrom = n - 120;
  let resistance = null, support = null;
  for (const s of scorer.swings) {
    if (s.idx < lookFrom) continue;
    if (s.type === 'high' && s.price > price && (resistance == null || s.price < resistance)) resistance = s.price;
    if (s.type === 'low' && s.price < price && (support == null || s.price > support)) support = s.price;
  }
  const atrs = atrArr(candles, 14);
  const atr = atrs[n - 1];
  const invalidation = bias === 'Bullish' ? (support != null ? support : (Number.isFinite(atr) ? price - 1.5 * atr : null))
    : (bias === 'Bearish' ? (resistance != null ? resistance : (Number.isFinite(atr) ? price + 1.5 * atr : null)) : null);

  const range1 = { lo: price * Math.exp(mu - vm.qa * sigmaN), hi: price * Math.exp(mu + vm.qa * sigmaN) };
  const range2 = { lo: price * Math.exp(mu - vm.qb * sigmaN), hi: price * Math.exp(mu + vm.qb * sigmaN) };

  const reasons = [];
  reasons.push(parts.trend > 0 ? 'EMA20 above EMA50 (uptrend)' : 'EMA20 below EMA50 (downtrend)');
  if (parts.structure > 0) reasons.push('Higher highs + higher lows');
  else if (parts.structure < 0) reasons.push('Lower highs + lower lows');
  else reasons.push('Mixed swing structure');
  reasons.push(`RSI ${parts.rsiValue.toFixed(0)} (${parts.momentum > 0 ? 'momentum up' : (parts.momentum < 0 ? 'momentum down' : 'neutral')})`);
  reasons.push(parts.macd > 0 ? 'MACD histogram positive' : 'MACD histogram negative');
  if (parts.hasVolume) reasons.push(parts.volume > 0 ? 'Volume flow (OBV) rising' : (parts.volume < 0 ? 'Volume flow (OBV) falling' : 'Volume flow flat'));
  reasons.push(trending ? `Trending market (efficiency ${parts.efficiency.toFixed(2)})` : `Ranging market (efficiency ${parts.efficiency.toFixed(2)}): trend signals switched off`);
  if (parts.div > 0) reasons.push('RSI bullish divergence: price made a lower low but RSI a higher low');
  else if (parts.div < 0) reasons.push('RSI bearish divergence: price made a higher high but RSI a lower high');
  if (parts.squeeze !== 0) reasons.push(`Bollinger squeeze breakout ${parts.squeeze > 0 ? 'upwards' : 'downwards'} (tight bands, now widening)`);
  const z = parts.zones;
  for (const [name, v] of [['ICT fair value gap', z.fvg], ['SMC order block', z.ob], ['Fibonacci 0.5-0.786 zone', z.fib]]) {
    if (v) reasons.push(`${name}: ${v > 0 ? 'bullish' : 'bearish'}`);
  }
  if (trending) ov.notes.forEach(t => reasons.push(t));
  if (th) theoryReasons(th).forEach(t => reasons.push(t));

  let plan;
  try { plan = buildForecastPlan({ tf, candles, price, bias, atr, atrs, support, resistance, range1, range2, parts, horizon, scorer, muted, signalReliable: reliable }); }
  catch (_) { plan = noPlan(tf, 'Calculation error'); }

  return {
    tf, ok: true, price, score, bias,
    upProb, downProb: 1 - upProb,
    sigmaN, mu, sigmaPct: (Math.exp(sigmaN) - 1) * 100, tailX: vm.qb,
    expected: price * Math.exp(mu),
    range1, range2,
    support, resistance, invalidation, atr,
    samples: rec.samples, accuracy: rec.accuracy, wilsonLow: rec.wilsonLow, wilsonHigh: rec.wilsonHigh, reliable,
    regime: trending ? 'trending' : 'ranging', efficiency: parts.efficiency,
    walkForward: { testSamples: rec.testSamples, testAccuracy: rec.testAccuracy, decay: rec.decay },
    calibration: { brier: rec.brier, skill: rec.skill, bins: rec.bins },
    overlay: trending ? ov : { adj: 0, notes: [] }, muted,
    theories: th ? { ...th, applied: trending } : null,
    horizon, horizonLabel: horizonLabel(tf, horizon),
    reasons, plan,
    // the chart data this forecast was calculated from, so it can be checked against any chart
    indicators: { ema20: parts.ema20, ema50: parts.ema50, rsi: parts.rsiValue, atr: Number.isFinite(atr) ? atr : null },
    data: {
      candles: n,
      lastClose: candles[n - 1].closeTime || candles[n - 1].time,
      source: entry.dataSource || 'unknown',
      live: !!entry.isLive
    }
  };
}


// Forecast for ONE market theory on one timeframe, in the same shape as the MTF forecast row (range, invalidation, odds, record).
// The odds are 50 % moved only by the edge this theory PROVED on this coin (see theoryforecast.js); never outside 35 % - 65 %.
export function forecastTheory(id, tf, candles, horizon = FORECAST_HORIZON) {
  const th = theoryForecast(id, candles, horizon);
  if (!th.ok) return { ok: false, tf, meta: th.meta, reason: th.reason };
  const n = candles.length;
  const closes = candles.map(c => c.close);
  const price = closes[n - 1];
  const vm = volModel(closes);
  if (!vm) return { ok: false, tf, meta: th.meta, reason: 'No volatility data' };
  const sigmaN = vm.sigma1 * Math.sqrt(horizon);
  const mu = sigmaN * invNorm(th.upProb);
  const atrs = atrArr(candles, 14);
  const atr = atrs[n - 1];
  let resistance = null, support = null;
  for (const s of findSwings(candles, 3, 3)) {
    if (s.idx < n - 120) continue;
    if (s.type === 'high' && s.price > price && (resistance == null || s.price < resistance)) resistance = s.price;
    if (s.type === 'low' && s.price < price && (support == null || s.price > support)) support = s.price;
  }
  const bias = th.dir > 0 ? 'Bullish' : (th.dir < 0 ? 'Bearish' : 'Neutral');
  const invalidation = bias === 'Bullish' ? (support != null ? support : (Number.isFinite(atr) ? price - 1.5 * atr : null))
    : (bias === 'Bearish' ? (resistance != null ? resistance : (Number.isFinite(atr) ? price + 1.5 * atr : null)) : null);
  return {
    ok: true, tf, meta: th.meta, price, bias, upProb: th.upProb, downProb: th.downProb,
    theoryConfidence: th.confidence,
    range1: { lo: price * Math.exp(mu - vm.qa * sigmaN), hi: price * Math.exp(mu + vm.qa * sigmaN) },
    range2: { lo: price * Math.exp(mu - vm.qb * sigmaN), hi: price * Math.exp(mu + vm.qb * sigmaN) },
    expected: price * Math.exp(mu), sigmaPct: (Math.exp(sigmaN) - 1) * 100,
    support, resistance, invalidation, atr: Number.isFinite(atr) ? atr : null,
    samples: th.samples, accuracy: th.accuracy, wilsonLow: th.wilsonLow, wilsonHigh: th.wilsonHigh,
    recentAccuracy: th.recentAccuracy, recentSamples: th.recentSamples, decay: th.decay, edge: th.edge, reliable: th.reliable,
    horizon, horizonLabel: horizonLabel(tf, horizon)
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// SIGNAL: BUY / SELL / WATCH / WAIT.
// The forecast odds stay honest (35% to 65%). The signal is a strict FILTER on top of them: it only says BUY / SELL when
// every gate below passes. One failed gate = no BUY / SELL, and the card names the gate. It is still not a guarantee.
export const SIGNAL_MIN_RR = 1.5;                 // TP1 must pay at least 1:1.5 after costs
const SIGNAL_SL_MIN = 0.25, SIGNAL_SL_MAX = 6;    // stop distance in %: tighter is eaten by noise + fees, wider is too much risk
const RSI_CHASE_HI = 75, RSI_CHASE_LO = 25;       // a long is not chased above RSI 75, a short not below RSI 25
const LIVE_PROVEN_MIN = 20;                       // live forecasts needed before the live record counts as a bonus

const signalHeadline = (action) => (action === 'WATCH' ? 'බලා ඉන්න: signal එක තවම සම්පූර්ණ නෑ' : 'WAIT: trade එකක් නෑ');

// Stops the card flickering between WAIT and WATCH while the live candle moves. BUY / SELL (and leaving BUY / SELL) always show at once,
// because a gate that just failed must never be hidden. A WAIT <-> WATCH change shows only after it has held 3 checks in a row over 3 minutes.
export function stabilizeSignal(sig, memo, now = Date.now(), hold = { checks: 3, ms: 3 * 60 * 1000 }) {
  const go = (a) => a === 'BUY' || a === 'SELL';
  const m = memo ? { ...memo } : { action: sig.action, cand: null, n: 0, candSince: 0 };
  let shown = m.action;
  if (!memo || go(sig.action) || go(m.action)) { shown = sig.action; m.cand = null; m.n = 0; }
  else if (sig.action === m.action) { m.cand = null; m.n = 0; }
  else {
    if (m.cand === sig.action) m.n++; else { m.cand = sig.action; m.n = 1; m.candSince = now; }
    if (m.n >= hold.checks && now - m.candSince >= hold.ms) { shown = sig.action; m.cand = null; m.n = 0; }
  }
  m.action = shown;
  const out = shown === sig.action ? sig : { ...sig, action: shown, headline: signalHeadline(shown), held: true };
  return { sig: out, memo: m };
}

// okRows: usable per-timeframe forecasts; lean / strength / passes come from the overall verdict.
// ctx (optional): { livePrice, eventNear: {name,at}|null, logStats }. skipped = number of selected timeframes that could not be used.
export function buildSignal({ okRows, lean, strength, passes = 0, skipped = 0, ctx = {} }) {
  const dirSign = lean === 'Bullish lean' ? 1 : (lean === 'Bearish lean' ? -1 : 0);
  const want = dirSign > 0 ? 'LONG' : 'SHORT';
  const cands = dirSign === 0 ? [] : okRows
    .filter(r => r.plan && r.plan.ok && r.plan.tier === 'detected' && r.plan.direction === want && !r.muted)
    .sort((a, b) => weightOf(b.tf) - weightOf(a.tf) || b.plan.rr1 - a.plan.rr1);
  const pick = cands[0] || null;
  const plan = pick ? pick.plan : null;
  const live = Number.isFinite(ctx.livePrice) && ctx.livePrice > 0 ? ctx.livePrice : (pick ? pick.price : NaN);
  const st = plan ? planStatus(plan, live) : null;
  const rsi = pick && pick.indicators ? pick.indicators.rsi : NaN;
  const ev = ctx.eventNear || null;
  const has = dirSign !== 0;

  const gates = [
    { key: 'strong', ok: has && strength === 'Strong', label: 'Signal එක ශක්තිමත් (safety checks 6/7+ සමත්)' },
    { key: 'plan', ok: !!pick, label: 'මේ coin එකේ අතීතයෙන් ඔප්පු වූ trade plan එකක් තියෙනවා' },
    { key: 'rr', ok: !!plan && plan.rr1 >= SIGNAL_MIN_RR, label: `TP1 RR 1:${SIGNAL_MIN_RR} හෝ වැඩි (fees පසු)` },
    { key: 'stop', ok: !!plan && plan.slPct >= SIGNAL_SL_MIN && plan.slPct <= SIGNAL_SL_MAX, label: `Stop Loss දුර සාධාරණයි (${SIGNAL_SL_MIN}% – ${SIGNAL_SL_MAX}%)` },
    { key: 'price', ok: !!st && (st.code === 'zone' || st.code === 'waiting'), label: 'මිල තවම entry එකට ගැළපෙනවා (chase කිරීමක් නෙවෙයි)' },
    { key: 'exhaust', ok: !!pick && Number.isFinite(rsi) && (want === 'LONG' ? rsi < RSI_CHASE_HI : rsi > RSI_CHASE_LO), label: 'මිල දැනටමත් අධික ලෙස ඇදිලා නැහැ (RSI)' },
    { key: 'data', ok: skipped === 0, label: 'තෝරපු සියලු timeframe වල දත්ත live' },
    { key: 'event', ok: !ev, label: ev ? `${ev.name} ළඟයි (signal එක රඳවා තියෙනවා)` : 'ළඟදී FOMC / CPI නැහැ' }
  ];
  const failed = gates.filter(g => !g.ok);
  const allOk = has && failed.length === 0;

  // Grade: extra confirmations on top of the gates. A needs 3 of 4.
  let grade = null, bonus = [];
  if (allOk) {
    const lv = ctx.logStats && ctx.logStats[pick.tf] ? ctx.logStats[pick.tf] : null;
    const ovAdj = pick.overlay ? pick.overlay.adj : 0;
    bonus = [
      { key: 'multi', ok: cands.length >= 2, label: 'තව timeframe එකක plan එකත් එකම දිශාවට' },
      { key: 'skill', ok: !!(pick.calibration && Number.isFinite(pick.calibration.skill) && pick.calibration.skill > 0), label: 'නොදුටු දත්තවල coin flip එකට වඩා හොඳයි' },
      { key: 'live', ok: !!(lv && lv.resolved >= LIVE_PROVEN_MIN && lv.wilsonLow >= 0.5), label: 'මේ tool එකේ live forecasts වලත් ඔප්පුයි' },
      { key: 'overlay', ok: ovAdj * dirSign >= 0, label: 'Funding / BTC filter එක විරුද්ධ නැහැ' }
    ];
    grade = bonus.filter(b => b.ok).length >= 3 ? 'A' : 'B';
  }

  // WATCH = the direction is leaning and most checks pass, but at least one gate holds the signal back.
  const gatesOk = gates.length - failed.length;
  const action = allOk ? (dirSign > 0 ? 'BUY' : 'SELL') : (has && strength !== 'Weak' && passes >= 4 && gatesOk >= 5 ? 'WATCH' : 'WAIT');
  const headline = allOk ? (dirSign > 0 ? 'BUY signal (LIMIT order)' : 'SELL signal (LIMIT order)') : signalHeadline(action);
  return {
    action, grade, headline, dir: allOk ? want : null, tf: allOk ? pick.tf : null,
    gates, blockers: has ? failed.map(g => g.label) : ['පැහැදිලි දිශාවක් නෑ: timeframe අතර එකඟතාව මදි, නැත්නම් වෙළඳපොළ ranging']
      .concat(failed.filter(g => g.key === 'data' || g.key === 'event').map(g => g.label)), bonus,
    plan: allOk ? {
      tf: pick.tf, direction: plan.direction, entryLow: plan.entryLow, entryHigh: plan.entryHigh,
      stopLoss: plan.stopLoss, slPct: plan.slPct, tp1: plan.tp1, tp2: plan.tp2, tp3: plan.tp3, rr1: plan.rr1, status: st ? st.label : null
    } : null,
    row: allOk ? pick : null
  };
}

// tfData: { '1H': { candles, isLive, isStale, ... }, ... }; tfs: the timeframes the page uses; focusTf: the chart timeframe.
// ctx (all optional): { futures: {fundingRate}, btcDir: 1|0|-1, isAlt: bool, logStats: { '1H': {muted,...} } }
export function buildMTFForecast(tfData, tfs, focusTf, horizon = FORECAST_HORIZON, ctx = {}) {
  const list = (Array.isArray(tfs) ? tfs : []).filter(tf => tfData && tfData[tf]);
  const perTf = list.map(tf => {
    try { return forecastTimeframe(tf, tfData[tf], horizon, ctx || {}); }
    catch (_) { return { tf, ok: false, reason: 'Calculation error' }; }
  });
  const okRows = perTf.filter(r => r.ok);
  if (okRows.length < 2) return { ok: false, reason: 'Needs at least 2 usable timeframes with 80+ closed candles', perTf, focus: null, overall: null, horizon };

  let w = 0, sum = 0, bull = 0, bear = 0, wBull = 0, wBear = 0;
  for (const r of okRows) {
    const wt = weightOf(r.tf);
    w += wt; sum += wt * r.upProb;
    if (r.bias === 'Bullish') { bull++; wBull += wt; }
    if (r.bias === 'Bearish') { bear++; wBear += wt; }
  }
  const upProb = sum / w;
  // Direction = weighted vote of the timeframes' bias (what the indicators say); probability = how much we trust it.
  // Since v2.13 the odds are honest (near 50 % without a proven record), so the direction can no longer come from the odds alone.
  const netVote = (wBull - wBear) / w;
  const lean = (netVote >= 0.3 && upProb >= 0.5) ? 'Bullish lean' : ((netVote <= -0.3 && upProb <= 0.5) ? 'Bearish lean' : 'Neutral / mixed');
  const agreeW = Math.max(wBull, wBear) / w;
  const reliableCount = okRows.filter(r => r.reliable).length;
  const confidence = (agreeW >= 0.6 && reliableCount >= Math.ceil(okRows.length / 2) && true) ? 'Medium' : 'Low';

  const notes = [];
  const htf = [...okRows].sort((a, b) => weightOf(b.tf) - weightOf(a.tf))[0];
  const ltf = [...okRows].sort((a, b) => weightOf(a.tf) - weightOf(b.tf))[0];
  if (htf && ltf && htf.tf !== ltf.tf && htf.bias !== 'Neutral' && ltf.bias !== 'Neutral' && htf.bias !== ltf.bias) {
    notes.push(`${htf.tf} is ${htf.bias} but ${ltf.tf} is ${ltf.bias}: timeframes disagree, so the odds are close to a coin flip.`);
  }
  // Higher timeframe filter: hide plans that go against the highest usable timeframe's bias
  for (const r of okRows) {
    if (!r.plan || !r.plan.ok || htf.bias === 'Neutral' || weightOf(r.tf) >= weightOf(htf.tf)) continue;
    if ((r.plan.direction === 'LONG') !== (htf.bias === 'Bullish')) {
      r.plan = noPlan(r.tf, `Blocked: this ${r.plan.direction} plan is against the ${htf.tf} bias (${htf.bias}).`);
    }
  }
  const weak = okRows.filter(r => !r.reliable && !r.muted).map(r => r.tf);
  if (weak.length) notes.push(`Unproven track record on ${weak.join(', ')} (too few signals or not clearly better than a coin flip): pulled towards 50 / 50.`);
  const ranging = okRows.filter(r => r.regime === 'ranging').map(r => r.tf);
  if (ranging.length) notes.push(`Ranging market on ${ranging.join(', ')}: trend signals are switched off there.`);
  const decayed = okRows.filter(r => r.walkForward && r.walkForward.decay).map(r => r.tf);
  if (decayed.length) notes.push(`The signal worked early but not on the most recent data (${decayed.join(', ')}): trust reduced.`);
  const muted = okRows.filter(r => r.muted).map(r => r.tf);
  if (muted.length) notes.push(`Live check: recent forecasts on ${muted.join(', ')} were mostly wrong, so they are muted.`);
  const skipped = perTf.filter(r => !r.ok);
  if (skipped.length) notes.push(`Skipped: ${skipped.map(r => `${r.tf} (${r.reason})`).join('; ')}.`);

  // Signal strength: how many independent safety checks the direction passes. "Strong" is deliberately hard to reach and
  // is still NOT a guarantee: the probabilities stay inside 35% to 65%.
  const dirSign = lean === 'Bullish lean' ? 1 : (lean === 'Bearish lean' ? -1 : 0);
  const want = dirSign > 0 ? 'Bullish' : 'Bearish';
  const aligned = okRows.filter(r => r.bias === want);
  const half = Math.ceil(okRows.length / 2);
  const checks = [
    { key: 'agree', ok: dirSign !== 0 && (dirSign > 0 ? wBull : wBear) / w >= 0.7, label: 'Timeframe වැඩි ගණනක් එකම දිශාවට' },
    { key: 'htf', ok: dirSign !== 0 && htf.bias === want, label: 'ලොකුම timeframe එකත් එකම දිශාවට' },
    { key: 'trend', ok: dirSign !== 0 && htf.regime === 'trending' && okRows.filter(r => r.regime === 'trending').length >= half, label: 'වෙළඳපොළ trend එකක (ranging නෙවෙයි)' },
    { key: 'proven', ok: dirSign !== 0 && reliableCount >= half, label: 'අතීත signals වල track record එක ඔප්පුයි' },
    { key: 'recent', ok: dirSign !== 0 && aligned.length > 0 && aligned.every(r => !(r.walkForward && r.walkForward.decay) && !r.muted), label: 'මෑත දත්තවලත් signal එක වැඩ කරනවා' },
    { key: 'skill', ok: dirSign !== 0 && !!(htf.calibration && Number.isFinite(htf.calibration.skill) && htf.calibration.skill > 0), label: 'නොදුටු දත්තවල coin flip එකට වඩා හොඳයි' },
    { key: 'edge', ok: dirSign !== 0 && Math.abs(upProb - 0.5) >= 0.04, label: 'ඉඩ 50% ට වඩා පැහැදිලිව වෙනස්' }
  ];
  const passes = checks.filter(c => c.ok).length;
  const byKey = (k) => checks.find(c => c.key === k).ok;
  const strength = dirSign === 0 ? 'Weak'
    : ((passes >= 6 && byKey('agree') && byKey('htf') && byKey('proven')) ? 'Strong' : (passes >= 4 ? 'Moderate' : 'Weak'));

  const focus = okRows.find(r => r.tf === focusTf) || htf;
  const signal = buildSignal({ okRows, lean, strength, passes, skipped: skipped.length, ctx: ctx || {} });
  if (signal.row) signal.row.signalTf = true;     // the forward-test log marks this timeframe's entry as a signal
  delete signal.row;
  return {
    ok: true, perTf, focus, horizon,
    overall: { upProb, downProb: 1 - upProb, lean, netVote, confidence, bull, bear, total: okRows.length, notes, strength, checks, passes, checksTotal: checks.length, signal }
  };
}

// Entry / SL / TP plans of the forecast in the same shape as the SMC / ICT / Fibonacci plan sets, so the plan tabs,
// the method x timeframe table and the chart overlay can use them. `tfsFallback` keeps one row per timeframe when the
// forecast itself failed.
export function buildForecastPlanSet(forecast, biasUsable, wantDir, tfsFallback = []) {
  const rows = forecast && Array.isArray(forecast.perTf) && forecast.perTf.length
    ? forecast.perTf
    : tfsFallback.map(tf => ({ tf, ok: false, reason: 'Forecast unavailable' }));
  const plans = rows.map(r => {
    if (!r.ok) return noPlan(r.tf, r.reason);
    const p = r.plan;
    if (!p || !p.ok) return noPlan(r.tf, p ? p.reason : 'No forecast plan');
    return {
      ...p,
      aligned: !!(biasUsable && wantDir && p.direction === wantDir),
      counterBias: !!(biasUsable && wantDir && p.direction !== wantDir),
      noBias: !biasUsable
    };
  });
  return { plans, best: pickBestPlan(plans), biasUsable: !!biasUsable, wantDir: wantDir || null };
}

// Position size from account size, risk % and the plan's entry / stop. Returns null for unusable input.
export function calcPositionSize({ account, riskPct, entry, stop }) {
  const a = Number(account), p = Number(riskPct), e = Number(entry), s = Number(stop);
  if (![a, p, e, s].every(Number.isFinite) || a <= 0 || p <= 0 || p > 100 || e <= 0 || s <= 0 || e === s) return null;
  const riskAmt = a * p / 100;
  const units = riskAmt / Math.abs(e - s);
  return { riskAmt, units, notional: units * e, leverage: units * e / a };
}


// Is a forecast plan still worth acting on at the current price? Pure function, same rules for LONG and SHORT.
//  invalid = the stop level has already been touched; late = TP1 already reached; zone = price is inside the entry zone;
//  below = price moved through the zone towards the stop; waiting = price is on the target side of the zone (limit order waits).
export function planStatus(plan, price) {
  if (!plan || !plan.ok || !Number.isFinite(price) || price <= 0) return null;
  const long = plan.direction === 'LONG';
  const dist = (a) => Math.round(Math.abs(price - a) / price * 10000) / 100;
  if (long ? price <= plan.stopLoss : price >= plan.stopLoss) return { code: 'invalid', tone: 'bad', label: 'Stop Loss level already touched: this plan is dead. Wait for a new forecast.' };
  if (long ? price >= plan.tp1 : price <= plan.tp1) return { code: 'late', tone: 'warn', label: 'TP1 is already reached: entering now is chasing. Skip this plan.' };
  if (price >= plan.entryLow && price <= plan.entryHigh) return { code: 'zone', tone: 'good', label: 'Price is inside the entry zone now.' };
  const beyond = long ? price < plan.entryLow : price > plan.entryHigh;
  if (beyond) return { code: 'below', tone: 'warn', label: `Price moved through the entry zone towards the stop (${dist(long ? plan.entryLow : plan.entryHigh)}% beyond it). Wait for a new forecast.` };
  return { code: 'waiting', tone: 'info', label: `Waiting: price is ${dist(long ? plan.entryHigh : plan.entryLow)}% from the entry zone. A limit order waits for the pullback.` };
}

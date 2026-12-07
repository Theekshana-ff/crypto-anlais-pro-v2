// MTF Forecast engine (pure logic, no DOM).
//
// What it is: a probabilistic outlook for the next few candles of each timeframe, built only from closed candles,
// plus an Entry / SL / TP plan derived from that outlook.
// What it is NOT: a promise. Probabilities are kept in a narrow band (35% to 65%) because a rule-based read of past
// candles never knows the future. Every timeframe also reports how often the same signal was right on this coin's own
// history, and the plan reports how often the same stop / target distances worked on that history.
import { weightOf, tfUsability, tfMinutes, planGeometryOk, pickBestPlan } from './mtf.js';

export const FORECAST_HORIZON = 6;      // candles ahead, per timeframe
const MIN_SIGNAL = 0.3;                 // |score| needed to count a past signal in the track record
const MIN_SAMPLES = 25;                 // fewer past signals than this = track record not reliable
const HIST_MIN = 15;                    // fewer resolved past setups than this = plan history not reliable
const P_MIN = 0.35, P_MAX = 0.65;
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

// Builds the score function once for a candle series: score(i) in [-1, 1] using only data up to candle i.
function makeScorer(candles) {
  const closes = candles.map(c => c.close);
  const ema20 = emaArr(closes, 20), ema50 = emaArr(closes, 50);
  const rsi = rsiArr(closes, 14);
  const hist = macdHistArr(closes);
  const swings = findSwings(candles, 3, 3);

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

  const parts = (i) => {
    if (!Number.isFinite(ema50[i]) || !Number.isFinite(rsi[i]) || !Number.isFinite(hist[i])) return null;
    return {
      trend: ema20[i] > ema50[i] ? 1 : -1,
      structure: structureAt(i),
      position: closes[i] > ema50[i] ? 1 : -1,
      momentum: rsi[i] > 55 ? 1 : (rsi[i] < 45 ? -1 : 0),
      macd: hist[i] > 0 ? 1 : -1,
      rsiValue: rsi[i],
      ema20: ema20[i], ema50: ema50[i]
    };
  };
  const scoreOf = (p) => (p ? 0.30 * p.trend + 0.25 * p.structure + 0.15 * p.position + 0.15 * p.momentum + 0.15 * p.macd : null);
  return { parts, scoreOf, swings };
}

// How often did this same rule point the right way N candles later, on this series? (in-sample, simple)
function trackRecord(candles, scorer, horizon) {
  let n = 0, hits = 0;
  for (let i = 60; i < candles.length - horizon; i++) {
    const s = scorer.scoreOf(scorer.parts(i));
    if (s == null || Math.abs(s) < MIN_SIGNAL) continue;
    const up = candles[i + horizon].close > candles[i].close;
    n++;
    if ((s > 0) === up) hits++;
  }
  return { samples: n, hits, accuracy: n ? hits / n : null };
}

// Plan history: take every past signal that pointed the same way, place the SAME stop and TP1 distance (in ATR
// units) from that candle's close, and see which was touched first within 2 x horizon candles. Same-candle touches
// count as a loss (conservative). Signals do not overlap (we skip `horizon` candles after each one).
function planHistory(candles, scorer, atrs, long, slMult, tpMult, rr1, horizon) {
  const look = horizon * 2;
  let wins = 0, losses = 0;
  for (let i = 60; i + look < candles.length; i++) {
    const s = scorer.scoreOf(scorer.parts(i));
    if (s == null || (long ? s < MIN_SIGNAL : s > -MIN_SIGNAL)) continue;
    const a = atrs[i];
    if (!Number.isFinite(a) || a <= 0) continue;
    const e = candles[i].close;
    const sl = long ? e - slMult * a : e + slMult * a;
    const tp = long ? e + tpMult * a : e - tpMult * a;
    let res = 0;
    for (let j = i + 1; j <= i + look; j++) {
      const c = candles[j];
      if (long ? c.low <= sl : c.high >= sl) { res = -1; break; }
      if (long ? c.high >= tp : c.low <= tp) { res = 1; break; }
    }
    if (res === 1) wins++; else if (res === -1) losses++;
    i += Math.max(0, horizon - 1);
  }
  const resolved = wins + losses;
  const winRate = resolved ? wins / resolved : null;
  const expR = resolved ? winRate * rr1 - (1 - winRate) : null;
  return { resolved, wins, losses, winRate, expR, reliable: resolved >= HIST_MIN };
}

function horizonLabel(tf, horizon) {
  const mins = tfMinutes(tf) * horizon;
  if (!mins) return `${horizon} candles`;
  if (mins < 120) return `${mins} min`;
  if (mins < 2880) return `${Math.round(mins / 60)} h`;
  return `${Math.round(mins / 1440)} days`;
}

const noPlan = (tf, reason) => ({ tf, ok: false, tier: 'none', method: 'fc', reason });

// Entry / SL / TP from the forecast. Entry = a pullback zone next to price (limit order), stop = beyond the last swing
// (or 1.5 x ATR), targets = the nearest swing level and the expected-move edges. TP1 must pay at least 1:1 after costs.
function buildForecastPlan(o) {
  const { tf, candles, price, bias, atr, atrs, support, resistance, range1, range2, parts, horizon, scorer } = o;
  if (bias === 'Neutral') return noPlan(tf, 'The forecast has no clear direction, so there is no Entry / SL / TP. Wait for a clearer bias.');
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
  const checksOk = ['trend', 'structure', 'position', 'momentum', 'macd'].filter(k => parts[k] === (long ? 1 : -1)).length;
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
    checksOk, checksTotal: 5, distancePct: 0, why: []
  };
  if (!planGeometryOk(plan)) return noPlan(tf, 'The levels failed the geometry check (stop on the loss side, targets in order, TP1 at least 1:1 after costs).');

  const hist = planHistory(candles, scorer, atrs, long, risk / atr, Math.abs(tps[0] - entryMid) / atr, rr[0], horizon);
  plan.history = hist;
  const good = hist.reliable && hist.expR > 0.1;
  plan.tier = good ? 'detected' : 'plan';
  if (!good) {
    plan.status = 'FORECAST · WEAK EDGE';
    plan.why = [hist.reliable
      ? `On this coin, similar setups hit TP1 before the stop only ${Math.round(hist.winRate * 100)}% of the time (about ${round2(hist.expR)}R per trade).`
      : `Only ${hist.resolved} similar past setups on this coin: too few to trust these levels.`];
  }
  return plan;
}

export function forecastTimeframe(tf, entry, horizon = FORECAST_HORIZON) {
  const gate = tfUsability(entry);
  if (!gate.usable) return { tf, ok: false, reason: gate.reason };
  const candles = entry.candles;
  const n = candles.length;
  if (n < 80) return { tf, ok: false, reason: `Only ${n} closed candles (min 80 for a forecast)` };

  const closes = candles.map(c => c.close);
  const price = closes[n - 1];
  const scorer = makeScorer(candles);
  const parts = scorer.parts(n - 1);
  const score = scorer.scoreOf(parts);
  if (score == null) return { tf, ok: false, reason: 'Indicators need more history' };

  const rec = trackRecord(candles, scorer, horizon);
  const reliable = rec.samples >= MIN_SAMPLES;
  // How far the signal may move the odds: 5% to 16% at most. A weak or short track record shrinks it.
  const k = reliable ? clamp(0.10 + (rec.accuracy - 0.5) * 0.8, 0.02, 0.16) : 0.04;
  const upProb = clamp(0.5 + score * k, P_MIN, P_MAX);
  const bias = score >= 0.3 ? 'Bullish' : (score <= -0.3 ? 'Bearish' : 'Neutral');

  // Expected range from realised volatility of the last 100 candles, scaled by sqrt(time).
  const rets = [];
  for (let i = Math.max(1, n - 100); i < n; i++) rets.push(Math.log(closes[i] / closes[i - 1]));
  const sigma1 = stdev(rets);
  const sigmaN = Number.isFinite(sigma1) ? sigma1 * Math.sqrt(horizon) : NaN;
  if (!Number.isFinite(sigmaN) || sigmaN <= 0) return { tf, ok: false, reason: 'No volatility data' };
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

  const range1 = { lo: price * Math.exp(mu - sigmaN), hi: price * Math.exp(mu + sigmaN) };
  const range2 = { lo: price * Math.exp(mu - 2 * sigmaN), hi: price * Math.exp(mu + 2 * sigmaN) };

  const reasons = [];
  reasons.push(parts.trend > 0 ? 'EMA20 above EMA50 (uptrend)' : 'EMA20 below EMA50 (downtrend)');
  if (parts.structure > 0) reasons.push('Higher highs + higher lows');
  else if (parts.structure < 0) reasons.push('Lower highs + lower lows');
  else reasons.push('Mixed swing structure');
  reasons.push(`RSI ${parts.rsiValue.toFixed(0)} (${parts.momentum > 0 ? 'momentum up' : (parts.momentum < 0 ? 'momentum down' : 'neutral')})`);
  reasons.push(parts.macd > 0 ? 'MACD histogram positive' : 'MACD histogram negative');

  let plan;
  try { plan = buildForecastPlan({ tf, candles, price, bias, atr, atrs, support, resistance, range1, range2, parts, horizon, scorer }); }
  catch (_) { plan = noPlan(tf, 'Calculation error'); }

  return {
    tf, ok: true, price, score, bias,
    upProb, downProb: 1 - upProb,
    sigmaN, mu, sigmaPct: (Math.exp(sigmaN) - 1) * 100,
    expected: price * Math.exp(mu),
    range1, range2,
    support, resistance, invalidation, atr,
    samples: rec.samples, accuracy: rec.accuracy, reliable,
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

// tfData: { '1H': { candles, isLive, isStale, ... }, ... }; tfs: the timeframes the page uses; focusTf: the chart timeframe.
export function buildMTFForecast(tfData, tfs, focusTf, horizon = FORECAST_HORIZON) {
  const list = (Array.isArray(tfs) ? tfs : []).filter(tf => tfData && tfData[tf]);
  const perTf = list.map(tf => {
    try { return forecastTimeframe(tf, tfData[tf], horizon); }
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
  const lean = upProb >= 0.55 ? 'Bullish lean' : (upProb <= 0.45 ? 'Bearish lean' : 'Neutral / mixed');
  const agreeW = Math.max(wBull, wBear) / w;
  const reliableCount = okRows.filter(r => r.reliable).length;
  const confidence = (agreeW >= 0.6 && reliableCount >= Math.ceil(okRows.length / 2) && Math.abs(upProb - 0.5) >= 0.05) ? 'Medium' : 'Low';

  const notes = [];
  const htf = [...okRows].sort((a, b) => weightOf(b.tf) - weightOf(a.tf))[0];
  const ltf = [...okRows].sort((a, b) => weightOf(a.tf) - weightOf(b.tf))[0];
  if (htf && ltf && htf.tf !== ltf.tf && htf.bias !== 'Neutral' && ltf.bias !== 'Neutral' && htf.bias !== ltf.bias) {
    notes.push(`${htf.tf} is ${htf.bias} but ${ltf.tf} is ${ltf.bias}: timeframes disagree, so the odds are close to a coin flip.`);
  }
  const weak = okRows.filter(r => !r.reliable).map(r => r.tf);
  if (weak.length) notes.push(`Short track record on ${weak.join(', ')}: those forecasts are pulled towards 50 / 50.`);
  const skipped = perTf.filter(r => !r.ok);
  if (skipped.length) notes.push(`Skipped: ${skipped.map(r => `${r.tf} (${r.reason})`).join('; ')}.`);

  const focus = okRows.find(r => r.tf === focusTf) || htf;
  return {
    ok: true, perTf, focus, horizon,
    overall: { upProb, downProb: 1 - upProb, lean, confidence, bull, bear, total: okRows.length, notes }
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

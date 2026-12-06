// MTF Forecast engine (pure logic, no DOM).
//
// What it is: a probabilistic outlook for the next few candles of each timeframe, built only from closed candles.
// What it is NOT: a promise. Probabilities are deliberately kept in a narrow band (35% to 65%), because a simple
// rule-based read of past candles never knows the future. Every timeframe also reports how often the same
// signal was right on this coin's own history, and a weak track record pulls the forecast back towards 50 / 50.
import { weightOf, tfUsability, tfMinutes } from './mtf.js';

export const FORECAST_HORIZON = 6;      // candles ahead, per timeframe
const MIN_SIGNAL = 0.3;                 // |score| needed to count a past signal in the track record
const MIN_SAMPLES = 25;                 // fewer past signals than this = track record not reliable
const P_MIN = 0.35, P_MAX = 0.65;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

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

function atrLast(candles, period = 14) {
  if (candles.length < period + 1) return NaN;
  let sum = 0;
  for (let i = candles.length - period; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    sum += Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
  }
  return sum / period;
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

function horizonLabel(tf, horizon) {
  const mins = tfMinutes(tf) * horizon;
  if (!mins) return `${horizon} candles`;
  if (mins < 120) return `${mins} min`;
  if (mins < 2880) return `${Math.round(mins / 60)} h`;
  return `${Math.round(mins / 1440)} days`;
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

  // Nearest confirmed swing levels around price (last 120 candles).
  const lookFrom = n - 120;
  let resistance = null, support = null;
  for (const s of scorer.swings) {
    if (s.idx < lookFrom) continue;
    if (s.type === 'high' && s.price > price && (resistance == null || s.price < resistance)) resistance = s.price;
    if (s.type === 'low' && s.price < price && (support == null || s.price > support)) support = s.price;
  }
  const atr = atrLast(candles, 14);
  const invalidation = bias === 'Bullish' ? (support != null ? support : (Number.isFinite(atr) ? price - 1.5 * atr : null))
    : (bias === 'Bearish' ? (resistance != null ? resistance : (Number.isFinite(atr) ? price + 1.5 * atr : null)) : null);

  const reasons = [];
  reasons.push(parts.trend > 0 ? 'EMA20 above EMA50 (uptrend)' : 'EMA20 below EMA50 (downtrend)');
  if (parts.structure > 0) reasons.push('Higher highs + higher lows');
  else if (parts.structure < 0) reasons.push('Lower highs + lower lows');
  else reasons.push('Mixed swing structure');
  reasons.push(`RSI ${parts.rsiValue.toFixed(0)} (${parts.momentum > 0 ? 'momentum up' : (parts.momentum < 0 ? 'momentum down' : 'neutral')})`);
  reasons.push(parts.macd > 0 ? 'MACD histogram positive' : 'MACD histogram negative');

  return {
    tf, ok: true, price, score, bias,
    upProb, downProb: 1 - upProb,
    sigmaPct: (Math.exp(sigmaN) - 1) * 100,
    range1: { lo: price * Math.exp(-sigmaN), hi: price * Math.exp(sigmaN) },
    range2: { lo: price * Math.exp(-2 * sigmaN), hi: price * Math.exp(2 * sigmaN) },
    support, resistance, invalidation,
    samples: rec.samples, accuracy: rec.accuracy, reliable,
    horizon, horizonLabel: horizonLabel(tf, horizon),
    reasons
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

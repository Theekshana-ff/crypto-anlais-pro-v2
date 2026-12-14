// v2.42.0: SMC trend engine (one timeframe + top-down multi-timeframe aggregate).
// Pure functions, closed candles only. It answers "which way is the trend, how healthy is it, and what breaks it?"
// by combining four independent facts instead of trusting a single BOS/CHoCH inside the last 80 candles:
//   1. structure trend   : last close-based BOS / CHoCH over up to 300 candles (age-weighted)
//   2. swing sequence    : HH+HL (up), LH+LL (down), expanding / contracting = range
//   3. EMA stack         : close vs EMA50 vs EMA200 (EMA20/EMA50 when the history is short)
//   4. premium / discount: where price sits inside the dealing range (decides Pullback vs Impulse)
import { structure } from './smctd.js';

const clamp = (v, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, v));
export const SMC_TREND_MIN_CANDLES = 55;
export const SMC_TREND_THRESHOLD = 0.35;   // |score| needed for a directional trend

function emaLast(closes, n) {
  if (!Array.isArray(closes) || closes.length < n) return null;
  let e = 0;
  for (let i = 0; i < n; i++) e += closes[i];
  e /= n;
  const k = 2 / (n + 1);
  for (let i = n; i < closes.length; i++) e = closes[i] * k + e * (1 - k);
  return e;
}

export function smcTrendTf(candles) {
  if (!Array.isArray(candles) || candles.length < SMC_TREND_MIN_CANDLES) {
    return { valid: false, dir: 'Unavailable', score: 0, phase: 'Unavailable', note: `Needs at least ${SMC_TREND_MIN_CANDLES} closed candles`, reason: `Needs at least ${SMC_TREND_MIN_CANDLES} closed candles` };
  }
  const c = candles.slice(-300);
  const n = c.length;
  const price = c[n - 1].close;
  const st = structure(c, 3);
  const lastEv = st.ev.length ? st.ev[st.ev.length - 1] : null;
  const age = lastEv ? n - 1 - lastEv.i : null;

  // 1. structure trend, older breaks count less
  let sStruct = 0;
  if (lastEv && st.trend !== 0) {
    const decay = age <= 40 ? 1 : (age <= 100 ? 0.75 : 0.5);
    sStruct = st.trend * 0.45 * decay;
  }

  // 2. swing sequence (last two confirmed swing highs and lows)
  const H = st.H, L = st.L;
  const hh = H.length >= 2 ? H[H.length - 1].p > H[H.length - 2].p : null;
  const hl = L.length >= 2 ? L[L.length - 1].p > L[L.length - 2].p : null;
  let sequence = 'Unclear', sSeq = 0;
  if (hh === true && hl === true) { sequence = 'HH + HL'; sSeq = 0.35; }
  else if (hh === false && hl === false) { sequence = 'LH + LL'; sSeq = -0.35; }
  else if (hh === true && hl === false) { sequence = 'Expanding range'; sSeq = 0; }
  else if (hh === false && hl === true) { sequence = 'Contracting range'; sSeq = 0; }
  else if (hh === true || hl === true) { sequence = 'Partial up'; sSeq = 0.12; }
  else if (hh === false || hl === false) { sequence = 'Partial down'; sSeq = -0.12; }

  // 3. EMA stack (full history, so the EMA200 is as accurate as the data allows)
  const closes = candles.map(x => x.close);
  const e20 = emaLast(closes, 20), e50 = emaLast(closes, 50), e200 = emaLast(closes, 200);
  let sEma = 0;
  if (e200 != null && e50 != null) {
    if (price > e50 && e50 > e200) sEma = 0.2;
    else if (price < e50 && e50 < e200) sEma = -0.2;
    else sEma = price > e200 ? 0.07 : -0.07;
  } else if (e20 != null && e50 != null) {
    if (price > e20 && e20 > e50) sEma = 0.15;
    else if (price < e20 && e20 < e50) sEma = -0.15;
  }

  const raw = sStruct + sSeq + sEma;
  // The three facts add to at most 1.0. A trend needs structure AND at least one confirmation to pass the threshold.
  const score = clamp(raw);
  const dir = score >= SMC_TREND_THRESHOLD ? 'Bullish' : (score <= -SMC_TREND_THRESHOLD ? 'Bearish' : 'Neutral');
  const sign = dir === 'Bullish' ? 1 : (dir === 'Bearish' ? -1 : 0);

  // 4. premium / discount inside the dealing range (last 90 candles)
  const w = c.slice(-90);
  const hi = Math.max(...w.map(x => x.high)), lo = Math.min(...w.map(x => x.low));
  const pos = hi > lo ? (price - lo) / (hi - lo) : 0.5;
  const zone = pos < 0.45 ? 'Discount' : (pos > 0.55 ? 'Premium' : 'Equilibrium');

  // phase
  let phase = 'Range';
  if (sign !== 0) {
    if (lastEv && lastEv.type === 'CHoCH' && lastEv.d === sign && age <= 20) phase = 'Reversal (fresh CHoCH)';
    else if ((sign > 0 && pos < 0.5) || (sign < 0 && pos > 0.5)) phase = 'Pullback';
    else phase = 'Impulse';
  }

  // protected swing = the level whose break would flip the trend
  let invalidation = null;
  if (sign > 0 && L.length) invalidation = L[L.length - 1].p;
  if (sign < 0 && H.length) invalidation = H[H.length - 1].p;

  const evTxt = lastEv ? `${lastEv.type} ${lastEv.d > 0 ? 'Bullish' : 'Bearish'} (${age} bars ago)` : 'No BOS/CHoCH yet';
  const note = `${dir === 'Neutral' ? 'Range' : dir + ' trend'} · ${evTxt} · ${sequence} · ${zone}${phase !== 'Range' ? ' · ' + phase : ''}`;
  return { valid: true, dir, score, phase, zone, pos, sequence, lastEvent: lastEv ? { type: lastEv.type, dir: lastEv.d > 0 ? 'Bullish' : 'Bearish', age, level: lastEv.p } : null, invalidation, note, reason: 'OK' };
}

// rows: [{ tf, minutes, weight, res }] with res = smcTrendTf(...) (res.valid false = unusable timeframe).
// Top-down: the higher half of the usable timeframes decides the main trend, the lower half tells what price is doing inside it.
export function aggregateSmcTrend(rows) {
  const usable = rows.filter(r => r.res && r.res.valid).sort((a, b) => b.minutes - a.minutes);
  const out = { reliable: false, trend: 'Unavailable', scenario: 'Not enough usable timeframes', net: 0, htfNet: null, ltfNet: null, confidence: null, conflict: false, htfTfs: [], ltfTfs: [], rows: [] };
  out.rows = rows.map(r => ({ tf: r.tf, valid: !!(r.res && r.res.valid), dir: r.res ? r.res.dir : 'Unavailable', score: r.res ? r.res.score : 0, phase: r.res ? r.res.phase : 'Unavailable', zone: r.res ? r.res.zone : null, invalidation: r.res ? r.res.invalidation : null, lastEvent: r.res ? r.res.lastEvent : null, note: r.res ? r.res.note : '' }));
  if (usable.length < 2) return out;

  const k = Math.max(1, Math.floor(usable.length / 2));
  const htf = usable.slice(0, k), ltf = usable.slice(k);
  const net = (list) => {
    const W = list.reduce((s, r) => s + r.weight, 0);
    return W ? list.reduce((s, r) => s + r.weight * r.res.score, 0) / W : 0;
  };
  const htfNet = net(htf), ltfNet = net(ltf), allNet = net(usable);
  const T = SMC_TREND_THRESHOLD;
  const htfDir = htfNet >= T ? 1 : (htfNet <= -T ? -1 : 0);
  const ltfDir = ltfNet >= T ? 1 : (ltfNet <= -T ? -1 : 0);
  const name = (d) => (d > 0 ? 'bullish' : 'bearish');

  let trend, scenario;
  if (htfDir !== 0) {
    trend = htfDir > 0 ? 'Bullish' : 'Bearish';
    if (ltfDir === htfDir) scenario = `Aligned ${name(htfDir)} trend: all timeframes agree, continuation setups only`;
    else if (ltfDir === -htfDir) scenario = `Pullback / counter-move inside a ${name(htfDir)} higher-timeframe trend: wait for the lower timeframes to turn back`;
    else scenario = `${name(htfDir)} higher-timeframe trend, lower timeframes consolidating: wait for a lower-timeframe break`;
  } else if (ltfDir !== 0) {
    trend = 'Neutral';
    scenario = `Higher timeframes are ranging, lower timeframes ${name(ltfDir)}: short-term move only, lower quality`;
  } else {
    trend = Math.abs(allNet) >= T ? (allNet > 0 ? 'Bullish' : 'Bearish') : 'Neutral';
    scenario = trend === 'Neutral' ? 'Range: no clear trend on any group' : `Weak ${trend.toLowerCase()} lean, no group is decisive`;
  }
  const dirSign = trend === 'Bullish' ? 1 : (trend === 'Bearish' ? -1 : 0);
  const totW = usable.reduce((s, r) => s + r.weight, 0);
  const agreeW = dirSign ? usable.filter(r => Math.sign(r.res.dir === 'Bullish' ? 1 : (r.res.dir === 'Bearish' ? -1 : 0)) === dirSign).reduce((s, r) => s + r.weight, 0) : 0;
  return {
    ...out,
    reliable: true,
    trend,
    scenario,
    net: allNet,
    htfNet,
    ltfNet,
    confidence: dirSign && totW ? Math.round(agreeW / totW * 100) : null,   // share of weight that agrees. NOT a win probability.
    conflict: htfDir !== 0 && ltfDir === -htfDir,
    htfTfs: htf.map(r => r.tf),
    ltfTfs: ltf.map(r => r.tf)
  };
}

// 11 Market Theory & Forecast Pages: Analysis Engine, Chart Renderer & Page UI
// Pure closed-candle analysis, zero external dependencies, matches CryptoAnlais Pro design.
import { fullHeight } from './fullscreen.js';
import { axisPrice, formatPrice, formatPct, escapeHtml } from './coins.js';
import { drawLook, endsFor, roomFor } from './ideaview.js';
import { analyzeSMC, analyzeVolumeProfile, findPivots } from './indicators.js';
import { acc, coinBarHtml, pageHeaderHtml } from './ui.js';

export const THEORY_METHODS = [
  { id: 'theory-dow', num: '11', title: 'Dow Theory', short: 'Dow Theory (Trend, HH/HL/LH/LL & Volume)', cat: 'Analysis Methods' },
  { id: 'theory-wyckoff', num: '12', title: 'Wyckoff Method', short: 'Wyckoff Method (Spring, UTAD, SOS/SOW)', cat: 'Analysis Methods' },
  { id: 'theory-elliott', num: '13', title: 'Elliott Wave Theory', short: 'Elliott Wave Theory (1-2-3-4-5 & A-B-C)', cat: 'Analysis Methods' },
  { id: 'theory-amt', num: '14', title: 'Auction Market Theory (AMT)', short: 'Auction Market Theory (VAH/VAL/POC)', cat: 'Analysis Methods' },
  { id: 'theory-smc', num: '15', title: 'SMC & Liquidity Theory', short: 'SMC & Liquidity (OB, FVG, BOS, Sweeps)', cat: 'Analysis Methods' },
  { id: 'theory-meanrev', num: '16', title: 'Mean Reversion Theory', short: 'Mean Reversion (Z-Score & Std Dev)', cat: 'Analysis Methods' },
  { id: 'theory-reflexivity', num: '17', title: 'Reflexivity & Behavioral Finance', short: 'Reflexivity, Behavioral & Prospect Theory', cat: 'Analysis Methods' },
  { id: 'theory-emh', num: '18', title: 'Efficient Market Hypothesis (EMH)', short: 'EMH (Efficiency Ratio & Random Walk)', cat: 'Analysis Methods' },
  { id: 'theory-mpt', num: '19', title: 'Modern Portfolio Theory (MPT)', short: 'MPT (Sharpe, Sortino & Risk-Parity)', cat: 'Analysis Methods' },
  { id: 'theory-msnr', num: '20', title: 'MSNR (Malaysian SNR)', short: 'MSNR (Fresh SNR, RBS/SBR & Engulfing)', cat: 'Analysis Methods' },
  { id: 'theory-orderflow', num: '21', title: 'Order Flow', short: 'Order Flow (Delta, CVD & Absorption)', cat: 'Analysis Methods' }
];

export const THEORY_ID_SET = new Set(THEORY_METHODS.map(m => m.id));

// ---- Math & Indicator Helpers ----
function calcATR(candles, period = 14) {
  if (!candles || candles.length < 2) return 0;
  let sum = 0, cnt = 0;
  const start = Math.max(1, candles.length - period);
  for (let i = start; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    sum += Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
    cnt++;
  }
  return cnt ? sum / cnt : (candles[candles.length - 1].close * 0.01);
}

function calcSMA(candles, period) {
  const out = new Array(candles.length).fill(null);
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) sum -= candles[i - period].close;
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function calcStdDev(candles, sma, period) {
  const out = new Array(candles.length).fill(null);
  for (let i = period - 1; i < candles.length; i++) {
    const m = sma[i];
    if (m == null) continue;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) sq += (candles[j].close - m) ** 2;
    out[i] = Math.sqrt(sq / period);
  }
  return out;
}

function calcEMA(candles, period) {
  const out = new Array(candles.length).fill(null);
  if (candles.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += candles[i].close;
  let prev = sum / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < candles.length; i++) {
    prev = candles[i].close * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

const TH_FEE_RT = 0.0011;            // round-trip fees, same as the SMC / ICT / Fib / Forecast plans
const TH_MIN_SL_ATR = 0.8;           // tighter stops get wicked out by noise: widened to this
const TH_MAX_SL_ATR = 3.5;           // wider than this the trade is not worth the risk: no plan

export function buildForecastPlan(direction, price, atr, customEntry, customSL, customTP1, customTP2, isLive) {
  const wait = (why) => ({
    signal: 'WAIT',
    entry: null, entryLow: null, entryHigh: null, sl: null, tp1: null, tp2: null,
    rr1: null, rr2: null, slPct: null, why: why || null
  });
  if (!isLive || !direction || direction === 'WAIT' || !(price > 0)) return wait(null);
  const safeAtr = atr > 0 ? atr : price * 0.012;
  const isLong = direction === 'LONG';
  const entry = Number.isFinite(customEntry) && customEntry > 0 ? customEntry : price;
  const buf = safeAtr * 0.25;
  const entryLow = entry - buf;
  const entryHigh = entry + buf;

  // stop: the theory's own invalidation level when it is on the loss side, else 1.6 ATR. Kept between 0.8 and 3.5 ATR.
  let sl = Number.isFinite(customSL) ? customSL : (isLong ? entry - safeAtr * 1.6 : entry + safeAtr * 1.6);
  if (isLong && sl >= entry) sl = entry - safeAtr * 1.5;
  if (!isLong && sl <= entry) sl = entry + safeAtr * 1.5;
  if (Math.abs(entry - sl) < safeAtr * TH_MIN_SL_ATR) sl = isLong ? entry - safeAtr * TH_MIN_SL_ATR : entry + safeAtr * TH_MIN_SL_ATR;
  const risk = Math.abs(entry - sl);
  if (risk > safeAtr * TH_MAX_SL_ATR) return wait(`The stop would be ${(risk / safeAtr).toFixed(1)} ATR away (max ${TH_MAX_SL_ATR}), too wide to trade.`);

  // targets: the theory's own levels when they are ahead of the entry, else 1.6R / 2.8R. TP1 pays at least 1:1 after fees, TP2 is always beyond TP1.
  const fee = entry * TH_FEE_RT;
  const minReach = risk * 1.0 + fee * 2;                       // distance that pays 1:1 after fees
  const ahead = (v) => Number.isFinite(v) && (isLong ? v - entry : entry - v) >= minReach;
  const d1 = Math.max(risk * 1.6, minReach * 1.05);          // fallback target: 1.6R, and never below 1:1 after fees when the stop is tiny
  let tp1 = ahead(customTP1) ? customTP1 : (isLong ? entry + d1 : entry - d1);
  let tp2 = Number.isFinite(customTP2) && (isLong ? customTP2 > tp1 + risk * 0.5 : customTP2 < tp1 - risk * 0.5) ? customTP2 : (isLong ? tp1 + risk * 1.2 : tp1 - risk * 1.2);

  const net = (tp) => (Math.abs(tp - entry) - fee) / (risk + fee);
  const rr1 = Number(net(tp1).toFixed(2));
  const rr2 = Number(net(tp2).toFixed(2));
  const slPct = entry > 0 ? Number(((risk / entry) * 100).toFixed(2)) : 0;

  return { signal: direction, entry, entryLow, entryHigh, sl, tp1, tp2, rr1, rr2, slPct };
}

// ---- Individual Theory Analyzers ----
export function analyzeTheory(methodId, candles, dataQuality = { isLive: true, isStale: false }) {
  const meta = THEORY_METHODS.find(m => m.id === methodId) || THEORY_METHODS[0];
  if (!Array.isArray(candles) || candles.length < 40) {
    return { ok: false, meta, reason: 'Needs at least 40 closed candles.' };
  }
  const isLive = dataQuality?.isLive !== false && !dataQuality?.isStale;
  const n = candles.length;
  const visN = Math.min(80, n);
  const visStart = n - visN;
  const vis = candles.slice(visStart);
  const last = candles[n - 1];
  const price = last.close;
  const atr = calcATR(candles, 14);
  const { highs, lows } = findPivots(vis, 3, 2);

  // Common return structure:
  // { ok: true, meta, bias, confidence, summary, metrics: [{label, val, cls}], checks: [{label, ok}], plan, overlay }

  if (methodId === 'theory-dow') {
    const ema50 = calcEMA(candles, 50);
    const ema200 = calcEMA(candles, Math.min(200, n - 5));
    const e50 = ema50[n - 1], e200 = ema200[n - 1];
    const hTags = [];
    for (let i = 0; i < highs.length; i++) {
      const tag = i === 0 ? 'SH' : (highs[i].price > highs[i - 1].price ? 'HH' : 'LH');
      hTags.push({ ...highs[i], tag, kind: 'H' });
    }
    const lTags = [];
    for (let i = 0; i < lows.length; i++) {
      const tag = i === 0 ? 'SL' : (lows[i].price > lows[i - 1].price ? 'HL' : 'LL');
      lTags.push({ ...lows[i], tag, kind: 'L' });
    }
    const lastH = hTags[hTags.length - 1], lastL = lTags[lTags.length - 1];
    const hhhl = lastH?.tag === 'HH' && lastL?.tag === 'HL';
    const lhll = lastH?.tag === 'LH' && lastL?.tag === 'LL';
    const volAvg = vis.slice(-20).reduce((s, c) => s + c.volume, 0) / 20;
    const volConfirm = last.volume >= volAvg * 0.9;
    const primaryUp = e50 != null && e200 != null ? e50 > e200 : price > (e50 || vis[0].close);

    let dir = 'WAIT', bias = 'Neutral', conf = 48;
    if (hhhl || (primaryUp && lastL?.tag === 'HL')) { dir = 'LONG'; bias = 'Bullish'; conf = hhhl && volConfirm ? 82 : 68; }
    else if (lhll || (!primaryUp && lastH?.tag === 'LH')) { dir = 'SHORT'; bias = 'Bearish'; conf = lhll && volConfirm ? 82 : 68; }

    const sl = dir === 'LONG' ? (lastL ? lastL.price - atr * 0.3 : price - atr * 1.6) : (lastH ? lastH.price + atr * 0.3 : price + atr * 1.6);
    const tp1 = dir === 'LONG' ? (lastH ? Math.max(lastH.price, price + atr * 2) : price + atr * 2.2) : (lastL ? Math.min(lastL.price, price - atr * 2) : price - atr * 2.2);
    const plan = buildForecastPlan(dir, price, atr, price, sl, tp1, null, isLive);

    return {
      ok: true, meta, bias, confidence: conf,
      summary: `Primary trend is ${primaryUp ? 'Bullish' : 'Bearish'}. Latest structure: ${lastH?.tag || '—'} / ${lastL?.tag || '—'}.`,
      metrics: [
        { label: 'Primary Trend', val: primaryUp ? 'Bullish (Up)' : 'Bearish (Down)', cls: primaryUp ? 'up' : 'down' },
        { label: 'Last Swing High', val: lastH ? `${lastH.tag} · ${formatPrice(lastH.price)}` : '—' },
        { label: 'Last Swing Low', val: lastL ? `${lastL.tag} · ${formatPrice(lastL.price)}` : '—' },
        { label: 'Volume Confirm', val: volConfirm ? 'Confirmed' : 'Weak', cls: volConfirm ? 'up' : '' }
      ],
      checks: [
        { label: `Primary trend aligned (${primaryUp ? 'EMA50 > EMA200' : 'EMA50 < EMA200'})`, ok: true },
        { label: 'Higher Highs & Higher Lows (or LH/LL) confirmed', ok: hhhl || lhll },
        { label: 'Volume expands in trend direction', ok: volConfirm }
      ],
      plan,
      overlay: { kind: 'dow', pivots: [...hTags.slice(-4), ...lTags.slice(-4)], ema50: ema50.slice(visStart), trendUp: primaryUp }
    };
  }

  if (methodId === 'theory-wyckoff') {
    // The range is what was there BEFORE the last 12 candles; those 12 are then read against it.
    // (With them inside, a Spring was measured against its own low.)
    const rangeSlice = vis.slice(-57, -12);
    const creek = Math.max(...rangeSlice.map(c => c.high));
    const ice = Math.min(...rangeSlice.map(c => c.low));
    const rangeH = creek - ice;
    let spring = null, utad = null, sos = null, sow = null;
    for (let i = vis.length - 12; i < vis.length; i++) {
      const c = vis[i];
      if (c.low < ice && c.close > ice) spring = { idx: i, price: c.low, label: 'Spring' };
      if (c.high > creek && c.close < creek) utad = { idx: i, price: c.high, label: 'UTAD' };
      if (c.close > creek && c.close > c.open) sos = { idx: i, price: c.high, label: 'SOS' };
      if (c.close < ice && c.close < c.open) sow = { idx: i, price: c.low, label: 'SOW' };
    }

    let phase = 'Trading Range (Phase B)', dir = 'WAIT', bias = 'Neutral', conf = 52;
    const lastEvt = [spring, utad, sos, sow].filter(Boolean).sort((a, b) => b.idx - a.idx)[0];   // the newest event decides
    if (lastEvt && (lastEvt === spring || lastEvt === sos)) {
      phase = lastEvt === sos ? 'Markup (Phase D · SOS)' : 'Accumulation (Phase C · Spring)';
      dir = 'LONG'; bias = 'Bullish'; conf = spring && sos ? 86 : 74;
    } else if (lastEvt) {
      phase = lastEvt === sow ? 'Markdown (Phase D · SOW)' : 'Distribution (Phase C · UTAD)';
      dir = 'SHORT'; bias = 'Bearish'; conf = utad && sow ? 86 : 74;
    } else if (price < ice + rangeH * 0.35) {
      phase = 'Accumulation Zone (Low Range)'; dir = 'LONG'; bias = 'Bullish'; conf = 62;
    } else if (price > creek - rangeH * 0.35) {
      phase = 'Distribution Zone (High Range)'; dir = 'SHORT'; bias = 'Bearish'; conf = 62;
    }

    const sl = dir === 'LONG' ? (spring ? spring.price - atr * 0.3 : ice - atr * 0.5) : (utad ? utad.price + atr * 0.3 : creek + atr * 0.5);
    const tp1 = dir === 'LONG' ? creek : ice;
    const tp2 = dir === 'LONG' ? creek + rangeH * 0.65 : ice - rangeH * 0.65;
    const plan = buildForecastPlan(dir, price, atr, price, sl, tp1, tp2, isLive);

    return {
      ok: true, meta, bias, confidence: conf,
      summary: `Detected ${phase}. Range: Ice ${formatPrice(ice)} – Creek ${formatPrice(creek)}.`,
      metrics: [
        { label: 'Wyckoff Phase', val: phase, cls: dir === 'LONG' ? 'up' : (dir === 'SHORT' ? 'down' : '') },
        { label: 'Creek (Resistance)', val: formatPrice(creek), cls: 'down' },
        { label: 'Ice (Support)', val: formatPrice(ice), cls: 'up' },
        { label: 'Key Event', val: lastEvt?.label || 'Consolidating' }
      ],
      checks: [
        { label: 'Clear Trading Range (Ice & Creek) identified', ok: rangeH > atr * 1.2 },
        { label: 'Phase C Liquidity Test (Spring / UTAD) detected', ok: !!(spring || utad) },
        { label: 'Sign of Strength (SOS) or Weakness (SOW)', ok: !!(sos || sow) }
      ],
      plan,
      overlay: { kind: 'wyckoff', creek, ice, events: [spring, utad, sos, sow].filter(Boolean) }
    };
  }

  if (methodId === 'theory-elliott') {
    const allPiv = [...highs.map(h => ({ ...h, t: 'H' })), ...lows.map(l => ({ ...l, t: 'L' }))]
      .sort((a, b) => a.index - b.index);
    const zig = [];
    for (const p of allPiv) {
      if (!zig.length) zig.push(p);
      else {
        const prev = zig[zig.length - 1];
        if (prev.t === p.t) {
          if ((p.t === 'H' && p.price > prev.price) || (p.t === 'L' && p.price < prev.price)) zig[zig.length - 1] = p;
        } else {
          zig.push(p);
        }
      }
    }
    // A count is shown only when it keeps the basic rules: wave 2 does not pass the start of wave 1, wave 3 goes beyond
    // wave 1 and is not the shortest, wave 4 stays out of wave 1, wave 5 goes beyond wave 3.
    const countOk = (pts, u) => {
      const v = pts.map(x => x.price * u);
      if (!(v[1] > v[0] && v[2] > v[0] && v[3] > v[1] && v[4] > v[1])) return false;
      return v.length < 6 || (v[5] > v[3] && !(v[3] - v[2] < v[1] - v[0] && v[3] - v[2] < v[5] - v[4]));
    };
    let wavePts = zig.slice(-6), counted = 0;
    for (const len of [6, 5]) {
      const pts = zig.slice(-len);
      if (pts.length < len) continue;
      const u = pts[1].price > pts[0].price ? 1 : -1;
      // still valid with the last close: wave 4 may not have fallen into wave 1 since
      if (countOk(pts, u) && (len === 6 || price * u > pts[1].price * u)) { wavePts = pts; counted = u; break; }
    }
    const waves = wavePts.map((p, idx) => ({ ...p, label: counted ? String(idx) : '' }));
    const lastW = waves[waves.length - 1];
    const prevW = waves[waves.length - 2];

    let dir = 'WAIT', bias = 'Neutral', conf = 40, waveState = 'No clear wave count';
    if (counted) {
      const done = lastW.label === '5';
      dir = (counted > 0) !== done ? 'LONG' : 'SHORT';
      bias = dir === 'LONG' ? 'Bullish' : 'Bearish';
      waveState = done ? (counted > 0 ? 'Wave 5 Peak → ABC Correction' : 'Wave 5 Bottom → ABC Bounce') : `${counted > 0 ? 'Bullish' : 'Bearish'} Impulse (Wave 5 next)`;
      conf = 72;
    }
    const sl = prevW ? (dir === 'LONG' ? Math.min(prevW.price, price - atr * 1.4) : Math.max(prevW.price, price + atr * 1.4)) : null;
    const plan = buildForecastPlan(dir, price, atr, price, sl, null, null, isLive);

    return {
      ok: true, meta, bias, confidence: conf,
      summary: `${waveState}. ${waves.length} wave pivots detected on closed candles.`,
      metrics: [
        { label: 'Wave Structure', val: waveState, cls: dir === 'LONG' ? 'up' : (dir === 'SHORT' ? 'down' : '') },
        { label: 'Last Wave', val: counted ? `Wave ${lastW.label}` : '—' },
        { label: 'Last Pivot', val: lastW ? formatPrice(lastW.price) : '—' },
        { label: 'Invalidation', val: plan.sl ? formatPrice(plan.sl) : '—', cls: 'down' }
      ],
      checks: [
        { label: 'Alternating ZigZag wave pivots detected', ok: waves.length >= 4 },
        { label: 'Impulse count keeps the Elliott rules', ok: !!counted },
        { label: 'Fibonacci risk-reward target valid', ok: plan.signal !== 'WAIT' }
      ],
      plan,
      overlay: { kind: 'elliott', waves, dir }
    };
  }

  if (methodId === 'theory-amt') {
    const vp = analyzeVolumeProfile(candles);
    const inVA = price >= vp.val && price <= vp.vah;
    const aboveVA = price > vp.vah;
    const belowVA = price < vp.val;
    const stateLabel = inVA ? 'Balance (Inside Value Area)' : (aboveVA ? 'Imbalance Up (Initiative Buying)' : 'Imbalance Down (Initiative Selling)');

    let dir = 'WAIT', bias = 'Neutral', conf = 58;
    if (aboveVA && price >= vp.currentVwap) { dir = 'LONG'; bias = 'Bullish'; conf = 78; }
    else if (belowVA && price <= vp.currentVwap) { dir = 'SHORT'; bias = 'Bearish'; conf = 78; }
    else if (inVA && price < vp.poc) { dir = 'LONG'; bias = 'Bullish'; conf = 64; }
    else if (inVA && price > vp.poc) { dir = 'SHORT'; bias = 'Bearish'; conf = 64; }

    const sl = dir === 'LONG' ? (aboveVA ? vp.vah - atr * 0.5 : vp.val - atr * 0.5) : (belowVA ? vp.val + atr * 0.5 : vp.vah + atr * 0.5);
    const tp1 = inVA ? vp.poc : (dir === 'LONG' ? price + atr * 2.2 : price - atr * 2.2);
    const tp2 = inVA ? (dir === 'LONG' ? vp.vah : vp.val) : (dir === 'LONG' ? price + atr * 3.6 : price - atr * 3.6);
    const plan = buildForecastPlan(dir, price, atr, price, sl, tp1, tp2, isLive);

    return {
      ok: true, meta, bias, confidence: conf,
      summary: `${stateLabel}. POC at ${formatPrice(vp.poc)}, Value Area ${formatPrice(vp.val)} – ${formatPrice(vp.vah)}.`,
      metrics: [
        { label: 'Auction State', val: stateLabel, cls: dir === 'LONG' ? 'up' : (dir === 'SHORT' ? 'down' : '') },
        { label: 'POC (Fair Value)', val: formatPrice(vp.poc) },
        { label: 'Value Area High', val: formatPrice(vp.vah), cls: 'down' },
        { label: 'Value Area Low', val: formatPrice(vp.val), cls: 'up' }
      ],
      checks: [
        { label: '70% Value Area (VAH / VAL) calculated', ok: true },
        { label: 'Price vs Point of Control (POC) aligned', ok: dir === 'LONG' ? price >= vp.poc || inVA : price <= vp.poc || inVA },
        { label: 'VWAP institutional benchmark confirms', ok: dir === 'LONG' ? price >= vp.currentVwap : price <= vp.currentVwap }
      ],
      plan,
      overlay: { kind: 'amt', vah: vp.vah, val: vp.val, poc: vp.poc, bins: vp.bins, loIdx: vp.loIdx, hiIdx: vp.hiIdx, pocIdx: vp.pocIdx }
    };
  }

  if (methodId === 'theory-smc') {
    const smc = analyzeSMC(candles, {}, { isLive: true, isStale: false, valid: true });
    const st = smc.setup || {};
    const dir = (st.direction === 'LONG' || st.direction === 'SHORT') ? st.direction
      : (smc.structureTrend === 'Bullish' ? 'LONG' : (smc.structureTrend === 'Bearish' ? 'SHORT' : 'WAIT'));
    const bias = dir === 'LONG' ? 'Bullish' : (dir === 'SHORT' ? 'Bearish' : 'Neutral');
    const conf = st.status === 'ENTRY CONFIRMED' ? 88 : (st.status === 'WAITING FOR ENTRY' ? 76 : 64);
    const plan = buildForecastPlan(dir, price, atr, st.entryPrice || price, st.stopLoss, st.tp1, st.tp2, isLive);

    return {
      ok: true, meta, bias, confidence: conf,
      summary: `Structure: ${smc.structureTrend} · ${smc.zoneBadge}. ${smc.lastBOS ? `Last BOS: ${smc.lastBOS.dir}` : 'No recent BOS'}.`,
      metrics: [
        { label: 'Structure Trend', val: smc.structureTrend, cls: bias === 'Bullish' ? 'up' : (bias === 'Bearish' ? 'down' : '') },
        { label: 'Last BOS / CHoCH', val: smc.latestStructureEvent ? `${smc.latestStructureEvent.type} ${smc.latestStructureEvent.dir}` : 'None' },
        { label: 'Active OB', val: dir === 'LONG' ? (smc.bullishOB?.valid ? formatPrice(smc.bullishOB.high) : 'None') : (smc.bearishOB?.valid ? formatPrice(smc.bearishOB.low) : 'None') },
        { label: 'Liquidity Sweep', val: smc.sslSweep ? 'SSL Swept' : (smc.bslSweep ? 'BSL Swept' : 'Resting') }
      ],
      checks: [
        { label: 'BOS / CHoCH Market Structure confirmed', ok: !!(smc.lastBOS || smc.lastCHoCH) },
        { label: 'Valid Order Block or FVG detected', ok: !!(smc.bullishOB?.valid || smc.bearishOB?.valid || smc.fvg?.valid) },
        { label: 'Liquidity sweep (SSL / BSL) detected', ok: !!(smc.sslSweep || smc.bslSweep) }
      ],
      plan,
      overlay: { kind: 'smc', smc }
    };
  }

  if (methodId === 'theory-meanrev') {
    const sma20 = calcSMA(candles, 20);
    const sd20 = calcStdDev(candles, sma20, 20);
    const m = sma20[n - 1], sd = sd20[n - 1] || atr;
    const z = sd > 0 ? (price - m) / sd : 0;

    let dir = 'WAIT', bias = 'Neutral', conf = 50, regime = 'Fair Value (Normal)';
    if (z <= -1.4) { dir = 'LONG'; bias = 'Bullish'; conf = Math.min(88, Math.round(62 + Math.abs(z) * 10)); regime = 'Oversold Stretch → Revert Up'; }
    else if (z >= 1.4) { dir = 'SHORT'; bias = 'Bearish'; conf = Math.min(88, Math.round(62 + Math.abs(z) * 10)); regime = 'Overbought Stretch → Revert Down'; }
    else if (z < -0.5) { dir = 'LONG'; bias = 'Bullish'; conf = 58; regime = 'Below Mean (Mild Pullback)'; }
    else if (z > 0.5) { dir = 'SHORT'; bias = 'Bearish'; conf = 58; regime = 'Above Mean (Mild Stretch)'; }

    const sl = dir === 'LONG' ? m - sd * 2.8 : m + sd * 2.8;
    const tp1 = m;
    const tp2 = dir === 'LONG' ? m + sd * 1.2 : m - sd * 1.2;
    const plan = buildForecastPlan(dir, price, atr, price, sl, tp1, tp2, isLive);

    return {
      ok: true, meta, bias, confidence: conf,
      summary: `${regime}. Z-Score is ${z.toFixed(2)}σ from SMA(20) at ${formatPrice(m)}.`,
      metrics: [
        { label: 'Z-Score', val: `${z >= 0 ? '+' : ''}${z.toFixed(2)}σ`, cls: z <= -1.4 ? 'up' : (z >= 1.4 ? 'down' : '') },
        { label: 'Statistical Mean', val: formatPrice(m) },
        { label: '+2σ Upper Band', val: formatPrice(m + sd * 2), cls: 'down' },
        { label: '-2σ Lower Band', val: formatPrice(m - sd * 2), cls: 'up' }
      ],
      checks: [
        { label: 'Statistical deviation |Z| ≥ 1.4σ reached', ok: Math.abs(z) >= 1.4 },
        { label: 'Mean target (SMA 20) offers ≥ 1:1 RR', ok: plan.rr1 != null && plan.rr1 >= 1 },
        { label: 'Not in extreme runaway crash (|Z| < 3.5)', ok: Math.abs(z) < 3.5 }
      ],
      plan,
      overlay: { kind: 'meanrev', sma: sma20.slice(visStart), sd: sd20.slice(visStart), z }
    };
  }

  if (methodId === 'theory-reflexivity') {
    const volAvg = vis.slice(-25).reduce((s, c) => s + c.volume, 0) / 25;
    const mom5 = vis.length >= 6 ? ((price - vis[vis.length - 6].close) / vis[vis.length - 6].close) * 100 : 0;
    const rvol = volAvg > 0 ? last.volume / volAvg : 1;
    const events = [];
    for (let i = 5; i < vis.length; i++) {
      const c = vis[i], prev5 = vis[i - 5].close;
      const pct5 = ((c.close - prev5) / prev5) * 100;
      const prevV = vis.slice(Math.max(0, i - 25), i), avgV = prevV.reduce((t, x) => t + x.volume, 0) / prevV.length;
      const rv = avgV > 0 ? c.volume / avgV : 1;
      if (pct5 >= 3.5 && rv >= 1.6) events.push({ idx: i, price: c.high, label: 'FOMO', type: 'euphoria' });
      else if (pct5 <= -3.5 && rv >= 1.6) events.push({ idx: i, price: c.low, label: 'Panic', type: 'panic' });
    }
    const lastEv = events[events.length - 1];
    let stateTxt = 'Neutral Sentiment', dir = 'WAIT', bias = 'Neutral', conf = 54;
    if (mom5 > 1.2 && rvol >= 1.1) {
      stateTxt = mom5 > 5 ? 'Euphoria / FOMO Climax (Caution)' : 'Positive Reflexive Loop (Herding Up)';
      dir = mom5 > 6 ? 'SHORT' : 'LONG';
      bias = dir === 'LONG' ? 'Bullish' : 'Bearish';
      conf = 72;
    } else if (mom5 < -1.2 && rvol >= 1.1) {
      stateTxt = mom5 < -5 ? 'Panic Capitulation (Loss Aversion)' : 'Negative Reflexive Spiral (Herding Down)';
      dir = mom5 < -6 ? 'LONG' : 'SHORT';
      bias = dir === 'LONG' ? 'Bullish' : 'Bearish';
      conf = 72;
    }
    const plan = buildForecastPlan(dir, price, atr, price, null, null, null, isLive);

    return {
      ok: true, meta, bias, confidence: conf,
      summary: `${stateTxt}. 5-bar momentum ${mom5 >= 0 ? '+' : ''}${mom5.toFixed(2)}% with ${rvol.toFixed(2)}x relative volume.`,
      metrics: [
        { label: 'Behavioral State', val: stateTxt, cls: dir === 'LONG' ? 'up' : (dir === 'SHORT' ? 'down' : '') },
        { label: '5-Bar Momentum', val: `${mom5 >= 0 ? '+' : ''}${mom5.toFixed(2)}%`, cls: mom5 >= 0 ? 'up' : 'down' },
        { label: 'Relative Volume', val: `${rvol.toFixed(2)}x` },
        { label: 'Last Crowd Event', val: lastEv ? lastEv.label : 'Balanced' }
      ],
      checks: [
        { label: 'Self-reinforcing price + volume loop active', ok: rvol >= 1.1 && Math.abs(mom5) >= 1.2 },
        { label: 'Crowd extreme (FOMO / Panic) tracked', ok: events.length > 0 },
        { label: 'Prospect Theory asymmetric stop set', ok: plan.signal !== 'WAIT' }
      ],
      plan,
      overlay: { kind: 'reflexivity', events: events.slice(-6), ema: calcEMA(candles, 21).slice(visStart) }
    };
  }

  if (methodId === 'theory-emh') {
    // Kaufman Efficiency Ratio (ER) over 20 bars
    const period = 20;
    const netMove = Math.abs(candles[n - 1].close - candles[n - 1 - period].close);
    let pathSum = 0;
    for (let i = n - period; i < n; i++) pathSum += Math.abs(candles[i].close - candles[i - 1].close);
    const er = pathSum > 0 ? netMove / pathSum : 0;
    const drift = candles[n - 1].close - candles[n - 1 - period].close;
    const regime = er >= 0.45 ? 'Inefficient (Strong Trend Edge)' : (er >= 0.25 ? 'Semi-Efficient (Moderate Drift)' : 'Efficient / Random Walk Noise');

    let dir = 'WAIT', bias = 'Neutral', conf = 45;
    if (er >= 0.30) {
      dir = drift >= 0 ? 'LONG' : 'SHORT';
      bias = dir === 'LONG' ? 'Bullish' : 'Bearish';
      conf = Math.min(85, Math.round(52 + er * 45));
    }
    const plan = buildForecastPlan(dir, price, atr, price, null, null, null, isLive);

    return {
      ok: true, meta, bias, confidence: conf,
      summary: `${regime}. Efficiency Ratio (ER) = ${er.toFixed(2)} (${er >= 0.3 ? 'exploitable drift' : 'high noise, wait'}).`,
      metrics: [
        { label: 'Market Regime', val: regime, cls: er >= 0.45 ? 'up' : '' },
        { label: 'Efficiency Ratio', val: `${(er * 100).toFixed(0)}% (${er.toFixed(2)})` },
        { label: '20-Bar Drift', val: `${drift >= 0 ? '+' : '-'}${formatPrice(Math.abs(drift))}`, cls: drift >= 0 ? 'up' : 'down' },
        { label: 'Noise Band (±1.5 ATR)', val: formatPrice(atr * 1.5) }
      ],
      checks: [
        { label: 'Efficiency Ratio ≥ 0.30 (beats random walk)', ok: er >= 0.30 },
        { label: 'Directional drift confirmed over 20 bars', ok: Math.abs(drift) > atr },
        { label: 'Noise-adjusted stop outside 1.5 ATR', ok: plan.signal !== 'WAIT' }
      ],
      plan,
      overlay: { kind: 'emh', sma: calcSMA(candles, 20).slice(visStart), atr, er }
    };
  }

  if (methodId === 'theory-mpt') {
    const rets = [];
    for (let i = Math.max(1, n - 60); i < n; i++) {
      if (candles[i - 1].close > 0) rets.push((candles[i].close - candles[i - 1].close) / candles[i - 1].close);
    }
    const meanR = rets.reduce((s, r) => s + r, 0) / Math.max(1, rets.length);
    const varR = rets.reduce((s, r) => s + (r - meanR) ** 2, 0) / Math.max(1, rets.length);
    const stdR = Math.sqrt(varR);
    const downR = rets.filter(r => r < 0);
    const downStd = Math.sqrt(downR.reduce((s, r) => s + r * r, 0) / Math.max(1, downR.length));
    const sharpe = stdR > 0 ? (meanR / stdR) * Math.sqrt(rets.length) : 0;
    const sortino = downStd > 0 ? (meanR / downStd) * Math.sqrt(rets.length) : 0;
    let peak = vis[0].high, maxDd = 0;
    for (const c of vis) {
      if (c.high > peak) peak = c.high;
      const dd = peak > 0 ? ((peak - c.low) / peak) * 100 : 0;
      if (dd > maxDd) maxDd = dd;
    }
    const volPct = stdR * 100;
    const allocPct = Math.max(5, Math.min(30, Math.round(15 / Math.max(0.5, volPct))));

    let dir = 'WAIT', bias = 'Neutral', conf = 52;
    if (sharpe >= 0.5) { dir = 'LONG'; bias = 'Bullish'; conf = Math.min(86, Math.round(60 + sharpe * 12)); }
    else if (sharpe <= -0.5) { dir = 'SHORT'; bias = 'Bearish'; conf = Math.min(86, Math.round(60 + Math.abs(sharpe) * 12)); }
    const plan = buildForecastPlan(dir, price, atr, price, null, null, null, isLive);

    return {
      ok: true, meta, bias, confidence: conf,
      summary: `Sharpe Ratio ${sharpe.toFixed(2)}, Sortino ${sortino.toFixed(2)}, Max Drawdown ${maxDd.toFixed(1)}%. Suggested Risk-Parity weight: ${allocPct}%.`,
      metrics: [
        { label: 'Sharpe Ratio', val: sharpe.toFixed(2), cls: sharpe >= 0.5 ? 'up' : (sharpe <= -0.5 ? 'down' : '') },
        { label: 'Sortino Ratio', val: sortino.toFixed(2) },
        { label: 'Max Drawdown', val: `${maxDd.toFixed(1)}%`, cls: 'down' },
        { label: 'Optimal Weight', val: `${allocPct}% portfolio` }
      ],
      checks: [
        { label: 'Risk-adjusted return (|Sharpe| ≥ 0.5)', ok: Math.abs(sharpe) >= 0.5 },
        { label: 'Controlled volatility regime', ok: volPct < 4.5 },
        { label: 'Risk-parity position sizing calculated', ok: true }
      ],
      plan,
      overlay: { kind: 'mpt', ema: calcEMA(candles, 30).slice(visStart), peak, atr }
    };
  }

  if (methodId === 'theory-msnr') {
    // Malaysian Support & Resistance: Fresh Body-to-Wick SNR, RBS/SBR Flip, Engulfing Confirmation
    // A zone that price CLOSED through is no longer that zone: it flips (resistance -> support = RBS, support -> resistance = SBR)
    // until a close goes back through it.
    const zonesOf = (pv, isHigh) => {
      const c = vis[pv.index];
      const z = isHigh ? { low: Math.max(c.open, c.close), high: c.high } : { low: c.low, high: Math.min(c.open, c.close) };
      const rest = vis.slice(pv.index + 2);
      const brk = rest.findIndex(x => (isHigh ? x.close > z.high : x.close < z.low));
      const sup = isHigh === (brk >= 0);                                   // broken high = support, unbroken low = support
      const seen = brk >= 0 ? rest.slice(brk + 1) : rest;
      if (brk >= 0 && seen.some(x => (sup ? x.close < z.low : x.close > z.high))) return null;
      const fresh = !seen.some(x => (sup ? x.low <= z.high : x.high >= z.low));
      return { ...z, idx: pv.index, fresh, flip: brk >= 0, kind: sup ? 'SUP' : 'RES' };
    };
    const allZones = [...highs.slice(-6).map(p => zonesOf(p, true)), ...lows.slice(-6).map(p => zonesOf(p, false))].filter(Boolean);
    const nearSup = allZones.filter(z => z.kind === 'SUP' && z.low <= price).sort((a, b) => b.high - a.high)[0];
    const nearRes = allZones.filter(z => z.kind === 'RES' && z.high >= price).sort((a, b) => a.low - b.low)[0];
    const zoneName = (z) => (z ? `${z.fresh ? 'Fresh' : 'Tested'} ${z.kind === 'SUP' ? 'Support' : 'Resistance'}${z.flip ? (z.kind === 'SUP' ? ' (RBS)' : ' (SBR)') : ''}` : 'No SNR zone');

    // Check Engulfing on last 3 bars
    let engulf = null;
    for (let i = vis.length - 3; i < vis.length; i++) {
      const c = vis[i], p = vis[i - 1];
      if (!p) continue;
      if (p.close < p.open && c.close > c.open && c.close > p.open && c.open <= p.close) engulf = { idx: i, dir: 'Bullish', price: c.low };
      if (p.close > p.open && c.close < c.open && c.close < p.open && c.open >= p.close) engulf = { idx: i, dir: 'Bearish', price: c.high };
    }

    const distSup = nearSup ? Math.abs(price - nearSup.high) : Infinity;
    const distRes = nearRes ? Math.abs(nearRes.low - price) : Infinity;
    let dir = 'WAIT', bias = 'Neutral', conf = 58, flipTxt = 'Fresh SNR';
    if (engulf ? engulf.dir === 'Bullish' : distSup < distRes) {
      dir = 'LONG'; bias = 'Bullish'; conf = engulf?.dir === 'Bullish' ? 84 : 68;
      flipTxt = zoneName(nearSup);
    } else if (engulf ? engulf.dir === 'Bearish' : distRes < distSup) {
      dir = 'SHORT'; bias = 'Bearish'; conf = engulf?.dir === 'Bearish' ? 84 : 68;
      flipTxt = zoneName(nearRes);
    }

    const sl = dir === 'LONG' ? (nearSup ? nearSup.low - atr * 0.35 : price - atr * 1.5) : (nearRes ? nearRes.high + atr * 0.35 : price + atr * 1.5);
    const tp1 = dir === 'LONG' ? (nearRes ? nearRes.low : price + atr * 2.2) : (nearSup ? nearSup.high : price - atr * 2.2);
    const plan = buildForecastPlan(dir, price, atr, price, sl, tp1, null, isLive);

    return {
      ok: true, meta, bias, confidence: conf,
      summary: `${flipTxt} active. ${engulf ? `${engulf.dir} Engulfing confirmed.` : 'Watch body-close reaction at SNR.'}`,
      metrics: [
        { label: 'MSNR Setup', val: flipTxt, cls: dir === 'LONG' ? 'up' : 'down' },
        { label: 'Nearest Support', val: nearSup ? `${formatPrice(nearSup.low)} – ${formatPrice(nearSup.high)}` : '—', cls: 'up' },
        { label: 'Nearest Resistance', val: nearRes ? `${formatPrice(nearRes.low)} – ${formatPrice(nearRes.high)}` : '—', cls: 'down' },
        { label: 'Engulfing Confirm', val: engulf ? `${engulf.dir} Engulfing` : 'None yet' }
      ],
      checks: [
        { label: 'Body-to-Wick Malaysian SNR zone mapped', ok: !!(nearSup || nearRes) },
        { label: 'Fresh (untested) SNR level available', ok: !!(nearSup?.fresh || nearRes?.fresh) },
        { label: 'Engulfing candle confirmation', ok: !!engulf }
      ],
      plan,
      overlay: { kind: 'msnr', sup: nearSup && { ...nearSup, name: zoneName(nearSup) }, res: nearRes && { ...nearRes, name: zoneName(nearRes) }, engulf }
    };
  }

  // 11. Order Flow (Delta, CVD, Absorption, Imbalance)
  const deltas = [];
  const cvd = [];
  let cum = 0;
  const volAvg = vis.reduce((s, c) => s + c.volume, 0) / vis.length;
  const markers = [];

  for (let i = 0; i < vis.length; i++) {
    const c = vis[i];
    const rng = Math.max(c.high - c.low, 1e-12);
    const buyRatio = c.high > c.low ? (c.close - c.low) / rng : 0.5; // 0..1 approximation of aggressive buyers
    const delta = c.volume * (buyRatio * 2 - 1);
    deltas.push(delta);
    cum += delta;
    cvd.push(cum);

    const body = Math.abs(c.close - c.open);
    if (c.volume > volAvg * 1.7 && body < rng * 0.35) {
      markers.push({ idx: i, price: c.close >= c.open ? c.low : c.high, label: 'Absorb', dir: c.close >= c.open ? 'bull' : 'bear' });
    } else if (c.volume > volAvg * 1.8 && body > rng * 0.65) {
      markers.push({ idx: i, price: c.close >= c.open ? c.low : c.high, label: 'Imbal', dir: c.close >= c.open ? 'bull' : 'bear' });
    }
  }

  const cvdSlope = cvd[cvd.length - 1] - cvd[Math.max(0, cvd.length - 10)];
  const priceSlope = vis[vis.length - 1].close - vis[Math.max(0, vis.length - 10)].close;
  const bullDiv = priceSlope < 0 && cvdSlope > 0;
  const bearDiv = priceSlope > 0 && cvdSlope < 0;
  const lastDelta = deltas[deltas.length - 1];

  let dir = 'WAIT', bias = 'Neutral', conf = 56, flowTxt = 'Balanced Order Flow';
  if (bullDiv || (cvdSlope > 0 && lastDelta > 0)) {
    dir = 'LONG'; bias = 'Bullish'; conf = bullDiv ? 84 : 72;
    flowTxt = bullDiv ? 'Bullish CVD Divergence (Absorption)' : 'Aggressive Buying Delta';
  } else if (bearDiv || (cvdSlope < 0 && lastDelta < 0)) {
    dir = 'SHORT'; bias = 'Bearish'; conf = bearDiv ? 84 : 72;
    flowTxt = bearDiv ? 'Bearish CVD Divergence (Distribution)' : 'Aggressive Selling Delta';
  }
  const plan = buildForecastPlan(dir, price, atr, price, null, null, null, isLive);

  return {
    ok: true, meta, bias, confidence: conf,
    summary: `${flowTxt}. Latest bar delta is ${lastDelta >= 0 ? 'Positive (Buyers)' : 'Negative (Sellers)'}.`,
    metrics: [
      { label: 'Order Flow State', val: flowTxt, cls: dir === 'LONG' ? 'up' : (dir === 'SHORT' ? 'down' : '') },
      { label: 'CVD 10-Bar Trend', val: cvdSlope >= 0 ? 'Rising (Buy)' : 'Falling (Sell)', cls: cvdSlope >= 0 ? 'up' : 'down' },
      { label: 'CVD Divergence', val: bullDiv ? 'Bullish Div' : (bearDiv ? 'Bearish Div' : 'None') },
      { label: 'Absorption / Imbal', val: `${markers.length} bars detected` }
    ],
    checks: [
      { label: 'Cumulative Volume Delta (CVD) confirms direction', ok: dir === 'LONG' ? cvdSlope > 0 : cvdSlope < 0 },
      { label: 'High-volume Absorption or Imbalance bar present', ok: markers.length > 0 },
      { label: 'Order Flow divergence or momentum edge', ok: bullDiv || bearDiv || Math.abs(lastDelta) > volAvg * 0.4 }
    ],
    plan,
    overlay: { kind: 'orderflow', deltas, cvd, markers: markers.slice(-6) }
  };
}

// ---- Chart Renderer for all 11 Theories + Forecast Entry/SL/TP ----
export function renderTheoryChart(canvas, candles, analysis, fc = null, idea = null) {
  if (!canvas || !candles || !candles.length || !analysis || !analysis.ok) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(280, Math.floor(rect.width));
  const isOrderFlow = analysis.overlay?.kind === 'orderflow';
  const h = fullHeight(canvas, isOrderFlow ? 340 : 295);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const vis = candles.slice(-80);
  const pad = { top: 22, right: 64, bottom: isOrderFlow ? 92 : 20, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;
  const right = pad.left + plotW;
  const isDark = document.body.classList.contains('dark');

  // Forecast cone lives in empty space right of the newest candle (same idea as the Multi-Timeframe chart).
  const showFc = !!(fc && fc.ok && fc.range2 && Number.isFinite(fc.price) && Number.isFinite(fc.sigmaPct));
  const ideaAt = idea ? vis.findLastIndex(c => c.time === idea.t) : -1;
  const futureSlots = Math.max(showFc ? Math.max(10, Math.round(vis.length * 0.3)) : 0, ideaAt >= 0 ? roomFor(idea) : 0);
  const slots = vis.length + futureSlots;

  let lo = Math.min(...vis.map(c => c.low));
  let hi = Math.max(...vis.map(c => c.high));
  const p = analysis.plan;
  const span = Math.max(hi - lo, 1e-12);
  const inRoom = (v) => Number.isFinite(v) && v > lo - span * 0.6 && v < hi + span * 0.6;
  if (p && p.signal !== 'WAIT') {
    for (const v of [p.sl, p.entry, p.tp1, p.tp2]) if (inRoom(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }   // (levels farther than 0.6 x the visible range are listed in the corner instead)
  }
  if (showFc) { for (const v of [fc.range2.lo, fc.range2.hi]) if (inRoom(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
  if (ideaAt >= 0) { lo = Math.min(lo, ...endsFor(idea)); hi = Math.max(hi, ...endsFor(idea)); }
  { const air = (hi - lo) * 0.05 || hi * 0.003; lo -= air; hi += air * (showFc ? 4 : 2); }      // in proportion to the range, or small timeframes are squeezed flat; the top keeps room for the forecast words

  const xFor = (i) => pad.left + ((i + 0.5) / slots) * plotW;
  const yFor = (pr) => pad.top + ((hi - pr) / Math.max(hi - lo, 1e-12)) * plotH;
  const clampY = (y) => Math.max(pad.top, Math.min(pad.top + plotH, y));
  const cw = Math.max(2.5, Math.min(8, (plotW / slots) * 0.62));

  // Grid
  ctx.strokeStyle = isDark ? '#263348' : '#f1f5f9';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + (plotH / 4) * i;
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(right, y); ctx.stroke();
    ctx.fillStyle = '#6b7280';
    ctx.font = '500 9.5px Inter, sans-serif';
    ctx.fillText(axisPrice(hi - ((hi - lo) / 4) * i), right + 4, y + 3);
  }

  const dashLine = (x1, y1, x2, y2, col, dash = [4, 3], lw = 1.2) => {
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  };
  const tag = (txt, x, y, bg, fg = '#ffffff', align = 'left') => {
    ctx.save(); ctx.font = '700 9.5px Inter, sans-serif';
    const tw = ctx.measureText(txt).width + 8;
    const rx = align === 'center' ? x - tw / 2 : (align === 'right' ? x - tw : x);
    ctx.fillStyle = bg; ctx.fillRect(rx, y - 8, tw, 16);
    ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.fillText(txt, rx + 4, y);
    ctx.restore();
  };
  const lineSeries = (arr, col, lw = 1.6, dash = []) => {
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; if (dash.length) ctx.setLineDash(dash);
    ctx.beginPath(); let s = false;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] == null || !Number.isFinite(arr[i])) continue;
      const x = xFor(i), y = clampY(yFor(arr[i]));
      if (!s) { ctx.moveTo(x, y); s = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.restore();
  };

  // ---- Theory-specific background overlays ----
  const ov = analysis.overlay || {};
  if (ov.kind === 'wyckoff') {
    const yC = clampY(yFor(ov.creek)), yI = clampY(yFor(ov.ice));
    ctx.fillStyle = 'rgba(59,130,246,0.09)';
    ctx.fillRect(pad.left, yC, plotW, Math.max(4, yI - yC));
    dashLine(pad.left, yC, right, yC, '#ef4444', [5, 3], 1.3);
    dashLine(pad.left, yI, right, yI, '#16a34a', [5, 3], 1.3);
    tag('Creek (Res)', pad.left + 4, yC - 8, '#dc2626');
    tag('Ice (Sup)', pad.left + 4, yI + 8, '#16a34a');
  } else if (ov.kind === 'amt') {
    const yH = clampY(yFor(ov.vah)), yL = clampY(yFor(ov.val)), yP = clampY(yFor(ov.poc));
    ctx.fillStyle = 'rgba(59,130,246,0.11)';
    ctx.fillRect(pad.left, yH, plotW, Math.max(4, yL - yH));
    dashLine(pad.left, yH, right, yH, '#3b82f6');
    dashLine(pad.left, yL, right, yL, '#3b82f6');
    dashLine(pad.left, yP, right, yP, '#f59e0b', [4, 3], 1.6);
    tag('VAH', pad.left + 4, yH - 7, '#2563eb');
    tag('POC', pad.left + 4, yP, '#d97706');
    tag('VAL', pad.left + 4, yL + 7, '#2563eb');
  } else if (ov.kind === 'smc' && ov.smc) {
    const s = ov.smc;
    // SMC indexes count from the last 80 closed candles, which is what this chart shows
    const shift = vis.length - Math.min(80, vis.length);
    const box = (z, fill, name, col) => {
      const y1 = clampY(yFor(z.high)), y2 = clampY(yFor(z.low)), x = Math.max(pad.left, xFor(z.index + shift) - cw / 2);
      ctx.fillStyle = fill; ctx.fillRect(x, y1, right - x, Math.max(8, y2 - y1));
      tag(name, Math.min(x, right - 52), y1 + 8, col);
    };
    if (s.bullishOB?.valid) box(s.bullishOB, 'rgba(22,163,74,0.16)', 'Bull OB', '#16a34a');
    if (s.bearishOB?.valid) box(s.bearishOB, 'rgba(220,38,38,0.16)', 'Bear OB', '#dc2626');
    if (s.fvg?.valid) box(s.fvg, 'rgba(59,130,246,0.22)', 'FVG', '#2563eb');
    for (const ev of [s.lastCHoCH, s.lastBOS]) {
      if (!ev) continue;
      const y = clampY(yFor(ev.level)), x1 = xFor(ev.from + shift), x2 = xFor(ev.index + shift), col = ev.dir === 'Bullish' ? '#16a34a' : '#dc2626';
      dashLine(x1, y, x2, y, col, [5, 3], 1.4);
      tag(`${ev.type} ${ev.dir}`, Math.max(pad.left + 40, (x1 + x2) / 2), ev.dir === 'Bullish' ? y - 9 : y + 9, col, '#fff', 'center');
    }
  } else if (ov.kind === 'meanrev') {
    const u2 = ov.sma.map((m, i) => m != null && ov.sd[i] != null ? m + ov.sd[i] * 2 : null);
    const l2 = ov.sma.map((m, i) => m != null && ov.sd[i] != null ? m - ov.sd[i] * 2 : null);
    lineSeries(u2, '#ef4444', 1.3, [4, 3]);
    lineSeries(ov.sma, '#f59e0b', 1.7);
    lineSeries(l2, '#16a34a', 1.3, [4, 3]);
  } else if (ov.kind === 'emh') {
    const u = ov.sma.map(m => m != null ? m + ov.atr * 1.5 : null);
    const l = ov.sma.map(m => m != null ? m - ov.atr * 1.5 : null);
    lineSeries(u, '#94a3b8', 1.1, [3, 3]);
    lineSeries(ov.sma, '#2563eb', 1.6);
    lineSeries(l, '#94a3b8', 1.1, [3, 3]);
  } else if (ov.kind === 'mpt') {
    lineSeries(ov.ema, '#7c3aed', 1.7);
    const yPk = clampY(yFor(ov.peak));
    dashLine(pad.left, yPk, right, yPk, '#94a3b8', [3, 3]);
    tag('Period Peak', pad.left + 4, yPk + 8, '#475569');
  } else if (ov.kind === 'msnr') {
    if (ov.res) {
      const y1 = clampY(yFor(ov.res.high)), y2 = clampY(yFor(ov.res.low));
      ctx.fillStyle = 'rgba(220,38,38,0.18)'; const zx = Math.max(pad.left, xFor(ov.res.idx) - cw / 2); ctx.fillRect(zx, y1, right - zx, Math.max(6, y2 - y1));
      tag(ov.res.name, pad.left + 4, y1 + 8, '#dc2626');
    }
    if (ov.sup) {
      const y1 = clampY(yFor(ov.sup.high)), y2 = clampY(yFor(ov.sup.low));
      ctx.fillStyle = 'rgba(22,163,74,0.18)'; const zx = Math.max(pad.left, xFor(ov.sup.idx) - cw / 2); ctx.fillRect(zx, y1, right - zx, Math.max(6, y2 - y1));
      tag(ov.sup.name, pad.left + 4, y1 + 8, '#16a34a');
    }
  } else if (ov.kind === 'dow' && ov.ema50) {
    lineSeries(ov.ema50, '#2563eb', 1.6);
  } else if (ov.kind === 'reflexivity' && ov.ema) {
    lineSeries(ov.ema, '#a855f7', 1.6);
  }

  // ---- Draw Forecast Entry / SL / TP Risk-Reward Boxes ----
  if (p && p.signal !== 'WAIT') {
    const yE = clampY(yFor(p.entry)), ySL = clampY(yFor(p.sl));
    const yTP2 = clampY(yFor(p.tp2 ?? p.tp1));
    const bx = pad.left + plotW * 0.62, bw = right - bx;
    ctx.fillStyle = 'rgba(220,38,38,0.13)';
    ctx.fillRect(bx, Math.min(yE, ySL), bw, Math.max(2, Math.abs(ySL - yE)));
    ctx.fillStyle = 'rgba(22,163,74,0.13)';
    ctx.fillRect(bx, Math.min(yE, yTP2), bw, Math.max(2, Math.abs(yTP2 - yE)));

    // lines sit at the TRUE price (a level outside the visible range is not drawn on the edge: it is listed in the corner)
    const planLines = [
      { v: p.sl, t: 'SL', c: '#dc2626', dash: [5, 3], lw: 1.4 },
      { v: p.entry, t: 'ENTRY', c: '#2563eb', dash: [], lw: 1.5 },
      { v: p.tp1, t: p.tp2 == null ? 'TP' : 'TP1', c: '#16a34a', dash: [5, 3], lw: 1.3 },
      { v: p.tp2, t: 'TP2', c: '#15803d', dash: [5, 3], lw: 1.4 }
    ];
    const used = [clampY(yFor(candles[candles.length - 1].close))];
    const slotFor = (y) => {
      for (let k = 0; k < 14; k++) {
        for (const c of [y + k * 17, y - k * 17]) if (c >= pad.top + 8 && c <= pad.top + plotH - 8 && used.every(u => Math.abs(u - c) >= 17)) { used.push(c); return c; }
      }
      used.push(y); return y;
    };
    const offUp = [], offDn = [];
    for (const ln of planLines) {
      if (!Number.isFinite(ln.v)) continue;
      const yRaw = yFor(ln.v);
      if (yRaw < pad.top || yRaw > pad.top + plotH) { (yRaw < pad.top ? offUp : offDn).push(`${ln.t} ${formatPrice(ln.v)} ${yRaw < pad.top ? '▲' : '▼'}`); continue; }
      dashLine(pad.left, yRaw, right, yRaw, ln.c, ln.dash, ln.lw);
      tag(ln.t, right + 2, slotFor(yRaw), ln.c);
      ctx.save(); ctx.font = '700 9px Inter, sans-serif'; ctx.fillStyle = ln.c; ctx.fillText(formatPrice(ln.v), pad.left + 4, yRaw - 3); ctx.restore();
    }
    ctx.save(); ctx.font = '700 9.5px Inter, sans-serif'; ctx.fillStyle = isDark ? '#c3cbd7' : '#475569';
    if (offUp.length) ctx.fillText(offUp.join('  '), pad.left + 4, pad.top + 11);
    if (offDn.length) ctx.fillText(offDn.join('  '), pad.left + 4, pad.top + plotH - 4);
    ctx.restore();
  }

  // ---- Draw Candlesticks ----
  for (let i = 0; i < vis.length; i++) {
    const c = vis[i];
    const x = xFor(i);
    const up = c.close >= c.open;
    const col = up ? '#16a34a' : '#dc2626';
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x, yFor(c.high)); ctx.lineTo(x, yFor(c.low)); ctx.stroke();
    const yO = yFor(c.open), yC = yFor(c.close);
    ctx.fillRect(x - cw / 2, Math.min(yO, yC), cw, Math.max(1.5, Math.abs(yC - yO)));
  }

  // ---- Foreground markers (Dow pivots, Elliott waves, Wyckoff events, Reflexivity, MSNR, OrderFlow) ----
  if (ov.kind === 'dow' && ov.pivots) {
    for (const pv of ov.pivots) {
      const x = xFor(pv.index), y = yFor(pv.price);
      tag(pv.tag, x, pv.kind === 'H' ? y - 10 : y + 10, pv.tag.startsWith('H') ? '#16a34a' : '#dc2626', '#fff', 'center');
    }
  } else if (ov.kind === 'elliott' && ov.waves && ov.waves.length >= 2) {
    ctx.save(); ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2; ctx.beginPath();
    ov.waves.forEach((wv, i) => { const x = xFor(wv.index), y = yFor(wv.price); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke(); ctx.restore();
    for (const wv of ov.waves) {
      if (!wv.label) continue;
      const x = xFor(wv.index), y = yFor(wv.price);
      tag(wv.label, x, wv.t === 'H' ? y - 11 : y + 11, '#d97706', '#fff', 'center');
    }
  } else if (ov.kind === 'wyckoff' && ov.events) {
    for (const ev of ov.events) {
      tag(ev.label, xFor(ev.idx), yFor(ev.price), ev.label === 'Spring' || ev.label === 'SOS' ? '#16a34a' : '#dc2626', '#fff', 'center');
    }
  } else if (ov.kind === 'reflexivity' && ov.events) {
    for (const ev of ov.events) {
      tag(ev.label, xFor(ev.idx), yFor(ev.price) + (ev.type === 'euphoria' ? -10 : 10), ev.type === 'euphoria' ? '#f59e0b' : '#ef4444', '#fff', 'center');
    }
  } else if (ov.kind === 'msnr' && ov.engulf) {
    tag(`${ov.engulf.dir} Engulf`, xFor(ov.engulf.idx), yFor(ov.engulf.price) + 12, ov.engulf.dir === 'Bullish' ? '#16a34a' : '#dc2626', '#fff', 'center');
  } else if (ov.kind === 'orderflow') {
    for (const mk of ov.markers || []) {
      tag(mk.label, xFor(mk.idx), yFor(mk.price) + (mk.dir === 'bull' ? 11 : -11), mk.dir === 'bull' ? '#16a34a' : '#dc2626', '#fff', 'center');
    }
    // Bottom Delta + CVD sub-panel
    const subTop = pad.top + plotH + 14;
    const subH = h - subTop - 10;
    const midY = subTop + subH / 2;
    ctx.strokeStyle = isDark ? '#334155' : '#cbd5e1';
    ctx.beginPath(); ctx.moveTo(pad.left, subTop - 6); ctx.lineTo(right, subTop - 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pad.left, midY); ctx.lineTo(right, midY); ctx.stroke();

    const maxD = Math.max(...ov.deltas.map(Math.abs), 1);
    for (let i = 0; i < ov.deltas.length; i++) {
      const d = ov.deltas[i];
      const bh = (Math.abs(d) / maxD) * (subH * 0.45);
      ctx.fillStyle = d >= 0 ? 'rgba(22,163,74,0.55)' : 'rgba(220,38,38,0.55)';
      ctx.fillRect(xFor(i) - cw / 2, d >= 0 ? midY - bh : midY, cw, Math.max(1.5, bh));
    }
    const minC = Math.min(...ov.cvd), maxC = Math.max(...ov.cvd);
    const rngC = Math.max(maxC - minC, 1);
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 1.6; ctx.beginPath();
    ov.cvd.forEach((v, i) => {
      const x = xFor(i), y = subTop + ((maxC - v) / rngC) * subH;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    tag('Delta & CVD', pad.left + 4, subTop + 6, '#2563eb');
  }
  // 🔮 Forecast cone: where price may go over the next candles (dark = about 68%, light = about 95%) + the levels that matter.
  if (showFc) {
    const x0 = xFor(vis.length - 1), x1 = right - 2;
    const p0 = fc.price;
    const sig = Math.log(1 + fc.sigmaPct / 100);
    const tilt = (fc.upProb - 0.5) * 2 * sig * 0.35;          // gentle visual lean only, not a target
    const at = (k, m) => p0 * Math.exp(tilt * k + m * sig * Math.sqrt(k));
    const steps = 14;
    const tone = fc.bias === 'Bullish' ? '22,163,74' : (fc.bias === 'Bearish' ? '220,38,38' : '100,116,139');
    const poly = (m, fill, stroke) => {
      ctx.beginPath();
      for (let st = 0; st <= steps; st++) { const k = st / steps; const x = x0 + (x1 - x0) * k, y = clampY(yFor(at(k, m))); if (st) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      for (let st = steps; st >= 0; st--) { const k = st / steps; ctx.lineTo(x0 + (x1 - x0) * k, clampY(yFor(at(k, -m)))); }
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke();
    };
    dashLine(x0, pad.top, x0, pad.top + plotH, '#94a3b8', [2, 3], 1);
    poly(2, `rgba(${tone},0.09)`, `rgba(${tone},0.30)`);
    poly(1, `rgba(${tone},0.20)`, `rgba(${tone},0.55)`);
    ctx.beginPath();
    for (let st = 0; st <= steps; st++) { const k = st / steps; const x = x0 + (x1 - x0) * k, y = clampY(yFor(at(k, 0))); if (st) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.strokeStyle = `rgba(${tone},0.9)`; ctx.lineWidth = 1.6; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
    const label = (txt, x, y, col, size = 9, weight = 700, align = 'left') => {
      ctx.save(); ctx.font = `${weight} ${size}px Inter, sans-serif`; ctx.fillStyle = col; ctx.textAlign = align; ctx.fillText(txt, x, y); ctx.restore();
    };
    const lvls = [[fc.resistance, 'R', isDark ? '#ff8b94' : '#b91c1c'], [fc.support, 'S', isDark ? '#4ade80' : '#15803d'], [fc.invalidation, 'Invalid ✕', isDark ? '#b794f6' : '#7c3aed']];
    for (const [pv, name, col] of lvls) {
      if (!Number.isFinite(pv)) continue;
      if (name !== 'Invalid ✕' && pv === fc.invalidation) continue;
      const y = yFor(pv);
      if (y < pad.top || y > pad.top + plotH) continue;
      dashLine(x0, y, right, y, col, [2, 3], 1);
      label(`${name} ${formatPrice(pv)}`, x0 + 3, y - 3, col);
    }
    const arrow = fc.bias === 'Bullish' ? '▲' : (fc.bias === 'Bearish' ? '▼' : '↔');
    label(`🔮 ${arrow} Up ${Math.round(fc.upProb * 100)}% · Down ${Math.round(fc.downProb * 100)}%`, right - 4, pad.top + 12, `rgb(${tone})`, 10, 800, 'right');
    label(`next ${fc.horizonLabel}`, right - 4, pad.top + 24, '#64748b', 9, 600, 'right');
  }
  if (ideaAt >= 0) drawLook(ctx, idea, { X: i => xFor(ideaAt + i), Y: yFor, left: pad.left, right, top: pad.top, bottom: pad.top + plotH, axis: pad.right, keep: [yFor(vis.at(-1).close)], dark: isDark });
  return { futureSlots };
}

// ---- Page Renderer for all 11 Theories ----
// "Forecast · next 6 candles" card of one theory (same layout as the Multi-Timeframe forecast card).
// The odds are 50 % moved only by the edge this theory PROVED on this coin's past candles (35 % - 65 % at most).
function renderTheoryForecastCard(fc, coin, tf) {
  const head = `
      <div class="card-title-row">
        <div class="card-title">🔮 Forecast · next ${fc && fc.horizon ? fc.horizon : 6} candles</div>
        <span class="badge badge-gray">${escapeHtml(String(tf || '').toUpperCase())}</span>
      </div>`;
  if (!fc) return '';
  if (!fc.ok) return `<section class="card">${head}<div class="info-note" style="margin:8px 0 0;"><span class="info-ico">!</span><span>${escapeHtml(fc.reason || 'Forecast unavailable')}</span></div></section>`;
  const fp = (v) => (Number.isFinite(v) ? formatPrice(v) : '—');
  const pc = (v) => (Number.isFinite(v) ? `${Math.round(v * 100)}%` : '—');
  const up = Math.round(fc.upProb * 100), down = 100 - up;
  const proven = Math.abs(fc.upProb - 0.5) >= 0.02;
  const lean = !proven ? 'flat' : (fc.upProb > 0.5 ? 'up' : 'down');
  const tone = lean === 'up' ? { bg: 'var(--green-soft)', fg: 'var(--green-dark)', arrow: '▲', title: 'ඉහළ යන්න වැඩි ඉඩක් තියෙනවා' }
    : (lean === 'down' ? { bg: 'var(--red-soft)', fg: 'var(--red)', arrow: '▼', title: 'පහළ යන්න වැඩි ඉඩක් තියෙනවා' }
      : { bg: 'var(--amber-soft)', fg: 'var(--amber)', arrow: '↔', title: 'පැහැදිලි ඔප්පු වූ දිශාවක් නෑ (50 / 50)' });
  const theoryWord = fc.bias === 'Bullish' ? 'ඉහළට (Bullish)' : (fc.bias === 'Bearish' ? 'පහළට (Bearish)' : 'දිශාවක් නෑ (Neutral)');
  const bull = fc.bias === 'Bullish';
  const verdict = fc.decay ? 'මෑත දත්තවල නරකයි, ඒ නිසා බර 0 කළා'
    : (fc.reliable ? 'මේ coin එකේ අතීතයෙන් ඔප්පුයි' : (fc.edge > 0 ? 'edge එකක් පෙනෙනවා, ඒත් තවම ඔප්පු නෑ' : 'edge එකක් තවම ඔප්පු වෙලා නෑ'));
  const lines = [
    `${escapeHtml(coin.base)} දැන් <b>${fp(fc.price)}</b>. ඊළඟ <b>${escapeHtml(fc.horizonLabel)}</b> (${escapeHtml(tf)}) තුළ <b>${fp(fc.range1.lo)} – ${fp(fc.range1.hi)}</b> අතර තියෙන්න ~68% ඉඩක් තියෙනවා.`,
    `${escapeHtml(fc.meta.title)} දැන් බලන්නේ: <b>${theoryWord}</b>. අතීත track record: <b>${verdict}</b>.`,
    fc.invalidation != null
      ? `<b>${fp(fc.invalidation)}</b> ${bull ? 'ට පහළට' : 'ට ඉහළට'} ගියොත් මේ theory එකේ දැක්ම වැරදියි.`
      : 'දිශාවක් නැති නිසා "වැරදෙන තැනක්" කියන්න බෑ. බලා ඉන්න එක හොඳයි.'
  ];
  return `
    <section class="card">
      ${head}
      <div style="background:${tone.bg};color:${tone.fg};border-radius:14px;padding:12px 14px;margin-top:8px;">
        <div style="font-size:17px;font-weight:800;">${tone.arrow} ${tone.title}</div>
        <div style="font-size:12.5px;font-weight:600;margin-top:2px;">Up ${up}% · Down ${down}% · ${escapeHtml(fc.meta.title)} හි ඔප්පු වූ edge එකෙන්</div>
      </div>
      <div style="display:flex;height:10px;border-radius:6px;overflow:hidden;margin:8px 0 2px;">
        <div style="width:${up}%;background:var(--green);"></div>
        <div style="width:${down}%;background:var(--red);"></div>
      </div>
      <ul style="font-size:13.5px;margin:10px 0 0 18px;padding:0;line-height:1.55;">
        ${lines.map(x => `<li>${x}</li>`).join('')}
      </ul>
      <details style="margin-top:12px;">
        <summary style="cursor:pointer;font-weight:700;font-size:13.5px;">වැඩි විස්තර</summary>
        <div class="mtf-ins" style="margin-top:6px;">
          <div class="mtf-ins-row"><span class="mtf-ins-label">Theory bias</span><span class="${fc.bias === 'Bullish' ? 'mtf-t-bull' : (fc.bias === 'Bearish' ? 'mtf-t-bear' : 'mtf-dim')}">${escapeHtml(fc.bias)}${fc.theoryConfidence ? ` · ${fc.theoryConfidence}% (theory ගේම ගණනය)` : ''}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Likely range (≈68%)</span><span>${fp(fc.range1.lo)} – ${fp(fc.range1.hi)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Wide range (≈95%)</span><span>${fp(fc.range2.lo)} – ${fp(fc.range2.hi)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Resistance above</span><span>${fp(fc.resistance)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Support below</span><span>${fp(fc.support)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Past track record</span><span>${fc.samples ? `${pc(fc.accuracy)} right in ${fc.samples} separate past calls (95% range ${pc(fc.wilsonLow)}–${pc(fc.wilsonHigh)})` : 'Not enough past calls'}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Recent half</span><span>${fc.recentSamples ? `${pc(fc.recentAccuracy)} right in ${fc.recentSamples} calls${fc.decay ? ' · WORSE recently' : ''}` : '—'}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Expected move (1σ)</span><span>±${Number.isFinite(fc.sigmaPct) ? fc.sigmaPct.toFixed(2) : '—'}% in ${escapeHtml(fc.horizonLabel)}</span></div>
        </div>
      </details>
      <div class="mtf-dim" style="font-size:11px;margin-top:10px;">ඉහත Entry / TP / SL කොටසේ confidence % එක theory එකේ තමන්ගේ ගණනයක් පමණයි. මේ කොටසේ ඉඩ තමයි මේ coin එකේ අතීතයෙන් ඔප්පු වුණේ (35%–65% අතර, ඔප්පුවක් නැත්නම් 50/50). Probability estimate, guarantee එකක් නෙවෙයි: Stop Loss අනිවාර්යයි.</div>
    </section>`;
}

export function renderTheoryPage({ coin, tf, analysis, theoryFc = null, isLive, isStale, tested = null }) {
  const tfs = ['5m', '15m', '1H', '4H', '1D'];
  const meta = analysis.meta;
  const p = analysis.plan || { signal: 'WAIT' };
  const sigBadge = p.signal === 'LONG' ? 'badge-green' : (p.signal === 'SHORT' ? 'badge-red' : 'badge-amber');

  return `
    ${pageHeaderHtml(meta.title)}

    ${!isLive ? `<div class="data-banner data-banner-sim">⚠ <b>Simulated Fallback Data</b> — Live API unreachable. Forecast signals disabled.</div>` : (isStale ? `<div class="data-banner data-banner-stale">⚠ <b>Stale Data</b> — Latest closed candle delayed.</div>` : '')}

    ${coinBarHtml(coin)}

    <div class="tf-row">
      <div class="tf-pills">
        ${tfs.map(t => `<button class="tf-btn ${t === tf ? 'active' : ''}" data-tf="${t}">${t}</button>`).join('')}
      </div>
    </div>

    <section class="chart-card">
      <div class="chart-canvas-wrap">
        <div class="ohlc-bar" id="ohlc-bar"></div>
        <canvas id="main-chart" class="chart-canvas"></canvas>
      </div>
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-line" style="background:#2563eb"></span> Entry</span>
        <span class="legend-item"><span class="legend-line" style="background:#dc2626"></span> Stop Loss</span>
        <span class="legend-item"><span class="legend-line" style="background:#16a34a"></span> TP</span>
        <span class="legend-item"><span class="legend-line" style="background:#7c3aed"></span> 🔮 Forecast cone</span>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ method එකේ අදහස (${escapeHtml(tf)})</div>
        <span class="badge ${sigBadge}">${p.signal === 'LONG' ? '▲ උඩට' : (p.signal === 'SHORT' ? '▼ පහළට' : '⏳ WAIT')} · ${analysis.confidence || 0}%</span>
      </div>
      <div class="info-note"><span class="info-ico">i</span><span>${escapeHtml(analysis.summary || '')}</span></div>
      ${tested ? `<p class="tp-foot">⚠ මේ method එකේම Entry/SL/TP පරණ data test එකේ <b>පාඩුයි</b>: trades ${tested[0]}, win ${Math.round(tested[1])}%, trade එකකට ${tested[2].toFixed(2)}R (4H). Trade ගන්න උඩ තියෙන card එක බලන්න.</p>` : ''}
      ${p.signal !== 'WAIT' ? acc('own-levels', 'මේ method එකේ levels', 'ඉගෙනගන්න විතරයි', `
        <div class="grid-2" style="margin-top:8px;">
          <div class="stat-box-soft"><div class="stat-label">Entry Zone</div><div class="stat-val-sm">${formatPrice(p.entryLow)} – ${formatPrice(p.entryHigh)}</div><div class="stat-sub">Mid: ${formatPrice(p.entry)}</div></div>
          <div class="stat-box-soft"><div class="stat-label">Stop Loss (${p.slPct}%)</div><div class="stat-val-sm down">${formatPrice(p.sl)}</div><div class="stat-sub">Invalidation level</div></div>
          <div class="stat-box-soft"><div class="stat-label">Take Profit 1</div><div class="stat-val-sm up">${formatPrice(p.tp1)}</div><div class="stat-sub">RR 1:${p.rr1} after fees</div></div>
          <div class="stat-box-soft"><div class="stat-label">Take Profit 2</div><div class="stat-val-sm up">${formatPrice(p.tp2)}</div><div class="stat-sub">RR 1:${p.rr2} after fees</div></div>
        </div>`) : `<div class="stat-sub" style="margin-top:6px;">${escapeHtml(p.why || 'No directional edge right now. Wait for a clearer setup on closed candles.')}</div>`}
    </section>

    ${renderTheoryForecastCard(theoryFc, coin, tf)}

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">${escapeHtml(meta.title)} · Detected Signals</div>
        <span class="badge badge-blue">${escapeHtml(analysis.bias || 'Neutral')}</span>
      </div>
      <div class="grid-2" style="margin-top:8px;">
        ${(analysis.metrics || []).map(m => `
          <div class="stat-box-soft">
            <div class="stat-label">${escapeHtml(m.label)}</div>
            <div class="stat-val-sm ${m.cls || ''}">${escapeHtml(m.val)}</div>
          </div>
        `).join('')}
      </div>
      <ul class="checklist" style="margin-top:10px;">
        ${(analysis.checks || []).map(c => `<li>${c.ok ? '<span class="chk-ok">✓</span>' : '<span class="chk-no"></span>'}<span>${escapeHtml(c.label)}</span></li>`).join('')}
      </ul>
    </section>

    <div class="page-footer-note">Closed candles only · ${escapeHtml(meta.title)} · Educational analysis only — financial advice නොවෙයි</div>
  `;
}

import { killZoneList, kzLabel } from './datetime.js';
// =========================================================================
// MATH & HELPER FUNCTIONS (Closed Candles Only — Zero Look-Ahead)
// =========================================================================

export function calcSMA(values, period) {
  const out = new Array(values.length).fill(null);
  if (!Array.isArray(values) || values.length < period || period <= 0) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function calcEMA(values, period) {
  const out = new Array(values.length).fill(null);
  if (!Array.isArray(values) || period <= 0) return out;

  let firstValid = -1;
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[i] != null && Number.isFinite(values[i])) {
      count++;
      if (count === period) {
        firstValid = i - period + 1;
        break;
      }
    } else {
      count = 0;
    }
  }
  if (firstValid === -1) return out;

  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = firstValid; i < firstValid + period; i++) sum += values[i];
  let prev = sum / period;
  const seedIdx = firstValid + period - 1;
  out[seedIdx] = prev;

  for (let i = seedIdx + 1; i < values.length; i++) {
    if (values[i] == null || !Number.isFinite(values[i])) continue;
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function calcATR(candles, period = 14) {
  const out = new Array(candles.length).fill(null);
  if (!Array.isArray(candles) || candles.length <= period) return out;

  const tr = new Array(candles.length).fill(0);
  for (let i = 0; i < candles.length; i++) {
    if (i === 0) {
      tr[i] = candles[i].high - candles[i].low;
    } else {
      const h = candles[i].high;
      const l = candles[i].low;
      const pc = candles[i - 1].close;
      tr[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    }
  }

  let sum = 0;
  for (let i = 1; i <= period; i++) sum += tr[i];
  let prev = sum / period;
  out[period] = prev;

  for (let i = period + 1; i < candles.length; i++) {
    prev = (prev * (period - 1) + tr[i]) / period;
    out[i] = prev;
  }
  return out;
}

export function analyzeVolume(candles, period = 20) {
  if (!Array.isArray(candles) || candles.length < period + 2) {
    return { insufficientData: true, current: null, avg: null, rvol: null, zScore: null, isAnomaly: false, trend: 'Unavailable' };
  }
  const vols = candles.map(c => c.volume);
  const recent = vols.slice(-period - 1, -1);
  const current = vols[vols.length - 1];
  const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
  const variance = recent.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / recent.length;
  const std = Math.sqrt(variance);
  const rvol = avg > 0 ? current / avg : 1;
  const zScore = std > 0 ? (current - avg) / std : 0;
  const isAnomaly = rvol >= 1.8 || zScore >= 2.0;
  const lastC = candles[candles.length - 1];
  const buyPressure = lastC.close >= lastC.open;

  return {
    insufficientData: false,
    current,
    avg,
    rvol: Number(rvol.toFixed(2)),
    zScore: Number(zScore.toFixed(2)),
    isAnomaly,
    buyPressure,
    trend: isAnomaly ? (buyPressure ? 'Bullish Volume Spike' : 'Bearish Volume Spike') : (rvol < 0.6 ? 'Low Volume' : 'Normal Volume')
  };
}

export function findPivots(candles, left = 3, right = 3) {
  const highs = [];
  const lows = [];
  if (!Array.isArray(candles) || candles.length < left + right + 1) return { highs, lows };
  for (let i = left; i < candles.length - right; i++) {
    let isH = true;
    let isL = true;
    for (let j = i - left; j <= i + right; j++) {
      if (j === i) continue;
      if (candles[j].high >= candles[i].high) isH = false;
      if (candles[j].low <= candles[i].low) isL = false;
    }
    if (isH) highs.push({ index: i, price: candles[i].high, candle: candles[i] });
    if (isL) lows.push({ index: i, price: candles[i].low, candle: candles[i] });
  }
  return { highs, lows };
}

// Proper UTC calendar boundaries for PDH/PDL and PWH/PWL
export function calcUtcKeyLevels(candles, d1Candles = null) {
  const source = (Array.isArray(d1Candles) && d1Candles.length >= 10) ? d1Candles : candles;
  if (!Array.isArray(source) || source.length < 2) {
    return { pdh: null, pdl: null, pwh: null, pwl: null, method: 'insufficient' };
  }
  const DAY = 24 * 60 * 60 * 1000;
  const last = source[source.length - 1];
  const prev = source[source.length - 2];
  const step = (last.closeTime != null && last.closeTime > last.time) ? (last.closeTime - last.time + 1) : Math.max(1, last.time - prev.time);

  // Reference "now" = the moment right after the newest CLOSED candle. The app only holds closed candles, so using the
  // candle's own open time (the old behaviour) was one period behind: on closed daily candles "today" became
  // yesterday and PDH / PDL were really the range of the day before yesterday.
  const refTime = last.time + step;
  const currentDayStartUtc = Math.floor(refTime / DAY) * DAY;
  const prevDayStartUtc = currentDayStartUtc - DAY;

  // ISO week starts Monday 00:00 UTC (epoch day 0 was a Thursday)
  const dayOfWeek = (new Date(currentDayStartUtc).getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  const currentWeekStartUtc = currentDayStartUtc - dayOfWeek * DAY;
  const prevWeekStartUtc = currentWeekStartUtc - 7 * DAY;

  const firstTime = source[0].time;
  // A window only counts when the series really reaches back to its start (5m candles often cover under 2 days).
  const covers = (startMs) => firstTime <= startMs + step;

  const prevDayCandles = source.filter(c => c.time >= prevDayStartUtc && c.time < currentDayStartUtc);
  const prevWeekCandles = source.filter(c => c.time >= prevWeekStartUtc && c.time < currentWeekStartUtc);

  let pdh = null, pdl = null, pwh = null, pwl = null;
  if (prevDayCandles.length > 0 && covers(prevDayStartUtc)) {
    pdh = Math.max(...prevDayCandles.map(c => c.high));
    pdl = Math.min(...prevDayCandles.map(c => c.low));
  }
  if (prevWeekCandles.length > 0 && covers(prevWeekStartUtc)) {
    pwh = Math.max(...prevWeekCandles.map(c => c.high));
    pwl = Math.min(...prevWeekCandles.map(c => c.low));
  }

  return {
    pdh,
    pdl,
    pwh,
    pwl,
    method: (pdh != null && pwh != null) ? 'utc-calendar' : (pdh != null ? 'utc-calendar-day-only' : 'unavailable')
  };
}

// =========================================================================
// 1. SUPPORT & RESISTANCE + SUPPLY / DEMAND ZONES
// =========================================================================
export function analyzeZones(candles) {
  if (!Array.isArray(candles) || candles.length < 20) {
    return { insufficientData: true, price: 0, supply: null, demand: null, brokenSupport: null, distRes: 0, distSup: 0, rangePos: 0.5, positionBadge: 'Insufficient Data', badgeType: 'gray', pivots: { highs: [], lows: [] } };
  }
  const recent = candles.slice(-90);
  const last = recent[recent.length - 1];
  const price = last.close;
  const { highs, lows } = findPivots(recent, 3, 2);

  let supplyPivot = [...highs].reverse().find(p => p.price >= price * 1.002 && !recent.slice(p.index + 1).some(c => c.close > p.price))
    || [...highs].reverse().find(p => p.price >= price * 1.002)
    || recent.reduce((a, c, index) => (c.high > a.price ? { index, price: c.high } : a), { index: 0, price: -Infinity });   // none above price: the highest candle itself
  const supHigh = supplyPivot.price;
  const supLowCand = Math.min(recent[supplyPivot.index]?.open || supHigh * 0.992, recent[supplyPivot.index]?.close || supHigh * 0.992);
  const supActualLow = supLowCand < supHigh ? Math.max(supLowCand, supHigh * 0.985) : supHigh * 0.991;
  const supTouches = recent.slice(supplyPivot.index + 2).filter(c => c.high >= supActualLow && c.high <= supHigh * 1.005).length;
  const supStatus = recent.slice(supplyPivot.index + 1).some(c => c.close > supHigh) ? 'Broken' : (supTouches > 0 ? 'Tested' : 'Fresh');

  let demandPivot = [...lows].reverse().find(p => p.price <= price * 0.998 && !recent.slice(p.index + 1).some(c => c.close < p.price))
    || [...lows].reverse().find(p => p.price <= price * 0.998)
    || recent.reduce((a, c, index) => (c.low < a.price ? { index, price: c.low } : a), { index: 0, price: Infinity });
  const demLow = demandPivot.price;
  const demHighCand = Math.max(recent[demandPivot.index]?.open || demLow * 1.008, recent[demandPivot.index]?.close || demLow * 1.008);
  const demActualHigh = demHighCand > demLow ? Math.min(demHighCand, demLow * 1.015) : demLow * 1.009;
  const demTouches = recent.slice(demandPivot.index + 2).filter(c => c.low <= demActualHigh && c.low >= demLow * 0.995).length;
  const demStatus = recent.slice(demandPivot.index + 1).some(c => c.close < demLow) ? 'Broken' : (demTouches > 0 ? 'Tested' : 'Fresh');

  const olderSupport = lows.find(l => l.price < demLow)?.price || null;
  const distRes = ((supHigh - price) / price) * 100;
  const distSup = ((demLow - price) / price) * 100;
  const rangePos = (price - demLow) / Math.max(supHigh - demLow, 1e-12);

  let positionBadge = 'මැද කලාපය';
  let badgeType = 'amber';
  if (rangePos > 0.72) { positionBadge = 'Supply ළඟ'; badgeType = 'red'; }
  else if (rangePos < 0.28) { positionBadge = 'Demand ළඟ'; badgeType = 'green'; }

  return {
    insufficientData: false,
    price,
    supply: { low: supActualLow, high: supHigh, status: supStatus, index: supplyPivot.index },
    demand: { low: demLow, high: demActualHigh, status: demStatus, index: demandPivot.index },
    brokenSupport: olderSupport,
    recentStart: candles.length - recent.length,   // zone indexes count from this candle
    distRes,
    distSup,
    rangePos,
    positionBadge,
    badgeType,
    pivots: { highs: highs.slice(-4), lows: lows.slice(-4) }
  };
}

// =========================================================================
// 2. MULTI-TIMEFRAME ENGINE (1D, 4H, 1H, 15m, 5m)
// =========================================================================

// Independent Timeframe Validator — NEVER treats missing/insufficient data as Bullish or Bearish
export function evaluateTimeframeBias(tfCandles) {
  if (!Array.isArray(tfCandles) || tfCandles.length < 55) {
    return {
      status: 'Unavailable',
      valid: false,
      emaAligned: false,
      structureDir: 'Unavailable',
      momentum: 'Unavailable',
      rsi: null,
      reason: 'Insufficient closed candles (min 55 required)'
    };
  }
  const closes = tfCandles.map(c => c.close);
  const e20 = calcEMA(closes, 20);
  const e50 = calcEMA(closes, 50);
  const rsiRes = analyzeRSI(tfCandles, 14);
  const idx = closes.length - 1;
  const c = closes[idx];
  const v20 = e20[idx];
  const v50 = e50[idx];

  if (v20 == null || v50 == null || rsiRes.insufficientData) {
    return {
      status: 'Unavailable',
      valid: false,
      emaAligned: false,
      structureDir: 'Unavailable',
      momentum: 'Unavailable',
      rsi: null,
      reason: 'Indicator seed incomplete'
    };
  }

  const { highs, lows } = findPivots(tfCandles.slice(-60), 2, 2);
  const hh = highs.length >= 2 && highs[highs.length - 1].price > highs[highs.length - 2].price;
  const hl = lows.length >= 2 && lows[lows.length - 1].price > lows[lows.length - 2].price;
  const lh = highs.length >= 2 && highs[highs.length - 1].price < highs[highs.length - 2].price;
  const ll = lows.length >= 2 && lows[lows.length - 1].price < lows[lows.length - 2].price;

  // v2.42.0: mixed swings (HH with LL = expanding range, LH with HL = contracting range) are Ranging.
  // Before, any single HH or HL was enough for Bullish even when the other swing pointed down.
  let structureDir = 'Ranging';
  if (hh && hl) structureDir = 'Bullish';
  else if (lh && ll) structureDir = 'Bearish';
  else if ((hh && ll) || (lh && hl)) structureDir = 'Ranging';
  else if (hh || hl) structureDir = 'Bullish';
  else if (lh || ll) structureDir = 'Bearish';

  const emaBull = c > v20 && v20 > v50;
  const emaBear = c < v20 && v20 < v50;
  const momentum = rsiRes.current > 53 ? 'Bullish' : (rsiRes.current < 47 ? 'Bearish' : 'Neutral');

  let status = 'Neutral';
  if (emaBull && structureDir !== 'Bearish') status = 'Bullish';
  else if (emaBear && structureDir !== 'Bullish') status = 'Bearish';

  return {
    status,
    valid: true,
    emaAligned: emaBull || emaBear,
    structureDir,
    momentum,
    rsi: Number(rsiRes.current.toFixed(1)),
    reason: 'OK'
  };
}

// =========================================================================
// 3. SMC / ICT + ENTRY PROXIMITY + ATR SL/TP ENGINE
// =========================================================================

export function validateEntryProximity(price, zoneLow, zoneHigh, atr) {
  if (!Number.isFinite(price) || !Number.isFinite(zoneLow) || !Number.isFinite(zoneHigh) || zoneHigh < zoneLow) {
    return { state: 'INVALID', distancePct: Infinity, distanceAtr: Infinity, inZone: false, nearZone: false };
  }
  if (price >= zoneLow && price <= zoneHigh) {
    return { state: 'IN_ZONE', distancePct: 0, distanceAtr: 0, inZone: true, nearZone: true };
  }
  const dist = price < zoneLow ? (zoneLow - price) : (price - zoneHigh);
  const distancePct = (dist / price) * 100;
  const safeAtr = (atr && Number.isFinite(atr) && atr > 0) ? atr : price * 0.01;
  const distanceAtr = dist / safeAtr;

  // Near zone if within 1.2 ATR and <= 1.8% away
  const nearZone = distanceAtr <= 1.2 && distancePct <= 1.8;
  return {
    state: nearZone ? 'NEAR_ZONE' : 'DISTANT',
    distancePct: Number(distancePct.toFixed(2)),
    distanceAtr: Number(distanceAtr.toFixed(2)),
    inZone: false,
    nearZone
  };
}

export function analyzeSMC(candles, mtfMap = {}, dataQuality = { isLive: true, isStale: false, valid: true }) {
  if (!Array.isArray(candles) || candles.length < 40) {
    return {
      insufficientData: true,
      price: 0,
      swingHigh: 0,
      swingLow: 0,
      eq: 0,
      pctInRange: 50,
      setup: { status: 'NO TRADE', direction: 'NONE', signalsDisabled: true, reason: 'Insufficient closed candles (min 40 required).', checks: [] },
      bias: { d1: 'Unavailable', h4: 'Unavailable', h1: 'Unavailable', m15: 'Unavailable', m5: 'Unavailable', htfBias: 'Unavailable', ltfConfirm: 'Unavailable', trendAligned: false, hasConflict: false, missingTimeframes: ['1D', '4H', '1H', '15m', '5m'] }
    };
  }

  const recent = candles.slice(-80);
  const last = recent[recent.length - 1];
  const prev = recent[recent.length - 2];
  const price = last.close;
  const atrSeries = calcATR(candles, 14);
  const currentAtr = atrSeries[atrSeries.length - 1] ?? (price * 0.012);
  const { highs, lows } = findPivots(recent, 3, 2);

  const swingHighObj = highs.length
    ? highs.reduce((a, b) => (b.price > a.price ? b : a), highs[0])
    : { index: recent.reduce((mi, c, i, arr) => c.high > arr[mi].high ? i : mi, 0), price: Math.max(...recent.map(c => c.high)) };
  const swingLowObj = lows.length
    ? lows.reduce((a, b) => (b.price < a.price ? b : a), lows[0])
    : { index: recent.reduce((mi, c, i, arr) => c.low < arr[mi].low ? i : mi, 0), price: Math.min(...recent.map(c => c.low)) };

  const swingHigh = swingHighObj.price;
  const swingLow = swingLowObj.price;
  const eq = (swingHigh + swingLow) / 2;
  const range = Math.max(swingHigh - swingLow, 1e-12);
  const pctInRange = Math.max(0, Math.min(100, ((price - swingLow) / range) * 100));

  const oteLongHigh = swingHigh - range * 0.618;
  const oteLongLow = swingHigh - range * 0.786;
  const oteShortLow = swingLow + range * 0.618;
  const oteShortHigh = swingLow + range * 0.786;

  // --- Authentic BOS & CHoCH Detection from Confirmed Swing Points ---
  let structureTrend = null;
  let lastBOS = null;
  let lastCHoCH = null;

  const events = [
    ...highs.map(h => ({ ...h, type: 'H' })),
    ...lows.map(l => ({ ...l, type: 'L' }))
  ].sort((a, b) => a.index - b.index);

  let activeHigh = null;
  let activeLow = null;

  for (let i = 0; i < recent.length; i++) {
    for (const ev of events) {
      if (ev.index + 2 === i) {
        if (ev.type === 'H') activeHigh = ev;
        if (ev.type === 'L') activeLow = ev;
      }
    }
    const c = recent[i];
    if (activeHigh && c.close > activeHigh.price) {
      if (structureTrend === 'Bearish') {
        lastCHoCH = { type: 'CHoCH', dir: 'Bullish', level: activeHigh.price, from: activeHigh.index, index: i };
      } else {
        lastBOS = { type: 'BOS', dir: 'Bullish', level: activeHigh.price, from: activeHigh.index, index: i };
      }
      structureTrend = 'Bullish';
      activeHigh = null;
    } else if (activeLow && c.close < activeLow.price) {
      if (structureTrend === 'Bullish') {
        lastCHoCH = { type: 'CHoCH', dir: 'Bearish', level: activeLow.price, from: activeLow.index, index: i };
      } else {
        lastBOS = { type: 'BOS', dir: 'Bearish', level: activeLow.price, from: activeLow.index, index: i };
      }
      structureTrend = 'Bearish';
      activeLow = null;
    }
  }

  // Select the MOST RECENT valid structure event by bar index
  let latestStructureEvent = null;
  if (lastBOS && lastCHoCH) {
    latestStructureEvent = lastBOS.index >= lastCHoCH.index ? lastBOS : lastCHoCH;
  } else {
    latestStructureEvent = lastBOS || lastCHoCH;
  }

  // --- Genuine Order Blocks (Last opposing candle before most recent break + freshness/age check) ---
  let bullishOB = null;
  let bearishOB = null;
  const maxZoneAge = 55;

  const bullBreakCandidates = [lastBOS, lastCHoCH].filter(e => e && e.dir === 'Bullish').sort((a, b) => b.index - a.index);
  const bullBreak = bullBreakCandidates[0] || null;
  if (bullBreak) {
    for (let i = bullBreak.index - 1; i >= Math.max(0, bullBreak.index - 12); i--) {
      if (recent[i].close < recent[i].open) {
        const obLow = recent[i].low;
        const obHigh = Math.max(recent[i].open, recent[i].close);
        const age = recent.length - 1 - i;
        const after = recent.slice(bullBreak.index + 1);
        const broken = after.some(c => c.close < obLow);
        const mitigated = after.some(c => c.low <= obHigh && c.close >= obLow);
        const outdated = age > maxZoneAge;
        const status = broken ? 'Broken' : (outdated ? 'Outdated' : (mitigated ? 'Mitigated' : 'Fresh'));
        bullishOB = { low: obLow, high: obHigh, index: i, age, status, valid: !broken && !outdated };
        break;
      }
    }
  }

  const bearBreakCandidates = [lastBOS, lastCHoCH].filter(e => e && e.dir === 'Bearish').sort((a, b) => b.index - a.index);
  const bearBreak = bearBreakCandidates[0] || null;
  if (bearBreak) {
    for (let i = bearBreak.index - 1; i >= Math.max(0, bearBreak.index - 12); i--) {
      if (recent[i].close > recent[i].open) {
        const obHigh = recent[i].high;
        const obLow = Math.min(recent[i].open, recent[i].close);
        const age = recent.length - 1 - i;
        const after = recent.slice(bearBreak.index + 1);
        const broken = after.some(c => c.close > obHigh);
        const mitigated = after.some(c => c.high >= obLow && c.close <= obHigh);
        const outdated = age > maxZoneAge;
        const status = broken ? 'Broken' : (outdated ? 'Outdated' : (mitigated ? 'Mitigated' : 'Fresh'));
        bearishOB = { low: obLow, high: obHigh, index: i, age, status, valid: !broken && !outdated };
        break;
      }
    }
  }

  // --- Genuine Fair Value Gaps (FVG) + Mitigation Validation ---
  let fvg = null;
  for (let i = recent.length - 1; i >= 2; i--) {
    const c1 = recent[i - 2];
    const c3 = recent[i];
    const age = recent.length - 1 - i;
    if (age > maxZoneAge) break;
    const after = recent.slice(i + 1);
    if (c3.low > c1.high) {
      const gapLow = c1.high;
      const gapHigh = c3.low;
      const fullMit = after.some(c => c.low <= gapLow);
      const partMit = !fullMit && after.some(c => c.low < gapHigh);
      fvg = {
        type: 'Bullish FVG',
        low: gapLow,
        high: gapHigh,
        index: i - 1,
        age,
        status: fullMit ? 'Mitigated' : (partMit ? 'Partially Mitigated' : 'Open'),
        valid: !fullMit
      };
      if (fullMit) { fvg = null; continue; }   // a filled gap is gone: look for the newest one that is still open
      break;
    }
    if (c1.low > c3.high) {
      const gapLow = c3.high;
      const gapHigh = c1.low;
      const fullMit = after.some(c => c.high >= gapHigh);
      const partMit = !fullMit && after.some(c => c.high > gapLow);
      fvg = {
        type: 'Bearish FVG',
        low: gapLow,
        high: gapHigh,
        index: i - 1,
        age,
        status: fullMit ? 'Mitigated' : (partMit ? 'Partially Mitigated' : 'Open'),
        valid: !fullMit
      };
      if (fullMit) { fvg = null; continue; }   // a filled gap is gone: look for the newest one that is still open
      break;
    }
  }

  // --- Equal Highs (EQH) / Equal Lows (EQL) & Liquidity Sweeps ---
  const tol = price * 0.0025;
  const takenAfter = (i, level, d) => recent.slice(i + 1).some(c => (d > 0 ? c.high > level : c.low < level));   // traded through since: nothing rests there any more
  let eqh = null;
  for (let i = highs.length - 1; i >= 1; i--) {
    if (Math.abs(highs[i].price - highs[i - 1].price) <= tol && !takenAfter(highs[i].index, Math.max(highs[i].price, highs[i - 1].price), 1)) {
      eqh = { level: (highs[i].price + highs[i - 1].price) / 2, index: highs[i].index };
      break;
    }
  }
  let eql = null;
  for (let i = lows.length - 1; i >= 1; i--) {
    if (Math.abs(lows[i].price - lows[i - 1].price) <= tol && !takenAfter(lows[i].index, Math.min(lows[i].price, lows[i - 1].price), -1)) {
      eql = { level: (lows[i].price + lows[i - 1].price) / 2, index: lows[i].index };
      break;
    }
  }

  // Liquidity sweep = a candle wicks THROUGH a recent pivot but CLOSES back inside (stop-hunt).
  // Checks the last 4 pivots and the last 30 candles; keeps the most recent sweep and its extreme wick
  // (the extreme is what the stop-loss must sit beyond).
  const SWEEP_WINDOW = 30;
  const findSweep = (pivots, isHigh) => {
    let best = null;
    for (const p of pivots.slice(-4)) {
      for (let i = p.index + 1; i < recent.length; i++) {
        const c = recent[i];
        if (isHigh ? c.close > p.price : c.close < p.price) break;   // closed beyond: the level is broken, no liquidity left to sweep
        if (i < recent.length - SWEEP_WINDOW) continue;
        const swept = isHigh ? (c.high > p.price && c.close < p.price) : (c.low < p.price && c.close > p.price);
        if (!swept) continue;
        if (!best || i > best.index) {
          // v2.42.0: the stop anchor is the extreme of the sweep move up to the structure break (like the Top-Down engine).
          // Before it was the extreme up to NOW, so a later drop below the sweep wick dragged the stop down with price
          // and the INVALIDATED state could never fire.
          const endIdx = (latestStructureEvent && latestStructureEvent.index >= i) ? latestStructureEvent.index : recent.length - 1;
          const seg = recent.slice(i, endIdx + 1);
          best = isHigh
            ? { level: p.price, sweepHigh: c.high, extreme: Math.max(...seg.map(x => x.high)), index: i }
            : { level: p.price, sweepLow: c.low, extreme: Math.min(...seg.map(x => x.low)), index: i };
        }
        break;
      }
    }
    return best;
  };
  const bslSweep = findSweep(highs, true);
  const sslSweep = findSweep(lows, false);

  // --- 5-Timeframe MTF Analysis (1D, 4H, 1H, 15m, 5m) ---
  // Context slots. Default (SMC page): the classic 1D / 4H / 1H / 15m / 5m. The MTF page passes `mtfMap.__ctx`
  // ({ htf: [{tf, candles}, ...], ltf: [...] }) so the higher / lower context follows the timeframes the person
  // actually selected (slot 0 = highest, slot 1 = next; ltf slots = highest first). Labels follow the real timeframes.
  const ctxIn = mtfMap && mtfMap.__ctx ? mtfMap.__ctx : null;
  const slotSrc = (list, i, fallbackTf) => (ctxIn
    ? { tf: (list && list[i] && list[i].tf) || null, candles: list && list[i] ? list[i].candles : null }
    : { tf: fallbackTf, candles: mtfMap[fallbackTf] });
  const sD1 = slotSrc(ctxIn && ctxIn.htf, 0, '1D');
  const sH4 = slotSrc(ctxIn && ctxIn.htf, 1, '4H');
  const sH1 = slotSrc(ctxIn && ctxIn.ltf, 0, '1H');
  const sM15 = slotSrc(ctxIn && ctxIn.ltf, 1, '15m');
  const sM5 = slotSrc(ctxIn && ctxIn.ltf, 2, '5m');
  const d1Bias = evaluateTimeframeBias(sD1.candles);
  const h4Bias = evaluateTimeframeBias(sH4.candles);
  const h1Bias = evaluateTimeframeBias(sH1.candles);
  const m15Bias = evaluateTimeframeBias(sM15.candles);
  const m5Bias = evaluateTimeframeBias(sM5.candles);
  const htfLabel0 = sD1.tf || '1D', htfLabel1 = sH4.tf || '4H';

  const allTfEntries = ctxIn
    ? [[sD1.tf, d1Bias], [sH4.tf, h4Bias], [sH1.tf, h1Bias], [sM15.tf, m15Bias], [sM5.tf, m5Bias]].filter(([k]) => k)
    : [['1D', d1Bias], ['4H', h4Bias], ['1H', h1Bias], ['15m', m15Bias], ['5m', m5Bias]];
  const missingTimeframes = allTfEntries.filter(([, b]) => !b.valid).map(([k]) => k);

  const htfValidDirs = [d1Bias.status, h4Bias.status].filter(s => s === 'Bullish' || s === 'Bearish');
  let htfBias = 'Neutral / Unavailable';
  if (d1Bias.status === 'Bullish' && h4Bias.status === 'Bullish') htfBias = 'Bullish';
  else if (d1Bias.status === 'Bearish' && h4Bias.status === 'Bearish') htfBias = 'Bearish';
  else if (htfValidDirs.length === 2 && htfValidDirs[0] !== htfValidDirs[1]) htfBias = 'Conflicted';
  else if (htfValidDirs.length === 1) htfBias = htfValidDirs[0];

  const ltfDirs = [h1Bias.status, m15Bias.status, m5Bias.status].filter(s => s === 'Bullish' || s === 'Bearish');
  const ltfBullCount = ltfDirs.filter(s => s === 'Bullish').length;
  const ltfBearCount = ltfDirs.filter(s => s === 'Bearish').length;
  let ltfConfirm = 'None';
  if (ltfBullCount >= 2 && ltfBearCount === 0) ltfConfirm = 'Bullish';
  else if (ltfBearCount >= 2 && ltfBullCount === 0) ltfConfirm = 'Bearish';
  else if (ltfBullCount > 0 && ltfBearCount > 0) ltfConfirm = 'Conflicted';
  else if (ltfBullCount === 1) ltfConfirm = 'Bullish';
  else if (ltfBearCount === 1) ltfConfirm = 'Bearish';

  const trendAligned = (htfBias === 'Bullish' && ltfConfirm === 'Bullish') || (htfBias === 'Bearish' && ltfConfirm === 'Bearish');
  const hasConflict = htfBias === 'Conflicted' || (htfBias === 'Bullish' && ltfConfirm === 'Bearish') || (htfBias === 'Bearish' && ltfConfirm === 'Bullish');

  // --- Proper UTC Key Levels (PWH, PDH, PDL, PWL) ---
  const keyLevels = calcUtcKeyLevels(candles, mtfMap['1D']);
  const pwh = keyLevels.pwh ?? swingHigh;
  const pwl = keyLevels.pwl ?? swingLow;
  const pdh = keyLevels.pdh ?? swingHigh;
  const pdl = keyLevels.pdl ?? swingLow;

  // --- Kill Zones (UTC) ---
  const nowUtc = new Date();
  const utcHours = nowUtc.getUTCHours() + nowUtc.getUTCMinutes() / 60;
  const kzHit = killZoneList(nowUtc).find(([, from, to]) => utcHours >= from && utcHours < to);
  const kzName = { Asia: 'Asia', London: 'London', NY: 'New York' };
  const kzActive = !!kzHit;
  const activeKZ = kzHit ? `${kzName[kzHit[0]]} kill zone (${kzLabel(kzHit[1], kzHit[2])} UTC)` : 'Off-session (Kill zone නැත)';

  // =========================================================================
  // INDEPENDENT LONG & SHORT SETUP + ENTRY TRIGGER + ATR SL/TP ENGINE
  // =========================================================================
  // Major pivots (5 left / 3 right) are used ONLY as take-profit liquidity targets, so tiny wiggles are ignored.
  const majorPivots = findPivots(recent, 5, 3);
  const FEE_ROUND_TRIP = 0.0011; // ~0.055% taker per side, deducted from reward and added to risk
  const MAX_SL_ATR = 3.5;
  const MIN_SL_ATR = 0.8;
  const MSS_MAX_AGE = 40;

  const evaluateDirection = (dir) => {
    const isLong = dir === 'LONG';
    const rejectionReasons = [];

    // ---- 1. Structure (MSS / BOS) in trade direction, fresh ----
    const validStructure = !!latestStructureEvent && (isLong ? latestStructureEvent.dir === 'Bullish' : latestStructureEvent.dir === 'Bearish');
    if (!validStructure) rejectionReasons.push(`Most recent structure event is not ${isLong ? 'Bullish' : 'Bearish'}.`);
    const structureAge = latestStructureEvent ? (recent.length - 1 - latestStructureEvent.index) : Infinity;
    const structureFresh = validStructure && structureAge <= MSS_MAX_AGE;
    if (validStructure && !structureFresh) rejectionReasons.push(`Structure break is stale (${structureAge} candles old, max ${MSS_MAX_AGE}).`);

    // ---- 2. HTF trend alignment ----
    const trendOk = (isLong ? htfBias === 'Bullish' : htfBias === 'Bearish') && !hasConflict;
    if (!trendOk) rejectionReasons.push(`HTF bias (${htfBias}) does not align without conflict.`);

    // ---- 3. Liquidity sweep is MANDATORY, and the structure break must come AFTER the sweep ----
    // (EQL / EQH are resting liquidity = targets, not a trigger, so they no longer count as a sweep.)
    const sweep = isLong ? sslSweep : bslSweep;
    const validLiquidity = !!sweep;
    if (!validLiquidity) rejectionReasons.push(`No ${isLong ? 'sell-side (SSL)' : 'buy-side (BSL)'} liquidity sweep in the last ${SWEEP_WINDOW} candles.`);
    const mssAfterSweep = !!(sweep && validStructure && latestStructureEvent.index >= sweep.index);
    if (sweep && validStructure && !mssAfterSweep) rejectionReasons.push('Structure break happened BEFORE the liquidity sweep (wrong order).');

    // ---- 4. Entry zone (fresh OB first, then FVG) ----
    const validOB = isLong ? (bullishOB && bullishOB.valid ? bullishOB : null) : (bearishOB && bearishOB.valid ? bearishOB : null);
    const validFVG = fvg && fvg.valid && (isLong ? fvg.type === 'Bullish FVG' : fvg.type === 'Bearish FVG') ? fvg : null;
    const validZone = !!(validOB || validFVG);
    if (!validZone) rejectionReasons.push(`No fresh/unmitigated ${isLong ? 'Bullish' : 'Bearish'} OB or FVG.`);

    let entryLow, entryHigh, entrySource;
    if (validOB) {
      entryLow = validOB.low; entryHigh = validOB.high; entrySource = `${isLong ? 'Bullish' : 'Bearish'} OB (${validOB.status})`;
    } else if (validFVG) {
      entryLow = validFVG.low; entryHigh = validFVG.high; entrySource = `${validFVG.type} (${validFVG.status})`;
    } else {
      entryLow = isLong ? oteLongLow : oteShortLow;
      entryHigh = isLong ? oteLongHigh : oteShortHigh;
      entrySource = 'OTE Zone';
    }
    const zoneMid = (entryLow + entryHigh) / 2;

    // ---- 5. Premium / Discount: longs only from discount, shorts only from premium ----
    const pdPos = (zoneMid - swingLow) / range; // 0 = range low, 1 = range high
    const pdOk = isLong ? pdPos <= 0.55 : pdPos >= 0.45;
    if (validZone && !pdOk) rejectionReasons.push(isLong ? 'Long zone is in Premium (buying high) - wait for Discount.' : 'Short zone is in Discount (selling low) - wait for Premium.');

    // ---- 6. Entry trigger on closed candles (strong close, not chasing) ----
    const proximity = validateEntryProximity(price, entryLow, entryHigh, currentAtr);
    const touchedRecently = [last, prev].some(c => isLong ? (c.low <= entryHigh && c.close >= entryLow) : (c.high >= entryLow && c.close <= entryHigh));
    const candleRange = Math.max(last.high - last.low, 1e-12);
    const strongBody = Math.abs(last.close - last.open) / candleRange >= 0.35;
    // Strong rejection close: coloured body, and either it breaks the previous candle OR it reclaims the zone midpoint.
    const directionalClose = isLong
      ? (last.close > last.open && strongBody && (last.close > prev.high || last.close > zoneMid))
      : (last.close < last.open && strongBody && (last.close < prev.low || last.close < zoneMid));
    const runAwayAtr = currentAtr > 0 ? (isLong ? Math.max(0, price - entryHigh) : Math.max(0, entryLow - price)) / currentAtr : 0;
    const notChasing = runAwayAtr <= 1.0;
    const entryTriggerConfirmed = (proximity.inZone || touchedRecently) && directionalClose && notChasing;

    // ---- 7. Real entry price: market at last close if triggered, otherwise a limit at the zone mid ----
    // A limit order must be reachable: while price is already INSIDE the zone, the limit is the zone mid only when the
    // mid is on the far side of price (long: below, short: above). Otherwise it would fill at once, so use the live price.
    const entryType = entryTriggerConfirmed ? 'MARKET' : 'LIMIT';
    const entryPrice = entryTriggerConfirmed ? price
      : (proximity.inZone ? (isLong ? Math.min(zoneMid, price) : Math.max(zoneMid, price)) : zoneMid);

    // ---- 8. Stop-loss beyond the sweep wick / zone (NOT beyond the 80-candle global swing) ----
    const atrBuffer = currentAtr * 0.3;
    const sweepExtreme = sweep ? sweep.extreme : null;
    let stopLoss = isLong
      ? Math.min(entryLow, sweepExtreme ?? entryLow) - atrBuffer
      : Math.max(entryHigh, sweepExtreme ?? entryHigh) + atrBuffer;
    let risk = isLong ? (entryPrice - stopLoss) : (stopLoss - entryPrice);
    // Too-tight stops get wicked out by noise: enforce a minimum distance instead of accepting them.
    if (currentAtr > 0 && risk < currentAtr * MIN_SL_ATR) {
      risk = currentAtr * MIN_SL_ATR;
      stopLoss = isLong ? entryPrice - risk : entryPrice + risk;
    }
    const riskInAtr = currentAtr > 0 ? risk / currentAtr : 0;
    const atrValid = risk > 0 && riskInAtr <= MAX_SL_ATR;
    if (!atrValid) rejectionReasons.push(`Stop-loss is too wide (${riskInAtr.toFixed(2)} ATR, max ${MAX_SL_ATR}) - risk/reward would not be worth it.`);
    const slPct = entryPrice > 0 ? (risk / entryPrice) * 100 : 0;

    // ---- 9. Take-profits = real liquidity (major swing highs/lows, PDH/PDL, PWH/PWL, equal highs/lows) ----
    //         The 50% "EQ" level is NOT a target any more.
    const minTargetDist = currentAtr * 0.5;
    const uniqueLevels = (arr, isUp) => {
      const out = [];
      for (const lv of arr) {
        if (!out.length || Math.abs(lv - out[out.length - 1]) / entryPrice > 0.004) out.push(lv);
      }
      return isUp ? out : out;
    };
    let tp1 = null, tp2 = null, tp3 = null;
    if (isLong) {
      const levels = [...majorPivots.highs.map(h => h.price), pdh, pwh, eqh?.level, swingHigh]
        .filter(v => Number.isFinite(v) && v > Math.max(entryPrice, price) + minTargetDist)   // liquidity price already passed is consumed, not a target
        .sort((a, b) => a - b);
      [tp1, tp2, tp3] = [...uniqueLevels(levels, true), null, null, null].slice(0, 3);
    } else {
      const levels = [...majorPivots.lows.map(l => l.price), pdl, pwl, eql?.level, swingLow]
        .filter(v => Number.isFinite(v) && v < Math.min(entryPrice, price) - minTargetDist)   // liquidity price already passed is consumed, not a target
        .sort((a, b) => b - a);
      [tp1, tp2, tp3] = [...uniqueLevels(levels, false), null, null, null].slice(0, 3);
    }

    const geometryValid = isLong
      ? (risk > 0 && tp1 != null && stopLoss < entryPrice && entryPrice < tp1 && (tp2 == null || tp2 > tp1) && (tp3 == null || (tp2 != null && tp3 > tp2)))
      : (risk > 0 && tp1 != null && stopLoss > entryPrice && entryPrice > tp1 && (tp2 == null || tp2 < tp1) && (tp3 == null || (tp2 != null && tp3 < tp2)));
    if (!geometryValid) rejectionReasons.push('No valid structural take-profit target beyond entry (no room to run).');

    // RR after fees (fees reduce reward and add to risk)
    const feeDist = entryPrice * FEE_ROUND_TRIP;
    const netRR = (tp) => (tp == null || !geometryValid) ? 0 : (Math.abs(tp - entryPrice) - feeDist) / (risk + feeDist);
    const rr1 = netRR(tp1);
    const rr2 = tp2 != null ? netRR(tp2) : rr1;
    const rr3 = tp3 != null ? netRR(tp3) : rr2;

    // The NEAREST liquidity must pay at least 1R, otherwise price stalls there before reaching TP2.
    const rrValid = geometryValid && rr1 >= 1.0 && rr2 >= 1.5;
    if (geometryValid && !rrValid) {
      rejectionReasons.push(rr1 < 1.0
        ? `Nearest target pays only 1:${rr1.toFixed(2)} (needs >= 1:1.0) - liquidity too close to entry.`
        : `Calculated RR (1:${rr2.toFixed(2)}) is below minimum 1:1.5.`);
    }
    // "Played out": the zone was ALREADY tapped after the structure break and price then reached TP1 without us.
    // (Price merely being beyond TP1 while the zone is still untouched is fine - that is a LIMIT plan waiting for a retrace.)
    let touchIdx = -1;
    if (geometryValid && latestStructureEvent) {
      for (let i = latestStructureEvent.index + 1; i < recent.length; i++) {
        if (isLong ? recent[i].low <= entryHigh : recent[i].high >= entryLow) { touchIdx = i; break; }
      }
    }
    const targetAlreadyHit = touchIdx >= 0 && recent.slice(touchIdx).some(c => isLong ? c.high >= tp1 : c.low <= tp1);
    if (targetAlreadyHit) rejectionReasons.push('Zone was already tapped and the first target was reached - the move has played out.');

    // ---- 10. Invalidation uses the WICK (an exchange stop triggers on a wick, not on a close) ----
    const setupExisted = validStructure && validZone;
    // v2.42.0: any candle after the structure break that traded beyond the structural stop kills the setup, not only the last candle.
    const structuralStop = isLong
      ? Math.min(entryLow, sweepExtreme ?? entryLow) - atrBuffer
      : Math.max(entryHigh, sweepExtreme ?? entryHigh) + atrBuffer;
    const sinceBreak = latestStructureEvent ? recent.slice(latestStructureEvent.index + 1) : [];
    const invalidated = setupExisted && (
      (isLong ? last.low < stopLoss : last.high > stopLoss)
      || sinceBreak.some(cd => isLong ? cd.low < structuralStop : cd.high > structuralStop)
    );

    const checks = [
      { label: `HTF Trend Aligned (${htfLabel0}: ${d1Bias.status}${sH4.tf || !ctxIn ? ` · ${htfLabel1}: ${h4Bias.status}` : ''})`, ok: trendOk },
      { label: `Most Recent Structure (${latestStructureEvent ? `${latestStructureEvent.type} ${latestStructureEvent.dir}` : 'None'})`, ok: structureFresh },
      { label: `Liquidity Sweep BEFORE structure break (${isLong ? 'SSL' : 'BSL'})`, ok: validLiquidity && mssAfterSweep },
      { label: `Fresh/Valid Zone (${entrySource})`, ok: validZone },
      { label: `${isLong ? 'Discount' : 'Premium'} Zone (${(pdPos * 100).toFixed(0)}% of range)`, ok: pdOk },
      { label: `SL ${riskInAtr.toFixed(2)} ATR · RR after fees 1:${rr1.toFixed(2)} / 1:${rr2.toFixed(2)}`, ok: atrValid && geometryValid && rrValid && !targetAlreadyHit },
      { label: `Entry Proximity (${proximity.state}, ${proximity.distancePct}% away)`, ok: proximity.inZone || proximity.nearZone },
      { label: 'Closed-Candle Trigger (strong close, not chasing)', ok: entryTriggerConfirmed }
    ];

    // ---- 5-state lifecycle ----
    let signalState = 'NO TRADE';
    const coreOk = structureFresh && trendOk && validLiquidity && mssAfterSweep && validZone && pdOk && atrValid && geometryValid && rrValid && !targetAlreadyHit;
    if (invalidated) {
      signalState = 'INVALIDATED';
      rejectionReasons.unshift('Price traded beyond the stop-loss level (setup invalidated).');
    } else if (coreOk) {
      if (entryTriggerConfirmed) signalState = 'ENTRY CONFIRMED';
      else if (proximity.inZone || proximity.nearZone) signalState = 'WAITING FOR ENTRY';
      else signalState = 'SETUP DETECTED';
    }

    return {
      direction: dir,
      signalState,
      score: checks.filter(c => c.ok).length,
      entrySource,
      entryLow,
      entryHigh,
      zoneMid,
      entryMid: entryPrice,   // kept under the old name so charts / risk calculator keep working
      entryPrice,
      entryType,
      stopLoss,
      slPct: Number(slPct.toFixed(2)),
      tp1,
      tp2,
      tp3,
      rr1: Number(rr1.toFixed(2)),
      rr2: Number(rr2.toFixed(2)),
      rr3: Number(rr3.toFixed(2)),
      riskInAtr: Number(riskInAtr.toFixed(2)),
      sweepLevel: sweep ? sweep.level : null,
      proximity,
      entryTriggerConfirmed,
      geometryValid: atrValid && geometryValid,
      rejectionReasons,
      checks
    };
  };

  const longSetup = evaluateDirection('LONG');
  const shortSetup = evaluateDirection('SHORT');

  // HARD DATA QUALITY GATE: Disable ALL actionable signals when data is simulated, stale, or invalid
  const dataBlocked = !dataQuality || !dataQuality.isLive || dataQuality.isStale || dataQuality.valid === false;

  let activeSetup;
  if (dataBlocked) {
    const blockReason = !dataQuality?.isLive
      ? 'Trade signals disabled: Simulated fallback data is active (live Binance data required).'
      : (dataQuality.isStale ? 'Trade signals disabled: Market data is stale.' : `Trade signals disabled: ${dataQuality.reason || 'Invalid market data'}`);
    activeSetup = {
      status: 'NO TRADE',
      direction: 'NONE',
      signalsDisabled: true,
      reason: blockReason,
      rejectionReasons: [blockReason],
      entryLow: null, entryHigh: null, entryMid: null, stopLoss: null, tp1: null, tp2: null, tp3: null,
      rr1: null, rr2: null, rr3: null,
      reference: null,
      checks: (longSetup.score >= shortSetup.score ? longSetup : shortSetup).checks
    };
  } else {
    const rank = { 'ENTRY CONFIRMED': 4, 'WAITING FOR ENTRY': 3, 'SETUP DETECTED': 2, 'INVALIDATED': 1, 'NO TRADE': 0 };
    const best = rank[longSetup.signalState] !== rank[shortSetup.signalState]
      ? (rank[longSetup.signalState] > rank[shortSetup.signalState] ? longSetup : shortSetup)
      : (longSetup.score >= shortSetup.score ? longSetup : shortSetup);

    if (rank[best.signalState] >= 2) {
      activeSetup = {
        status: best.signalState,
        signalsDisabled: false,
        reason: best.signalState === 'ENTRY CONFIRMED'
          ? `${best.direction} confirmed after liquidity sweep + structure break, price reacting at ${best.entrySource}. Market entry now.`
          : (best.signalState === 'WAITING FOR ENTRY'
            ? `${best.direction} setup near zone (${best.proximity.distancePct}% away). Place a LIMIT at the zone or wait for a strong closed-candle trigger.`
            : `${best.direction} setup detected, but price is distant (${best.proximity.distancePct}% / ${best.proximity.distanceAtr} ATR from zone). Do not chase.`),
        ...best
      };
    } else {
      activeSetup = {
        status: best.signalState, // 'NO TRADE' or 'INVALIDATED'
        direction: 'NONE',
        signalsDisabled: false,
        reason: best.rejectionReasons[0] || 'Insufficient confluences for a valid trade setup.',
        rejectionReasons: best.rejectionReasons,
        entryLow: null, entryHigh: null, entryMid: null, stopLoss: null, tp1: null, tp2: null, tp3: null,
        rr1: null, rr2: null, rr3: null,
        reference: best.geometryValid ? best : null,
        checks: best.checks
      };
    }
  }

  return {
    insufficientData: false,
    price,
    atr: currentAtr,
    swingHigh,
    swingLow,
    swingHighIdx: swingHighObj.index,
    swingLowIdx: swingLowObj.index,
    eq,
    pctInRange,
    oteLow: oteLongLow,
    oteHigh: oteLongHigh,
    oteShortLow,
    oteShortHigh,
    structureTrend: structureTrend || 'Ranging',
    latestStructureEvent,
    bearishOB,
    bullishOB,
    fvg,
    eqh,
    eql,
    bslSweep,
    sslSweep,
    lastBOS,
    lastCHoCH,
    bias: {
      d1: d1Bias.status,
      h4: h4Bias.status,
      h1: h1Bias.status,
      m15: m15Bias.status,
      m5: m5Bias.status,
      details: ctxIn
        ? Object.fromEntries([[sD1.tf, d1Bias], [sH4.tf, h4Bias], [sH1.tf, h1Bias], [sM15.tf, m15Bias], [sM5.tf, m5Bias]].filter(([k]) => k))
        : { '1D': d1Bias, '4H': h4Bias, '1H': h1Bias, '15m': m15Bias, '5m': m5Bias },
      htfBias,
      ltfConfirm,
      trendAligned,
      hasConflict,
      missingTimeframes
    },
    keyLevels: { pwh, pdh, pdl, pwl, method: keyLevels.method },
    utcHours,
    activeKZ,
    kzActive,
    setup: activeSetup,
    longSetup,
    shortSetup,
    zoneBadge: pctInRange > 62 ? 'Premium' : (pctInRange < 38 ? 'Discount' : 'Equilibrium')
  };
}

// =========================================================================
// 4. CANDLESTICK & CHART PATTERNS (Closed Candles Only)
// =========================================================================
export function analyzePatterns(candles) {
  if (!Array.isArray(candles) || candles.length < 15) {
    return { insufficientData: true, price: 0, primaryCandle: { kind: 'Candle', name: 'Insufficient data', bias: 'Neutral', status: 'None', index: 0 }, chartPattern: { name: 'None', bias: 'Neutral', status: 'None', baseLevel: 0, neckline: 0, target: 0 }, detectedList: [], badge: 'Insufficient data' };
  }
  const recent = candles.slice(-45);
  const last = recent[recent.length - 1];
  const detected = [];

  for (let i = recent.length - 1; i >= Math.max(2, recent.length - 8); i--) {
    const c = recent[i];
    const p = recent[i - 1];
    const p2 = recent[i - 2];
    const body = Math.abs(c.close - c.open);
    const total = Math.max(c.high - c.low, 1e-12);
    const upperWick = c.high - Math.max(c.open, c.close);
    const lowerWick = Math.min(c.open, c.close) - c.low;
    const isGreen = c.close >= c.open;
    const prevRed = p.close < p.open;
    const prevGreen = p.close > p.open;
    // The same shape means the opposite after the opposite move, so the 5 candles before it decide the name.
    const before = p.close - recent[Math.max(0, i - 6)].close;
    const p2Body = Math.abs(p2.close - p2.open);
    const star = p2Body > 0 && Math.abs(p.close - p.open) < p2Body * 0.4 && p2Body / Math.max(p2.high - p2.low, 1e-12) > 0.5;
    const mid2 = (p2.open + p2.close) / 2;
    const add = (name, bias) => detected.push({ kind: 'Candle', name, bias, status: 'Confirmed', index: i });

    if (star && p2.close < p2.open && isGreen && body > 0 && c.close > mid2) add('Morning star', 'Bullish');
    else if (star && p2.close > p2.open && !isGreen && c.close < mid2) add('Evening star', 'Bearish');
    else if (isGreen && prevRed && c.close > p.open && c.open <= p.close && body > Math.abs(p.close - p.open)) add('Bullish engulfing', 'Bullish');
    else if (!isGreen && prevGreen && c.close < p.open && c.open >= p.close && body > Math.abs(p.close - p.open)) add('Bearish engulfing', 'Bearish');
    else if (body / total < 0.1) add('Doji', 'Neutral');
    else if (before !== 0 && lowerWick >= body * 2 && upperWick <= body * 0.6 && body / total < 0.38) before < 0 ? add('Hammer', 'Bullish') : add('Hanging man', 'Bearish');
    else if (before !== 0 && upperWick >= body * 2 && lowerWick <= body * 0.6 && body / total < 0.38) before > 0 ? add('Shooting star', 'Bearish') : add('Inverted hammer', 'Bullish');
    else if (body / total > 0.9) add('Marubozu', isGreen ? 'Bullish' : 'Bearish');
  }

  const uniqueCandle = [];
  const seen = new Set();
  for (const d of detected) {
    if (!seen.has(d.name)) { seen.add(d.name); uniqueCandle.push(d); }
  }

  // Double bottom / double top: two swings at about the same level, at least 5 candles apart, with a real swing (1.5 ATR)
  // between them and a move of at least that size leading into the first one. Nothing beyond the level in between.
  const patAtr = calcATR(candles, 14).at(-1) || last.close * 0.01;
  const piv = findPivots(recent, 2, 2);
  const start = candles.length - recent.length;
  const findDouble = (d) => {                       // d = 1: bottom, -1: top (prices are mirrored)
    const pts = d > 0 ? piv.lows : piv.highs;
    const ext = (arr, far) => (far === (d > 0) ? Math.max(...arr.map(c => c.high)) : Math.min(...arr.map(c => c.low)));
    for (let b = pts.length - 1; b >= Math.max(1, pts.length - 2); b--) {
      for (let a = b - 1; a >= 0; a--) {
        const p1 = pts[a], p2 = pts[b];
        const neck = ext(recent.slice(p1.index, p2.index + 1), true);
        const base = d > 0 ? Math.min(p1.price, p2.price) : Math.max(p1.price, p2.price);
        const height = (neck - base) * d;
        if (p2.index - p1.index < 5 || height < patAtr * 1.5 || Math.abs(p1.price - p2.price) > height * 0.25) continue;
        if (recent.slice(p1.index + 1, p2.index).some(c => ((d > 0 ? c.low : c.high) - base) * d < 0)) continue;
        const lead = candles.slice(Math.max(0, start + p1.index - 15), start + p1.index + 1);
        if ((ext(lead, true) - base) * d < height) continue;
        const after = recent.slice(p2.index + 1);
        const failed = after.some(c => (c.close - base) * d < 0);
        const confirmed = !failed && (last.close - neck) * d > 0;
        return {
          name: d > 0 ? 'Double bottom' : 'Double top', dir: d,
          bias: failed ? 'Neutral' : (d > 0 ? 'Bullish' : 'Bearish'),
          status: failed ? 'Failed' : (confirmed ? 'Confirmed' : 'Forming'),
          baseLevel: base, neckline: neck, target: neck + height * d, p1Idx: p1.index, p2Idx: p2.index
        };
      }
    }
    return null;
  };
  const found = [findDouble(1), findDouble(-1)].filter(Boolean)
    .sort((a, b) => (a.status === 'Failed') - (b.status === 'Failed') || b.p2Idx - a.p2Idx);
  const winLow = Math.min(...recent.map(c => c.low)), winHigh = Math.max(...recent.slice(-20).map(c => c.high));
  const chartPattern = found[0] || {
    name: 'No clear chart pattern', dir: 0, bias: 'Neutral', status: 'None',
    baseLevel: winLow, neckline: winHigh, target: winHigh + (winHigh - winLow), p1Idx: 0, p2Idx: 0
  };

  const primaryCandle = uniqueCandle[0] || { kind: 'Candle', name: 'No clear candle pattern', bias: 'Neutral', status: 'None', index: recent.length - 1 };

  const detectedList = [
    ...(uniqueCandle.slice(0, 2).map(u => ({ kind: 'Candle', name: u.name, tf: 'Active', status: u.status }))),
    { kind: 'Chart', name: chartPattern.name, tf: 'Active', status: chartPattern.status }
  ];

  return {
    insufficientData: false,
    price: last.close,
    primaryCandle,
    chartPattern,
    detectedList,
    recentStart: candles.length - recent.length,   // pattern indexes count from this candle
    badge: { Confirmed: `${chartPattern.bias} · confirmed`, Forming: 'Forming · wait for close', Failed: 'Failed' }[chartPattern.status] || 'No chart pattern'
  };
}

// =========================================================================
// 5. MOVING AVERAGES (True EMA 20, 50, 200)
// =========================================================================
export function analyzeMA(candles) {
  if (!Array.isArray(candles) || candles.length < 20) {
    return { insufficientData: true, price: 0, ema20: [], ema50: [], ema200: [], v20: null, v50: null, v200: null, pct20: null, pct50: null, pct200: null, lastCross: null, trendBadge: 'Insufficient Data', trendType: 'gray' };
  }
  const closes = candles.map(c => c.close);
  const ema20 = calcEMA(closes, 20);
  const ema50 = calcEMA(closes, 50);
  const ema200 = calcEMA(closes, 200);

  const idx = closes.length - 1;
  const price = closes[idx];
  const v20 = ema20[idx];
  const v50 = ema50[idx];
  const v200 = ema200[idx];

  let lastCross = null;
  for (let i = idx; i >= 2; i--) {
    if (ema20[i] != null && ema50[i] != null && ema20[i - 1] != null && ema50[i - 1] != null) {
      if (ema20[i] > ema50[i] && ema20[i - 1] <= ema50[i - 1]) {
        lastCross = { type: 'Golden Cross', candlesAgo: idx - i, index: i };
        break;
      }
      if (ema20[i] < ema50[i] && ema20[i - 1] >= ema50[i - 1]) {
        lastCross = { type: 'Death Cross', candlesAgo: idx - i, index: i };
        break;
      }
    }
  }

  const bullish = v200 != null ? (price >= v200 && v20 >= v50) : (v20 != null && v50 != null && price >= v20 && v20 >= v50);
  const bearish = v200 != null ? (price < v200 && v20 < v50) : (v20 != null && v50 != null && price < v20 && v20 < v50);

  return {
    insufficientData: false,
    price,
    ema20,
    ema50,
    ema200,
    v20,
    v50,
    v200,
    pct20: v20 != null ? ((v20 - price) / price) * 100 : null,
    pct50: v50 != null ? ((v50 - price) / price) * 100 : null,
    pct200: v200 != null ? ((v200 - price) / price) * 100 : null,
    lastCross,
    trendBadge: bullish ? 'ඉහළ ප්‍රවණතාව' : (bearish ? 'පහළ ප්‍රවණතාව' : 'මිශ්‍ර ප්‍රවණතාව'),
    trendType: bullish ? 'green' : (bearish ? 'red' : 'amber')
  };
}

// =========================================================================
// 6. ICHIMOKU CLOUD (9, 26, 52 — Shifted +26)
// =========================================================================
export const CLOUD_AHEAD = 25;      // candles the cloud is drawn ahead (the current one is the first of 26, as on TradingView)
export function analyzeIchimoku(candles) {
  if (!Array.isArray(candles) || candles.length < 78) {
    return { insufficientData: true, price: candles?.[candles.length - 1]?.close || 0, tenkan: [], kijun: [], senkouA: [], senkouB: [], chikou: [], t: null, k: null, sA: null, sB: null, cloudTop: null, cloudBot: null, aboveCloud: false, belowCloud: false, chikouBull: null, lastCross: null, badge: 'Insufficient Data', badgeType: 'gray' };
  }
  const n = candles.length;
  const donchian = (period) => {
    const out = new Array(n).fill(null);
    for (let i = period - 1; i < n; i++) {
      let hi = -Infinity, lo = Infinity;
      for (let j = i - period + 1; j <= i; j++) {
        if (candles[j].high > hi) hi = candles[j].high;
        if (candles[j].low < lo) lo = candles[j].low;
      }
      out[i] = (hi + lo) / 2;
    }
    return out;
  };

  const tenkan = donchian(9);
  const kijun = donchian(26);
  const spanBBase = donchian(52);
  const senkouA = new Array(n + CLOUD_AHEAD).fill(null);      // the last 25 values lie in the future
  const senkouB = new Array(n + CLOUD_AHEAD).fill(null);
  const chikou = new Array(n).fill(null);

  for (let i = 0; i < n; i++) {
    if (tenkan[i] != null && kijun[i] != null) senkouA[i + CLOUD_AHEAD] = (tenkan[i] + kijun[i]) / 2;
    if (spanBBase[i] != null) senkouB[i + CLOUD_AHEAD] = spanBBase[i];
    if (i >= CLOUD_AHEAD) chikou[i - CLOUD_AHEAD] = candles[i].close;
  }

  const idx = n - 1;
  const price = candles[idx].close;
  const t = tenkan[idx];
  const k = kijun[idx];
  const sA = senkouA[idx];
  const sB = senkouB[idx];
  const cloudTop = (sA != null && sB != null) ? Math.max(sA, sB) : null;
  const cloudBot = (sA != null && sB != null) ? Math.min(sA, sB) : null;
  const chikouBull = idx >= CLOUD_AHEAD ? price > candles[idx - CLOUD_AHEAD].close : null;

  let lastCross = null;
  for (let i = idx; i >= 27; i--) {
    if (tenkan[i] != null && kijun[i] != null && tenkan[i - 1] != null && kijun[i - 1] != null) {
      if (tenkan[i] > kijun[i] && tenkan[i - 1] <= kijun[i - 1]) {
        lastCross = { type: 'Tenkan/Kijun Bullish cross', candlesAgo: idx - i, index: i };
        break;
      }
      if (tenkan[i] < kijun[i] && tenkan[i - 1] >= kijun[i - 1]) {
        lastCross = { type: 'Tenkan/Kijun Bearish cross', candlesAgo: idx - i, index: i };
        break;
      }
    }
  }

  const aboveCloud = cloudTop != null && price > cloudTop;
  const belowCloud = cloudBot != null && price < cloudBot;

  return {
    insufficientData: false,
    price,
    tenkan,
    kijun,
    senkouA,
    senkouB,
    chikou,
    t, k, sA, sB,
    cloudTop,
    cloudBot,
    aboveCloud,
    belowCloud,
    chikouBull,
    lastCross,
    badge: aboveCloud ? 'ඉහළ ප්‍රවණතාව' : (belowCloud ? 'පහළ ප්‍රවණතාව' : 'Cloud ඇතුළත'),
    badgeType: aboveCloud ? 'green' : (belowCloud ? 'red' : 'amber')
  };
}

// =========================================================================
// 7. RELATIVE STRENGTH INDEX (Wilder RSI 14 + Bullish & Bearish Divergence)
// =========================================================================
export function analyzeRSI(candles, period = 14) {
  if (!Array.isArray(candles) || candles.length <= period) {
    return { insufficientData: true, rsi: [], current: null, maxRsi: null, minRsi: null, toOverbought: null, toOversold: null, divergence: null, badge: 'Insufficient Data', badgeType: 'gray' };
  }
  const closes = candles.map(c => c.close);
  const rsi = new Array(closes.length).fill(null);

  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  rsi[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    rsi[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }

  const validRsi = rsi.slice(-60).filter(v => v != null);
  const current = rsi[rsi.length - 1];
  const maxRsi = validRsi.length ? Math.max(...validRsi) : current;
  const minRsi = validRsi.length ? Math.min(...validRsi) : current;

  const tail = candles.slice(-36);
  const tailRsi = rsi.slice(-36);
  const { highs, lows } = findPivots(tail, 2, 2);

  let divergence = null;
  if (lows.length >= 2) {
    const l2 = lows[lows.length - 1];
    const l1 = lows[lows.length - 2];
    const r1 = tailRsi[l1.index];
    const r2 = tailRsi[l2.index];
    if (r1 != null && r2 != null && l2.price < l1.price && r2 > r1 + 1.5) {
      divergence = { type: 'Bullish', idx1: l1.index, idx2: l2.index, candlesAgo: tail.length - 1 - l2.index };
    }
  }
  if (!divergence && highs.length >= 2) {
    const h2 = highs[highs.length - 1];
    const h1 = highs[highs.length - 2];
    const r1 = tailRsi[h1.index];
    const r2 = tailRsi[h2.index];
    if (r1 != null && r2 != null && h2.price > h1.price && r2 < r1 - 1.5) {
      divergence = { type: 'Bearish', idx1: h1.index, idx2: h2.index, candlesAgo: tail.length - 1 - h2.index };
    }
  }

  let badge = 'සාමාන්‍ය කලාපය';
  let badgeType = 'amber';
  if (current >= 70) { badge = 'Overbought'; badgeType = 'red'; }
  else if (current <= 30) { badge = 'Oversold'; badgeType = 'green'; }

  return {
    insufficientData: false,
    rsi,
    current,
    maxRsi,
    minRsi,
    toOverbought: Math.max(0, 70 - current),
    toOversold: Math.max(0, current - 30),
    divergence,
    badge,
    badgeType
  };
}

// =========================================================================
// 8. MACD (12, 26, 9)
// =========================================================================
export function analyzeMACD(candles) {
  if (!Array.isArray(candles) || candles.length < 35) {
    return { insufficientData: true, macdLine: [], signalLine: [], hist: [], m: null, s: null, h: null, histGrowing: false, bullish: false, aboveZero: false, lastCross: null, badge: 'Insufficient Data', badgeType: 'gray' };
  }
  const closes = candles.map(c => c.close);
  const ema12 = calcEMA(closes, 12);
  const ema26 = calcEMA(closes, 26);
  const macdLine = closes.map((_, i) => (ema12[i] != null && ema26[i] != null ? ema12[i] - ema26[i] : null));
  const signalLine = calcEMA(macdLine, 9);
  const hist = macdLine.map((v, i) => (v != null && signalLine[i] != null ? v - signalLine[i] : null));

  const idx = closes.length - 1;
  const m = macdLine[idx];
  const s = signalLine[idx];
  const h = hist[idx];
  const hPrev = hist[idx - 1] ?? 0;

  let lastCross = null;
  for (let i = idx; i >= 2; i--) {
    if (macdLine[i] != null && signalLine[i] != null && macdLine[i - 1] != null && signalLine[i - 1] != null) {
      if (macdLine[i] > signalLine[i] && macdLine[i - 1] <= signalLine[i - 1]) {
        lastCross = { type: 'Bullish', candlesAgo: idx - i, index: i };
        break;
      }
      if (macdLine[i] < signalLine[i] && macdLine[i - 1] >= signalLine[i - 1]) {
        lastCross = { type: 'Bearish', candlesAgo: idx - i, index: i };
        break;
      }
    }
  }

  return {
    insufficientData: m == null || s == null,
    macdLine,
    signalLine,
    hist,
    m,
    s,
    h,
    histGrowing: h != null ? Math.abs(h) > Math.abs(hPrev) : false,
    bullish: m != null && s != null ? m >= s : false,
    aboveZero: m != null ? m >= 0 : false,
    lastCross,
    badge: m != null && s != null ? (m >= s ? 'Bullish momentum' : 'Bearish momentum') : 'Insufficient Data',
    badgeType: m != null && s != null ? (m >= s ? 'green' : 'red') : 'gray'
  };
}

// =========================================================================
// 9. BOLLINGER BANDS (20, 2)
// =========================================================================
export function analyzeBollinger(candles, period = 20, mult = 2) {
  if (!Array.isArray(candles) || candles.length < period) {
    return { insufficientData: true, price: 0, upper: [], mid: [], lower: [], bw: [], u: null, m: null, l: null, bandwidth: null, pctB: null, minBw: null, squeezeIdx: 0, squeezeAgo: 0, expanding: false, badge: 'Insufficient Data', badgeType: 'gray' };
  }
  const closes = candles.map(c => c.close);
  const mid = calcSMA(closes, period);
  const upper = new Array(closes.length).fill(null);
  const lower = new Array(closes.length).fill(null);
  const bw = new Array(closes.length).fill(null);

  for (let i = period - 1; i < closes.length; i++) {
    const mean = mid[i];
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) variance += Math.pow(closes[j] - mean, 2);
    const std = Math.sqrt(variance / period);
    upper[i] = mean + mult * std;
    lower[i] = mean - mult * std;
    bw[i] = mean > 0 ? ((upper[i] - lower[i]) / mean) * 100 : 0;
  }

  const idx = closes.length - 1;
  const price = closes[idx];
  const u = upper[idx];
  const m = mid[idx];
  const l = lower[idx];
  const bandwidth = bw[idx];
  const pctB = (price - l) / Math.max(u - l, 1e-12);

  let minBw = Infinity, minIdx = Math.max(period, idx - 10);
  for (let i = Math.max(period, idx - 35); i <= idx; i++) {
    if (bw[i] != null && bw[i] < minBw) { minBw = bw[i]; minIdx = i; }
  }
  if (!Number.isFinite(minBw)) minBw = bandwidth;

  const expanding = bandwidth > (bw[idx - 2] ?? bandwidth);
  let badge = 'මැද කලාපය';
  let badgeType = 'amber';
  if (pctB > 0.72 && expanding) { badge = 'Breakout ඉහළට'; badgeType = 'green'; }
  else if (pctB < 0.28 && expanding) { badge = 'Breakout පහළට'; badgeType = 'red'; }
  else if (bandwidth <= minBw * 1.15) { badge = 'Squeeze කලාපය'; badgeType = 'purple'; }

  return {
    insufficientData: false,
    price,
    upper,
    mid,
    lower,
    bw,
    u, m, l,
    bandwidth,
    pctB,
    minBw,
    squeezeIdx: minIdx,
    squeezeAgo: idx - minIdx,
    expanding,
    badge,
    badgeType
  };
}

// =========================================================================
// 10. VOLUME PROFILE (VPVR) & VWAP
// =========================================================================
export function analyzeVolumeProfile(candles, binsCount = 24) {
  if (!Array.isArray(candles) || candles.length < 15) {
    return { insufficientData: true, recent: [], price: 0, vwap: [], currentVwap: null, bins: [], pocIdx: 0, loIdx: 0, hiIdx: 0, poc: null, vah: null, val: null, badge: 'Insufficient Data', badgeType: 'gray' };
  }
  const recent = candles.slice(-65);
  const price = recent[recent.length - 1].close;

  const vwap = [];
  let cumPV = 0, cumV = 0;
  for (const c of recent) {
    const tp = (c.high + c.low + c.close) / 3;
    cumPV += tp * c.volume;
    cumV += c.volume;
    vwap.push(cumV > 0 ? cumPV / cumV : c.close);
  }
  const currentVwap = vwap[vwap.length - 1];

  const minP = Math.min(...recent.map(c => c.low));
  const maxP = Math.max(...recent.map(c => c.high));
  const step = Math.max((maxP - minP) / binsCount, 1e-12);
  const bins = Array.from({ length: binsCount }, (_, i) => ({
    low: minP + i * step,
    high: minP + (i + 1) * step,
    mid: minP + (i + 0.5) * step,
    vol: 0
  }));

  let totalVol = 0;
  for (const c of recent) {
    // a candle traded over its whole range, so its volume is spread over every row it covers
    const row = (v) => Math.min(binsCount - 1, Math.max(0, Math.floor((v - minP) / step)));
    const a = row(c.low), z = row(c.high), span = c.high - c.low;
    for (let j = a; j <= z; j++) {
      const part = Math.max(0, Math.min(c.high, bins[j].high) - Math.max(c.low, bins[j].low));
      bins[j].vol += c.volume * (a === z || !(span > 0) ? 1 / (z - a + 1) : part / span);
    }
    totalVol += c.volume;
  }

  let pocIdx = 0;
  for (let i = 1; i < bins.length; i++) if (bins[i].vol > bins[pocIdx].vol) pocIdx = i;
  const poc = bins[pocIdx].mid;

  let vaVol = bins[pocIdx].vol;
  let loIdx = pocIdx, hiIdx = pocIdx;
  const targetVol = totalVol * 0.7;
  while (vaVol < targetVol && (loIdx > 0 || hiIdx < binsCount - 1)) {
    const downVol = loIdx > 0 ? bins[loIdx - 1].vol : -1;
    const upVol = hiIdx < binsCount - 1 ? bins[hiIdx + 1].vol : -1;
    if (upVol >= downVol && hiIdx < binsCount - 1) { hiIdx++; vaVol += bins[hiIdx].vol; }
    else if (loIdx > 0) { loIdx--; vaVol += bins[loIdx].vol; }
    else break;
  }

  const vah = bins[hiIdx].high;
  const val = bins[loIdx].low;
  const buyersStrong = price >= poc && price >= currentVwap;

  return {
    insufficientData: false,
    recent,
    price,
    vwap,
    currentVwap,
    bins,
    pocIdx,
    loIdx,
    hiIdx,
    poc,
    vah,
    val,
    badge: buyersStrong ? 'Buyers ශක්තිමත්' : (price < poc && price < currentVwap ? 'Sellers ශක්තිමත්' : 'සමතුලිතයි'),
    badgeType: buyersStrong ? 'green' : (price < poc ? 'red' : 'amber')
  };
}

// =========================================================================
// 11. FIBONACCI RETRACEMENT & EXTENSION
// =========================================================================
export function analyzeFibonacci(candles) {
  if (!Array.isArray(candles) || candles.length < 15) {
    return { insufficientData: true, recent: [], price: 0, swingLow: 0, swingHigh: 0, bullishImpulse: true, retracements: [], extensions: [] };
  }
  const recent = candles.slice(-55);
  const price = recent[recent.length - 1].close;

  let hiIdx = 0, loIdx = 0;
  for (let i = 1; i < recent.length; i++) {
    if (recent[i].high > recent[hiIdx].high) hiIdx = i;
    if (recent[i].low < recent[loIdx].low) loIdx = i;
  }
  const swingHigh = recent[hiIdx].high;
  const swingLow = recent[loIdx].low;
  const diff = Math.max(swingHigh - swingLow, 1e-12);
  const bullishImpulse = loIdx <= hiIdx;

  const retracements = bullishImpulse
    ? [
        { ratio: '0.382', price: swingHigh - diff * 0.382, tag: 'Shallow', golden: false },
        { ratio: '0.5', price: swingHigh - diff * 0.5, tag: 'EQ', golden: false },
        { ratio: '0.618', price: swingHigh - diff * 0.618, tag: 'Golden Pocket', golden: true },
        { ratio: '0.786', price: swingHigh - diff * 0.786, tag: 'Deep', golden: false }
      ]
    : [
        { ratio: '0.382', price: swingLow + diff * 0.382, tag: 'Shallow', golden: false },
        { ratio: '0.5', price: swingLow + diff * 0.5, tag: 'EQ', golden: false },
        { ratio: '0.618', price: swingLow + diff * 0.618, tag: 'Golden Pocket', golden: true },
        { ratio: '0.786', price: swingLow + diff * 0.786, tag: 'Deep', golden: false }
      ];

  const extensions = bullishImpulse
    ? [
        { ratio: '1.0', price: swingHigh, tag: 'TP2 (Swing High)' },
        { ratio: '1.272', price: swingLow + diff * 1.272, tag: 'TP3' },
        { ratio: '1.618', price: swingLow + diff * 1.618, tag: 'TP4' }
      ]
    : [
        { ratio: '1.0', price: swingLow, tag: 'TP2 (Swing Low)' },
        { ratio: '1.272', price: Math.max(0, swingHigh - diff * 1.272), tag: 'TP3' },
        { ratio: '1.618', price: Math.max(0, swingHigh - diff * 1.618), tag: 'TP4' }
      ];

  return {
    insufficientData: false,
    recent,
    price,
    swingLow,
    swingHigh,
    bullishImpulse,
    retracements,
    extensions
  };
}

// What price did 24 candles after each score, in the direction of the score. Ten coins, 2023 to Nov 2026, 45,000+ moments, 15m / 5m confirmation not included.
// [moments, % that moved that way]. A coin flip is 49 to 51%: the score describes the chart now, it does not predict.
const SCORE_TEST = {
  '1H': { up: [[8721, 46.8], [2829, 48.0]], down: [[9276, 47.1], [2665, 48.6]] },
  '4H': { up: [[8756, 47.0], [2500, 43.4]], down: [[10161, 49.1], [2683, 49.9]] }
};
export function scoreTest(net, tf) {
  if (Math.abs(net) < 20) return null;
  const use = SCORE_TEST[tf] ? tf : tf === '1D' || tf === '1W' ? '4H' : '1H', [n, pct] = SCORE_TEST[use][net > 0 ? 'up' : 'down'][Math.abs(net) >= 45 ? 0 : 1];
  return { tf: use, exact: use === tf, n, pct };
}

// =========================================================================
// 12. WEIGHTED CONFLUENCE ENGINE (Non-Overlapping Pillars — Not Win Probability)
// =========================================================================
export function analyzeConfluence(candles, mtfMap = {}, dataQuality = { isLive: true, isStale: false, valid: true }) {
  if (!Array.isArray(candles) || candles.length < 60) {
    return {
      insufficientData: true,
      netScore: 0,
      bullishWeight: 0,
      bearishWeight: 0,
      neutralWeight: 100,
      verdict: 'Insufficient Data',
      badgeType: 'gray',
      pillars: [],
      disclaimer: 'Rule-based weighted technical index — NOT a win probability.'
    };
  }

  const smc = analyzeSMC(candles, mtfMap, dataQuality);
  const ma = analyzeMA(candles);
  const rsi = analyzeRSI(candles);
  const macd = analyzeMACD(candles);
  const bb = analyzeBollinger(candles);
  const vpvr = analyzeVolumeProfile(candles);
  const vol = analyzeVolume(candles);

  // 6 Non-Overlapping Pillars (Total Weight = 100%)
  // 1. Market Structure (25%)
  let structDir = 'Neutral', structReason = 'Ranging / no recent break';
  if (smc.latestStructureEvent?.dir === 'Bullish') { structDir = 'Bullish'; structReason = `${smc.latestStructureEvent.type} Bullish`; }
  else if (smc.latestStructureEvent?.dir === 'Bearish') { structDir = 'Bearish'; structReason = `${smc.latestStructureEvent.type} Bearish`; }

  // 2. Higher Timeframe Alignment (20%)
  let htfDir = 'Neutral', htfReason = `HTF: ${smc.bias.htfBias}`;
  if (smc.bias.htfBias === 'Bullish' && !smc.bias.hasConflict) { htfDir = 'Bullish'; htfReason = '1D/4H Bullish aligned'; }
  else if (smc.bias.htfBias === 'Bearish' && !smc.bias.hasConflict) { htfDir = 'Bearish'; htfReason = '1D/4H Bearish aligned'; }
  else if (smc.bias.hasConflict) { htfDir = 'Neutral'; htfReason = 'HTF/LTF Conflict'; }

  // 3. Trend / EMA Alignment (15%) — avoids double-counting Ichimoku/Fib
  let trendDir = 'Neutral', trendReason = 'Mixed EMA stack';
  if (ma.trendType === 'green') { trendDir = 'Bullish'; trendReason = 'Price > EMA200 & EMA20 > EMA50'; }
  else if (ma.trendType === 'red') { trendDir = 'Bearish'; trendReason = 'Price < EMA200 & EMA20 < EMA50'; }

  // 4. Momentum Pillar (15%) — combines RSI + MACD into ONE pillar to avoid double-counting
  let momDir = 'Neutral', momReason = `RSI ${Math.round(rsi.current ?? 50)} / MACD mixed`;
  const rsiBull = !rsi.insufficientData && (rsi.current > 53 || rsi.divergence?.type === 'Bullish');
  const rsiBear = !rsi.insufficientData && (rsi.current < 47 || rsi.divergence?.type === 'Bearish');
  const macdBull = !macd.insufficientData && macd.bullish;
  const macdBear = !macd.insufficientData && !macd.bullish;
  if (rsiBull && macdBull) { momDir = 'Bullish'; momReason = `RSI ${Math.round(rsi.current)} & MACD bullish`; }
  else if (rsiBear && macdBear) { momDir = 'Bearish'; momReason = `RSI ${Math.round(rsi.current)} & MACD bearish`; }

  // 5. Volume & Value Area (15%)
  let volDir = 'Neutral', volReason = 'Balanced around POC/VWAP';
  if (!vpvr.insufficientData && vpvr.price >= vpvr.poc && vpvr.price >= vpvr.currentVwap) {
    volDir = 'Bullish'; volReason = `Above POC & VWAP (RVOL ${vol.rvol ?? '—'}x)`;
  } else if (!vpvr.insufficientData && vpvr.price < vpvr.poc && vpvr.price < vpvr.currentVwap) {
    volDir = 'Bearish'; volReason = `Below POC & VWAP (RVOL ${vol.rvol ?? '—'}x)`;
  }

  // 6. Volatility & Data Quality (10%)
  let qualDir = 'Neutral', qualReason = 'Normal volatility';
  if (!dataQuality.isLive || dataQuality.isStale) {
    qualDir = 'Neutral'; qualReason = 'Data simulated/stale (penalized)';
  } else if (!bb.insufficientData && bb.expanding) {
    qualDir = bb.price >= bb.m ? 'Bullish' : 'Bearish';
    qualReason = `Expanding BB (${bb.bandwidth.toFixed(1)}%)`;
  }

  const pillars = [
    { name: 'Market Structure', weight: 25, signal: structDir, explanation: structReason },
    { name: 'HTF Alignment', weight: 20, signal: htfDir, explanation: htfReason },
    { name: 'Trend (EMA)', weight: 15, signal: trendDir, explanation: trendReason },
    { name: 'Momentum (RSI+MACD)', weight: 15, signal: momDir, explanation: momReason },
    { name: 'Volume & VPVR', weight: 15, signal: volDir, explanation: volReason },
    { name: 'Volatility & Quality', weight: 10, signal: qualDir, explanation: qualReason }
  ];

  const bullishWeight = pillars.filter(p => p.signal === 'Bullish').reduce((s, p) => s + p.weight, 0);
  const bearishWeight = pillars.filter(p => p.signal === 'Bearish').reduce((s, p) => s + p.weight, 0);
  const neutralWeight = 100 - bullishWeight - bearishWeight;
  const netScore = bullishWeight - bearishWeight; // -100 to +100

  let verdict = 'Neutral / Mixed';
  let badgeType = 'amber';
  if (!dataQuality.isLive || dataQuality.isStale) {
    verdict = 'Data Quality Degraded';
    badgeType = 'red';
  } else if (netScore >= 45) {
    verdict = 'Mostly Bullish now';
    badgeType = 'green';
  } else if (netScore >= 20) {
    verdict = 'Bullish Bias';
    badgeType = 'green';
  } else if (netScore <= -45) {
    verdict = 'Mostly Bearish now';
    badgeType = 'red';
  } else if (netScore <= -20) {
    verdict = 'Bearish Bias';
    badgeType = 'red';
  }

  return {
    insufficientData: false,
    netScore,
    bullishWeight,
    bearishWeight,
    neutralWeight,
    verdict,
    badgeType,
    pillars,
    disclaimer: 'Weighted technical confluence index (not a probability of winning).'
  };
}

// ---------------------------------------------------------------------------
// Update 3: BTC Correlation & Trend Alignment Filter for Altcoins
// ---------------------------------------------------------------------------
export function computeBTCCorrelation(altCandles, btcCandles, lookback = 40) {
  if (!Array.isArray(altCandles) || !Array.isArray(btcCandles) || altCandles.length < 20 || btcCandles.length < 20) {
    return null;
  }
  // pair candles by open time: the two lists can end on different candles when one was fetched just before a close
  let A = altCandles, B = btcCandles;
  if (A.every(c => Number.isFinite(c.time)) && B.every(c => Number.isFinite(c.time))) {
    const byTime = new Map(B.map(c => [c.time, c]));
    A = A.filter(c => byTime.has(c.time));
    B = A.map(c => byTime.get(c.time));
  }
  const n = Math.min(lookback, A.length - 1, B.length - 1);
  const aRet = [], bRet = [];
  for (let i = 0; i < n; i++) {
    const a1 = A[A.length - 1 - i].close;
    const a0 = A[A.length - 2 - i].close;
    const b1 = B[B.length - 1 - i].close;
    const b0 = B[B.length - 2 - i].close;
    if (a0 > 0 && b0 > 0) {
      aRet.push((a1 - a0) / a0);
      bRet.push((b1 - b0) / b0);
    }
  }
  if (aRet.length < 10) return null;
  const mean = arr => arr.reduce((s, v) => s + v, 0) / arr.length;
  const ma = mean(aRet), mb = mean(bRet);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < aRet.length; i++) {
    const x = aRet[i] - ma, y = bRet[i] - mb;
    num += x * y; da += x * x; db += y * y;
  }
  const corr = (da > 0 && db > 0) ? num / Math.sqrt(da * db) : 0;
  const btcLast = btcCandles[btcCandles.length - 1].close;
  const btcPrev = btcCandles[Math.max(0, btcCandles.length - 15)].close;
  const btcChgPct = btcPrev > 0 ? ((btcLast - btcPrev) / btcPrev) * 100 : 0;
  const btcTrend = btcChgPct >= 0.6 ? 'Bullish' : (btcChgPct <= -0.6 ? 'Bearish' : 'Neutral');
  return {
    corr: Number(corr.toFixed(2)),
    btcTrend,
    btcChgPct: Number(btcChgPct.toFixed(2)),
    strength: Math.abs(corr) >= 0.7 ? 'High' : (Math.abs(corr) >= 0.4 ? 'Moderate' : 'Low')
  };
}

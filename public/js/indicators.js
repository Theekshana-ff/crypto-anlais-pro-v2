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

  const lastTime = source[source.length - 1].time;
  const dt = new Date(lastTime);
  const currentDayStartUtc = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
  const prevDayStartUtc = currentDayStartUtc - 24 * 60 * 60 * 1000;

  // ISO week starts Monday 00:00 UTC
  const dayOfWeek = (dt.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  const currentWeekStartUtc = currentDayStartUtc - dayOfWeek * 24 * 60 * 60 * 1000;
  const prevWeekStartUtc = currentWeekStartUtc - 7 * 24 * 60 * 60 * 1000;

  const prevDayCandles = source.filter(c => c.time >= prevDayStartUtc && c.time < currentDayStartUtc);
  const prevWeekCandles = source.filter(c => c.time >= prevWeekStartUtc && c.time < currentWeekStartUtc);

  let pdh = null, pdl = null, pwh = null, pwl = null;
  if (prevDayCandles.length > 0) {
    pdh = Math.max(...prevDayCandles.map(c => c.high));
    pdl = Math.min(...prevDayCandles.map(c => c.low));
  } else if (Array.isArray(d1Candles) && d1Candles.length >= 2) {
    pdh = d1Candles[d1Candles.length - 2].high;
    pdl = d1Candles[d1Candles.length - 2].low;
  }

  if (prevWeekCandles.length > 0) {
    pwh = Math.max(...prevWeekCandles.map(c => c.high));
    pwl = Math.min(...prevWeekCandles.map(c => c.low));
  } else if (Array.isArray(d1Candles) && d1Candles.length >= 8) {
    const pw = d1Candles.slice(-8, -1);
    pwh = Math.max(...pw.map(c => c.high));
    pwl = Math.min(...pw.map(c => c.low));
  }

  return {
    pdh,
    pdl,
    pwh,
    pwl,
    method: (prevDayCandles.length > 0 && prevWeekCandles.length > 0) ? 'utc-calendar' : 'fallback-d1'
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

  let supplyPivot = [...highs].reverse().find(p => p.price >= price * 1.002)
    || highs.reduce((a, b) => (b.price > a.price ? b : a), { index: Math.max(0, recent.length - 20), price: Math.max(...recent.map(c => c.high)) });
  const supHigh = supplyPivot.price;
  const supLowCand = Math.min(recent[supplyPivot.index]?.open || supHigh * 0.992, recent[supplyPivot.index]?.close || supHigh * 0.992);
  const supActualLow = supLowCand < supHigh ? Math.max(supLowCand, supHigh * 0.985) : supHigh * 0.991;
  const supTouches = recent.slice(supplyPivot.index + 2).filter(c => c.high >= supActualLow && c.high <= supHigh * 1.005).length;
  const supStatus = recent.slice(supplyPivot.index + 1).some(c => c.close > supHigh) ? 'Broken' : (supTouches > 0 ? 'Tested' : 'Fresh');

  let demandPivot = [...lows].reverse().find(p => p.price <= price * 0.998)
    || lows.reduce((a, b) => (b.price < a.price ? b : a), { index: Math.max(0, recent.length - 10), price: Math.min(...recent.map(c => c.low)) });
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

  let structureDir = 'Ranging';
  if (hh && hl) structureDir = 'Bullish';
  else if (lh && ll) structureDir = 'Bearish';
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
        lastCHoCH = { type: 'CHoCH', dir: 'Bullish', level: activeHigh.price, index: i };
      } else {
        lastBOS = { type: 'BOS', dir: 'Bullish', level: activeHigh.price, index: i };
      }
      structureTrend = 'Bullish';
      activeHigh = null;
    } else if (activeLow && c.close < activeLow.price) {
      if (structureTrend === 'Bullish') {
        lastCHoCH = { type: 'CHoCH', dir: 'Bearish', level: activeLow.price, index: i };
      } else {
        lastBOS = { type: 'BOS', dir: 'Bearish', level: activeLow.price, index: i };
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
      break;
    }
  }

  // --- Equal Highs (EQH) / Equal Lows (EQL) & Liquidity Sweeps ---
  const tol = price * 0.0025;
  let eqh = null;
  for (let i = highs.length - 1; i >= 1; i--) {
    if (Math.abs(highs[i].price - highs[i - 1].price) <= tol) {
      eqh = { level: (highs[i].price + highs[i - 1].price) / 2, index: highs[i].index };
      break;
    }
  }
  let eql = null;
  for (let i = lows.length - 1; i >= 1; i--) {
    if (Math.abs(lows[i].price - lows[i - 1].price) <= tol) {
      eql = { level: (lows[i].price + lows[i - 1].price) / 2, index: lows[i].index };
      break;
    }
  }

  let bslSweep = null;
  let sslSweep = null;
  const priorHigh = highs.length >= 2 ? highs[highs.length - 2] : highs[0];
  const priorLow = lows.length >= 2 ? lows[lows.length - 2] : lows[0];

  if (priorHigh) {
    for (let i = Math.max(priorHigh.index + 1, recent.length - 15); i < recent.length; i++) {
      if (recent[i].high > priorHigh.price && recent[i].close < priorHigh.price) {
        bslSweep = { level: priorHigh.price, sweepHigh: recent[i].high, index: i };
        break;
      }
    }
  }
  if (priorLow) {
    for (let i = Math.max(priorLow.index + 1, recent.length - 15); i < recent.length; i++) {
      if (recent[i].low < priorLow.price && recent[i].close > priorLow.price) {
        sslSweep = { level: priorLow.price, sweepLow: recent[i].low, index: i };
        break;
      }
    }
  }

  // --- 5-Timeframe MTF Analysis (1D, 4H, 1H, 15m, 5m) ---
  const d1Bias = evaluateTimeframeBias(mtfMap['1D']);
  const h4Bias = evaluateTimeframeBias(mtfMap['4H']);
  const h1Bias = evaluateTimeframeBias(mtfMap['1H']);
  const m15Bias = evaluateTimeframeBias(mtfMap['15m']);
  const m5Bias = evaluateTimeframeBias(mtfMap['5m']);

  const allTfEntries = [
    ['1D', d1Bias], ['4H', h4Bias], ['1H', h1Bias], ['15m', m15Bias], ['5m', m5Bias]
  ];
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
  let activeKZ = 'Off-session (Kill zone නැත)';
  let kzActive = false;
  if (utcHours >= 0 && utcHours < 5) { activeKZ = 'Asia kill zone (00:00 – 05:00 UTC)'; kzActive = true; }
  else if (utcHours >= 7 && utcHours < 10) { activeKZ = 'London kill zone (07:00 – 10:00 UTC)'; kzActive = true; }
  else if (utcHours >= 12 && utcHours < 15) { activeKZ = 'New York kill zone (12:00 – 15:00 UTC)'; kzActive = true; }

  // =========================================================================
  // INDEPENDENT LONG & SHORT SETUP + ENTRY TRIGGER + ATR SL/TP ENGINE
  // =========================================================================
  const evaluateDirection = (dir) => {
    const isLong = dir === 'LONG';
    const rejectionReasons = [];

    const validStructure = latestStructureEvent && (isLong ? latestStructureEvent.dir === 'Bullish' : latestStructureEvent.dir === 'Bearish');
    if (!validStructure) rejectionReasons.push(`Most recent structure event is not ${isLong ? 'Bullish' : 'Bearish'}.`);

    const trendOk = (isLong ? htfBias === 'Bullish' : htfBias === 'Bearish') && !hasConflict;
    if (!trendOk) rejectionReasons.push(`HTF bias (${htfBias}) does not align without conflict.`);

    const validOB = isLong ? (bullishOB && bullishOB.valid ? bullishOB : null) : (bearishOB && bearishOB.valid ? bearishOB : null);
    const validFVG = fvg && fvg.valid && (isLong ? fvg.type === 'Bullish FVG' : fvg.type === 'Bearish FVG') ? fvg : null;
    const validZone = !!(validOB || validFVG);
    if (!validZone) rejectionReasons.push(`No fresh/unmitigated ${isLong ? 'Bullish' : 'Bearish'} OB or FVG.`);

    const validLiquidity = isLong ? (!!sslSweep || !!eql) : (!!bslSweep || !!eqh);

    // Choose entry zone from valid OB > valid FVG > OTE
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
    const entryMid = (entryLow + entryHigh) / 2;

    // Entry proximity validation
    const proximity = validateEntryProximity(price, entryLow, entryHigh, currentAtr);

    // Structural SL with ATR buffer & ATR volatility validation
    const atrBuffer = currentAtr * 0.25;
    const stopLoss = isLong
      ? Math.min(swingLow, entryLow) - atrBuffer
      : Math.max(swingHigh, entryHigh) + atrBuffer;

    const risk = isLong ? (entryMid - stopLoss) : (stopLoss - entryMid);
    const riskInAtr = currentAtr > 0 ? risk / currentAtr : 0;
    const atrValid = risk > 0 && riskInAtr >= 0.5 && riskInAtr <= 6.5;
    if (!atrValid) rejectionReasons.push(`SL distance (${riskInAtr.toFixed(2)} ATR) outside valid volatility bounds (0.5–6.5 ATR).`);

    // Structural TP1, TP2, TP3 (NO artificial target fabrication)
    let tp1 = null, tp2 = null, tp3 = null;
    if (isLong) {
      const levels = [eq, pdh, swingHigh, pwh, eqh?.level]
        .filter(v => Number.isFinite(v) && v > entryMid + currentAtr * 0.4)
        .sort((a, b) => a - b);
      const unique = [];
      for (const lv of levels) {
        if (!unique.length || (lv - unique[unique.length - 1]) / entryMid > 0.004) unique.push(lv);
      }
      tp1 = unique[0] ?? null;
      tp2 = unique[1] ?? null;
      tp3 = unique[2] ?? null;
    } else {
      const levels = [eq, pdl, swingLow, pwl, eql?.level]
        .filter(v => Number.isFinite(v) && v < entryMid - currentAtr * 0.4)
        .sort((a, b) => b - a);
      const unique = [];
      for (const lv of levels) {
        if (!unique.length || (unique[unique.length - 1] - lv) / entryMid > 0.004) unique.push(lv);
      }
      tp1 = unique[0] ?? null;
      tp2 = unique[1] ?? null;
      tp3 = unique[2] ?? null;
    }

    const geometryValid = isLong
      ? (risk > 0 && tp1 != null && stopLoss < entryMid && entryMid < tp1 && (tp2 == null || tp2 > tp1) && (tp3 == null || (tp2 != null && tp3 > tp2)))
      : (risk > 0 && tp1 != null && stopLoss > entryMid && entryMid > tp1 && (tp2 == null || tp2 < tp1) && (tp3 == null || (tp2 != null && tp3 < tp2)));

    if (!geometryValid) rejectionReasons.push('Invalid SL/TP directional geometry or no structural TP target available.');

    const rr1 = geometryValid ? Math.abs(tp1 - entryMid) / risk : 0;
    const rr2 = (geometryValid && tp2 != null) ? Math.abs(tp2 - entryMid) / risk : rr1;
    const rr3 = (geometryValid && tp3 != null) ? Math.abs(tp3 - entryMid) / risk : rr2;

    const rrValid = geometryValid && rr2 >= 1.5;
    if (geometryValid && !rrValid) rejectionReasons.push(`Calculated RR (1:${rr2.toFixed(2)}) is below minimum 1:1.5.`);

    // Check structural invalidation on closed candle
    const invalidated = isLong ? (last.close < stopLoss) : (last.close > stopLoss);

    // Closed-candle entry trigger confirmation inside/touching the zone
    const touchedZone = isLong ? (last.low <= entryHigh && last.close >= entryLow) : (last.high >= entryLow && last.close <= entryHigh);
    const directionalClose = isLong
      ? (last.close > last.open && last.close > (prev.high + prev.low) / 2)
      : (last.close < last.open && last.close < (prev.high + prev.low) / 2);
    const entryTriggerConfirmed = (proximity.inZone || touchedZone) && directionalClose;

    const checks = [
      { label: `HTF Trend Aligned (1D: ${d1Bias.status} · 4H: ${h4Bias.status})`, ok: trendOk },
      { label: `Most Recent Structure (${latestStructureEvent ? `${latestStructureEvent.type} ${latestStructureEvent.dir}` : 'None'})`, ok: validStructure },
      { label: `Fresh/Valid Zone (${entrySource})`, ok: validZone },
      { label: `Liquidity Condition (${isLong ? 'SSL Sweep / EQL' : 'BSL Sweep / EQH'})`, ok: validLiquidity },
      { label: `ATR Volatility & SL/TP Geometry (RR 1:${rr2.toFixed(2)})`, ok: atrValid && geometryValid && rrValid },
      { label: `Entry Proximity (${proximity.state}, ${proximity.distancePct}% away)`, ok: proximity.inZone || proximity.nearZone },
      { label: 'Closed-Candle Trigger Confirmation', ok: entryTriggerConfirmed }
    ];

    // Determine 5-state lifecycle
    let signalState = 'NO TRADE';
    if (invalidated) {
      signalState = 'INVALIDATED';
      rejectionReasons.unshift('Price closed beyond structural invalidation (SL).');
    } else if (validStructure && trendOk && validZone && atrValid && geometryValid && rrValid) {
      if (entryTriggerConfirmed) {
        signalState = 'ENTRY CONFIRMED';
      } else if (proximity.inZone || proximity.nearZone) {
        signalState = 'WAITING FOR ENTRY';
      } else {
        signalState = 'SETUP DETECTED';
      }
    }

    return {
      direction: dir,
      signalState,
      score: checks.filter(c => c.ok).length,
      entrySource,
      entryLow,
      entryHigh,
      entryMid,
      stopLoss,
      tp1,
      tp2,
      tp3,
      rr1: Number(rr1.toFixed(2)),
      rr2: Number(rr2.toFixed(2)),
      rr3: Number(rr3.toFixed(2)),
      riskInAtr: Number(riskInAtr.toFixed(2)),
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
    const best = rank[longSetup.signalState] >= rank[shortSetup.signalState] ? longSetup : shortSetup;

    if (rank[best.signalState] >= 2) {
      activeSetup = {
        status: best.signalState,
        signalsDisabled: false,
        reason: best.signalState === 'ENTRY CONFIRMED'
          ? `${best.direction} closed-candle entry confirmed inside ${best.entrySource}.`
          : (best.signalState === 'WAITING FOR ENTRY'
            ? `${best.direction} setup near zone (${best.proximity.distancePct}% away). Waiting for closed-candle trigger.`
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
      details: { '1D': d1Bias, '4H': h4Bias, '1H': h1Bias, '15m': m15Bias, '5m': m5Bias },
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

    if (isGreen && prevRed && c.close > p.open && c.open <= p.close && body > Math.abs(p.close - p.open)) {
      detected.push({ kind: 'Candle', name: 'Bullish engulfing', bias: 'Bullish', status: 'Confirmed', index: i });
    } else if (!isGreen && prevGreen && c.close < p.open && c.open >= p.close && body > Math.abs(p.close - p.open)) {
      detected.push({ kind: 'Candle', name: 'Bearish engulfing', bias: 'Bearish', status: 'Confirmed', index: i });
    } else if (lowerWick >= body * 2 && upperWick <= body * 0.6 && body / total < 0.38) {
      detected.push({ kind: 'Candle', name: 'Hammer', bias: 'Bullish', status: 'Confirmed', index: i });
    } else if (upperWick >= body * 2 && lowerWick <= body * 0.6 && body / total < 0.38) {
      detected.push({ kind: 'Candle', name: 'Shooting star', bias: 'Bearish', status: 'Confirmed', index: i });
    } else if (body / total < 0.1) {
      detected.push({ kind: 'Candle', name: 'Doji', bias: 'Neutral', status: 'Confirmed', index: i });
    } else if (body / total > 0.82) {
      detected.push({ kind: 'Candle', name: 'Marubozu', bias: isGreen ? 'Bullish' : 'Bearish', status: 'Confirmed', index: i });
    } else if (p2.close < p2.open && Math.abs(p.close - p.open) < Math.abs(p2.close - p2.open) * 0.4 && isGreen && c.close > (p2.open + p2.close) / 2) {
      detected.push({ kind: 'Candle', name: 'Morning star', bias: 'Bullish', status: 'Confirmed', index: i });
    }
  }

  const uniqueCandle = [];
  const seen = new Set();
  for (const d of detected) {
    if (!seen.has(d.name)) { seen.add(d.name); uniqueCandle.push(d); }
  }

  const { lows } = findPivots(recent, 2, 2);
  let chartPattern = {
    name: 'Double bottom',
    bias: 'Bullish',
    status: 'Forming',
    baseLevel: Math.min(...recent.map(c => c.low)),
    neckline: Math.max(...recent.slice(-20).map(c => c.high)),
    target: 0,
    p1Idx: Math.floor(recent.length * 0.35),
    p2Idx: Math.floor(recent.length * 0.72)
  };

  if (lows.length >= 2) {
    const l2 = lows[lows.length - 1];
    const l1 = lows[lows.length - 2];
    const midHigh = Math.max(...recent.slice(l1.index, l2.index + 1).map(c => c.high));
    const base = Math.min(l1.price, l2.price);
    const confirmed = last.close > midHigh;
    chartPattern = {
      name: 'Double bottom',
      bias: 'Bullish',
      status: confirmed ? 'Confirmed' : 'Forming',
      baseLevel: base,
      neckline: midHigh,
      target: midHigh + (midHigh - base),
      p1Idx: l1.index,
      p2Idx: l2.index
    };
  } else {
    chartPattern.target = chartPattern.neckline + (chartPattern.neckline - chartPattern.baseLevel);
  }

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
    badge: chartPattern.status === 'Confirmed' ? 'Bullish · confirmed' : 'Forming · wait for close'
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
  const senkouA = new Array(n).fill(null);
  const senkouB = new Array(n).fill(null);
  const chikou = new Array(n).fill(null);

  for (let i = 0; i < n; i++) {
    const targetIdx = i + 26;
    if (targetIdx < n) {
      if (tenkan[i] != null && kijun[i] != null) senkouA[targetIdx] = (tenkan[i] + kijun[i]) / 2;
      if (spanBBase[i] != null) senkouB[targetIdx] = spanBBase[i];
    }
    if (i >= 26) chikou[i - 26] = candles[i].close;
  }

  const idx = n - 1;
  const price = candles[idx].close;
  const t = tenkan[idx];
  const k = kijun[idx];
  const sA = senkouA[idx];
  const sB = senkouB[idx];
  const cloudTop = (sA != null && sB != null) ? Math.max(sA, sB) : null;
  const cloudBot = (sA != null && sB != null) ? Math.min(sA, sB) : null;
  const chikouBull = idx >= 26 ? price > candles[idx - 26].close : null;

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
    const tp = (c.high + c.low + c.close) / 3;
    const bIdx = Math.min(binsCount - 1, Math.max(0, Math.floor((tp - minP) / step)));
    bins[bIdx].vol += c.volume;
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
    verdict = 'Strong Bullish Confluence';
    badgeType = 'green';
  } else if (netScore >= 20) {
    verdict = 'Bullish Bias';
    badgeType = 'green';
  } else if (netScore <= -45) {
    verdict = 'Strong Bearish Confluence';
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

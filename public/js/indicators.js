// =========================================================================
// MATH & HELPER FUNCTIONS (Closed Candles Only — No Repaint)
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

  // Find first valid non-null contiguous window of length `period`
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

// =========================================================================
// 1. SUPPORT & RESISTANCE + SUPPLY / DEMAND ZONES
// =========================================================================
export function analyzeZones(candles) {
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
// 2. SMART MONEY CONCEPTS (SMC) / ICT + MULTI-TIMEFRAME + ENTRY ENGINE
// =========================================================================

// Independent Timeframe Bias Validator — NEVER assumes missing timeframe is Bullish
export function evaluateTimeframeBias(tfCandles) {
  if (!Array.isArray(tfCandles) || tfCandles.length < 55) {
    return { status: 'Unavailable', valid: false, reason: 'Insufficient closed candles' };
  }
  const closes = tfCandles.map(c => c.close);
  const e20 = calcEMA(closes, 20);
  const e50 = calcEMA(closes, 50);
  const idx = closes.length - 1;
  const c = closes[idx];
  const v20 = e20[idx];
  const v50 = e50[idx];
  if (v20 == null || v50 == null) {
    return { status: 'Unavailable', valid: false, reason: 'EMA unavailable' };
  }

  const { highs, lows } = findPivots(tfCandles.slice(-60), 2, 2);
  const hh = highs.length >= 2 && highs[highs.length - 1].price > highs[highs.length - 2].price;
  const hl = lows.length >= 2 && lows[lows.length - 1].price > lows[lows.length - 2].price;
  const lh = highs.length >= 2 && highs[highs.length - 1].price < highs[highs.length - 2].price;
  const ll = lows.length >= 2 && lows[lows.length - 1].price < lows[lows.length - 2].price;

  if (c > v20 && v20 > v50 && (hh || hl)) return { status: 'Bullish', valid: true };
  if (c < v20 && v20 < v50 && (lh || ll)) return { status: 'Bearish', valid: true };
  if (c > v20 && v20 > v50) return { status: 'Bullish', valid: true };
  if (c < v20 && v20 < v50) return { status: 'Bearish', valid: true };
  return { status: 'Neutral', valid: true };
}

export function analyzeSMC(candles, mtfMap = {}) {
  const recent = candles.slice(-80);
  const last = recent[recent.length - 1];
  const price = last.close;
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

  // OTE zones: Long OTE (61.8% - 78.6% retracement from high) & Short OTE (61.8% - 78.6% retracement from low)
  const oteLongHigh = swingHigh - range * 0.618;
  const oteLongLow = swingHigh - range * 0.786;
  const oteShortLow = swingLow + range * 0.618;
  const oteShortHigh = swingLow + range * 0.786;

  // --- Authentic BOS & CHoCH Detection from Confirmed Swings ---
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
        lastCHoCH = { dir: 'Bullish', level: activeHigh.price, index: i };
      } else {
        lastBOS = { dir: 'Bullish', level: activeHigh.price, index: i };
      }
      structureTrend = 'Bullish';
      activeHigh = null;
    } else if (activeLow && c.close < activeLow.price) {
      if (structureTrend === 'Bullish') {
        lastCHoCH = { dir: 'Bearish', level: activeLow.price, index: i };
      } else {
        lastBOS = { dir: 'Bearish', level: activeLow.price, index: i };
      }
      structureTrend = 'Bearish';
      activeLow = null;
    }
  }

  // --- Genuine Order Blocks (Last opposing candle before displacement/break) ---
  let bullishOB = null;
  let bearishOB = null;

  const bullBreak = (lastBOS?.dir === 'Bullish' ? lastBOS : null) || (lastCHoCH?.dir === 'Bullish' ? lastCHoCH : null);
  if (bullBreak) {
    for (let i = bullBreak.index - 1; i >= Math.max(0, bullBreak.index - 12); i--) {
      if (recent[i].close < recent[i].open) {
        const obLow = recent[i].low;
        const obHigh = Math.max(recent[i].open, recent[i].close);
        const after = recent.slice(bullBreak.index + 1);
        const broken = after.some(c => c.close < obLow);
        const mitigated = after.some(c => c.low <= obHigh && c.close >= obLow);
        bullishOB = { low: obLow, high: obHigh, index: i, status: broken ? 'Broken' : (mitigated ? 'Mitigated' : 'Fresh') };
        break;
      }
    }
  }

  const bearBreak = (lastBOS?.dir === 'Bearish' ? lastBOS : null) || (lastCHoCH?.dir === 'Bearish' ? lastCHoCH : null);
  if (bearBreak) {
    for (let i = bearBreak.index - 1; i >= Math.max(0, bearBreak.index - 12); i--) {
      if (recent[i].close > recent[i].open) {
        const obHigh = recent[i].high;
        const obLow = Math.min(recent[i].open, recent[i].close);
        const after = recent.slice(bearBreak.index + 1);
        const broken = after.some(c => c.close > obHigh);
        const mitigated = after.some(c => c.high >= obLow && c.close <= obHigh);
        bearishOB = { low: obLow, high: obHigh, index: i, status: broken ? 'Broken' : (mitigated ? 'Mitigated' : 'Fresh') };
        break;
      }
    }
  }

  // --- Genuine Fair Value Gaps (FVG) + Mitigation Tracking (NEVER fabricated) ---
  let fvg = null;
  for (let i = recent.length - 1; i >= 2; i--) {
    const c1 = recent[i - 2];
    const c3 = recent[i];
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
        status: fullMit ? 'Mitigated' : (partMit ? 'Partially Mitigated' : 'Open')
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
        status: fullMit ? 'Mitigated' : (partMit ? 'Partially Mitigated' : 'Open')
      };
      break;
    }
  }

  // --- Equal Highs (EQH) / Equal Lows (EQL) & Liquidity Sweeps ---
  const tol = price * 0.0025; // 0.25% tolerance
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

  // Liquidity Sweep: recent candle wicks beyond prior swing high/low and closes back inside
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

  // --- Multi-Timeframe Analysis (1D, 4H, 1H, 15m) ---
  const d1Bias = evaluateTimeframeBias(mtfMap['1D']);
  const h4Bias = evaluateTimeframeBias(mtfMap['4H']);
  const h1Bias = evaluateTimeframeBias(mtfMap['1H']);
  const m15Bias = evaluateTimeframeBias(mtfMap['15m']);

  const htfList = [d1Bias.status, h4Bias.status].filter(s => s === 'Bullish' || s === 'Bearish');
  const ltfList = [h1Bias.status, m15Bias.status].filter(s => s === 'Bullish' || s === 'Bearish');

  let htfBias = 'Neutral / Unavailable';
  if (d1Bias.status === 'Bullish' && h4Bias.status === 'Bullish') htfBias = 'Bullish';
  else if (d1Bias.status === 'Bearish' && h4Bias.status === 'Bearish') htfBias = 'Bearish';
  else if (htfList.length === 2 && htfList[0] !== htfList[1]) htfBias = 'Conflicted';
  else if (htfList.length === 1) htfBias = htfList[0];

  let ltfConfirm = 'None';
  if (h1Bias.status === 'Bullish' && m15Bias.status === 'Bullish') ltfConfirm = 'Bullish';
  else if (h1Bias.status === 'Bearish' && m15Bias.status === 'Bearish') ltfConfirm = 'Bearish';
  else if (ltfList.length === 2 && ltfList[0] !== ltfList[1]) ltfConfirm = 'Conflicted';
  else if (ltfList.length === 1) ltfConfirm = ltfList[0];

  const trendAligned = (htfBias === 'Bullish' && ltfConfirm === 'Bullish') || (htfBias === 'Bearish' && ltfConfirm === 'Bearish');
  const hasConflict = htfBias === 'Conflicted' || (htfBias === 'Bullish' && ltfConfirm === 'Bearish') || (htfBias === 'Bearish' && ltfConfirm === 'Bullish');

  // --- Key Levels (PWH, PDH, PDL, PWL) ---
  const d1Source = Array.isArray(mtfMap['1D']) && mtfMap['1D'].length >= 8 ? mtfMap['1D'] : null;
  let pwh, pwl, pdh, pdl;
  if (d1Source) {
    const prevWeek = d1Source.slice(-8, -1);
    const prevDay = d1Source[d1Source.length - 2];
    pwh = Math.max(...prevWeek.map(c => c.high));
    pwl = Math.min(...prevWeek.map(c => c.low));
    pdh = prevDay.high;
    pdl = prevDay.low;
  } else {
    const last42 = candles.slice(-42);
    const last6 = candles.slice(-12, -6);
    pwh = Math.max(...last42.map(c => c.high));
    pwl = Math.min(...last42.map(c => c.low));
    pdh = last6.length ? Math.max(...last6.map(c => c.high)) : swingHigh;
    pdl = last6.length ? Math.min(...last6.map(c => c.low)) : swingLow;
  }

  // --- Kill Zones (UTC) ---
  const nowUtc = new Date();
  const utcHours = nowUtc.getUTCHours() + nowUtc.getUTCMinutes() / 60;
  let activeKZ = 'Off-session (Kill zone නැත)';
  let kzActive = false;
  if (utcHours >= 0 && utcHours < 5) { activeKZ = 'Asia kill zone (00:00 – 05:00 UTC)'; kzActive = true; }
  else if (utcHours >= 7 && utcHours < 10) { activeKZ = 'London kill zone (07:00 – 10:00 UTC)'; kzActive = true; }
  else if (utcHours >= 12 && utcHours < 15) { activeKZ = 'New York kill zone (12:00 – 15:00 UTC)'; kzActive = true; }

  // =========================================================================
  // INDEPENDENT LONG & SHORT ENTRY ENGINE + SL/TP VALIDATION (NEVER FORCES TRADE)
  // =========================================================================
  const evalLong = () => {
    const validStructure = structureTrend === 'Bullish' || lastBOS?.dir === 'Bullish' || lastCHoCH?.dir === 'Bullish';
    const validLiquidity = !!sslSweep || !!eql;
    const validZone = (bullishOB && bullishOB.status !== 'Broken') || (fvg && fvg.type === 'Bullish FVG' && fvg.status !== 'Mitigated');
    const trendOk = htfBias === 'Bullish' && !hasConflict;
    const inDiscount = pctInRange <= 52;

    const entryLow = bullishOB && bullishOB.status !== 'Broken' ? bullishOB.low : oteLongLow;
    const entryHigh = bullishOB && bullishOB.status !== 'Broken' ? bullishOB.high : oteLongHigh;
    const entryMid = (entryLow + entryHigh) / 2;

    const invalidation = Math.min(swingLow, entryLow) * 0.998;
    const tp1Candidates = [pdh, eq, swingHigh].filter(v => v > entryMid * 1.003).sort((a, b) => a - b);
    const tp1 = tp1Candidates[0] || swingHigh;
    const tp2Candidates = [pwh, swingHigh, eqh?.level].filter(v => v && v > tp1).sort((a, b) => a - b);
    const tp2 = tp2Candidates[0] || Math.max(swingHigh, tp1);

    const risk = entryMid - invalidation;
    const reward1 = tp1 - entryMid;
    const reward2 = tp2 - entryMid;
    const geometryValid = risk > 0 && reward1 > 0 && reward2 >= reward1 && invalidation < entryMid && entryMid < tp1 && tp1 <= tp2;
    const rr1 = geometryValid ? reward1 / risk : 0;
    const rr2 = geometryValid ? reward2 / risk : 0;
    const riskValid = geometryValid && rr2 >= 1.5;

    const checks = [
      { label: `HTF Trend Aligned (1D: ${d1Bias.status} · 4H: ${h4Bias.status})`, ok: trendOk },
      { label: 'Valid Bullish Structure (BOS / CHoCH)', ok: validStructure },
      { label: 'Confirmed Liquidity Condition (SSL Sweep / EQL)', ok: validLiquidity },
      { label: 'Valid Bullish OB or Open Bullish FVG', ok: validZone },
      { label: 'Price in Discount / OTE Zone + Valid Risk Geometry', ok: inDiscount && riskValid }
    ];

    const score = checks.filter(c => c.ok).length;
    const qualified = validStructure && trendOk && validZone && riskValid && (validLiquidity || inDiscount);

    return {
      direction: 'LONG',
      qualified,
      score,
      entryLow,
      entryHigh,
      entryMid,
      stopLoss: invalidation,
      tp1,
      tp2,
      rr1: Number(rr1.toFixed(2)),
      rr2: Number(rr2.toFixed(2)),
      geometryValid,
      checks
    };
  };

  const evalShort = () => {
    const validStructure = structureTrend === 'Bearish' || lastBOS?.dir === 'Bearish' || lastCHoCH?.dir === 'Bearish';
    const validLiquidity = !!bslSweep || !!eqh;
    const validZone = (bearishOB && bearishOB.status !== 'Broken') || (fvg && fvg.type === 'Bearish FVG' && fvg.status !== 'Mitigated');
    const trendOk = htfBias === 'Bearish' && !hasConflict;
    const inPremium = pctInRange >= 48;

    const entryLow = bearishOB && bearishOB.status !== 'Broken' ? bearishOB.low : oteShortLow;
    const entryHigh = bearishOB && bearishOB.status !== 'Broken' ? bearishOB.high : oteShortHigh;
    const entryMid = (entryLow + entryHigh) / 2;

    const invalidation = Math.max(swingHigh, entryHigh) * 1.002;
    const tp1Candidates = [pdl, eq, swingLow].filter(v => v < entryMid * 0.997).sort((a, b) => b - a);
    const tp1 = tp1Candidates[0] || swingLow;
    const tp2Candidates = [pwl, swingLow, eql?.level].filter(v => v && v < tp1).sort((a, b) => b - a);
    const tp2 = tp2Candidates[0] || Math.min(swingLow, tp1);

    const risk = invalidation - entryMid;
    const reward1 = entryMid - tp1;
    const reward2 = entryMid - tp2;
    const geometryValid = risk > 0 && reward1 > 0 && reward2 >= reward1 && invalidation > entryMid && entryMid > tp1 && tp1 >= tp2;
    const rr1 = geometryValid ? reward1 / risk : 0;
    const rr2 = geometryValid ? reward2 / risk : 0;
    const riskValid = geometryValid && rr2 >= 1.5;

    const checks = [
      { label: `HTF Trend Aligned (1D: ${d1Bias.status} · 4H: ${h4Bias.status})`, ok: trendOk },
      { label: 'Valid Bearish Structure (BOS / CHoCH)', ok: validStructure },
      { label: 'Confirmed Liquidity Condition (BSL Sweep / EQH)', ok: validLiquidity },
      { label: 'Valid Bearish OB or Open Bearish FVG', ok: validZone },
      { label: 'Price in Premium / OTE Zone + Valid Risk Geometry', ok: inPremium && riskValid }
    ];

    const score = checks.filter(c => c.ok).length;
    const qualified = validStructure && trendOk && validZone && riskValid && (validLiquidity || inPremium);

    return {
      direction: 'SHORT',
      qualified,
      score,
      entryLow,
      entryHigh,
      entryMid,
      stopLoss: invalidation,
      tp1,
      tp2,
      rr1: Number(rr1.toFixed(2)),
      rr2: Number(rr2.toFixed(2)),
      geometryValid,
      checks
    };
  };

  const longSetup = evalLong();
  const shortSetup = evalShort();

  let activeSetup;
  if (longSetup.qualified && !shortSetup.qualified) {
    activeSetup = { status: 'LONG', ...longSetup };
  } else if (shortSetup.qualified && !longSetup.qualified) {
    activeSetup = { status: 'SHORT', ...shortSetup };
  } else {
    const bestCandidate = longSetup.score >= shortSetup.score ? longSetup : shortSetup;
    activeSetup = {
      status: 'NO TRADE',
      direction: 'NONE',
      reason: hasConflict
        ? 'Market structure conflict between HTF and LTF.'
        : 'Insufficient confluences or invalid risk/reward geometry. Waiting for closed-candle confirmation.',
      entryLow: null,
      entryHigh: null,
      stopLoss: null,
      tp1: null,
      tp2: null,
      rr1: null,
      rr2: null,
      reference: bestCandidate.geometryValid ? bestCandidate : null,
      checks: bestCandidate.checks
    };
  }

  return {
    price,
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
      htfBias,
      ltfConfirm,
      trendAligned,
      hasConflict
    },
    keyLevels: { pwh, pdh, pdl, pwl },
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
// 3. CANDLESTICK & CHART PATTERNS (Closed Candles Only)
// =========================================================================
export function analyzePatterns(candles) {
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
    price: last.close,
    primaryCandle,
    chartPattern,
    detectedList,
    badge: chartPattern.status === 'Confirmed' ? 'Bullish · confirmed' : 'Forming · wait for close'
  };
}

// =========================================================================
// 4. MOVING AVERAGES (True EMA 20, 50, 200)
// =========================================================================
export function analyzeMA(candles) {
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
// 5. ICHIMOKU CLOUD (9, 26, 52 — Properly Shifted Senkou A/B by +26)
// =========================================================================
export function analyzeIchimoku(candles) {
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

  // Shift Senkou Span A & B forward by 26 periods (standard Ichimoku Kumo displacement)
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
  const t = tenkan[idx] ?? price;
  const k = kijun[idx] ?? price;
  const sA = senkouA[idx] ?? ((t + k) / 2);
  const sB = senkouB[idx] ?? k;
  const cloudTop = Math.max(sA, sB);
  const cloudBot = Math.min(sA, sB);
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

  const aboveCloud = price > cloudTop;
  const belowCloud = price < cloudBot;

  return {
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
// 6. RELATIVE STRENGTH INDEX (Wilder RSI 14 + Bullish & Bearish Divergence)
// =========================================================================
export function analyzeRSI(candles, period = 14) {
  const closes = candles.map(c => c.close);
  const rsi = new Array(closes.length).fill(null);
  if (closes.length <= period) {
    return { rsi, current: 50, maxRsi: 50, minRsi: 50, toOverbought: 20, toOversold: 20, divergence: null, badge: 'සාමාන්‍ය කලාපය', badgeType: 'amber' };
  }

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
  const current = rsi[rsi.length - 1] ?? 50;
  const maxRsi = validRsi.length ? Math.max(...validRsi) : current;
  const minRsi = validRsi.length ? Math.min(...validRsi) : current;

  // Pivot-based Bullish & Bearish RSI Divergence in last 36 candles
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
// 7. MACD (12, 26, 9 — Signal EMA seeded only on valid MACD values)
// =========================================================================
export function analyzeMACD(candles) {
  const closes = candles.map(c => c.close);
  const ema12 = calcEMA(closes, 12);
  const ema26 = calcEMA(closes, 26);
  const macdLine = closes.map((_, i) => (ema12[i] != null && ema26[i] != null ? ema12[i] - ema26[i] : null));
  const signalLine = calcEMA(macdLine, 9);
  const hist = macdLine.map((v, i) => (v != null && signalLine[i] != null ? v - signalLine[i] : null));

  const idx = closes.length - 1;
  const m = macdLine[idx] ?? 0;
  const s = signalLine[idx] ?? 0;
  const h = hist[idx] ?? 0;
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
    macdLine,
    signalLine,
    hist,
    m,
    s,
    h,
    histGrowing: Math.abs(h) > Math.abs(hPrev),
    bullish: m >= s,
    aboveZero: m >= 0,
    lastCross,
    badge: m >= s ? 'Bullish momentum' : 'Bearish momentum',
    badgeType: m >= s ? 'green' : 'red'
  };
}

// =========================================================================
// 8. BOLLINGER BANDS (20, 2) + SQUEEZE
// =========================================================================
export function analyzeBollinger(candles, period = 20, mult = 2) {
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
  const u = upper[idx] ?? price * 1.02;
  const m = mid[idx] ?? price;
  const l = lower[idx] ?? price * 0.98;
  const bandwidth = bw[idx] ?? 0;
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
// 9. VOLUME PROFILE (VPVR) & VWAP
// =========================================================================
export function analyzeVolumeProfile(candles, binsCount = 24) {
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
// 10. FIBONACCI RETRACEMENT & EXTENSION (Swing-Direction Aware)
// =========================================================================
export function analyzeFibonacci(candles) {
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
// 11. ALL-IN-ONE CONFLUENCE SCORE (Aggregates Real Closed-Candle Signals)
// =========================================================================
export function analyzeConfluence(candles) {
  if (!Array.isArray(candles) || candles.length < 60) {
    return { bullish: 0, bearish: 0, neutral: 0, total: 0, verdict: 'Insufficient Data', badgeType: 'gray', items: [] };
  }

  const zones = analyzeZones(candles);
  const ma = analyzeMA(candles);
  const ichi = analyzeIchimoku(candles);
  const rsi = analyzeRSI(candles);
  const macd = analyzeMACD(candles);
  const bb = analyzeBollinger(candles);
  const vpvr = analyzeVolumeProfile(candles);
  const fib = analyzeFibonacci(candles);
  const pat = analyzePatterns(candles);

  const items = [
    {
      name: 'Zones (S/D)',
      signal: zones.rangePos < 0.35 ? 'Bullish' : (zones.rangePos > 0.65 ? 'Bearish' : 'Neutral'),
      detail: zones.positionBadge
    },
    {
      name: 'EMA 20/50/200',
      signal: ma.trendType === 'green' ? 'Bullish' : (ma.trendType === 'red' ? 'Bearish' : 'Neutral'),
      detail: ma.trendBadge
    },
    {
      name: 'Ichimoku Cloud',
      signal: ichi.aboveCloud ? 'Bullish' : (ichi.belowCloud ? 'Bearish' : 'Neutral'),
      detail: ichi.badge
    },
    {
      name: 'RSI (14)',
      signal: rsi.current <= 35 || rsi.divergence?.type === 'Bullish' ? 'Bullish' : (rsi.current >= 65 || rsi.divergence?.type === 'Bearish' ? 'Bearish' : (rsi.current > 52 ? 'Bullish' : (rsi.current < 48 ? 'Bearish' : 'Neutral'))),
      detail: `RSI ${Math.round(rsi.current)}`
    },
    {
      name: 'MACD (12/26/9)',
      signal: macd.bullish && macd.aboveZero ? 'Bullish' : (!macd.bullish && !macd.aboveZero ? 'Bearish' : 'Neutral'),
      detail: macd.badge
    },
    {
      name: 'Bollinger Bands',
      signal: bb.price > bb.m && bb.expanding ? 'Bullish' : (bb.price < bb.m && bb.expanding ? 'Bearish' : 'Neutral'),
      detail: bb.badge
    },
    {
      name: 'VPVR & VWAP',
      signal: vpvr.price >= vpvr.poc && vpvr.price >= vpvr.currentVwap ? 'Bullish' : (vpvr.price < vpvr.poc && vpvr.price < vpvr.currentVwap ? 'Bearish' : 'Neutral'),
      detail: vpvr.badge
    },
    {
      name: 'Fibonacci',
      signal: fib.bullishImpulse ? 'Bullish' : 'Bearish',
      detail: fib.bullishImpulse ? 'Bullish Impulse' : 'Bearish Impulse'
    },
    {
      name: 'Patterns',
      signal: pat.primaryCandle.bias === 'Bullish' ? 'Bullish' : (pat.primaryCandle.bias === 'Bearish' ? 'Bearish' : 'Neutral'),
      detail: pat.primaryCandle.name
    }
  ];

  const bullish = items.filter(i => i.signal === 'Bullish').length;
  const bearish = items.filter(i => i.signal === 'Bearish').length;
  const neutral = items.filter(i => i.signal === 'Neutral').length;
  const total = items.length;

  let verdict = 'Neutral / Mixed';
  let badgeType = 'amber';
  if (bullish >= 6 && bullish > bearish + 2) { verdict = 'Strong Bullish Confluence'; badgeType = 'green'; }
  else if (bullish >= 5 && bullish > bearish) { verdict = 'Bullish Bias'; badgeType = 'green'; }
  else if (bearish >= 6 && bearish > bullish + 2) { verdict = 'Strong Bearish Confluence'; badgeType = 'red'; }
  else if (bearish >= 5 && bearish > bullish) { verdict = 'Bearish Bias'; badgeType = 'red'; }

  return { bullish, bearish, neutral, total, verdict, badgeType, items };
}

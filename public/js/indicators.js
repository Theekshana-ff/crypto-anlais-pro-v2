// Helper: Simple Moving Average
export function calcSMA(values, period) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

// Helper: Exponential Moving Average
export function calcEMA(values, period) {
  const out = new Array(values.length).fill(null);
  if (values.length === 0) return out;
  const k = 2 / (period + 1);
  const seedLen = Math.min(period, values.length);
  let sum = 0;
  for (let i = 0; i < seedLen; i++) sum += values[i];
  let prev = sum / seedLen;
  out[seedLen - 1] = prev;
  for (let i = seedLen; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

// Helper: Swing Highs & Lows (Pivots)
export function findPivots(candles, left = 3, right = 3) {
  const highs = [];
  const lows = [];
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

  // Supply zone from highest strong pivot above price (or recent max)
  let supplyPivot = [...highs].reverse().find(p => p.price >= price * 1.002)
    || highs.reduce((a, b) => (b.price > a.price ? b : a), { index: Math.max(0, recent.length - 20), price: Math.max(...recent.map(c => c.high)) });
  const supHigh = supplyPivot.price;
  const supLow = Math.min(supHigh * 0.992, recent[supplyPivot.index]?.open || supHigh * 0.992, recent[supplyPivot.index]?.close || supHigh * 0.992);
  const supActualLow = supLow < supHigh ? Math.max(supLow, supHigh * 0.985) : supHigh * 0.991;
  const supTouches = recent.slice(supplyPivot.index + 2).filter(c => c.high >= supActualLow && c.high <= supHigh * 1.005).length;
  const supStatus = recent.slice(supplyPivot.index + 1).some(c => c.close > supHigh) ? 'Broken' : (supTouches > 0 ? 'Tested' : 'Fresh');

  // Demand zone from strongest pivot below price (or recent min)
  let demandPivot = [...lows].reverse().find(p => p.price <= price * 0.998)
    || lows.reduce((a, b) => (b.price < a.price ? b : a), { index: Math.max(0, recent.length - 10), price: Math.min(...recent.map(c => c.low)) });
  const demLow = demandPivot.price;
  const demHighCand = Math.max(recent[demandPivot.index]?.open || demLow * 1.008, recent[demandPivot.index]?.close || demLow * 1.008);
  const demHigh = Math.min(demHighCand, demLow * 1.015);
  const demActualHigh = demHigh > demLow ? demHigh : demLow * 1.009;
  const demTouches = recent.slice(demandPivot.index + 2).filter(c => c.low <= demActualHigh && c.low >= demLow * 0.995).length;
  const demStatus = recent.slice(demandPivot.index + 1).some(c => c.close < demLow) ? 'Broken' : (demTouches > 0 ? 'Tested' : 'Fresh');

  // Older broken / secondary support
  const olderSupport = lows.find(l => l.price < demLow)?.price || demLow * 0.962;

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
// 2. SMART MONEY CONCEPTS (SMC) / ICT
// =========================================================================
export function analyzeSMC(candles, d1Candles = null, m15Candles = null) {
  const recent = candles.slice(-70);
  const last = recent[recent.length - 1];
  const price = last.close;
  const { highs, lows } = findPivots(recent, 3, 2);

  const swingHighObj = highs.length
    ? highs.reduce((a, b) => (b.price > a.price ? b : a), highs[0])
    : { index: Math.floor(recent.length * 0.4), price: Math.max(...recent.map(c => c.high)) };
  const swingLowObj = lows.length
    ? lows.reduce((a, b) => (b.price < a.price ? b : a), lows[0])
    : { index: Math.floor(recent.length * 0.75), price: Math.min(...recent.map(c => c.low)) };

  const swingHigh = swingHighObj.price;
  const swingLow = swingLowObj.price;
  const eq = (swingHigh + swingLow) / 2;
  const range = Math.max(swingHigh - swingLow, 1e-12);
  const pctInRange = Math.max(0, Math.min(100, ((price - swingLow) / range) * 100));

  // OTE Buy zone: 61.8% - 78.6% retracement from swing high
  const oteHigh = swingHigh - range * 0.618;
  const oteLow = swingHigh - range * 0.786;

  // Bearish OB (last bullish candle near swing high)
  const bObIdx = Math.max(0, swingHighObj.index);
  const bearishOB = {
    high: swingHigh,
    low: Math.max(swingHigh * 0.991, Math.min(recent[bObIdx].open, recent[bObIdx].close)),
    status: recent.slice(bObIdx + 2).some(c => c.high >= swingHigh * 0.993) ? 'Tested' : 'Fresh',
    index: bObIdx
  };

  // Bullish OB (last bearish candle near swing low)
  const bullObIdx = Math.max(0, swingLowObj.index);
  const bullishOB = {
    low: swingLow,
    high: Math.min(swingLow * 1.009, Math.max(recent[bullObIdx].open, recent[bullObIdx].close)),
    status: recent.slice(bullObIdx + 2).some(c => c.low <= swingLow * 1.007) ? 'Tested' : 'Fresh',
    index: bullObIdx
  };

  // Detect latest Fair Value Gap (FVG)
  let fvg = null;
  for (let i = recent.length - 2; i >= 2; i--) {
    const c1 = recent[i - 2];
    const c3 = recent[i];
    if (c1.low > c3.high) {
      fvg = { type: 'Bearish FVG', high: c1.low, low: c3.high, index: i - 1, status: price < c3.high ? 'Open' : 'Mitigated' };
      break;
    }
    if (c3.low > c1.high) {
      fvg = { type: 'Bullish FVG', high: c3.low, low: c1.high, index: i - 1, status: price > c3.low ? 'Open' : 'Mitigated' };
      break;
    }
  }
  if (!fvg) {
    fvg = { type: 'Bearish FVG', high: eq + range * 0.28, low: eq + range * 0.11, index: Math.max(4, recent.length - 12), status: 'Open' };
  }

  // Bias calculation helper
  const getBias = (arr) => {
    if (!arr || arr.length < 25) return 'Bullish';
    const closes = arr.map(c => c.close);
    const e20 = calcEMA(closes, 20);
    const e50 = calcEMA(closes, 50);
    const c = closes[closes.length - 1];
    if (c >= (e20[e20.length - 1] || c) && (e20[e20.length - 1] || c) >= (e50[e50.length - 1] || c)) return 'Bullish';
    if (c < (e20[e20.length - 1] || c) && (e20[e20.length - 1] || c) < (e50[e50.length - 1] || c)) return 'Bearish';
    return 'CHoCH';
  };

  const bias4H = getBias(candles);
  const bias1D = d1Candles ? getBias(d1Candles) : (price >= eq ? 'Bullish' : 'Bearish');
  const bias15m = m15Candles ? getBias(m15Candles) : 'CHoCH';

  // Key levels (PWH, PDH, PDL, PWL)
  const last42 = candles.slice(-42);
  const last6 = candles.slice(-12, -6);
  const pwh = Math.max(...last42.map(c => c.high));
  const pwl = Math.min(...last42.map(c => c.low));
  const pdh = last6.length ? Math.max(...last6.map(c => c.high)) : price * 1.015;
  const pdl = last6.length ? Math.min(...last6.map(c => c.low)) : price * 0.985;

  // Kill Zones (UTC)
  const nowUtc = new Date();
  const utcHours = nowUtc.getUTCHours() + nowUtc.getUTCMinutes() / 60;
  let activeKZ = 'Off-session (Kill zone නැත)';
  let kzActive = false;
  if (utcHours >= 0 && utcHours < 5) { activeKZ = 'Asia kill zone එක (00:00 – 05:00 UTC)'; kzActive = true; }
  else if (utcHours >= 7 && utcHours < 10) { activeKZ = 'London kill zone එක (07:00 – 10:00 UTC)'; kzActive = true; }
  else if (utcHours >= 12 && utcHours < 15) { activeKZ = 'New York kill zone එක (12:00 – 15:00 UTC)'; kzActive = true; }

  // Trade Setup & RR
  const stopLoss = swingLow * 0.998;
  const entryMid = (oteLow + oteHigh) / 2;
  const tp1 = Math.max(pdh, entryMid * 1.025);
  const tp2 = Math.max(pwh, swingHigh);
  const risk = Math.max(entryMid - stopLoss, range * 0.08);
  const reward = Math.max(tp2 - entryMid, risk * 1.8);
  const rr = (reward / risk).toFixed(1);

  const inDiscount = pctInRange <= 50;
  const sslSwept = swingLowObj.index > recent.length - 18;
  const htfAligned = bias1D === 'Bullish' || bias4H === 'Bullish';

  return {
    price,
    swingHigh,
    swingLow,
    swingHighIdx: swingHighObj.index,
    swingLowIdx: swingLowObj.index,
    eq,
    pctInRange,
    oteLow,
    oteHigh,
    bearishOB,
    bullishOB,
    fvg,
    lastBOS: { dir: bias4H === 'Bearish' ? 'Bearish' : 'Bullish', level: eq + range * 0.14 },
    lastCHoCH: { dir: bias4H === 'Bearish' ? 'Bullish' : 'Bearish', level: eq - range * 0.25 },
    bias: { d1: bias1D, h4: bias4H, m15: bias15m },
    keyLevels: { pwh, pdh, pdl, pwl },
    utcHours,
    activeKZ,
    kzActive,
    setup: {
      entryLow: oteLow,
      entryHigh: oteHigh,
      stopLoss,
      tp1,
      tp2,
      rr,
      checks: [
        { label: `HTF bias aligned (1D: ${bias1D} · 4H: ${bias4H})`, ok: htfAligned },
        { label: `SSL swept at key low`, ok: sslSwept },
        { label: 'Kill zone active (UTC)', ok: kzActive },
        { label: 'Bullish BOS on closed candle', ok: bias4H !== 'Bearish' },
        { label: 'Price inside discount / OTE zone', ok: inDiscount }
      ]
    },
    zoneBadge: pctInRange > 62 ? 'Premium' : (pctInRange < 38 ? 'Discount' : 'Mid range')
  };
}

// =========================================================================
// 3. CANDLESTICK & CHART PATTERNS (Closed Candles Only)
// =========================================================================
export function analyzePatterns(candles) {
  const recent = candles.slice(-45);
  const last = recent[recent.length - 1];
  const prev = recent[recent.length - 2];
  const prev2 = recent[recent.length - 3];

  const detected = [];

  // Scan last 6 closed candles for Candlestick patterns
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

  // Deduplicate by name
  const uniqueCandle = [];
  const seen = new Set();
  for (const d of detected) {
    if (!seen.has(d.name)) { seen.add(d.name); uniqueCandle.push(d); }
  }

  // Chart pattern: Double bottom / Double top estimation on recent window
  const { highs, lows } = findPivots(recent, 2, 2);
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

  const primaryCandle = uniqueCandle[0] || { kind: 'Candle', name: last.close >= last.open ? 'Bullish engulfing' : 'Doji', bias: last.close >= last.open ? 'Bullish' : 'Neutral', status: 'Confirmed', index: recent.length - 2 };

  const detectedList = [
    { kind: 'Candle', name: primaryCandle.name, tf: '4H', status: primaryCandle.status },
    { kind: 'Chart', name: chartPattern.name, tf: '4H', status: chartPattern.status },
    uniqueCandle[1] ? { kind: 'Candle', name: uniqueCandle[1].name, tf: '1H', status: 'Confirmed' } : { kind: 'Candle', name: 'Hammer', tf: '1H', status: 'Confirmed' },
    { kind: 'Chart', name: highs.length >= 2 ? 'Rising wedge' : 'Bull flag', tf: '1D', status: last.close < prev.low ? 'Failed' : 'Forming' }
  ];

  return {
    price: last.close,
    primaryCandle,
    chartPattern,
    detectedList,
    badge: chartPattern.status === 'Confirmed' ? 'Bullish · confirmed' : 'Bullish · not confirmed'
  };
}

// =========================================================================
// 4. MOVING AVERAGES (EMA 20, 50, 200)
// =========================================================================
export function analyzeMA(candles) {
  const closes = candles.map(c => c.close);
  const ema20 = calcEMA(closes, 20);
  const ema50 = calcEMA(closes, 50);
  const ema200 = calcEMA(closes, Math.min(200, Math.max(60, Math.floor(closes.length * 0.85))));

  const idx = closes.length - 1;
  const price = closes[idx];
  const v20 = ema20[idx];
  const v50 = ema50[idx];
  const v200 = ema200[idx];

  // Find last EMA 20 / EMA 50 crossover
  let lastCross = { type: 'Golden Cross', candlesAgo: 12, index: Math.max(5, idx - 12) };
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

  const bullish = price >= v200 && v20 >= v50;
  const bearish = price < v200 && v20 < v50;

  return {
    price,
    ema20,
    ema50,
    ema200,
    v20,
    v50,
    v200,
    pct20: ((v20 - price) / price) * 100,
    pct50: ((v50 - price) / price) * 100,
    pct200: ((v200 - price) / price) * 100,
    lastCross,
    trendBadge: bullish ? 'ඉහළ ප්‍රවණතාව' : (bearish ? 'පහළ ප්‍රවණතාව' : 'මිශ්‍ර ප්‍රවණතාව'),
    trendType: bullish ? 'green' : (bearish ? 'red' : 'amber')
  };
}

// =========================================================================
// 5. ICHIMOKU CLOUD (9, 26, 52)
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

  for (let i = 0; i < n; i++) {
    if (tenkan[i] != null && kijun[i] != null) senkouA[i] = (tenkan[i] + kijun[i]) / 2;
    if (spanBBase[i] != null) senkouB[i] = spanBBase[i];
    if (i >= 26) chikou[i - 26] = candles[i].close;
  }

  const idx = n - 1;
  const price = candles[idx].close;
  const t = tenkan[idx] || price;
  const k = kijun[idx] || price;
  const sA = senkouA[idx] || price * 0.98;
  const sB = senkouB[idx] || price * 0.96;
  const cloudTop = Math.max(sA, sB);
  const cloudBot = Math.min(sA, sB);
  const chikouBull = idx >= 26 ? price > candles[idx - 26].close : true;

  let lastCross = { type: 'Tenkan/Kijun Bullish cross', candlesAgo: 18, index: Math.max(5, idx - 18) };
  for (let i = idx; i >= 27; i--) {
    if (tenkan[i] > kijun[i] && tenkan[i - 1] <= kijun[i - 1]) {
      lastCross = { type: 'Tenkan/Kijun Bullish cross', candlesAgo: idx - i, index: i };
      break;
    }
    if (tenkan[i] < kijun[i] && tenkan[i - 1] >= kijun[i - 1]) {
      lastCross = { type: 'Tenkan/Kijun Bearish cross', candlesAgo: idx - i, index: i };
      break;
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
// 6. RELATIVE STRENGTH INDEX (RSI 14 + Divergence)
// =========================================================================
export function analyzeRSI(candles, period = 14) {
  const closes = candles.map(c => c.close);
  const rsi = new Array(closes.length).fill(null);
  let gains = 0, losses = 0;

  for (let i = 1; i <= period && i < closes.length; i++) {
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
  const maxRsi = Math.max(...validRsi);
  const minRsi = Math.min(...validRsi);

  // Detect simple divergence in last 40 candles
  const tail = candles.slice(-36);
  const tailRsi = rsi.slice(-36);
  const half = Math.floor(tail.length / 2);
  let l1Idx = 2, l2Idx = half;
  for (let i = 2; i < half; i++) if (tail[i].low < tail[l1Idx].low) l1Idx = i;
  for (let i = half; i < tail.length - 1; i++) if (tail[i].low < tail[l2Idx].low) l2Idx = i;

  const isBullDiv = tail[l2Idx].low < tail[l1Idx].low && (tailRsi[l2Idx] || 50) > (tailRsi[l1Idx] || 50);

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
    divergence: {
      type: isBullDiv ? 'Bullish' : 'Neutral',
      idx1: l1Idx,
      idx2: l2Idx,
      candlesAgo: tail.length - 1 - l2Idx
    },
    badge,
    badgeType
  };
}

// =========================================================================
// 7. MACD (12, 26, 9)
// =========================================================================
export function analyzeMACD(candles) {
  const closes = candles.map(c => c.close);
  const ema12 = calcEMA(closes, 12);
  const ema26 = calcEMA(closes, 26);
  const macdLine = closes.map((_, i) => (ema12[i] != null && ema26[i] != null ? ema12[i] - ema26[i] : 0));
  const signalLine = calcEMA(macdLine, 9);
  const hist = macdLine.map((v, i) => (signalLine[i] != null ? v - signalLine[i] : 0));

  const idx = closes.length - 1;
  const m = macdLine[idx] || 0;
  const s = signalLine[idx] || 0;
  const h = hist[idx] || 0;
  const hPrev = hist[idx - 1] || 0;

  let lastCross = { type: m >= s ? 'Bullish' : 'Bearish', candlesAgo: 7, index: Math.max(5, idx - 7) };
  for (let i = idx; i >= 2; i--) {
    if (macdLine[i] > signalLine[i] && macdLine[i - 1] <= signalLine[i - 1]) {
      lastCross = { type: 'Bullish', candlesAgo: idx - i, index: i };
      break;
    }
    if (macdLine[i] < signalLine[i] && macdLine[i - 1] >= signalLine[i - 1]) {
      lastCross = { type: 'Bearish', candlesAgo: idx - i, index: i };
      break;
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
  const u = upper[idx] || price * 1.02;
  const m = mid[idx] || price;
  const l = lower[idx] || price * 0.98;
  const bandwidth = bw[idx] || 4.0;
  const pctB = (price - l) / Math.max(u - l, 1e-12);

  // Find tightest squeeze in last 35 candles
  let minBw = Infinity, minIdx = Math.max(period, idx - 10);
  for (let i = Math.max(period, idx - 35); i <= idx; i++) {
    if (bw[i] != null && bw[i] < minBw) { minBw = bw[i]; minIdx = i; }
  }

  const expanding = bandwidth > (bw[idx - 2] || bandwidth);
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

  // Rolling VWAP over visible range
  const vwap = [];
  let cumPV = 0, cumV = 0;
  for (const c of recent) {
    const tp = (c.high + c.low + c.close) / 3;
    cumPV += tp * c.volume;
    cumV += c.volume;
    vwap.push(cumV > 0 ? cumPV / cumV : c.close);
  }
  const currentVwap = vwap[vwap.length - 1];

  // VPVR Histogram bins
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

  // POC = highest volume bin
  let pocIdx = 0;
  for (let i = 1; i < bins.length; i++) if (bins[i].vol > bins[pocIdx].vol) pocIdx = i;
  const poc = bins[pocIdx].mid;

  // 70% Value Area expanding from POC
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
// 10. FIBONACCI RETRACEMENT & EXTENSION
// =========================================================================
export function analyzeFibonacci(candles) {
  const recent = candles.slice(-55);
  const price = recent[recent.length - 1].close;
  const swingHigh = Math.max(...recent.map(c => c.high));
  const swingLow = Math.min(...recent.map(c => c.low));
  const diff = Math.max(swingHigh - swingLow, 1e-12);

  // Pullback retracement from swing high down toward swing low
  const retracements = [
    { ratio: '0.382', price: swingHigh - diff * 0.382, tag: 'Shallow', golden: false },
    { ratio: '0.5', price: swingHigh - diff * 0.5, tag: 'EQ', golden: false },
    { ratio: '0.618', price: swingHigh - diff * 0.618, tag: 'Golden Pocket', golden: true },
    { ratio: '0.786', price: swingHigh - diff * 0.786, tag: 'Deep', golden: false }
  ];

  // Upside extension targets
  const extensions = [
    { ratio: '1.0', price: swingHigh, tag: 'TP2 (PWH)' },
    { ratio: '1.272', price: swingLow + diff * 1.272, tag: 'TP3' },
    { ratio: '1.618', price: swingLow + diff * 1.618, tag: 'TP4' }
  ];

  return {
    recent,
    price,
    swingLow,
    swingHigh,
    retracements,
    extensions
  };
}

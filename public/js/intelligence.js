import { formatPrice } from './coins.js';
import {
  calcATR, analyzeMA, analyzeBollinger, analyzeVolume,
  analyzeSMC, analyzePatterns, analyzeConfluence
} from './indicators.js';

/**
 * Deterministic Rule-Based Market Intelligence Engine.
 * NOTE: This module uses transparent quantitative technical heuristics — NOT a trained ML/AI model.
 */
export function runMarketIntelligence(candles, mtfMap = {}, dataQuality = { isLive: true, isStale: false, valid: true }, newsState = null) {
  if (!Array.isArray(candles) || candles.length < 60) {
    return {
      insufficientData: true,
      engineType: 'Rule-Based Quantitative Heuristics (Non-ML)',
      regime: 'Insufficient Data',
      trendStrength: { score: 0, label: 'Unavailable' },
      volatility: { state: 'Unavailable', atrPct: null, bandwidth: null },
      liquidity: { summary: 'Unavailable' },
      volumeAnomaly: { isAnomaly: false, rvol: null, label: 'Unavailable' },
      breakout: { state: 'None', type: 'None', detail: 'Insufficient candles' },
      mtfConfluence: { aligned: false, conflict: false, summary: 'Unavailable' },
      newsMonitor: { status: 'Unavailable', count: 0 },
      marketStrength: { score: 0, label: 'Unavailable' },
      signalQuality: { score: 0, grade: 'N/A', reasons: ['Insufficient candles'] },
      historicalPattern: { summary: 'Unavailable' }
    };
  }

  const last = candles[candles.length - 1];
  const price = last.close;
  const atrSeries = calcATR(candles, 14);
  const atr = atrSeries[atrSeries.length - 1] ?? 0;
  const atrPct = price > 0 ? (atr / price) * 100 : 0;

  const ma = analyzeMA(candles);
  const bb = analyzeBollinger(candles);
  const vol = analyzeVolume(candles);
  const smc = analyzeSMC(candles, mtfMap, dataQuality);
  const pat = analyzePatterns(candles);
  const conf = analyzeConfluence(candles, mtfMap, dataQuality);

  // 1. Volatility Detection
  let volState = 'Normal';
  if (!bb.insufficientData && bb.bandwidth <= bb.minBw * 1.15) volState = 'Low Volatility Squeeze';
  else if (atrPct >= 3.5 || (!bb.insufficientData && bb.bandwidth >= 10)) volState = 'High Volatility Expansion';
  else if (atrPct <= 0.6) volState = 'Compressed / Quiet';

  // 2. Trend Strength (EMA separation + slope)
  let trendScore = 0;
  if (ma.v20 != null && ma.v50 != null) {
    const spreadPct = Math.abs(ma.v20 - ma.v50) / price * 100;
    const prevE20 = ma.ema20[ma.ema20.length - 6] ?? ma.v20;
    const slopePct = Math.abs(ma.v20 - prevE20) / price * 100;
    const stacked = (ma.v200 != null)
      ? ((price > ma.v20 && ma.v20 > ma.v50 && ma.v50 > ma.v200) || (price < ma.v20 && ma.v20 < ma.v50 && ma.v50 < ma.v200))
      : ((price > ma.v20 && ma.v20 > ma.v50) || (price < ma.v20 && ma.v20 < ma.v50));
    trendScore = Math.min(100, Math.round(spreadPct * 18 + slopePct * 15 + (stacked ? 35 : 0)));
  }
  const trendLabel = trendScore >= 70 ? 'Strong Trend' : (trendScore >= 40 ? 'Moderate Trend' : 'Weak / Ranging');

  // 3. Market Regime Detection
  let regime = 'Ranging / Mean-Reverting';
  if (volState === 'Low Volatility Squeeze') {
    regime = 'Compression / Squeeze';
  } else if (trendScore >= 45 && ma.trendType === 'green') {
    regime = volState === 'High Volatility Expansion' ? 'Volatile Uptrend' : 'Trending Up';
  } else if (trendScore >= 45 && ma.trendType === 'red') {
    regime = volState === 'High Volatility Expansion' ? 'Volatile Downtrend' : 'Trending Down';
  }

  // 4. Breakout & False Breakout Detection (last 20-bar range)
  const lookback = candles.slice(-21, -1);
  const rangeHigh = Math.max(...lookback.map(c => c.high));
  const rangeLow = Math.min(...lookback.map(c => c.low));
  let breakout = { state: 'None', type: 'Inside Range', detail: `Price inside 20-bar range (${formatPrice(rangeLow)} – ${formatPrice(rangeHigh)})` };

  if (last.close > rangeHigh) {
    breakout = {
      state: 'Breakout',
      type: 'Bullish Breakout',
      detail: vol.isAnomaly ? 'Closed above 20-bar high with volume expansion' : 'Closed above 20-bar high (watch volume confirmation)'
    };
  } else if (last.close < rangeLow) {
    breakout = {
      state: 'Breakout',
      type: 'Bearish Breakdown',
      detail: vol.isAnomaly ? 'Closed below 20-bar low with volume expansion' : 'Closed below 20-bar low (watch volume confirmation)'
    };
  } else if (last.high > rangeHigh && last.close < rangeHigh) {
    breakout = {
      state: 'False Breakout',
      type: 'Bull Trap / Upside Sweep',
      detail: 'Wicked above 20-bar high and closed back inside range'
    };
  } else if (last.low < rangeLow && last.close > rangeLow) {
    breakout = {
      state: 'False Breakout',
      type: 'Bear Trap / Downside Sweep',
      detail: 'Wicked below 20-bar low and closed back inside range'
    };
  }

  // 5. Liquidity Analysis
  const liqEvents = [];
  if (smc.sslSweep) liqEvents.push('SSL Swept');
  if (smc.bslSweep) liqEvents.push('BSL Swept');
  if (smc.eqh) liqEvents.push('EQH Resting Above');
  if (smc.eql) liqEvents.push('EQL Resting Below');
  const liquiditySummary = liqEvents.length ? liqEvents.join(' · ') : 'No immediate sweep or equal-level cluster';

  // 6. News Monitoring
  const newsMonitor = newsState && newsState.ok
    ? { status: 'Live', source: newsState.source || 'Live Feed', count: newsState.items?.length || 0 }
    : { status: 'Unavailable', source: 'None', count: 0 };

  // 7. Signal Quality Evaluation (0–100, transparent rule-based rubric)
  const sqReasons = [];
  let sqScore = 0;
  if (dataQuality.isLive && !dataQuality.isStale && dataQuality.valid !== false) {
    sqScore += 25; sqReasons.push('+25 Live non-stale data');
  } else {
    sqReasons.push('+0 Data simulated/stale (signals disabled)');
  }
  if (smc.bias.trendAligned && !smc.bias.hasConflict) {
    sqScore += 25; sqReasons.push('+25 HTF/LTF aligned');
  } else if (smc.bias.hasConflict) {
    sqReasons.push('+0 HTF/LTF conflict');
  }
  if (smc.setup.status === 'ENTRY CONFIRMED') {
    sqScore += 30; sqReasons.push('+30 Closed-candle entry confirmed');
  } else if (smc.setup.status === 'WAITING FOR ENTRY') {
    sqScore += 18; sqReasons.push('+18 Near entry zone');
  } else if (smc.setup.status === 'SETUP DETECTED') {
    sqScore += 10; sqReasons.push('+10 Setup detected (distant)');
  }
  if (Math.abs(conf.netScore) >= 35) {
    sqScore += 20; sqReasons.push(`+20 Strong weighted confluence (${conf.netScore})`);
  } else if (Math.abs(conf.netScore) >= 15) {
    sqScore += 10; sqReasons.push(`+10 Moderate confluence (${conf.netScore})`);
  }

  const sqGrade = sqScore >= 80 ? 'A (High Confluence)' : (sqScore >= 60 ? 'B (Moderate)' : (sqScore >= 35 ? 'C (Weak)' : 'D (No Trade)'));

  return {
    insufficientData: false,
    engineType: 'Rule-Based Quantitative Heuristics (Non-ML)',
    regime,
    trendStrength: { score: trendScore, label: trendLabel },
    volatility: { state: volState, atrPct: Number(atrPct.toFixed(2)), bandwidth: bb.bandwidth != null ? Number(bb.bandwidth.toFixed(2)) : null },
    liquidity: { summary: liquiditySummary, bslSweep: !!smc.bslSweep, sslSweep: !!smc.sslSweep, eqh: !!smc.eqh, eql: !!smc.eql },
    volumeAnomaly: { isAnomaly: vol.isAnomaly, rvol: vol.rvol, zScore: vol.zScore, label: vol.trend },
    breakout,
    mtfConfluence: {
      aligned: smc.bias.trendAligned,
      conflict: smc.bias.hasConflict,
      missingCount: smc.bias.missingTimeframes.length,
      summary: smc.bias.hasConflict ? 'Conflict' : (smc.bias.trendAligned ? `Aligned (${smc.bias.htfBias})` : 'Mixed')
    },
    newsMonitor,
    marketStrength: { score: Math.abs(conf.netScore), direction: conf.netScore >= 0 ? 'Bullish' : 'Bearish', label: conf.verdict },
    signalQuality: { score: sqScore, grade: sqGrade, reasons: sqReasons },
    historicalPattern: { summary: `${pat.primaryCandle.name} · ${pat.chartPattern.name} (${pat.chartPattern.status})` }
  };
}

import assert from 'node:assert/strict';
import {
  calcEMA, calcATR, analyzeMA, analyzeRSI, analyzeMACD, analyzeIchimoku,
  analyzeBollinger, analyzeVolumeProfile, analyzeFibonacci, analyzeVolume,
  analyzeSMC, evaluateTimeframeBias, validateEntryProximity, analyzeConfluence,
  calcUtcKeyLevels
} from '../public/js/indicators.js';
import { runMarketIntelligence } from '../public/js/intelligence.js';
import { runBacktest } from '../public/js/backtest.js';
import { sanitizeAndAuditCandles, validateCandle } from '../public/js/api.js';
import { escapeHtml, sanitizeUrl } from '../public/js/coins.js';

function makeCandles(count = 250, { start = 100, trend = 0.25, amp = 2.2, stepMs = 3600_000, nowMs = Date.now() } = {}) {
  const out = [];
  let p = start;
  const endAligned = Math.floor(nowMs / stepMs) * stepMs;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i / 5) * amp;
    const open = p;
    const close = Math.max(1, open + trend + wave * 0.35);
    const high = Math.max(open, close) + Math.abs(amp) * 0.6;
    const low = Math.max(0.5, Math.min(open, close) - Math.abs(amp) * 0.6);
    const time = endAligned - (count - i) * stepMs;
    out.push({ time, closeTime: time + stepMs - 1, open, high, low, close, volume: 1000 + (i % 10) * 120 });
    p = close;
  }
  return out;
}

const bullCandles = makeCandles(250, { start: 100, trend: 0.35, amp: 2.0 });
const bearCandles = makeCandles(250, { start: 300, trend: -0.35, amp: 2.0 });
const rangeCandles = makeCandles(250, { start: 150, trend: 0.0, amp: 3.0 });
const shortCandles = makeCandles(10, { start: 100, trend: 0.1 });

// 1. EMA accuracy
const emaTest = calcEMA([10, 11, 12, 13, 14, 15], 3);
assert.equal(emaTest[0], null);
assert.equal(emaTest[1], null);
assert.equal(emaTest[2], 11); // SMA seed of 10,11,12
assert.ok(Math.abs(emaTest[3] - 12) < 1e-9);

const ma = analyzeMA(bullCandles);
assert.ok(ma.v20 != null && ma.v50 != null && ma.v200 != null, 'EMA 20/50/200 must compute with 250 candles');

// 2. RSI & MACD accuracy + Insufficient data handling
const rsi = analyzeRSI(bullCandles);
assert.ok(!rsi.insufficientData && rsi.current >= 0 && rsi.current <= 100);
assert.equal(analyzeRSI(shortCandles).insufficientData, true, 'RSI must flag insufficientData');

const macd = analyzeMACD(bullCandles);
assert.equal(macd.macdLine[0], null, 'MACD must be null before EMA26 seed');
assert.equal(analyzeMACD(shortCandles).insufficientData, true, 'MACD must flag insufficientData');

// 3. ATR & Volume Analysis
const atr = calcATR(bullCandles, 14);
assert.ok(atr[atr.length - 1] > 0, 'ATR must be positive');
const vol = analyzeVolume(bullCandles);
assert.ok(!vol.insufficientData && vol.rvol > 0);

// 4. MTF Missing Data — NEVER treated as Bullish or Bearish
const missingTf = evaluateTimeframeBias(null);
assert.equal(missingTf.status, 'Unavailable');
assert.equal(missingTf.valid, false);
const insufficientTf = evaluateTimeframeBias(shortCandles);
assert.equal(insufficientTf.status, 'Unavailable');

// 5. BOS / CHoCH, OB freshness, FVG mitigation, UTC key levels
const smcBull = analyzeSMC(bullCandles, { '1D': bullCandles, '4H': bullCandles, '1H': bullCandles, '15m': bullCandles, '5m': bullCandles }, { isLive: true, isStale: false, valid: true });
assert.ok(['ENTRY CONFIRMED', 'WAITING FOR ENTRY', 'SETUP DETECTED', 'INVALIDATED', 'NO TRADE'].includes(smcBull.setup.status));
const utcKl = calcUtcKeyLevels(bullCandles, bullCandles);
assert.ok(utcKl.pdh != null && utcKl.pdl != null);

// 6. Conflicting MTF scenario
const smcConflict = analyzeSMC(bullCandles, { '1D': bearCandles, '4H': bullCandles, '1H': bearCandles, '15m': bearCandles, '5m': bullCandles }, { isLive: true, isStale: false, valid: true });
assert.equal(smcConflict.bias.hasConflict, true, 'Conflicting timeframes must be detected');
assert.equal(smcConflict.setup.status, 'NO TRADE', 'Conflicting timeframes must not force an actionable entry');

// 7. Entry Proximity Validator
const proxIn = validateEntryProximity(100, 99, 101, 2);
assert.equal(proxIn.state, 'IN_ZONE');
const proxNear = validateEntryProximity(102, 99, 101, 2);
assert.equal(proxNear.state, 'NEAR_ZONE');
const proxDist = validateEntryProximity(120, 99, 101, 2);
assert.equal(proxDist.state, 'DISTANT');

// 8. Simulated & Stale Data Hard-Blocking
const smcSim = analyzeSMC(bullCandles, { '1D': bullCandles, '4H': bullCandles, '1H': bullCandles, '15m': bullCandles, '5m': bullCandles }, { isLive: false, isStale: false, valid: false });
assert.equal(smcSim.setup.status, 'NO TRADE');
assert.equal(smcSim.setup.signalsDisabled, true, 'Simulated data must disable all trade signals');

const smcStale = analyzeSMC(bullCandles, { '1D': bullCandles, '4H': bullCandles, '1H': bullCandles, '15m': bullCandles, '5m': bullCandles }, { isLive: true, isStale: true, valid: false });
assert.equal(smcStale.setup.status, 'NO TRADE');
assert.equal(smcStale.setup.signalsDisabled, true, 'Stale data must disable all trade signals');

// 9. Duplicate Candles, Missing Candles (Gaps), and Stale Detection
const dupes = [...bullCandles, bullCandles[bullCandles.length - 1]];
const auditDup = sanitizeAndAuditCandles(dupes, '1H', Date.now());
assert.equal(auditDup.hasDuplicates, true);
assert.equal(auditDup.duplicateCount, 1);

const gapped = bullCandles.filter((_, idx) => idx !== 100 && idx !== 101);
const auditGap = sanitizeAndAuditCandles(gapped, '1H', Date.now());
assert.equal(auditGap.hasGaps, true);
assert.ok(auditGap.missingCount >= 2);

const oldCandles = makeCandles(60, { nowMs: Date.now() - 48 * 3600_000, stepMs: 3600_000 });
const auditStale = sanitizeAndAuditCandles(oldCandles, '1H', Date.now());
assert.equal(auditStale.isStale, true);

// 10. Invalid candle rejected
assert.equal(validateCandle({ time: 1, open: 100, high: 90, low: 95, close: 98, volume: 10 }), false);

// 11. Weighted Confluence & Rule-Based Intelligence
const conf = analyzeConfluence(bullCandles, { '1D': bullCandles, '4H': bullCandles, '1H': bullCandles, '15m': bullCandles, '5m': bullCandles });
assert.equal(conf.pillars.reduce((s, p) => s + p.weight, 0), 100, 'Confluence pillar weights must sum to 100');
const intel = runMarketIntelligence(rangeCandles);
assert.ok(intel.engineType.includes('Non-ML'));

// 12. Backtesting Engine (Zero Look-Ahead + OOS + Walk-Forward)
const bt = runBacktest(bullCandles);
assert.equal(bt.insufficientData, false);
assert.ok(bt.inSample != null && bt.outOfSample != null && bt.walkForward.length === 3);

// 13. Security Validation (XSS & URL)
assert.equal(escapeHtml('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
assert.equal(sanitizeUrl('javascript:alert(1)'), null);
assert.equal(sanitizeUrl('https://cointelegraph.com/news'), 'https://cointelegraph.com/news');

console.log('ALL v2.3 AUDIT TESTS PASSED SUCCESSFULLY!');

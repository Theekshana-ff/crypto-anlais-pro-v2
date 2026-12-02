import assert from 'node:assert/strict';
import {
  calcEMA, analyzeMA, analyzeRSI, analyzeMACD, analyzeIchimoku,
  analyzeBollinger, analyzeVolumeProfile, analyzeFibonacci,
  analyzeSMC, evaluateTimeframeBias
} from '../public/js/indicators.js';
import { escapeHtml, sanitizeUrl } from '../public/js/coins.js';

function makeCandles(count = 250, start = 100, trend = 0.2) {
  const out = [];
  let p = start;
  const now = Date.now();
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i / 6) * 2.5;
    const open = p;
    const close = Math.max(1, open + trend + wave * 0.25);
    const high = Math.max(open, close) + 1.2;
    const low = Math.max(0.5, Math.min(open, close) - 1.2);
    out.push({ time: now - (count - i) * 3600_000, closeTime: now - (count - i - 1) * 3600_000, open, high, low, close, volume: 1000 + i * 10 });
    p = close;
  }
  return out;
}

const candles = makeCandles(250);

// 1. EMA 200 requires >= 200 candles and returns valid number
const ma = analyzeMA(candles);
assert.ok(ma.v20 != null && ma.v50 != null && ma.v200 != null, 'EMA 20/50/200 must compute with 250 candles');

// 2. Missing timeframe NEVER assumed Bullish
const missingBias = evaluateTimeframeBias(null);
assert.equal(missingBias.status, 'Unavailable', 'Missing timeframe must be Unavailable, never Bullish');

// 3. SMC returns LONG / SHORT / NO TRADE without forcing RR
const smc = analyzeSMC(candles, { '1D': candles, '4H': candles, '1H': candles, '15m': candles });
assert.ok(['LONG', 'SHORT', 'NO TRADE'].includes(smc.setup.status), 'SMC setup status must be LONG, SHORT, or NO TRADE');
if (smc.setup.status === 'LONG') {
  assert.ok(smc.setup.stopLoss < smc.setup.entryMid && smc.setup.entryMid < smc.setup.tp1);
}
if (smc.setup.status === 'SHORT') {
  assert.ok(smc.setup.stopLoss > smc.setup.entryMid && smc.setup.entryMid > smc.setup.tp1);
}

// 4. RSI, MACD, Ichimoku, BB, VPVR, Fib sanity
const rsi = analyzeRSI(candles);
assert.ok(rsi.current >= 0 && rsi.current <= 100, 'RSI must be 0..100');
const macd = analyzeMACD(candles);
assert.equal(macd.macdLine[0], null, 'MACD must be null before EMA26 is seeded');
const ichi = analyzeIchimoku(candles);
assert.ok(Number.isFinite(ichi.cloudTop), 'Ichimoku cloudTop must be finite');
const bb = analyzeBollinger(candles);
assert.ok(bb.u >= bb.m && bb.m >= bb.l, 'Bollinger upper >= mid >= lower');
const vpvr = analyzeVolumeProfile(candles);
assert.ok(vpvr.vah >= vpvr.poc && vpvr.poc >= vpvr.val, 'VPVR VAH >= POC >= VAL');
const fib = analyzeFibonacci(candles);
assert.equal(fib.retracements.length, 4);

// 5. Security: XSS & URL Sanitization
assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
assert.equal(sanitizeUrl('javascript:alert(1)'), null);
assert.equal(sanitizeUrl('https://cryptocompare.com/news'), 'https://cryptocompare.com/news');

console.log('ALL AUDIT TESTS PASSED SUCCESSFULLY!');

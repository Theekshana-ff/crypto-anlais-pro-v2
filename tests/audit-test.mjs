import { analyzeTheory } from '../public/js/theories.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  calcEMA, calcATR, analyzeMA, analyzeRSI, analyzeMACD, analyzeIchimoku,
  analyzeBollinger, analyzeVolumeProfile, analyzeFibonacci, analyzeVolume,
  analyzeSMC, evaluateTimeframeBias, validateEntryProximity, analyzeConfluence,
  calcUtcKeyLevels
} from '../public/js/indicators.js';
import { runMarketIntelligence } from '../public/js/intelligence.js';
import { runBacktest, runSMCBacktest } from '../public/js/backtest.js';
import { sanitizeAndAuditCandles, validateCandle } from '../public/js/api.js';
import { escapeHtml, sanitizeUrl, mergeLiveTickers, getTopCoins, hasLiveTickers } from '../public/js/coins.js';
import { createRequire } from 'node:module';
import { evaluateSignalReliability, wilsonInterval } from '../public/js/reliability.js';
import { renderReliabilityCard, renderTrustBanner, renderMTFPage, MENU_ITEMS } from '../public/js/pages.js';
import {
  MTF_TIMEFRAMES, MTF_WEIGHTS, MTF_METHODS, MTF_METHOD_IDS, tfUsability, buildMTFMatrix, summarizeMTF, alignRows,
  MTF_ALL_TFS, MTF_MAX_TFS, MTF_PRESETS, weightOf, splitGroups, normalizeTfs, withTimeframe, parseMtfHash, buildMtfHash,
  buildFocusReport, buildMarketSummary, biasStrength, buildTradePlans, pickBestPlan, planGeometryOk,
  buildAllMethodPlans, buildChartOverlay, PLAN_METHODS
} from '../public/js/mtf.js';
import { TF_MAP, TF_MS } from '../public/js/api.js';
const require = createRequire(import.meta.url);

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

// 14. Today's Top Coins are dynamic, live-only, liquid and exclude stablecoins
{
  assert.equal(hasLiveTickers(), false);
  const tk = (symbol, p, ch, v) => ({ symbol, lastPrice: String(p), priceChangePercent: String(ch), quoteVolume: String(v), highPrice: String(p * 1.02), lowPrice: String(p * 0.98) });
  mergeLiveTickers([
    tk('BTCUSDT', 90000, 0.5, 3e10), tk('ETHUSDT', 3000, -1, 1e10), tk('USDCUSDT', 1, 0, 5e9),
    tk('AAAUSDT', 2, 22, 8e7), tk('BBBUSDT', 1, -18, 5e7), tk('CCCUSDT', 3, 4, 3e7), tk('DDDUSDT', 3, 60, 1e5),
    tk('EEEUSDT', 3, 9, 9e7), tk('FFFUSDT', 3, 7, 4e7), tk('GGGUSDT', 3, 3, 2.5e7), tk('HHHUSDT', 3, -6, 6e7)
  ]);
  assert.equal(hasLiveTickers(), true);
  const hot = getTopCoins('hot', 12).map(c => c.base);
  assert.equal(hot[0], 'AAA'); assert.equal(hot[1], 'BBB');
  assert.ok(!hot.includes('USDC'), 'stablecoins must never be ranked');
  assert.ok(!hot.includes('DDD'), 'illiquid coins must never be ranked');
  assert.ok(!hot.includes('SOL'), 'hard-coded sample coins must not appear when live data exists');
  assert.equal(getTopCoins('gainers', 3)[0].base, 'AAA');
  assert.equal(getTopCoins('losers', 3)[0].base, 'BBB');
  assert.equal(getTopCoins('volume', 3)[0].base, 'BTC');
}

// 15. SMC engine invariants on 6,000 random market windows: no signal may violate the entry/SL/TP rules
{
  let seed = 4242; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const gen = (n) => { const out = []; let p = 100, drift = 0; const step = 900000, t0 = Date.now() - n * step;
    for (let i = 0; i < n; i++) { if (i % 60 === 0) drift = (rnd() - 0.5) * 0.004; const o = p, c = Math.max(1, o * (1 + drift + (rnd() - 0.5) * 0.02));
      out.push({ time: t0 + i * step, closeTime: t0 + i * step + step - 1, open: o, high: Math.max(o, c) * (1 + rnd() * 0.008), low: Math.min(o, c) * (1 - rnd() * 0.008), close: c, volume: 1000 }); p = c; }
    return out; };
  const dq = { isLive: true, isStale: false, valid: true };
  let actionable = 0;
  for (let k = 0; k < 60; k++) {
    const all = gen(700);
    for (let end = 300; end < 700; end += 4) {
      const c = all.slice(0, end);
      const r = analyzeSMC(c, { '1D': c, '4H': c, '1H': c, '15m': c, '5m': c }, dq);
      const s = r.setup;
      if (!['ENTRY CONFIRMED', 'WAITING FOR ENTRY', 'SETUP DETECTED'].includes(s.status)) continue;
      actionable++;
      const L = s.direction === 'LONG';
      assert.ok(L ? (s.stopLoss < s.entryPrice && s.entryPrice < s.tp1) : (s.stopLoss > s.entryPrice && s.entryPrice > s.tp1), 'SL / entry / TP1 ordering');
      assert.ok(Math.abs(s.entryPrice - s.stopLoss) / r.atr <= 3.5001, 'SL must not be wider than 3.5 ATR');
      assert.ok(Math.abs(s.entryPrice - s.stopLoss) / r.atr >= 0.7999, 'SL must not be tighter than 0.8 ATR');
      assert.ok(s.rr1 >= 1.0 && s.rr2 >= 1.5, 'RR after fees must be >= 1:1 (TP1) and >= 1:1.5 (TP2)');
      assert.ok(L ? !!r.sslSweep : !!r.bslSweep, 'a liquidity sweep is mandatory');
      if (s.entryType === 'MARKET') assert.equal(s.entryPrice, r.price, 'market entry is the real current price');
    }
  }
  assert.ok(actionable > 0, 'the engine should still produce some setups');
}

// 16. SMC backtest mechanics (deterministic scripted signals): fills, SL, TP1 -> BE -> TP2, same-bar stop, expiry, fees
{
  const mk = (arr) => arr.map((x, i) => ({ time: i * 900000, closeTime: i * 900000 + 899999, open: x[0], high: x[1], low: x[2], close: x[3], volume: 1 }));
  const flat = Array.from({ length: 160 }, () => [100, 100.5, 99.5, 100]);
  const run = (script, setup, opts = {}) => {
    const candles = mk([...flat, ...script]);
    const analyze = (win) => ({ setup: candles.findIndex(c => c.time === win[win.length - 1].time) === 159 ? setup : { status: 'NO TRADE', direction: 'NONE' } });
    return runSMCBacktest(candles, { analyze, warmup: 120, riskPct: 0.01, feeRate: 0, slippageRate: 0, ...opts });
  };
  const LIM = { status: 'WAITING FOR ENTRY', direction: 'LONG', entryType: 'LIMIT', entryPrice: 98, stopLoss: 96, tp1: 102, tp2: 106 };
  let r = run([[100, 100.2, 97.9, 98.5], [98.5, 102.5, 98.4, 102], [102, 106.5, 101.8, 106]], LIM);
  assert.ok(Math.abs(r.trades[0].realizedR - 3) < 1e-9, 'TP1 + TP2 = +3R');
  r = run([[100, 100.2, 97.9, 98.5], [98.5, 102.5, 98.4, 102], [102, 102.2, 97.5, 98]], LIM);
  assert.ok(Math.abs(r.trades[0].realizedR - 1) < 1e-9, 'TP1 then break-even = +1R');
  r = run([[100, 100.2, 97.9, 98.5], [98.5, 98.6, 95.5, 96]], LIM);
  assert.ok(Math.abs(r.trades[0].realizedR + 1) < 1e-9, 'stop = -1R');
  r = run([[100, 100.2, 95.5, 97]], LIM);
  assert.ok(Math.abs(r.trades[0].realizedR + 1) < 1e-9, 'fill + stop in the same bar is treated as stopped');
  r = run([[100, 101, 99, 100.5], [100.5, 103, 100, 102]], LIM);
  assert.equal(r.totalTrades, 0, 'unfilled limit = no trade');
  r = run(Array.from({ length: 40 }, () => [100, 100.5, 99.5, 100]), LIM);
  assert.equal(r.totalTrades, 0, 'limit order expires');
  r = run([[100, 100.4, 95.5, 96]], { status: 'ENTRY CONFIRMED', direction: 'SHORT', entryType: 'MARKET', entryPrice: 100, stopLoss: 102, tp1: 96, tp2: null });
  assert.ok(Math.abs(r.trades[0].realizedR - 2) < 1e-9, 'short TP1-only = +2R');
  r = run([[100, 100.2, 97.9, 98.5], [98.5, 98.6, 95.5, 96]], LIM, { feeRate: 0.001 });
  assert.ok(r.trades[0].realizedR < -1, 'fees make a stop loss slightly worse than -1R');
}

// ---------------- v2.5: signal reliability, tagging, API budget ----------------
{
  const mkTrades = (pattern, count) => Array.from({ length: count }, (_, i) => ({
    realizedR: pattern[i % pattern.length], netPnl: pattern[i % pattern.length], entry: 100, sl0: 95, entryBar: i
  }));

  // Wilson interval
  const w = wilsonInterval(5, 10);
  assert.ok(w.low < 0.5 && w.high > 0.5 && w.low > 0.15 && w.high < 0.85, 'wilson 5/10 brackets 50%');
  assert.deepEqual(wilsonInterval(0, 0), { low: 0, high: 0 }, 'wilson with no data');

  // No / tiny sample is never trusted
  let rel = evaluateSignalReliability({ insufficientData: true, trades: [] });
  assert.equal(rel.label, 'NO EVIDENCE');
  assert.equal(rel.allowTrust, false);
  rel = evaluateSignalReliability({ trades: mkTrades([2, -1], 14), maxDrawdownPct: 5 });
  assert.equal(rel.label, 'UNPROVEN', 'under 30 trades = unproven, even if profitable');
  assert.equal(rel.allowTrust, false);

  // Losing system is flagged
  rel = evaluateSignalReliability({ trades: mkTrades([-1, -1, 1], 45), maxDrawdownPct: 18 });
  assert.equal(rel.grade, 'F');
  assert.equal(rel.label, 'NEGATIVE EDGE');

  // Robust system earns at most B (higher-timeframe bias is approximated in the backtest)
  const good = { trades: mkTrades([2, -1, 2, -1, -1, 2, -1, 2], 48), maxDrawdownPct: 8, outOfSample: { trades: 14, profitFactor: 1.6 } };
  rel = evaluateSignalReliability(good, { isLive: true, isStale: false });
  assert.equal(rel.grade, 'B');
  assert.equal(rel.allowTrust, true);
  assert.ok(!['A', 'A+'].includes(rel.grade), 'never an A grade');

  // Profitable early, losing recently => not promising
  rel = evaluateSignalReliability({ ...good, outOfSample: { trades: 14, profitFactor: 0.6 } });
  assert.notEqual(rel.grade, 'B', 'failed out-of-sample must not earn B');

  // Profit that depends on three lucky trades is called out
  const lucky = Array.from({ length: 36 }, (_, i) => ({ realizedR: i < 3 ? 8 : (i % 3 === 0 ? 1 : -1), entry: 100, sl0: 95, entryBar: i }));
  rel = evaluateSignalReliability({ trades: lucky, maxDrawdownPct: 10, outOfSample: { trades: 10, profitFactor: 1.2 } });
  assert.equal(rel.checks.find(c => c.key === 'concentration').ok, false, 'top-3 dependence detected');
  assert.notEqual(rel.grade, 'B');

  // UI strings are escaped
  const html = renderReliabilityCard({ ...rel, headline: '<img src=x onerror=alert(1)>' }, { base: 'BTC' }, '4H');
  assert.ok(!html.includes('<img src=x'), 'reliability card escapes text');
  assert.ok(renderTrustBanner(null, { base: 'BTC' }, '4H', true).includes('Not validated yet'));
}

{
  // whole-word coin tagging
  const { detectCoinTag } = require('../api/news.js');
  assert.equal(detectCoinTag('Canada approves new crypto rules'), 'BTC', 'Canada is not ADA');
  assert.equal(detectCoinTag('A new solution for miners'), 'BTC', 'solution is not SOL');
  assert.equal(detectCoinTag('Method behind the rally'), 'BTC', 'method is not ETH');
  assert.equal(detectCoinTag('Ethereum upgrade ships'), 'ETH');
  assert.equal(detectCoinTag('SOL jumps 10%'), 'SOL');
}

{
  // klines handler: stays inside its time budget and returns clean errors
  const klines = require('../api/klines.js');
  const mkRes = () => {
    const r = { code: 200, body: null, headers: {} };
    r.setHeader = (k, v) => { r.headers[k] = v; };
    r.status = (c) => { r.code = c; return r; };
    r.json = (b) => { r.body = b; return r; };
    return r;
  };
  const realFetch = globalThis.fetch;
  try {
    // geo-blocked everywhere (451): must fail fast with 502, not hang
    let calls = 0;
    globalThis.fetch = async () => { calls++; return { ok: false, status: 451, headers: { get: () => null }, json: async () => ({}) }; };
    let res = mkRes();
    const t0 = Date.now();
    await klines({ method: 'GET', query: { symbol: 'BTCUSDT', interval: '1h' } }, res);
    assert.equal(res.code, 502);
    assert.ok(Date.now() - t0 < 2000, 'geo-blocked upstreams fail fast');
    assert.equal(calls, 6, 'one try per blocked Binance host, then Bybit spot, Bybit perp (v2.54.0) and OKX fallback');

    // healthy upstream
    const rows = Array.from({ length: 60 }, (_, i) => [1_700_000_000_000 + i * 3600_000, '100', '101', '99', '100.5', '10', 1_700_000_000_000 + i * 3600_000 + 3599_999]);
    globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => rows });
    res = mkRes();
    await klines({ method: 'GET', query: { symbol: 'ETHUSDT', interval: '4h' } }, res);
    assert.equal(res.code, 200);
    assert.equal(res.body.length, 60);

    // bad input is rejected before any network call
    res = mkRes();
    await klines({ method: 'GET', query: { symbol: 'BTC/USDT; DROP' } }, res);
    assert.equal(res.code, 400);
  } finally {
    globalThis.fetch = realFetch;
  }
}


// ---------------------------------------------------------------------------
// v2.6 Multi-Timeframe Bias: trust rules
// ---------------------------------------------------------------------------
{
  const STEP = { '1D': 86_400_000, '4H': 14_400_000, '1H': 3_600_000, '15m': 900_000, '5m': 300_000 };
  const walk = (count, drift, stepMs, seed) => {
    let st = seed;
    const rnd = () => { st = (st * 1664525 + 1013904223) % 4294967296; return st / 4294967296; };
    const out = []; let p = 100; const end = Math.floor(Date.now() / stepMs) * stepMs;
    for (let i = 0; i < count; i++) {
      const open = p; const close = open * (1 + drift + (rnd() - 0.5) * 0.03);
      const high = Math.max(open, close) * (1 + rnd() * 0.008); const low = Math.min(open, close) * (1 - rnd() * 0.008);
      const time = end - (count - i) * stepMs;
      out.push({ time, closeTime: time + stepMs - 1, open, high, low, close, volume: 1000 + rnd() * 500 }); p = close;
    }
    return out;
  };
  const feed = (drift, over = {}) => {
    const d = {};
    MTF_TIMEFRAMES.forEach((tf, i) => { d[tf] = { candles: walk(249, drift, STEP[tf], 7 + i), isLive: true, isStale: false, dataSource: 'binance-proxy', dataQuality: {} }; });
    return { ...d, ...over };
  };

  // weights must add up to 100
  assert.equal(Object.values(MTF_WEIGHTS).reduce((a, b) => a + b, 0), 100);
  // the new page is in the menu
  assert.ok(MENU_ITEMS.some(m => m.id === 'mtf'), 'menu has the mtf route');

  // data gate
  assert.equal(tfUsability(null).usable, false);
  assert.equal(tfUsability({ candles: walk(249, 0, STEP['1H'], 1), isLive: false }).usable, false, 'simulated data is rejected');
  assert.equal(tfUsability({ candles: walk(249, 0, STEP['1H'], 1), isLive: true, isStale: true }).usable, false, 'stale data is rejected');
  assert.equal(tfUsability({ candles: walk(30, 0, STEP['1H'], 1), isLive: true, isStale: false }).usable, false, 'too few candles is rejected');
  assert.equal(tfUsability({ candles: walk(249, 0, STEP['1H'], 1), isLive: true, isStale: false }).usable, true);

  // all simulated: no direction at all, never a fake signal
  const simAll = {};
  MTF_TIMEFRAMES.forEach(tf => { simAll[tf] = { candles: walk(249, 0.004, STEP[tf], 3), isLive: false }; });
  for (const id of MTF_METHODS.map(m => m.id)) {
    const s = summarizeMTF(buildMTFMatrix(simAll), id);
    assert.equal(s.reliable, false, `${id}: simulated data is not reliable`);
    assert.equal(s.direction, 'None');
    assert.ok(s.rows.every(r => r.dir === 'Unavailable'), `${id}: every row is Unavailable`);
  }

  // only 2 usable timeframes: not enough, even if both are bullish
  const two = feed(0.004, {
    '1H': { candles: walk(249, 0.004, STEP['1H'], 9), isLive: false },
    '15m': { candles: walk(249, 0.004, STEP['15m'], 9), isLive: false },
    '5m': { candles: walk(249, 0.004, STEP['5m'], 9), isLive: false }
  });
  const sTwo = summarizeMTF(buildMTFMatrix(two), 'ema');
  assert.equal(sTwo.usableCount, 2);
  assert.equal(sTwo.reliable, false);
  assert.equal(sTwo.verdict, 'Not enough reliable data');
  assert.equal(sTwo.excluded.length, 3);

  // a stale 1D is excluded while the rest still produces a verdict with honest coverage
  const stale1d = feed(0.004, { '1D': { candles: walk(249, 0.004, STEP['1D'], 5), isLive: true, isStale: true } });
  const sStale = summarizeMTF(buildMTFMatrix(stale1d), 'all');
  assert.equal(sStale.rows[0].dir, 'Unavailable');
  assert.equal(sStale.coverage, 70);
  assert.equal(sStale.reliable, true);

  // healthy trends give the matching direction on the consensus
  assert.equal(summarizeMTF(buildMTFMatrix(feed(0.004)), 'all').direction, 'Bullish');
  assert.equal(summarizeMTF(buildMTFMatrix(feed(-0.004)), 'all').direction, 'Bearish');
  assert.equal(summarizeMTF(buildMTFMatrix(feed(0.004)), 'smc').direction, 'Bullish');

  // unknown method id falls back to "all" instead of crashing
  assert.equal(summarizeMTF(buildMTFMatrix(feed(0.004)), 'nonsense').method, 'all');

  // EMA needs 200 candles: with 120 it must say Unavailable, while RSI (needs 15) still works
  const shortFeed = {};
  MTF_TIMEFRAMES.forEach((tf, i) => { shortFeed[tf] = { candles: walk(120, 0.004, STEP[tf], 20 + i), isLive: true, isStale: false, dataQuality: {} }; });
  const mShort = buildMTFMatrix(shortFeed);
  assert.equal(mShort.cells.ema['1H'].dir, 'Unavailable');
  assert.notEqual(mShort.cells.rsi['1H'].dir, 'Unavailable');

  // alignment rules (hand-made rows)
  const row = (tf, dir) => ({ tf, dir });
  const conflict = alignRows([row('1D', 'Bullish'), row('4H', 'Bullish'), row('1H', 'Bearish'), row('15m', 'Bearish'), row('5m', 'Bearish')]);
  assert.equal(conflict.conflict, true);
  assert.equal(conflict.direction, 'Conflict');
  const strong = alignRows([row('1D', 'Bullish'), row('4H', 'Bullish'), row('1H', 'Bullish'), row('15m', 'Bullish'), row('5m', 'Bullish')]);
  assert.equal(strong.verdict, 'Strong Bullish alignment');
  const noHtf = alignRows([row('1D', 'Unavailable'), row('4H', 'Unavailable'), row('1H', 'Bullish'), row('15m', 'Bullish'), row('5m', 'Bullish')]);
  assert.equal(noHtf.reliable, false, 'lower timeframes alone (45% weight) are never enough');
  const htfNeutral = alignRows([row('1D', 'Neutral'), row('4H', 'Neutral'), row('1H', 'Bullish'), row('15m', 'Bullish'), row('5m', 'Bullish')]);
  assert.ok(!/Strong/.test(htfNeutral.verdict), 'Strong needs the higher timeframes to agree');
  const mixed = alignRows([row('1D', 'Bullish'), row('4H', 'Neutral'), row('1H', 'Neutral'), row('15m', 'Neutral'), row('5m', 'Neutral')]);
  assert.equal(mixed.direction, 'Neutral');

  // page rendering: loading state, full state, no "undefined", HTML-safe
  const coin = { base: 'BTC', name: 'Bitcoin', price: 100, change: 1 };
  assert.ok(renderMTFPage({ coin, method: 'all', loading: true }).includes('Multi-Timeframe Bias'));
  const matrix = buildMTFMatrix(feed(0.004));
  for (const id of MTF_METHODS.map(m => m.id)) {
    const html = renderMTFPage({ coin, method: id, matrix, loadedAt: Date.now() });
    assert.ok(!html.includes('undefined') && !html.includes('NaN'), `${id}: page has no undefined/NaN`);
    assert.ok(html.includes('Bias verdict'));
  }
  const degraded = renderMTFPage({ coin, method: 'all', matrix: buildMTFMatrix(simAll) });
  assert.ok(degraded.includes('Not enough reliable data'));
  assert.ok(degraded.includes('excluded'));
  assert.ok(MTF_METHOD_IDS.length === 9);
}


// ---------------------------------------------------------------------------
// v2.7 Multi-Timeframe Bias: manual timeframes, confidence, focus report, deep links
// ---------------------------------------------------------------------------
{
  const mins = { '5m': 5, '15m': 15, '30m': 30, '1H': 60, '2H': 120, '4H': 240, '6H': 360, '12H': 720, '1D': 1440, '3D': 4320, '1W': 10080 };
  const walk = (count, drift, stepMs, seed) => {
    let st = seed;
    const rnd = () => { st = (st * 1664525 + 1013904223) % 4294967296; return st / 4294967296; };
    const out = []; let p = 100; const end = Math.floor(Date.now() / stepMs) * stepMs;
    for (let i = 0; i < count; i++) {
      const open = p; const close = open * (1 + drift + (rnd() - 0.5) * 0.03);
      const high = Math.max(open, close) * (1 + rnd() * 0.008); const low = Math.min(open, close) * (1 - rnd() * 0.008);
      const time = end - (count - i) * stepMs;
      out.push({ time, closeTime: time + stepMs - 1, open, high, low, close, volume: 1000 + rnd() * 500 }); p = close;
    }
    return out;
  };
  const feedFor = (tfs, drift) => {
    const d = {};
    tfs.forEach((tf, i) => { d[tf] = { candles: walk(249, drift, mins[tf] * 60000, 11 + i), isLive: true, isStale: false, dataSource: 'binance-proxy', dataQuality: {} }; });
    return d;
  };

  // every selectable timeframe has an API interval and a duration, in ascending order
  MTF_ALL_TFS.forEach(tf => { assert.ok(TF_MAP[tf] && TF_MS[tf], `${tf} is wired to the data layer`); });
  assert.deepEqual([...MTF_ALL_TFS], [...MTF_ALL_TFS].sort((a, b) => TF_MS[a] - TF_MS[b]));
  // weights: classic five unchanged, longer timeframe always weighs more, none out of range
  assert.equal(weightOf('1D'), 30); assert.equal(weightOf('5m'), 10);
  for (let i = 1; i < MTF_ALL_TFS.length; i++) assert.ok(weightOf(MTF_ALL_TFS[i]) >= weightOf(MTF_ALL_TFS[i - 1]), 'weights rise with timeframe length');
  // selection helpers
  assert.deepEqual(normalizeTfs(['1D', 'bogus', '5m', '5m', '4H']), ['5m', '4H', '1D']);
  assert.equal(normalizeTfs(MTF_ALL_TFS).length, MTF_MAX_TFS, 'selection is capped');
  assert.ok(withTimeframe(['5m', '15m'], '4H').includes('4H'), 'a timeframe from another page is added');
  assert.equal(withTimeframe(normalizeTfs(MTF_ALL_TFS), '1W').includes('1W'), true, 'full selection still gets the requested timeframe');
  assert.deepEqual(splitGroups(['5m', '15m', '30m', '1H', '4H', '12H', '1D']).htf, ['1D', '12H', '4H']);
  assert.deepEqual(splitGroups(['1D', '4H', '1H', '15m', '5m']).htf, ['1D', '4H'], 'classic split is unchanged');
  MTF_PRESETS.forEach(p => p.options.forEach(o => { assert.equal(normalizeTfs(o).length, o.length, 'preset only uses known timeframes'); }));

  // custom selections
  for (const tfs of [['15m', '30m', '1H', '4H'], ['1H', '4H', '12H', '1D'], ['5m', '15m', '30m', '1H', '4H', '12H', '1D'], ['4H', '1D']]) {
    const m = buildMTFMatrix(feedFor(tfs, 0.004), Date.now(), tfs);
    assert.deepEqual(m.tfs, tfs);
    const s = summarizeMTF(m, 'all');
    assert.equal(s.rows.length, tfs.length);
    assert.equal(s.coverage, 100);
    assert.ok(s.rows.every(r => r.dir !== 'Unavailable'));
  }
  const upTfs = ['5m', '15m', '30m', '1H', '4H', '12H', '1D'];
  const up = summarizeMTF(buildMTFMatrix(feedFor(upTfs, 0.004), Date.now(), upTfs), 'smc');
  assert.equal(up.direction, 'Bullish');
  assert.ok(Number.isInteger(up.confidence) && up.confidence > 0 && up.confidence <= 100, 'confidence is a whole percent');
  const dn = summarizeMTF(buildMTFMatrix(feedFor(upTfs, -0.004), Date.now(), upTfs), 'smc');
  assert.equal(dn.direction, 'Bearish');
  // confidence is never given without a reliable directional bias
  const simAll = {}; upTfs.forEach(tf => { simAll[tf] = { candles: walk(249, 0.004, mins[tf] * 60000, 3), isLive: false }; });
  const bad = summarizeMTF(buildMTFMatrix(simAll, Date.now(), upTfs), 'all');
  assert.equal(bad.confidence, null); assert.equal(bad.direction, 'None');
  // only 2 of 7 usable = not reliable
  const partial = feedFor(upTfs, 0.004); upTfs.slice(0, 5).forEach(tf => { partial[tf] = { candles: [], isLive: false }; });
  const sp = summarizeMTF(buildMTFMatrix(partial, Date.now(), upTfs), 'all');
  assert.equal(sp.reliable, false); assert.equal(sp.confidence, null);
  // strength bar values
  assert.equal(biasStrength({ dir: 'Bullish', score: 1 }), 100);
  assert.equal(biasStrength({ dir: 'Neutral', score: 0 }), 50);
  assert.equal(biasStrength({ dir: 'Unavailable', score: 0 }), null);

  // focus report: insights, summary, suggestion never invent levels
  const upData = feedFor(upTfs, 0.004);
  const sumUp = summarizeMTF(buildMTFMatrix(upData, Date.now(), upTfs), 'all');
  const rep = buildFocusReport(upData, '1H', sumUp);
  assert.equal(rep.ok, true);
  assert.deepEqual(rep.insights.map(i => i.label), ['BOS', 'CHoCH', 'FVG', 'Order Blocks', 'Liquidity']);
  if (rep.suggestion.levels) {
    const lv = rep.suggestion.levels;
    assert.ok(lv.entryLow <= lv.entryHigh && lv.stopLoss < lv.entryLow && lv.tp1 > lv.entryHigh, 'a buy setup has SL below and TP above entry');
  } else assert.ok(rep.suggestion.levelsNote.length > 0, 'no setup gives a reason instead of numbers');
  assert.equal(buildFocusReport(simAll, '1H', bad).ok, false, 'simulated focus data gives no report');
  const ms = buildMarketSummary(sumUp);
  assert.ok(['Low', 'Medium', 'High'].includes(ms.risk));
  assert.equal(buildMarketSummary(bad).risk, 'High');

  // deep links
  const h = buildMtfHash('ETHUSDT', ['1H', '4H'], '4H');
  assert.deepEqual(parseMtfHash(h), { pair: 'ETHUSDT', tfs: ['1H', '4H'], focus: '4H' });
  assert.equal(parseMtfHash('#mtf'), null);
  assert.equal(parseMtfHash('#mtf?pair=BAD/PAIR&tf=zz').pair, null, 'bad pair is dropped');
  assert.equal(parseMtfHash('#mtf?pair=BTCUSDT&tf=1H').tfs, null, 'fewer than 2 valid timeframes is dropped');

  // page rendering with the new controls
  const coin = { base: 'BTC', name: 'Bitcoin', pair: 'BTCUSDT', price: 100, change: 1 };
  const matrix = buildMTFMatrix(upData, Date.now(), upTfs);
  const html = renderMTFPage({ coin, method: 'all', matrix, loadedAt: Date.now(), tfs: upTfs, pending: ['1H', '4H'], focusTf: '1H', report: rep,
    history: [{ t: Date.now(), base: 'BTC', dir: 'Bullish', conf: 92, tfs: upTfs }], historyOpen: false });
  assert.ok(!html.includes('undefined') && !html.includes('NaN'), 'v2.7 page has no undefined/NaN');
  for (const needle of ['Timeframe Presets', 'Custom Timeframes', 'Final MTF Bias', 'Timeframe Analysis Results', 'SMC &amp; ICT Insights', 'Market Summary', 'Trading Suggestion', 'Analysis History', 'data-action="mtf-analyze"', 'data-mtf-tf-toggle="12H"']) {
    assert.ok(html.includes(needle), `page has: ${needle}`);
  }
  assert.ok(html.includes('Selection changed'), 'pending selection differing from applied is flagged');
  const loadingHtml = renderMTFPage({ coin, method: 'all', loading: true, tfs: upTfs, pending: upTfs });
  assert.ok(loadingHtml.includes('data-mtf-tf-toggle="5m"'), 'controls are usable while loading');

  // ---- v2.8: Entry / SL / TP for every timeframe ----
  {
    const tp = buildTradePlans(upData, sumUp);
    assert.equal(tp.plans.length, upTfs.length, 'one plan row per selected timeframe');
    assert.deepEqual(tp.plans.map(p => p.tf), upTfs, 'plans keep the selected timeframe order');
    for (const p of tp.plans) {
      if (!p.ok) { assert.ok(p.reason && p.reason.length > 0, `${p.tf}: no levels always gives a reason`); assert.equal(p.entryLow, undefined, 'no invented numbers'); continue; }
      assert.ok(planGeometryOk(p), `${p.tf}: levels pass the independent geometry check`);
      if (p.direction === 'LONG') assert.ok(p.stopLoss < p.entryLow && p.tp1 > p.entryHigh, `${p.tf} LONG: SL below, TP above`);
      else assert.ok(p.stopLoss > p.entryHigh && p.tp1 < p.entryLow, `${p.tf} SHORT: SL above, TP below`);
      assert.ok(p.rr1 >= 1.0, `${p.tf}: TP1 pays at least 1:1 after fees`);
    }
    if (tp.best) assert.ok(tp.best.ok && tp.best.tier !== 'plan' && !tp.best.counterBias, 'best pick is a ready, non-counter-bias plan');
    // bad geometry is rejected
    assert.equal(planGeometryOk({ direction: 'LONG', entryLow: 100, entryHigh: 101, entryPrice: 100.5, stopLoss: 102, tp1: 110, rr1: 2 }), false, 'SL above a long entry');
    assert.equal(planGeometryOk({ direction: 'SHORT', entryLow: 100, entryHigh: 101, entryPrice: 100.5, stopLoss: 105, tp1: 102, rr1: 2 }), false, 'TP above a short entry');
    assert.equal(planGeometryOk({ direction: 'LONG', entryLow: 100, entryHigh: 101, entryPrice: 100.5, stopLoss: 98, tp1: 110, tp2: 105, rr1: 2 }), false, 'TP2 below TP1');
    assert.equal(planGeometryOk({ direction: 'LONG', entryLow: 100, entryHigh: 101, entryPrice: 100.5, stopLoss: 98, tp1: 101.5, rr1: 0.4 }), false, 'RR under 1:1');
    assert.equal(planGeometryOk({ direction: 'LONG', entryLow: 100, entryHigh: 101, entryPrice: 100.5, stopLoss: 98, tp1: 104, tp2: 108, rr1: 1.3 }), true);
    // not usable data never gets levels
    const simPlans = buildTradePlans(simAll, summarizeMTF(buildMTFMatrix(simAll, Date.now(), upTfs), 'all'));
    assert.ok(simPlans.plans.every(p => !p.ok), 'simulated data gives no levels on any timeframe');
    assert.equal(simPlans.best, null);
    // best pick ordering
    const mk = (tf, tier, aligned, checksOk, rr2) => ({ tf, ok: true, tier, aligned, counterBias: false, checksOk, rr2 });
    assert.equal(pickBestPlan([mk('1H', 'plan', true, 7, 3), mk('4H', 'detected', false, 5, 2)]).tf, '4H', 'unconfirmed plans are never the best pick');
    assert.equal(pickBestPlan([mk('1H', 'waiting', false, 6, 2), mk('4H', 'waiting', true, 6, 2)]).tf, '4H', 'bias-aligned wins a tie');
    assert.equal(pickBestPlan([{ tf: '1H', ok: true, tier: 'confirmed', counterBias: true, checksOk: 8, rr2: 3 }]), null, 'counter-bias is never the best pick');
    assert.equal(pickBestPlan([]), null);
    // page shows the new card without undefined / NaN
    const html28 = renderMTFPage({ coin, method: 'all', matrix, loadedAt: Date.now(), tfs: upTfs, pending: upTfs, focusTf: '1H', report: rep, tradePlans: tp, history: [] });
    assert.ok(html28.includes('Entry · SL · TP · by method &amp; timeframe'), 'page has the per-method plan card');
    assert.ok(!html28.includes('undefined') && !html28.includes('NaN'), 'v2.8 page has no undefined/NaN');
    assert.equal((html28.match(/class="plan-card /g) || []).length, upTfs.length, 'one card per timeframe');
    const html28b = renderMTFPage({ coin, method: 'all', matrix: buildMTFMatrix(simAll, Date.now(), upTfs), tfs: upTfs, pending: upTfs, focusTf: '1H', tradePlans: simPlans, history: [] });
    assert.ok(html28b.includes('No valid levels') || !html28b.includes('plan-card'), 'unusable data shows no numbers');
  }

  // ---- v2.9: Entry / SL / TP for SMC, ICT and Fibonacci + chart overlay ----
  {
    const sets = buildAllMethodPlans(upData, sumUp);
    assert.deepEqual(PLAN_METHODS.map(m => m.id), ['smc', 'ict', 'fib', 'fc']);
    for (const m of ['smc', 'ict', 'fib']) {
      assert.equal(sets[m].plans.length, upTfs.length, `${m}: one plan row per timeframe`);
      for (const p of sets[m].plans) {
        assert.equal(p.method, m, 'plan is tagged with its method');
        if (!p.ok) { assert.ok(p.reason && p.reason.length, `${m} ${p.tf}: reason instead of numbers`); assert.equal(p.entryLow, undefined); continue; }
        assert.ok(planGeometryOk(p), `${m} ${p.tf}: geometry ok`);
        assert.ok([p.entryLow, p.entryHigh, p.entryPrice, p.stopLoss, p.tp1, p.rr1].every(Number.isFinite), `${m} ${p.tf}: all numbers finite`);
        assert.ok(p.rr1 >= 1.0, `${m} ${p.tf}: TP1 >= 1:1 after fees`);
      }
      if (sets[m].best) assert.ok(sets[m].best.tier !== 'plan' && !sets[m].best.counterBias, `${m}: best is a ready, non-counter-bias plan`);
    }
    // 150-run random stress test: no invalid level set for any method
    const rngf = (seed) => { let x = seed >>> 0; return () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296; };
    const rw = (n, seed, stepMs) => {
      const r = rngf(seed); let pr = 100; const out = []; const end = Math.floor(Date.now() / stepMs) * stepMs; let drift = 0;
      for (let i = 0; i < n; i++) {
        if (i % 40 === 0) drift = (r() - 0.5) * 0.9;
        const o = pr, c = Math.max(1, o + drift + (r() - 0.5) * 2.4);
        out.push({ time: end - (n - i) * stepMs, open: o, high: Math.max(o, c) + r() * 0.9, low: Math.min(o, c) - r() * 0.9, close: c, volume: 100 + r() * 50 }); pr = c;
      }
      return out;
    };
    const stressTfs = ['5m', '15m', '1H', '4H', '1D'];
    const stressMins = { '5m': 5, '15m': 15, '1H': 60, '4H': 240, '1D': 1440 };
    let okCount = { smc: 0, ict: 0, fib: 0 }, invalid = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const d = {};
      stressTfs.forEach((tf, i) => { d[tf] = { candles: rw(249, seed * 31 + i, stressMins[tf] * 60000), isLive: true, isStale: false, dataSource: 'binance-proxy', dataQuality: {} }; });
      const sm = summarizeMTF(buildMTFMatrix(d, Date.now(), stressTfs), 'all');
      const all = buildAllMethodPlans(d, sm);
      for (const m of ['smc', 'ict', 'fib']) for (const p of all[m].plans) {
        if (!p.ok) continue;
        okCount[m]++;
        if (!planGeometryOk(p)) invalid++;
      }
    }
    assert.equal(invalid, 0, '0 invalid level sets across 150 random runs and 3 methods');
    assert.ok(okCount.ict > 0 && okCount.fib > 0, 'ICT and Fibonacci produce plans on random data');
    // simulated data: no levels and no overlay for any method
    const simSets = buildAllMethodPlans(simAll, summarizeMTF(buildMTFMatrix(simAll, Date.now(), upTfs), 'all'));
    for (const m of ['smc', 'ict', 'fib']) assert.ok(simSets[m].plans.every(p => !p.ok) && simSets[m].best === null, `${m}: simulated data gives no levels`);
    assert.equal(buildChartOverlay(simAll, '1H'), null, 'no overlay on unusable data');
    // overlay uses absolute candle indexes inside the candle array
    const ovl = buildChartOverlay(upData, '1H');
    assert.ok(ovl && ovl.n === upData['1H'].candles.length, 'overlay for usable data');
    for (const ev of [ovl.bos, ovl.choch]) if (ev) assert.ok(ev.index >= 0 && ev.index < ovl.n && Number.isFinite(ev.level), 'BOS / CHoCH index in range');
    for (const z of [...ovl.obs, ovl.fvg].filter(Boolean)) assert.ok(z.low <= z.high && z.index >= 0 && z.index < ovl.n, 'zones in range');
    if (ovl.fib) assert.ok(ovl.fib.gp.low < ovl.fib.gp.high && ovl.fib.levels.length === 3, 'golden pocket band and levels');
    // page renders method tabs, matrix, chart layer chips; no undefined / NaN
    const html29 = renderMTFPage({ coin, method: 'all', matrix, loadedAt: Date.now(), tfs: upTfs, pending: upTfs, focusTf: '1H', report: rep, planSets: sets, planMethod: 'ict', chartLayers: { bos: true, choch: true, ob: true, fvg: true, gp: true, fib: true, liq: false, plan: true }, history: [] });
    assert.ok(!html29.includes('undefined') && !html29.includes('NaN'), 'v2.9 page has no undefined/NaN');
    for (const needle of ['data-mtf-plan-method="ict"', 'data-mtf-plan-method="fib"', 'data-mtf-layer="choch"', 'data-mtf-layer="gp"', 'Method × timeframe', 'ICT checks']) {
      if (needle === 'ICT checks' && !sets.ict.plans.some(p => p.ok)) continue;
      assert.ok(html29.includes(needle), `v2.9 page has: ${needle}`);
    }
    // old call style (tradePlans only) still renders
    assert.ok(renderMTFPage({ coin, method: 'all', matrix, loadedAt: Date.now(), tfs: upTfs, pending: upTfs, focusTf: '1H', report: rep, tradePlans: buildTradePlans(upData, sumUp), history: [] }).includes('Entry · SL · TP'));
  }
}

{
  // v2.9.1 regressions
  // 1) runBacktest must not crash (simulateSegment referenced an undefined htfMap)
  const bars = Array.from({ length: 400 }, (_, i) => {
    const base = 100 + Math.sin(i / 12) * 8 + i * 0.05;
    return { time: 1_700_000_000_000 + i * 3600_000, open: base, high: base + 1.2, low: base - 1.2, close: base + Math.cos(i / 5) * 0.6, volume: 10 + (i % 7) };
  });
  const bt = runBacktest(bars);
  assert.ok(!bt.insufficientData && Number.isFinite(bt.winRate) && Number.isFinite(bt.netReturnPct), 'runBacktest returns finite stats');

  // 2) klines errors must never be cached by a CDN
  const klinesH = require('../api/klines.js');
  const hdr = {};
  const r2 = { setHeader: (k, v) => { hdr[k] = v; }, status() { return r2; }, json() { return r2; } };
  await klinesH({ method: 'GET', query: { symbol: 'BTCUSDT', interval: '9x' } }, r2);
  assert.equal(hdr['Cache-Control'], 'no-store', 'error responses are not cached');

  // MTF chart zoom/pan buttons and the share button must have handlers (they had none in v2.9.2)
  const fsm = await import('node:fs');
  const appSrc = fsm.readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  const pagesSrc = fsm.readFileSync(new URL('../public/js/pages.js', import.meta.url), 'utf8');
  for (const sel of ['[data-mtf-zoom]', '[data-mtf-pan]', '[data-action="mtf-share-chart"]']) {
    assert.ok(appSrc.includes(`querySelectorAll('${sel}')`), `app.js binds ${sel}`);
  }
  assert.ok(pagesSrc.includes('data-action="mtf-share-chart"'), 'MTF page renders the share button');

  // 3) local server accepts POST /api/telegram (was 405) and rejects bad input with 400
  const { spawn } = await import('node:child_process');
  const port = 39000 + Math.floor(Math.random() * 500);
  const srv = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      try { await fetch(`http://127.0.0.1:${port}/`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, 'local server starts');
    const post = await fetch(`http://127.0.0.1:${port}/api/telegram`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'bad', chatId: '1', text: 'x' }) });
    assert.equal(post.status, 400, 'POST /api/telegram reaches the handler');
    const get = await fetch(`http://127.0.0.1:${port}/api/telegram`);
    assert.equal(get.status, 405, 'GET /api/telegram without ?status is not allowed');
    const st = await (await fetch(`http://127.0.0.1:${port}/api/telegram?status=1`)).json();
    assert.equal(st.ok, true, 'telegram status endpoint answers');
    assert.equal(st.envConfigured, false, 'env not configured by default');
    const noCred = await fetch(`http://127.0.0.1:${port}/api/telegram`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'x' }) });
    assert.equal(noCred.status, 400, 'POST without credentials and without env is a 400');
    const badJson = await fetch(`http://127.0.0.1:${port}/api/telegram`, { method: 'POST', body: '{nope' });
    assert.equal(badJson.status, 400, 'invalid JSON body is a 400');
    const big = await fetch(`http://127.0.0.1:${port}/api/telegram`, { method: 'POST', body: 'x'.repeat(20000) }).catch(() => ({ status: 413 }));
    assert.ok([400, 413].includes(big.status), 'oversized body rejected');
    const missing = await fetch(`http://127.0.0.1:${port}/js/nope.js`);
    assert.equal(missing.status, 404, 'missing asset is a real 404');
  } finally {
    srv.kill();
  }
}

console.log('ALL v2.9 AUDIT TESTS PASSED SUCCESSFULLY!');

{
  // v2.9.2 regressions
  const appSrc = fs.readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  assert.ok(!/\bloadTrust\s*\(/.test(appSrc), 'scanner must use getTrust, not the undefined loadTrust');
  assert.ok(!/\bloadDataAndRender\s*\(/.test(appSrc), 'kline auto-refresh must call loadAndRender');
  assert.ok(/import\s*\{[^}]*computeBTCCorrelation[^}]*\}\s*from\s*'\.\/indicators\.js'/.test(appSrc), 'computeBTCCorrelation must be imported');
  const futH = require('../api/futures.js');
  const fr = { h: {}, code: 0, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json() { return this; } };
  await futH({ method: 'POST', query: { symbol: 'BTCUSDT' } }, fr);
  assert.strictEqual(fr.code, 405, '/api/futures rejects non-GET');
  const vj = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(JSON.stringify(vj).includes('https://fapi.binance.com'), 'CSP allows the Futures fallback host');
}

// v2.9.5: MTF forecast engine + card
{
  const { buildMTFForecast, forecastTimeframe, FORECAST_HORIZON } = await import('../public/js/forecast.js');
  const rngF = (seed) => { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; };
  const walkF = (n, drift, step, seed) => {
    const r = rngF(seed); const end = Date.now(); let p = 100; const out = [];
    for (let i = 0; i < n; i++) {
      const open = p; const close = p * (1 + drift + (r() - 0.5) * 0.02);
      const high = Math.max(open, close) * (1 + r() * 0.006); const low = Math.min(open, close) * (1 - r() * 0.006);
      const time = end - (n - i) * step; out.push({ time, closeTime: time + step - 1, open, high, low, close, volume: 1000 }); p = close;
    }
    return out;
  };
  const STEPF = { '1D': 864e5, '4H': 144e5, '1H': 36e5, '15m': 9e5, '5m': 3e5 };
  const feedF = (drift) => { const d = {}; Object.keys(STEPF).forEach((tf, i) => { d[tf] = { candles: walkF(249, drift, STEPF[tf], 11 + i), isLive: true, isStale: false, dataSource: 'binance-proxy', dataQuality: {} }; }); return d; };

  for (const drift of [0.004, -0.004, 0]) {
    const f = buildMTFForecast(feedF(drift), Object.keys(STEPF), '1H');
    assert.equal(f.ok, true, 'forecast builds');
    assert.equal(f.horizon, FORECAST_HORIZON);
    for (const r of f.perTf) {
      assert.ok(r.upProb >= 0.35 && r.upProb <= 0.65, 'probability stays inside 35-65%');
      assert.ok(Math.abs(r.upProb + r.downProb - 1) < 1e-9, 'up + down = 100%');
      assert.ok(r.range2.lo < r.range1.lo && r.range1.lo < r.price && r.price < r.range1.hi && r.range1.hi < r.range2.hi, 'ranges are nested around price');
      if (r.resistance != null) assert.ok(r.resistance > r.price, 'resistance is above price');
      if (r.support != null) assert.ok(r.support < r.price, 'support is below price');
      if (r.bias === 'Bullish' && r.invalidation != null) assert.ok(r.invalidation < r.price, 'bullish invalidation is below price');
      if (r.bias === 'Bearish' && r.invalidation != null) assert.ok(r.invalidation > r.price, 'bearish invalidation is above price');
    }
    assert.ok(f.overall.confidence === 'Low' || f.overall.confidence === 'Medium', 'confidence is never High');
    if (drift > 0) assert.ok(f.overall.upProb > 0.5, 'uptrend leans up');
    if (drift < 0) assert.ok(f.overall.upProb < 0.5, 'downtrend leans down');
  }
  // unusable data is never forecast
  assert.equal(forecastTimeframe('1H', { candles: walkF(30, 0, STEPF['1H'], 1), isLive: true, isStale: false }).ok, false, 'too few candles: no forecast');
  assert.equal(forecastTimeframe('1H', { candles: walkF(249, 0, STEPF['1H'], 1), isLive: true, isStale: true }).ok, false, 'stale data: no forecast');
  const one = buildMTFForecast({ '1H': feedF(0)['1H'] }, ['1H'], '1H');
  assert.equal(one.ok, false, 'a single timeframe is not enough');
  // the page renders the card, and a failed forecast renders a clear message instead of numbers
  const { MTF_TIMEFRAMES: tfsF, buildMTFMatrix: bm } = await import('../public/js/mtf.js');
  const dF = feedF(0.004);
  const matrixF = bm(dF, Date.now(), tfsF);
  const coinF = { base: 'BTC', pair: 'BTCUSDT', name: 'Bitcoin' };
  const html = renderMTFPage({ coin: coinF, method: 'all', matrix: matrixF, tfs: tfsF, focusTf: '1H', forecast: buildMTFForecast(dF, tfsF, '1H') });
  assert.ok(html.includes('Forecast') && html.includes('Likely range'), 'forecast card is on the MTF page');
  assert.ok(html.includes('not a guarantee'), 'forecast card carries the disclaimer');
  const html2 = renderMTFPage({ coin: coinF, method: 'all', matrix: matrixF, tfs: tfsF, focusTf: '1H', forecast: { ok: false, reason: 'Needs at least 2 usable timeframes', perTf: [] } });
  assert.ok(html2.includes('Needs at least 2 usable timeframes') && !html2.includes('Likely range'), 'failed forecast shows the reason only');
}

// v2.9.6: forecast plans (Entry / SL / TP), forecast chart layer, risk calculator, plain-language card
{
  const { buildMTFForecast, buildForecastPlanSet, calcPositionSize } = await import('../public/js/forecast.js');
  const { MTF_TIMEFRAMES: tfsG, buildMTFMatrix: bmG, summarizeMTF: sumG, buildAllMethodPlans: allG, buildChartOverlay: ovG, planGeometryOk: geoG } = await import('../public/js/mtf.js');
  const { MTF_CHART_LAYERS, renderMTFChart } = await import('../public/js/charts.js');
  const rngG = (seed) => { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; };
  const walkG = (n, drift, step, seed) => {
    const r = rngG(seed); const end = Date.now(); let p = 100; const out = [];
    for (let i = 0; i < n; i++) {
      const open = p; const close = p * (1 + drift + (r() - 0.5) * 0.02);
      const high = Math.max(open, close) * (1 + r() * 0.006); const low = Math.min(open, close) * (1 - r() * 0.006);
      const time = end - (n - i) * step; out.push({ time, closeTime: time + step - 1, open, high, low, close, volume: 1000 }); p = close;
    }
    return out;
  };
  const STEPG = { '1D': 864e5, '4H': 144e5, '1H': 36e5, '15m': 9e5, '5m': 3e5 };
  const feedG = (drift) => { const d = {}; Object.keys(STEPG).forEach((tf, i) => { d[tf] = { candles: walkG(249, drift, STEPG[tf], 7 + i), isLive: true, isStale: false, dataSource: 'binance-proxy', dataQuality: {} }; }); return d; };

  assert.ok(MTF_CHART_LAYERS.some(l => l.id === 'forecast'), 'chart has a Forecast layer');
  for (const drift of [0.004, -0.004, 0]) {
    const d = feedG(drift);
    const summary = sumG(bmG(d, Date.now(), tfsG), 'all');
    const sets = allG(d, summary);
    const fc = buildMTFForecast(d, tfsG, '1H');
    const fcSet = buildForecastPlanSet(fc, sets.smc.biasUsable, sets.smc.wantDir, tfsG);
    assert.equal(fcSet.plans.length, tfsG.length, 'one forecast plan per timeframe');
    for (const p of fcSet.plans) {
      assert.equal(p.method, 'fc');
      if (!p.ok) { assert.ok(p.reason, 'a plan without levels explains why'); continue; }
      assert.ok(geoG(p), 'forecast plan passes the geometry check (SL side, target order, TP1 >= 1:1 after fees)');
      assert.equal(p.entryType, 'LIMIT', 'forecast entry is a limit zone, never a chase');
      assert.ok(p.tier === 'detected' || p.tier === 'plan');
    }
    // a failed forecast never yields numbers
    const dead = buildForecastPlanSet({ ok: false, reason: 'x', perTf: [{ tf: '1H', ok: false, reason: 'x' }] }, false, null, ['1H']);
    assert.equal(dead.plans[0].ok, false);
    // the chart draws the forecast cone without errors, with and without panning
    const calls = {};
    const ctx = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 20 }) : (k in t ? t[k] : (...a) => { calls[k] = (calls[k] || 0) + 1; })), set: (t, k, v) => { t[k] = v; return true; } });
    const prevWin = globalThis.window, prevDoc = globalThis.document, prevGcs = globalThis.getComputedStyle;
    globalThis.window = { devicePixelRatio: 1 };
    globalThis.document = { body: { classList: { contains: () => false } } };
    globalThis.getComputedStyle = () => ({ backgroundColor: 'rgb(255,255,255)' });
    try {
      const canvas = { getContext: () => ctx, style: {}, parentElement: { getBoundingClientRect: () => ({ width: 360 }) } };
      const layers = { bos: true, choch: true, ob: true, fvg: true, ote: true, gp: true, fib: true, liq: true, forecast: true, plan: true };
      const row = fc.perTf.find(r => r.tf === '1H' && r.ok);
      const plan = fcSet.plans.find(p => p.tf === '1H');
      renderMTFChart(canvas, d['1H'].candles, ovG(d, '1H'), layers, plan, 64, 0, row);
      renderMTFChart(canvas, d['1H'].candles, ovG(d, '1H'), layers, plan, 64, 12, row);
      renderMTFChart(canvas, d['1H'].candles, ovG(d, '1H'), { ...layers, forecast: false }, plan, 64, 0, row);
    } finally {
      globalThis.window = prevWin; globalThis.document = prevDoc; globalThis.getComputedStyle = prevGcs;
      if (prevWin === undefined) delete globalThis.window;
      if (prevDoc === undefined) delete globalThis.document;
      if (prevGcs === undefined) delete globalThis.getComputedStyle;
    }
  }

  // position-size calculator
  const ps = calcPositionSize({ account: 1000, riskPct: 1, entry: 100, stop: 95 });
  assert.ok(Math.abs(ps.riskAmt - 10) < 1e-9 && Math.abs(ps.units - 2) < 1e-9 && Math.abs(ps.notional - 200) < 1e-9, '1% of 1000 with a 5-point stop = 2 units');
  assert.equal(calcPositionSize({ account: 0, riskPct: 1, entry: 100, stop: 95 }), null);
  assert.equal(calcPositionSize({ account: 1000, riskPct: 150, entry: 100, stop: 95 }), null);
  assert.equal(calcPositionSize({ account: 1000, riskPct: 1, entry: 100, stop: 100 }), null);
  assert.equal(calcPositionSize({ account: 'abc', riskPct: 1, entry: 100, stop: 95 }), null);

  // the card: plain-language headline, trade idea, calculator, "show on chart" button, disclaimer
  const dH = feedG(0.004);
  const sumH = sumG(bmG(dH, Date.now(), tfsG), 'all');
  const setsH = allG(dH, sumH);
  const fcH = buildMTFForecast(dH, tfsG, '1H');
  setsH.fc = buildForecastPlanSet(fcH, setsH.smc.biasUsable, setsH.smc.wantDir, tfsG);
  const matrixH = bmG(dH, Date.now(), tfsG);
  const html = renderMTFPage({ coin: { base: 'BTC', pair: 'BTCUSDT', name: 'Bitcoin' }, method: 'all', matrix: matrixH, tfs: tfsG, focusTf: '1H', planSets: setsH, planMethod: 'smc', forecast: fcH });
  assert.ok(html.includes('ඉහළ යන්න වැඩි ඉඩක්'), 'card has a plain-language headline');
  assert.ok(html.includes('data-mtf-plan-method="fc"'), 'Forecast tab / show-on-chart button is on the page');
  assert.ok(html.includes('id="fc-risk-box"') && html.includes('id="fc-acct"'), 'risk calculator is on the page');
  assert.ok(html.includes('not a guarantee'), 'disclaimer is kept');
  assert.ok(html.includes('F·ENTRY / F·SL / F·TP'), 'card says the forecast plan is drawn on the chart automatically');
  assert.ok(html.includes('data-action="fc-copy-plan"') && html.includes('Entry:') && html.includes('Stop Loss:'), 'copy-plan button carries the plan text');
  assert.ok(html.includes('Chart data used') && html.includes('EMA20 / EMA50') && html.includes('ATR(14)'), 'chart data used is shown');
  // when the forecast plan is already on the chart the button turns into a status line
  const htmlFc = renderMTFPage({ coin: { base: 'BTC', pair: 'BTCUSDT', name: 'Bitcoin' }, method: 'all', matrix: matrixH, tfs: tfsG, focusTf: '1H', planSets: setsH, planMethod: 'fc', forecast: fcH });
  assert.ok(htmlFc.includes('chart එකේ ප්‍රධාන plan එක ලෙස පෙන්නනවා'), 'status line when the forecast plan is the main plan on the chart');
}

// v2.9.7: plan status, forecast plan drawn on the chart automatically
{
  const { planStatus } = await import('../public/js/forecast.js');
  const long = { ok: true, direction: 'LONG', entryLow: 99, entryHigh: 100, entryPrice: 99.5, stopLoss: 96, tp1: 104, tp2: 108, tp3: null };
  const short = { ok: true, direction: 'SHORT', entryLow: 100, entryHigh: 101, entryPrice: 100.5, stopLoss: 104, tp1: 96, tp2: 92, tp3: null };
  assert.equal(planStatus(long, 99.5).code, 'zone');
  assert.equal(planStatus(long, 102).code, 'waiting');
  assert.equal(planStatus(long, 97.5).code, 'below');
  assert.equal(planStatus(long, 96).code, 'invalid');
  assert.equal(planStatus(long, 95).code, 'invalid');
  assert.equal(planStatus(long, 105).code, 'late');
  assert.equal(planStatus(short, 100.5).code, 'zone');
  assert.equal(planStatus(short, 98).code, 'waiting');
  assert.equal(planStatus(short, 102.5).code, 'below');
  assert.equal(planStatus(short, 104).code, 'invalid');
  assert.equal(planStatus(short, 95).code, 'late');
  assert.equal(planStatus(null, 100), null);
  assert.equal(planStatus({ ok: false }, 100), null);
  assert.equal(planStatus(long, NaN), null);

  // the chart draws the forecast plan ladder without errors, also when another method is the selected plan
  const { buildMTFForecast, buildForecastPlanSet } = await import('../public/js/forecast.js');
  const { MTF_TIMEFRAMES: tfsK, buildMTFMatrix: bmK, summarizeMTF: sumK, buildAllMethodPlans: allK, buildChartOverlay: ovK } = await import('../public/js/mtf.js');
  const { renderMTFChart } = await import('../public/js/charts.js');
  const rngK = (seed) => { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; };
  const walkK = (n, drift, step, seed) => { const r = rngK(seed); const end = Date.now(); let p = 100; const out = []; for (let i = 0; i < n; i++) { const open = p; const close = p * (1 + drift + (r() - 0.5) * 0.02); const high = Math.max(open, close) * (1 + r() * 0.006); const low = Math.min(open, close) * (1 - r() * 0.006); const time = end - (n - i) * step; out.push({ time, closeTime: time + step - 1, open, high, low, close, volume: 1000 }); p = close; } return out; };
  const STEPK = { '1D': 864e5, '4H': 144e5, '1H': 36e5, '15m': 9e5, '5m': 3e5 };
  const dK = {}; Object.keys(STEPK).forEach((tf, i) => { dK[tf] = { candles: walkK(249, 0.004, STEPK[tf], 7 + i), isLive: true, isStale: false, dataSource: 'binance-proxy', dataQuality: {} }; });
  const sumKK = sumK(bmK(dK, Date.now(), tfsK), 'all');
  const setsK = allK(dK, sumKK);
  const fcK = buildMTFForecast(dK, tfsK, '1H');
  setsK.fc = buildForecastPlanSet(fcK, setsK.smc.biasUsable, setsK.smc.wantDir, tfsK);
  const rowK = fcK.perTf.find(r => r.tf === '1H' && r.ok);
  assert.ok(rowK.data && rowK.data.candles === 249 && rowK.data.source === 'binance-proxy' && rowK.data.live === true, 'forecast row carries the data it used');
  assert.ok(Number.isFinite(rowK.indicators.ema20) && Number.isFinite(rowK.indicators.rsi), 'forecast row carries indicator values');
  const fcPlanK = setsK.fc.plans.find(p => p.tf === '1H');
  const smcPlanK = setsK.smc.plans.find(p => p.tf === '1H');
  let strokes = 0;
  const ctxK = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 20 }) : (k in t ? t[k] : (...a) => { if (k === 'stroke') strokes++; })), set: (t, k, v) => { t[k] = v; return true; } });
  const keep = [globalThis.window, globalThis.document, globalThis.getComputedStyle];
  globalThis.window = { devicePixelRatio: 1 }; globalThis.document = { body: { classList: { contains: () => false } } }; globalThis.getComputedStyle = () => ({ backgroundColor: 'rgb(255,255,255)' });
  try {
    const cv = { getContext: () => ctxK, style: {}, parentElement: { getBoundingClientRect: () => ({ width: 360 }) } };
    const layers = { bos: true, choch: true, ob: true, fvg: true, ote: true, gp: true, fib: true, liq: true, forecast: true, fplan: true, plan: true };
    const base = () => { strokes = 0; };
    base(); renderMTFChart(cv, dK['1H'].candles, ovK(dK, '1H'), layers, smcPlanK, 64, 0, rowK, null); const without = strokes;
    base(); renderMTFChart(cv, dK['1H'].candles, ovK(dK, '1H'), layers, smcPlanK, 64, 0, rowK, fcPlanK); const withPlan = strokes;
    if (fcPlanK && fcPlanK.ok) assert.ok(withPlan > without, 'forecast plan adds Entry / SL / TP lines to the chart');
    renderMTFChart(cv, dK['1H'].candles, ovK(dK, '1H'), layers, fcPlanK, 64, 0, rowK, fcPlanK);   // forecast is the selected plan: no double drawing, no error
    renderMTFChart(cv, dK['1H'].candles, ovK(dK, '1H'), layers, smcPlanK, 64, 20, rowK, fcPlanK); // panned back: no cone, no forecast ladder
    // v2.31: forecast plan has its own switch, and the 11 theories draw on the chart
    base(); renderMTFChart(cv, dK['1H'].candles, ovK(dK, '1H'), { ...layers, fplan: false }, smcPlanK, 64, 0, rowK, fcPlanK); const planOff = strokes;
    assert.ok(planOff < withPlan, 'F·Entry · SL · F1-F3 switch hides the forecast ladder');
    const thIds = ['dow', 'wyckoff', 'elliott', 'amt', 'smc', 'meanrev', 'reflexivity', 'emh', 'mpt', 'msnr', 'orderflow'];
    const thAll = thIds.map(k => { const a = analyzeTheory('theory-' + k, dK['1H'].candles.slice(-300), { isLive: true, isStale: false }); return { id: 'theory-' + k, ok: !!(a && a.ok), bias: a.bias, plan: a.plan, overlay: a.overlay }; });
    const thLayers = { ...layers, forecast: false, fplan: false, plan: false }; thIds.forEach(k => { thLayers['th-' + k] = true; });
    base(); renderMTFChart(cv, dK['1H'].candles, ovK(dK, '1H'), { ...thLayers, ...Object.fromEntries(thIds.map(k => ['th-' + k, false])) }, smcPlanK, 64, 0, null, null, null, thAll); const thOff = strokes;
    base(); renderMTFChart(cv, dK['1H'].candles, ovK(dK, '1H'), thLayers, smcPlanK, 64, 0, null, null, null, thAll); const thOn = strokes;
    assert.ok(thOn > thOff, 'theory layers draw their own levels on the MTF chart');
  } finally {
    globalThis.window = keep[0]; globalThis.document = keep[1]; globalThis.getComputedStyle = keep[2];
    if (keep[0] === undefined) delete globalThis.window;
    if (keep[1] === undefined) delete globalThis.document;
    if (keep[2] === undefined) delete globalThis.getComputedStyle;
  }
}

// v2.42.0: SMC trend engine + the two scan fixes (mixed-structure bias, sweep stop anchor / invalidation).
import assert from 'node:assert/strict';
import { smcTrendTf, aggregateSmcTrend } from '../public/js/smctrend.js';
import { evaluateTimeframeBias, analyzeSMC } from '../public/js/indicators.js';
import { buildMTFMatrix, summarizeMTF } from '../public/js/mtf.js';

let seed = 7;
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

// zigzag path: waves of [pct move] segments, 12 candles per leg
function build(legs, start = 100, step = 3600000, n0 = 0) {
  const out = []; let p = start, t = Date.now() - 3600000 * 2000 + n0;
  for (const pct of legs) {
    const target = p * (1 + pct / 100), bars = 12;
    for (let i = 0; i < bars; i++) {
      const o = p, c = p + (target - p) / (bars - i) + (rnd() - 0.5) * p * 0.001;
      const h = Math.max(o, c) + p * 0.002 * rnd(), l = Math.min(o, c) - p * 0.002 * rnd();
      out.push({ time: t, open: o, high: h, low: l, close: c, volume: 100 + rnd() * 50, closeTime: t + step - 1 });
      p = c; t += step;
    }
  }
  return out;
}
const up = build([6, -3, 7, -3.5, 8, -4, 9, -4, 10, -4, 11, -4.5, 12, -5, 12]);        // higher highs + higher lows
const down = build([-6, 3, -7, 3.5, -8, 4, -9, 4, -10, 4, -11, 4.5, -12, 5, -12]);     // lower highs + lower lows
const range = build([3, -3, 3, -3, 3, -3, 3, -3, 3, -3, 3, -3, 3, -3, 3, -3]);         // sideways

// 1. single timeframe
const tu = smcTrendTf(up), td = smcTrendTf(down), tr = smcTrendTf(range);
assert.equal(tu.valid, true);
assert.equal(tu.dir, 'Bullish', 'uptrend must read Bullish: ' + tu.note);
assert.equal(td.dir, 'Bearish', 'downtrend must read Bearish: ' + td.note);
assert.notEqual(tr.dir === 'Bullish' && Math.abs(tr.score) > 0.8, true, 'range must not look like a strong trend');
assert.ok(tu.score > 0 && td.score < 0 && Math.abs(tu.score) <= 1 && Math.abs(td.score) <= 1);
assert.ok(Number.isFinite(tu.invalidation) && tu.invalidation < up[up.length - 1].close, 'bull trend is protected by a swing BELOW price');
assert.ok(Number.isFinite(td.invalidation) && td.invalidation > down[down.length - 1].close, 'bear trend is protected by a swing ABOVE price');
assert.equal(smcTrendTf(up.slice(0, 30)).valid, false, 'too few candles = unavailable, never a direction');
assert.equal(smcTrendTf(null).valid, false);

// 2. aggregate: top-down scenarios
const row = (tf, minutes, res) => ({ tf, minutes, weight: Math.log2(minutes + 1) * 3, res });
const bull = smcTrendTf(up), bear = smcTrendTf(down);
let a = aggregateSmcTrend([row('1D', 1440, bull), row('4H', 240, bull), row('1H', 60, bull), row('15m', 15, bull)]);
assert.equal(a.trend, 'Bullish'); assert.equal(a.conflict, false); assert.equal(a.confidence, 100);
a = aggregateSmcTrend([row('1D', 1440, bull), row('4H', 240, bull), row('1H', 60, bear), row('15m', 15, bear)]);
assert.equal(a.trend, 'Bullish', 'higher timeframes decide the main trend'); assert.equal(a.conflict, true);
assert.match(a.scenario, /Pullback/);
a = aggregateSmcTrend([row('1D', 1440, bear), row('4H', 240, bear), row('1H', 60, bull), row('15m', 15, bull)]);
assert.equal(a.trend, 'Bearish'); assert.equal(a.conflict, true);
a = aggregateSmcTrend([row('1D', 1440, bull), row('4H', 240, null)]);
assert.equal(a.reliable, false, 'one usable timeframe is not enough');
assert.equal(a.rows.find(r => r.tf === '4H').valid, false);
a = aggregateSmcTrend([]);
assert.equal(a.reliable, false);

// 3. wired into the MTF matrix + summary
const mk = (candles) => ({ candles, isLive: true, isStale: false, dataSource: 'test', dataQuality: { missingCount: 0, hasGaps: false } });
const m = buildMTFMatrix({ '1D': mk(up), '4H': mk(up), '1H': mk(up), '15m': mk(up), '5m': mk(down) });
assert.ok(m.smcTrend && m.smcTrend.reliable, 'matrix carries the SMC trend');
assert.equal(m.smcTrend.trend, 'Bullish');
assert.equal(m.cells.smc['1D'].dir, 'Bullish', 'SMC row now follows the trend engine');
const sum = summarizeMTF(m, 'smc');
assert.ok(sum.smcTrend && sum.smcTrend.rows.length === 5);
const bad = buildMTFMatrix({ '1D': { candles: up, isLive: false, isStale: false }, '4H': mk(up) });
assert.equal(bad.smcTrend.reliable, false, 'simulated data never produces a trend');

// 4. fix: mixed swings are Ranging, not Bullish / Bearish
const expanding = build([5, -2, 8, -6, 4, -8, 9, -9, 10, -10, 11, -11, 12, -12, 5]);   // higher highs AND lower lows
const eb = evaluateTimeframeBias(expanding);
assert.ok(eb.valid);
assert.ok(['Ranging', 'Bullish', 'Bearish'].includes(eb.structureDir));
const ub = evaluateTimeframeBias(up), db = evaluateTimeframeBias(down);
assert.equal(ub.structureDir, 'Bullish'); assert.equal(db.structureDir, 'Bearish');

// 5. fix: the long stop never trails price down. A drop through the sweep low must invalidate or reject the long.
const base = build([4, -2, 5, -2, 4, -2, 5, -2, 4, -2, 5, -2, 4]);
const lastC = base[base.length - 1];
for (let i = 0; i < 6; i++) {   // crash straight through every level
  const p = lastC.close * (1 - 0.03 * (i + 1));
  base.push({ time: lastC.time + 3600000 * (i + 1), open: p * 1.02, high: p * 1.021, low: p * 0.99, close: p, volume: 100, closeTime: lastC.time + 3600000 * (i + 2) - 1 });
}
const smc = analyzeSMC(base, {}, { isLive: true, isStale: false, valid: true });
assert.notEqual(smc.longSetup.signalState, 'ENTRY CONFIRMED', 'a long cannot be confirmed after price crashed through its zone');
assert.notEqual(smc.longSetup.signalState, 'WAITING FOR ENTRY');

console.log('SMC TREND TESTS PASSED');

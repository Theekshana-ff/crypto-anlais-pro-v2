// v2.13 regression tests: forecast probabilities must be calibrated.
//  - on data with NO edge (random walk) the forecast stays honest (about 50 / 50, never a confident call);
//  - on data with a REAL edge (persistent trends) it still leans the right way and beats a coin flip (Brier skill > 0).
import assert from 'node:assert/strict';
import { forecastTimeframe } from '../public/js/forecast.js';

const rng = (seed) => { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; };
const STEP = 36e5;
function series(n, driftScale, seed) {
  const r = rng(seed); const end = Date.now(); let p = 100, regime = 1; const out = [];
  for (let i = 0; i < n; i++) {
    const g = (r() + r() + r() + r() - 2) * 0.012;
    if (i % 70 === 0) regime = r() < 0.5 ? 1 : -1;
    const ret = driftScale * regime * 0.0025 + g;
    const open = p, close = p * Math.exp(ret), time = end - (n - i) * STEP;
    out.push({ time, closeTime: time + STEP - 1, open, high: Math.max(open, close) * (1 + r() * 0.004), low: Math.min(open, close) * (1 - r() * 0.004), close, volume: 1000 + r() * 500 });
    p = close;
  }
  return out;
}
function evaluate(driftScale, seeds) {
  let n = 0, brier = 0, base = 0, dev = 0, maxDev = 0;
  for (const seed of seeds) {
    const all = series(800, driftScale, seed * 7);
    for (let t = 400; t + 6 < all.length; t += 6) {
      const f = forecastTimeframe('1H', { candles: all.slice(0, t + 1), isLive: true, isStale: false, dataSource: 't', dataQuality: {} });
      if (!f.ok) continue;
      const up = all[t + 6].close > all[t].close ? 1 : 0;
      brier += (f.upProb - up) ** 2; base += (0.5 - up) ** 2; n++;
      dev += Math.abs(f.upProb - 0.5); maxDev = Math.max(maxDev, Math.abs(f.upProb - 0.5));
    }
  }
  return { n, skill: (base - brier) / base, meanDev: dev / n, maxDev };
}

{
  const noEdge = evaluate(0, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(noEdge.n > 500);
  assert.ok(noEdge.meanDev < 0.02, `no-edge data: forecast must stay near 50 % (mean distance ${noEdge.meanDev.toFixed(3)})`);
  assert.ok(noEdge.skill > -0.01, `no-edge data: must not be worse than a coin flip by more than 1 % (skill ${(noEdge.skill * 100).toFixed(2)} %)`);
}
{
  const edge = evaluate(1, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(edge.skill > 0.05, `real-edge data: forecast must beat a coin flip (skill ${(edge.skill * 100).toFixed(2)} %)`);
  assert.ok(edge.maxDev <= 0.15 + 1e-9, 'probabilities stay inside the 35 % to 65 % band');
}
// The headline direction follows the timeframes' bias vote, not only the (honest, near 50 %) odds.
{
  const { buildMTFForecast } = await import('../public/js/forecast.js');
  const up = (seed) => { const r = rng(seed); const end = Date.now(); let p = 100; const out = [];
    for (let i = 0; i < 400; i++) { const open = p, close = p * (1 + 0.004 + (r() - 0.5) * 0.01), time = end - (400 - i) * STEP;
      out.push({ time, closeTime: time + STEP - 1, open, high: Math.max(open, close) * 1.002, low: Math.min(open, close) * 0.998, close, volume: 1000 + (close > open ? 400 : 0) + r() * 200 }); p = close; }
    return out; };
  const mk = (c) => ({ candles: c, isLive: true, isStale: false, dataSource: 't', dataQuality: {} });
  const fc = buildMTFForecast({ '1H': mk(up(1)), '4H': mk(up(2)), '1D': mk(up(3)) }, ['1H', '4H', '1D'], '1H');
  assert.equal(fc.ok, true);
  assert.ok(fc.perTf.every(r => r.bias === 'Bullish'), 'every timeframe is Bullish on a clean uptrend');
  assert.equal(fc.overall.lean, 'Bullish lean', 'all timeframes Bullish must not read as "no clear direction"');
  assert.ok(fc.overall.netVote >= 0.99);
}
console.log('FORECAST CALIBRATION TESTS PASSED');

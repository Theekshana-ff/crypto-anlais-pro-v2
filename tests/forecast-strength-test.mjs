// Tests for the strength verdict, RSI divergence and Bollinger squeeze signals added to the forecast.
import assert from 'node:assert/strict';
import { makeScorer, buildMTFForecast } from '../public/js/forecast.js';

const rng = (seed) => { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; };
const STEP = 36e5;
function walk(n, { drift = 0, noise = 0.02, seed = 1, start = 100 } = {}) {
  const r = rng(seed); const end = Date.now(); let p = start; const out = [];
  for (let i = 0; i < n; i++) {
    const open = p; const close = p * (1 + drift + (r() - 0.5) * noise);
    const high = Math.max(open, close) * (1 + r() * 0.006); const low = Math.min(open, close) * (1 - r() * 0.006);
    const time = end - (n - i) * STEP;
    out.push({ time, closeTime: time + STEP - 1, open, high, low, close, volume: 1000 + (close > open ? 400 : 0) + r() * 300 });
    p = close;
  }
  return out;
}
const entryOf = (candles) => ({ candles, isLive: true, isStale: false, dataSource: 'test', dataQuality: {} });

// 1: no look-ahead: the new inputs at candle i are identical whether or not later candles exist
{
  const c = walk(420, { drift: 0.001, noise: 0.03, seed: 11 });
  const full = makeScorer(c);
  for (const k of [150, 200, 260, 330, 400]) {
    const cut = makeScorer(c.slice(0, k + 1));
    const a = full.parts(k), b = cut.parts(k);
    assert.ok(a && b, 'parts exist');
    assert.equal(a.div, b.div, `divergence at ${k} must not use future candles`);
    assert.equal(a.squeeze, b.squeeze, `squeeze at ${k} must not use future candles`);
  }
}

// 2: the extra signals only nudge the score (max 0.08) and can be switched off
{
  const c = walk(420, { drift: 0.0008, noise: 0.03, seed: 21 });
  const withEx = makeScorer(c), noEx = makeScorer(c, undefined, 0);
  let seenDiv = 0, seenSq = 0;
  for (let i = 120; i < c.length; i++) {
    const p = withEx.parts(i); if (!p) continue;
    assert.ok([-1, 0, 1].includes(p.div) && [-1, 0, 1].includes(p.squeeze));
    if (p.div) seenDiv++; if (p.squeeze) seenSq++;
    const d = Math.abs(withEx.scoreOf(p) - noEx.scoreOf(noEx.parts(i)));
    assert.ok(d <= 0.08 + 1e-9, `nudge stays small (${d})`);
  }
  assert.ok(seenDiv + seenSq > 0, 'the new signals do fire sometimes on 300 candles');
}

// 3: strength verdict shape, and Strong is never given without the key checks
{
  const tfs = ['15m', '1H', '4H'];
  for (const [seed, drift] of [[3, 0.004], [4, -0.004], [5, 0], [6, 0.002]]) {
    const tfData = {};
    for (const tf of tfs) tfData[tf] = entryOf(walk(500, { drift, noise: 0.02, seed: seed + tf.length }));
    const fc = buildMTFForecast(tfData, tfs, '1H');
    if (!fc.ok) continue;
    const o = fc.overall;
    assert.ok(['Weak', 'Moderate', 'Strong'].includes(o.strength));
    assert.equal(o.checks.length, 7);
    assert.equal(o.checksTotal, 7);
    assert.equal(o.passes, o.checks.filter(c => c.ok).length);
    if (o.strength === 'Strong') {
      assert.ok(o.passes >= 6);
      for (const k of ['agree', 'htf', 'proven']) assert.ok(o.checks.find(c => c.key === k).ok, `Strong needs ${k}`);
    }
    if (o.lean === 'Neutral / mixed') { assert.equal(o.strength, 'Weak'); assert.equal(o.passes, 0); }
    assert.ok(o.upProb >= 0.35 && o.upProb <= 0.65, 'probabilities stay in the honest band');
  }
}
console.log('FORECAST STRENGTH TESTS PASSED');

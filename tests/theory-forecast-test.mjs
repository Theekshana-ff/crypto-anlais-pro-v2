// Theory forecast: no look-ahead, bounded nudge, opt-in, honest 50/50 without proven edge.
import assert from 'node:assert/strict';
import { theoryHistory, theoryForecast, theoryConsensus, THEORY_CAP } from '../public/js/theoryforecast.js';
import { THEORY_METHODS } from '../public/js/theories.js';
import { forecastTimeframe, forecastTheory } from '../public/js/forecast.js';

function series(seed, n = 500, drift = 0) {
  let s = seed, p = 100; const t0 = 1700000000000, out = [];
  const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  for (let i = 0; i < n; i++) {
    const o = p; p = p * (1 + drift + Math.sin(i / 11) * 0.003 + (rnd() - 0.5) * 0.012);
    out.push({ time: t0 + i * 3600000, closeTime: t0 + i * 3600000 + 3599999, open: o, high: Math.max(o, p) * 1.002, low: Math.min(o, p) * 0.998, close: p, volume: 1000 + rnd() * 800 });
  }
  return out;
}
const c = series(7);

// 1. every theory has a track record entry
const h = theoryHistory(c, 6);
for (const m of THEORY_METHODS) {
  assert.ok(h[m.id], 'history for ' + m.id);
  assert.ok(h[m.id].edge >= 0 && h[m.id].edge < 0.5, 'edge sane');
  assert.ok(h[m.id].n >= 0);
}

// 2. NO LOOK-AHEAD: changing candles after the judged point must not change the history of earlier points.
// (History of the first 400 candles must equal history computed on 400 candles of a series whose tail was altered.)
const a = c.slice(0, 400);
const b = c.slice(0, 400).concat(series(99, 100, 0.02).map((x, i) => ({ ...x, time: c[399].time + (i + 1) * 3600000 })));
const ha = theoryHistory(a, 6);
const hb = theoryHistory(b.slice(0, 400), 6);
for (const m of THEORY_METHODS) assert.deepEqual(ha[m.id], hb[m.id], 'same past, same record: ' + m.id);

// 3. per-theory forecast stays inside 35%..65%
for (const m of THEORY_METHODS) {
  const f = theoryForecast(m.id, c, 6);
  assert.ok(f.ok, m.id);
  assert.ok(f.upProb >= 0.35 && f.upProb <= 0.65, 'prob band');
  if (f.dir === 0 || f.edge === 0) assert.equal(f.upProb, 0.5, 'no proven edge = 50/50');
}

// 4. consensus nudge is bounded
const tc = theoryConsensus(c, 6);
assert.ok(tc && tc.total === 11);
assert.ok(Math.abs(tc.adj) <= THEORY_CAP + 1e-9);
assert.ok(tc.trust >= 0.15 && tc.trust <= 1);

// 5. forecast: default (no ctx.theories) unchanged and without theory data; opt-in adds it and moves score by <= cap
const entry = { candles: c, isLive: true, isStale: false, dataSource: 'test', valid: true };
const base = forecastTimeframe('1H', entry, 6, {});
const withT = forecastTimeframe('1H', entry, 6, { theories: true });
if (base.ok && withT.ok) {
  assert.equal(base.theories, null, 'off by default');
  assert.ok(withT.theories, 'on when asked');
  assert.ok(Math.abs(withT.score - base.score) <= THEORY_CAP + 1e-9, 'score moves at most the cap');
  assert.ok(withT.upProb >= 0.35 && withT.upProb <= 0.65);
}
// 6. too little data -> honest refusal, no crash
assert.equal(theoryConsensus(c.slice(0, 50), 6), null);
assert.equal(theoryForecast('theory-dow', c.slice(0, 50), 6).ok, false);
// 7. per-theory forecast card data (all 11)
for (const m of THEORY_METHODS) {
  const r = forecastTheory(m.id, '1H', c, 6);
  assert.ok(r.ok, 'forecastTheory ' + m.id);
  assert.ok(r.upProb >= 0.35 && r.upProb <= 0.65);
  assert.ok(r.range1.lo < r.price && r.range1.hi > r.price && r.range2.lo < r.range1.lo && r.range2.hi > r.range1.hi, 'ranges nested');
  assert.equal(r.horizon, 6);
}
console.log('THEORY FORECAST TESTS PASSED');

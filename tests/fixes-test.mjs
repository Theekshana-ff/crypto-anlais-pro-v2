import assert from 'node:assert';
import { resolveEntry } from '../public/js/forecastlog.js';

const H = 3600000;
const entry = { t: 10 * H - 1, tfMs: H, horizon: 2, price: 100, bias: 'Bullish', plan: null, done: false };
const at = (start) => [0, 1, 2].map((i) => ({ time: (start + i) * H, high: 111, low: 99, close: 110 }));

assert.strictEqual(resolveEntry(entry, at(10)).dirHit, true);
const gap = resolveEntry(entry, at(500));
assert.strictEqual(gap.done, true);
assert.strictEqual(gap.dirHit, null);
console.log('LIVE RECORD FIX TESTS PASSED');

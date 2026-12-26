import assert from 'node:assert/strict';
import { NEED, loadTaker, profileOf, stepsAt } from '../public/js/of-setup.js';
import { entryText } from '../scripts/telegram-signals.mjs';
const MS = 144e5, bar = (i, c, buy = 0.5, v = 100) => ({ t: i * MS, o: c, h: c + 1, l: c - 1, c, v, b: v * buy });
const range = n => Array.from({ length: n }, (_, i) => bar(i, 100 + Math.sin(i / 3) * 5));
// profile: nothing lost, delta follows the buyers
{ const k = [...range(50), bar(50, 120, 0.9)], p = profileOf(k), sum = a => a.reduce((x, y) => x + y, 0);
  assert(Math.abs(sum(p.vol) - 5100) < 1e-6); assert(Math.abs(sum(p.delta) - 80) < 1e-6); assert(p.val < p.poc && p.poc < p.vah); assert(p.buy > 115); }
// a range is a balance: no side, no steps
{ const r = stepsAt(range(NEED)); assert.equal(r.side, 0); assert.equal(r.balance, true); assert.equal(r.count, 0); }
// price left value and buyers lead: 3 of 3 for a long, and the same candles are no short
const up = [...range(NEED - 12), ...Array.from({ length: 12 }, (_, i) => bar(NEED - 12 + i, 110 + i, 0.6))];
{ const r = stepsAt(up); assert.deepEqual([r.side, r.count], [1, 3]); assert.equal(stepsAt(up, -1).count, 0); }
{ const k = up.slice(); k[k.length - 1] = { ...k.at(-1), b: 40 }; const r = stepsAt(k, 1); assert.deepEqual([r.context, r.location, r.confirm], [true, true, false]); }
// only the past counts, and missing buy volume gives no answer
assert.deepEqual(stepsAt([bar(-1, 500), ...up]), stepsAt(up));
assert.equal(stepsAt(up.slice(1)), null); assert.equal(stepsAt(up.map(({ b, ...x }) => x)), null);
// loader: futures first, spot as the fallback (1000PEPE = 1000 x PEPE), the running candle dropped, old data refused
{ const now = 400 * MS + 60e3, rows = Array.from({ length: 401 }, (_, i) => [i * MS, '2', '3', '1', '2', '10', 0, 0, 5, '6']), asked = [], real = globalThis.fetch;
  globalThis.fetch = async u => { asked.push(u); if (/fapi/.test(u)) throw new Error('blocked'); return { ok: true, json: async () => rows }; };
  const r = await loadTaker('1000PEPEUSDT', now); assert.equal(r.src, 'Binance spot'); assert.match(asked[1], /symbol=PEPEUSDT/); assert.equal(r.k.length, 400); assert.equal(r.k[0].c, 2000); assert.equal(r.k[0].b, 6);
  assert.equal(await loadTaker('BTCUSDT', now + 5 * MS), null); globalThis.fetch = real; }
// Telegram line
{ const s = { d: 1, entry: 10, sl: 9, tp: 11, strong: true };
  assert.match(entryText('BTC', { ...s, steps: 3 }, 10, 'x', 0), /3\/3/); assert.match(entryText('BTC', { ...s, steps: 3, strong: false }, 10, 'x', 0), /අතහරින්න/); assert.doesNotMatch(entryText('BTC', s, 10, 'x', 0), /පියවර/);
  assert(entryText('BTC', { ...s, steps: 2, strong: false }, 10, 'Binance', 12).length <= 1024, 'fits under the picture'); }
console.log('OF SETUP TESTS PASSED');

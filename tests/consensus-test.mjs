// v2.34.0: the page must not contradict itself (bias vs method plans vs Smart Entry vs Forecast).
import assert from 'node:assert/strict';
import { buildConsensus, planVotesOn } from '../public/js/consensus.js';
import { buildMarketSummary } from '../public/js/mtf.js';
import { buildStaged } from '../public/js/staged.js';
import { TF_MS } from '../public/js/api.js';

const plan = (tf, direction) => ({ tf, ok: true, direction });
const sets = (rows) => { const o = { smc: { plans: [] }, ict: { plans: [] }, fib: { plans: [] } };
  for (const [tf, s, i, f] of rows) { o.smc.plans.push(plan(tf, s)); o.ict.plans.push(plan(tf, i)); o.fib.plans.push(plan(tf, f)); } return o; };
const bullish = { reliable: true, conflict: false, direction: 'Bullish', rows: [{ tf: '1H', dir: 'Bullish', score: .6 }, { tf: '30m', dir: 'Bullish', score: .5 }, { tf: '5m', dir: 'Bullish', score: .3 }], htfTfs: ['1H'] };

// The case from the screenshots: bias Bullish, 5M plans SHORT / LONG / SHORT
const shot = sets([['1H', 'LONG', 'SHORT', 'LONG'], ['30m', 'SHORT', 'LONG', 'LONG'], ['15m', 'SHORT', 'LONG', 'LONG'], ['5m', 'SHORT', 'LONG', 'SHORT']]);
const c = buildConsensus({ summary: bullish, planSets: shot, staged: null, forecast: null, focusTf: '5m' });
assert.equal(c.state, 'wait'); assert.ok(c.hard >= 1);
assert.deepEqual(c.counterTfs, ['5m']); assert.deepEqual(c.splitTfs, ['15m', '30m', '1H'].sort((a, b) => TF_MS[a] - TF_MS[b]));
const ms = buildMarketSummary(bullish, c);
assert.notEqual(ms.risk, 'Low'); assert.ok(ms.counter.includes('5m')); assert.notEqual(ms.agreement, 'All methods agree');
// without the consensus the old text would have said Low / None: this is what the page used to do
const old = buildMarketSummary(bullish); assert.equal(old.risk, 'Low'); assert.equal(old.counter, 'None');

// everything agrees -> clear
const ok = sets([['1H', 'LONG', 'LONG', 'LONG'], ['5m', 'LONG', 'LONG', 'LONG']]);
const c2 = buildConsensus({ summary: bullish, planSets: ok, staged: null, forecast: { ok: true, overall: { lean: 'Bullish lean', signal: { action: 'BUY' } } }, focusTf: '5m' });
assert.equal(c2.state, 'clear'); assert.equal(buildMarketSummary(bullish, c2).risk, 'Low');

// forecast with no lean or against the bias is reported
const c3 = buildConsensus({ summary: bullish, planSets: ok, staged: null, forecast: { ok: true, overall: { lean: 'Neutral / mixed', signal: { action: 'WAIT' } } }, focusTf: '5m' });
assert.equal(c3.state, 'caution'); assert.ok(c3.issues.length >= 1);
const c4 = buildConsensus({ summary: bullish, planSets: ok, staged: null, forecast: { ok: true, overall: { lean: 'Bearish lean' } }, focusTf: '5m' });
assert.equal(c4.state, 'wait');
// no bias -> wait
assert.equal(buildConsensus({ summary: { ...bullish, direction: 'Neutral' }, planSets: ok, focusTf: '5m' }).state, 'wait');
assert.equal(planVotesOn(null, '5m').total, 0);

// Smart Entry may never say ENTER when the plans / theories / forecast contradict it
let seed = 11; const rnd = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
const end = Math.floor(Date.now() / 86400000) * 86400000;
const series = (tf, n, drift, vol) => { const st = TF_MS[tf]; let p = 100; const o = [];
  for (let i = 0; i < n; i++) { const a = p, cl = a * (1 + (rnd() - .5) * vol + drift);
    o.push({ time: end - (n - i) * st, closeTime: end - (n - i - 1) * st - 1, open: a, high: Math.max(a, cl) * (1 + rnd() * vol / 2), low: Math.min(a, cl) * (1 - rnd() * vol / 2), close: cl, volume: 100 + rnd() * 100 }); p = cl; }
  return o; };
const tfs = ['15m', '30m', '1H', '4H'];
let checked = 0;
for (let run = 0; run < 40; run++) {
  const drift = (rnd() - .5) * .004, vol = .004 + rnd() * .012, d = {};
  for (const tf of tfs) d[tf] = { candles: series(tf, 320, drift, vol), isLive: true, isStale: false, dataSource: 'x', dataQuality: { missingCount: 0, hasGaps: false } };
  for (const lean of [null, 'Neutral / mixed', 'Bullish lean', 'Bearish lean']) {
    const st = buildStaged(d, tfs, '15m', { forecastLean: lean }); checked++;
    assert.ok(st.gates.some(g => /more agree than point the other way/.test(g.label)), 'new plan gate exists');
    if (st.action.startsWith('ENTER')) {
      assert.ok(st.contested && st.contested.agree > st.contested.opposite, 'ENTER with contested plans');
      assert.ok(!st.theories || st.theories.opposite <= st.theories.same, 'ENTER with theory plans against');
      assert.equal(lean, st.direction === 'LONG' ? 'Bullish lean' : 'Bearish lean', 'ENTER needs a forecast that agrees');
    }
  }
}
console.log('CONSENSUS TEST PASSED', checked, 'staged runs');

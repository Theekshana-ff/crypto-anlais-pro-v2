// v2.33.0: Smart Entry (staged pipeline) logic.
import assert from 'node:assert/strict';
import { assignRoles, buildStaged, evaluateCoinStaged, scanHotCoins, STAGE_ROLES } from '../public/js/staged.js';
import { MTF_METHOD_IDS, MTF_THEORY_IDS } from '../public/js/mtf.js';
import { TF_MS } from '../public/js/api.js';

// roles
let r = assignRoles(['4H', '1H', '30m', '15m'], '15m');
assert.deepEqual(r.roles, { htf: ['4H'], setup: ['1H'], trigger: ['30m'], entry: ['15m'] });
r = assignRoles(['15m', '1H'], '15m'); assert.deepEqual(r.roles.htf, ['1H']); assert.deepEqual(r.roles.setup, []);
r = assignRoles(['5m', '15m', '1H', '4H', '1D'], '1H'); assert.deepEqual(r.roles, { htf: ['1D'], setup: ['4H'], trigger: ['5m', '15m'], entry: ['1H'] });
r = assignRoles(['15m', '1H'], '4H'); assert.equal(r.entryTf, '15m', 'unknown entry falls back to the shortest');
assert.equal(STAGE_ROLES.entry.methods.length, MTF_METHOD_IDS.length + MTF_THEORY_IDS.length);
for (const role of Object.values(STAGE_ROLES)) for (const id of role.methods) assert.ok([...MTF_METHOD_IDS, ...MTF_THEORY_IDS].includes(id), 'unknown method ' + id);

let seed = 5; const rnd = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
const end = Math.floor(Date.now() / 86400000) * 86400000;
const series = (tf, n, drift, vol) => { const st = TF_MS[tf]; let p = 100; const o = [];
  for (let i = 0; i < n; i++) { const a = p, c = a * (1 + (rnd() - .5) * vol + drift);
    o.push({ time: end - (n - i) * st, closeTime: end - (n - i - 1) * st - 1, open: a, high: Math.max(a, c) * (1 + rnd() * vol / 2), low: Math.min(a, c) * (1 - rnd() * vol / 2), close: c, volume: 100 + rnd() * 100 }); p = c; }
  return o; };
const mk = (tfs, drift, vol, n = 320) => { const d = {}; for (const tf of tfs) d[tf] = { candles: series(tf, n, drift, vol), isLive: true, isStale: false, dataSource: 'x', dataQuality: { missingCount: 0, hasGaps: false } }; return d; };

const tfs = ['15m', '30m', '1H', '4H'];
let actions = new Set(), enters = 0;
for (let run = 0; run < 30; run++) {
  const drift = (rnd() - .5) * .004, vol = .004 + rnd() * .012;
  const d = mk(tfs, drift, vol);
  const st = buildStaged(d, tfs, '15m');
  actions.add(st.action);
  assert.ok(Number.isFinite(st.score) && Math.abs(st.score) <= 1.0001, 'score range');
  assert.ok(st.gates.length >= 8);
  assert.ok(st.votes.length <= MTF_METHOD_IDS.length + MTF_THEORY_IDS.length);
  if (st.action.startsWith('ENTER')) {
    enters++;
    assert.ok(st.plan, 'ENTER needs a plan');
    assert.equal(st.plan.direction, st.direction);
    assert.ok(st.gates.every(g => g.ok), 'ENTER with a failed gate');
    const last = d['15m'].candles.at(-1).close, L = st.direction === 'LONG';
    assert.ok(L ? st.plan.stopLoss < last && st.plan.tp1 > last : st.plan.stopLoss > last && st.plan.tp1 < last, 'plan geometry');
    assert.ok(st.plan.rr1 >= 1.5);
  }
  if (st.action === 'NO TRADE' || st.action === 'NO DATA') assert.ok(!st.grade);
  const ev = evaluateCoinStaged(d, tfs, '15m');
  if (ev) assert.ok(ev.dir === 'LONG' || ev.dir === 'SHORT');
}
// unusable data is never counted
const bad = mk(tfs, 0.001, 0.01); bad['4H'].isLive = false;
const stBad = buildStaged(bad, tfs, '15m');
assert.equal(stBad.stages.htf.ok, false); assert.ok(!stBad.action.startsWith('ENTER'), 'no entry without a usable direction stage');
const noEntry = mk(tfs, 0.001, 0.01); noEntry['15m'].isStale = true;
assert.equal(buildStaged(noEntry, tfs, '15m').action, 'NO DATA');
// news blocks entry
const nd = mk(tfs, 0.003, 0.006);
for (let k = 0; k < 10; k++) { const s = buildStaged(mk(tfs, (rnd() - .5) * .006, .006), tfs, '15m', { eventNear: { near: true } }); assert.ok(!s.action.startsWith('ENTER'), 'news must block'); }
// scan
const coins = Array.from({ length: 6 }, (_, i) => ({ pair: `C${i}USDT`, base: `C${i}`, hot: i }));
const out = await scanHotCoins({ coins, tfs, entryTf: '15m', fetchFn: async (p, tf, n) => ({ ...mk([tf], (rnd() - .5) * .006, .006, n)[tf] }) });
assert.equal(out.scanned, 6);
for (const row of out.rows) assert.ok(['LONG', 'SHORT'].includes(row.dir));
// page renders with the new cards
import { renderMTFPage, renderStagedCard, renderHotPicks } from '../public/js/pages.js';
import { buildMTFMatrix } from '../public/js/mtf.js';
{
  const d = mk(tfs, 0.002, 0.006); const st = buildStaged(d, tfs, '15m', { forecastLean: 'Bullish lean' });
  const html = renderStagedCard(st, { base: 'BTC' });
  assert.ok(html.includes('Smart Entry') && html.includes('Direction') && html.includes('Setup zones') && html.includes('Trigger'));
  const picks = renderHotPicks({ loading: false, rows: out.rows, shown: 5, filter: 'all', key: '15m,30m,1H,4H|15m', done: 6, total: 6 }, {});
  assert.ok(picks.includes('Hot coin picks'));
  const page = renderMTFPage({ coin: { base: 'BTC', pair: 'BTCUSDT', price: 1, change: 1 }, matrix: buildMTFMatrix(d, Date.now(), tfs), tfs, staged: st, entryTf: '15m', aligned: { loading: false, rows: out.rows, key: 'x|15m', done: 6, total: 6 } });
  assert.ok(page.indexOf('Hot coin picks') < page.indexOf('Smart Entry'), 'order: picks before Smart Entry');
}
console.log('STAGED TEST PASSED', [...actions].join(' | '), 'enters:', enters);

// Results page, AI plan check and the measured score line
import assert from 'assert';
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { history, replay } = await import('../public/js/of-trade.js');
const { tally, resultsHtml, curve, STAR_SINCE } = await import('../public/js/results.js');
const { newAi, due, addPlan, outcome, settle, aiText, runAi, planMessage } = await import('../scripts/ai-check.mjs');
const { scoreTest } = await import('../public/js/indicators.js');
const MS = 4 * 3600e3;

// a wavy market: history() gives the trades of replay(), oldest first, never one from before 299 candles
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; let p = 100;
const k = Array.from({ length: 1000 }, (_, i) => { const o = p; p *= 1 + (rnd() - 0.5) * 0.03; return { t: i * MS, o, h: Math.max(o, p) * 1.004, l: Math.min(o, p) * 0.996, c: p, v: 5 + rnd() * 30 }; });
const h = history(k, MS), all = []; const last = replay(k, MS, all);
assert.ok(h.length > 5); assert.ok(h.every(s => s.t >= 299 * MS && typeof s.strong === 'boolean'));
assert.deepEqual(h.filter(s => s.r).map(s => s.t), all.map(s => s.t).filter(t => t >= 299 * MS)); assert.deepEqual(last, replay(k, MS), 'the collector changes nothing');
const cut = history(k.slice(0, 700), MS).filter(s => s.r); assert.deepEqual(cut, h.slice(0, cut.length), 'later candles never change a finished trade');

const T = (end, net) => ({ t: end, end, net, r: net > 0 ? 'win' : 'loss', coin: 'BTC', d: 1, entry: 1 });
const x = tally([T(3, -1), T(1, 1), T(2, -1), { t: 9 }]); assert.equal(x.n, 3); assert.equal(x.worst, 2); assert.equal(x.drop, 2); assert.equal(x.net, -1);
const b = { rows: h.map(s => ({ ...s, coin: 'BTC' })), coins: 10, from: 299 * MS, at: 1 };
assert.match(resultsHtml(b, 1000 * MS), /0\/100/); assert.doesNotMatch(resultsHtml(b, 1000 * MS), /NaN|undefined/);
assert.match(resultsHtml({ ...b, rows: [{ ...T(STAR_SINCE + MS, 0.9), strong: true }] }, STAR_SINCE + 2 * MS), /1\/100/);
assert.doesNotMatch(resultsHtml({ ...b, rows: [] }, 1000 * MS), /NaN|undefined|Infinity/); assert.match(resultsHtml({ rows: [], at: 0, error: true }), /බැරි/);

// AI plan check
const now = Date.UTC(2026, 11, 26, 7), M5 = 300e3, ai = newAi(), plan = { action: 'LONG', orderType: 'limit', entry: 100, sl: 98, tp1: 103, validForMin: 180 };
assert.equal(due(ai, now - 2 * 3600e3), null); assert.equal(due(ai, now), 'BTC');
assert.equal(addPlan(ai, 'BTC', { ok: true, plan, replay: { filled: 9, fillPct: 60, tp1Pct: 20, slPct: 80, needPct: 41 } }, now), 'LONG');
assert.equal(ai.open[0].skip, true); assert.equal(due(ai, now), 'ETH');
assert.throws(() => addPlan(ai, 'ETH', { ok: true, plan: { ...plan, sl: 101 } }, now)); assert.throws(() => addPlan(ai, 'ETH', { ok: false }, now)); assert.equal(due(ai, now), 'ETH');
addPlan(ai, 'ETH', { ok: true, plan: { action: 'WAIT' } }, now); assert.equal(ai.wait, 1);
const s = ai.open[0], c = (...hl) => hl.map(([hi, lo], i) => ({ t: now + i * M5, h: hi, l: lo, c: (hi + lo) / 2 }));
assert.equal(outcome(s, c([102, 101], [102, 101]), now), null, 'still waiting for the entry');
assert.equal(outcome(s, c([102, 101], [103.5, 101]), now).r, 'nofill', 'target reached without the order');
assert.equal(outcome(s, c([102, 101], [101, 97]), now).r, 'loss');
assert.equal(outcome(s, c([104, 99.5]), now).r, 'nofill'); assert.equal(outcome({ ...s, type: 'market' }, c([104, 97]), now).r, 'loss', 'both levels: loss');
const w = outcome(s, c([101, 99.5], [103.2, 100]), now); assert.equal(w.r, 'win'); assert.ok(Math.abs(w.net - 1.45) < 1e-9);
const flat = Array.from({ length: 600 }, (_, i) => ({ t: now + i * M5, h: 101, l: 99.5, c: 100 })); assert.equal(outcome(s, flat, now + 600 * M5).r, 'time');
assert.equal(outcome(s, [], now), null); assert.equal(outcome(s, c([1, 1]).map(y => ({ ...y, t: y.t + 9 * M5 })), now).r, 'unknown', 'candles are missing');
settle(ai, s, w); assert.equal(ai.skipped.win, 1); assert.equal(ai.stats.n, 0); assert.equal(ai.open.length, 0); assert.match(aiText(ai), /අතහරින්න කිව්ව: 1 · ✅ 1/); assert.equal(aiText(newAi()), '');

assert.equal(scoreTest(85, '4H').pct, 47); assert.equal(scoreTest(-30, '15m').exact, false); assert.equal(scoreTest(5, '4H'), null);
assert.match(curve([{ name: 'a', cls: 'a', x }], 0, 5), /<path/);
// LONG / SHORT plans are announced once, a failed message is sent again, WAIT stays silent
const a2 = newAi(), t0 = Date.now(), noon = Math.floor(t0 / 864e5) * 864e5 + 12 * 3600e3, msgs = []; let up = true, reply = { ok: true, plan, replay: { filled: 9, fillPct: 60, tp1Pct: 45, slPct: 40, needPct: 41 } }, rows = [];
const old = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, json: async () => reply });
const go = () => runAi(a2, { site: 'https://x.test', json: async () => rows, now: noon, log() {}, send: async m => { if (!up) throw new Error('Telegram unreachable'); msgs.push(m); } });
up = false; await go(); assert.equal(msgs.length, 0); assert.equal(a2.open[0].sent, false); assert.deepEqual(a2.done, ['BTC']);
up = true; reply = { ok: true, plan: { action: 'WAIT' } }; await go(); assert.equal(msgs.length, 1); assert.match(msgs[0], /පරීක්ෂණයක් විතරයි[\s\S]*LONG BTC[\s\S]*limit[\s\S]*TP 45%/); assert.doesNotMatch(msgs[0], /undefined|NaN|⛔/);
await go(); assert.equal(msgs.length, 1, 'WAIT and a known plan: no message');
const q = a2.open[0]; rows = [[q.at, 0, 101, 99.5, 100], [q.at + M5, 0, 103.5, 100, 103]].map(r => r.map(String));
up = false; await go(); assert.equal(a2.open.length, 1, 'result is kept until the message is out'); up = true; await go(); assert.equal(a2.stats.win, 1); assert.match(msgs[1], /TP වැදුණා/); await go(); assert.equal(msgs.length, 2);
globalThis.fetch = old; assert.match(planMessage({ ...q, skip: true, odds: null }), /⛔/);
console.log('results-test: OK');

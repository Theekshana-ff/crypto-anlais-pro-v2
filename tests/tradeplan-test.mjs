// The trade card and scanner: same rule as Order Flow, honest states, sane sizes
import assert from 'assert';
const store = {};
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
const { replay, savedOpen, tooLate } = await import('../public/js/of-trade.js');
const { planState, planCardHtml, sizeHtml, sortScan, METHOD_TEST } = await import('../public/js/tradeplan.js');

const MS = 4 * 3600e3, t0 = 1000 * MS;
const flat = n => Array.from({ length: n }, (_, i) => ({ t: t0 + i * MS, o: 100, h: 101, l: 99, c: 100, v: 10 }));
const add = (k, o, h, l, c, v = 10) => [...k, { t: k.at(-1).t + MS, o, h, l, c, v }];
const at = k => ({ now: k.at(-1).t + 1000 });
const brk = add(flat(80), 100, 103, 100, 102.8, 40);               // closed breakout candle

// the running candle never makes a signal, a closed one does
assert.equal(planState(brk, at(brk)).state, 'wait', 'breakout candle still running');
let k = add(brk, 102.8, 103, 102.6, 102.9), st = planState(k, at(k));
assert.equal(st.state, 'open');
assert.equal(st.plan.d, 1); assert.equal(st.plan.entry, 102.8);
assert.ok(st.plan.sl < 102.8 && Math.abs(st.plan.tp - 102.8 - (102.8 - st.plan.sl)) < 1e-9, 'SL below, TP at 1R');
const first = st.plan;

// levels stay locked, a later or far price is "late", SL / TP end the trade
k = add(k, 102.9, 103, 102.7, 102.9); assert.deepEqual(planState(k, at(k)).plan, first); assert.equal(planState(k, at(k)).state, 'open');
const k3 = add(k, 102.9, 103, 102.7, 102.9); assert.equal(planState(k3, at(k3)).state, 'late', 'entry only in the first two candles');
const far = add(brk, 102.8, 104.6, 102.7, 104.5); assert.equal(planState(far, at(far)).state, 'late');
const hit = add(brk, 102.8, first.tp + 1, 102.7, first.tp); st = planState(hit, at(hit)); assert.equal(st.state, 'wait'); assert.equal(st.last.r, 'win');
const both = add(brk, 102.8, first.tp + 1, first.sl - 1, 102); assert.equal(planState(both, at(both)).last.r, 'loss', 'both touched counts as a loss');
assert.equal(tooLate(first, { t: first.t, c: 102.9 }, MS), false);

// no fresh data = no trade
assert.equal(planState(k, { now: k.at(-1).t + 2 * MS }).state, 'nodata');
assert.equal(planState([]).state, 'nodata'); assert.equal(planState(null).state, 'nodata');
assert.match(planCardHtml({ state: 'nodata' }, 'BTCUSDT'), /Trade ගන්න එපා/);

// a trade recorded by the Order Flow page wins while it is running, never after SL
const rec = { d: -1, entry: 101, sl: 104, tp: 98.5, rr: 1, t: t0 + 78 * MS };
const calm = flat(82); assert.equal(planState(calm, { ...at(calm), saved: rec }).plan.d, -1);
assert.equal(savedOpen({ ...rec, sl: 100.5 }, calm, MS), null); assert.equal(savedOpen(null, calm, MS), null);
assert.equal(replay(calm, MS).open, null);

// position size: loss at SL including fees equals the chosen risk
store.ca_plan_bal = '1000'; store.ca_plan_risk = '0.5';
assert.match(sizeHtml(first, 'BTC'), /\$5\.00/);
store.ca_plan_bal = '10'; assert.match(sizeHtml(first, 'BTC'), /\$5 ට අඩුයි/);
const open = { state: 'open', plan: first, price: 102.9, pair: 'BTCUSDT' };
assert.match(planCardHtml(open, 'BTCUSDT'), /ඔප්පු වෙලා නැහැ/); assert.match(planCardHtml(open, 'PEPEUSDT'), /test කරලා නැහැ/);
assert.doesNotMatch(planCardHtml({ ...open, state: 'late' }, 'BTCUSDT'), /copy/, 'no order to copy when it is too late');

// scanner order: enter now, nearest breakout, running
const w = (pair, hi) => ({ state: 'wait', pair, price: 100, hi, lo: 50 });
assert.deepEqual(sortScan([{ ...open, state: 'late', pair: 'L' }, w('B', 110), w('A', 101), open]).map(x => x.pair), ['BTCUSDT', 'A', 'B', 'L']);
// ⭐: more than 2x volume and the EMA50 / EMA200 trend on the same side
const { strongAt } = await import('../public/js/of-trade.js');
const trend = (n, step) => Array.from({ length: n }, (_, i) => { const c = 100 + i * step; return { t: t0 + i * MS, o: c, h: c + 1, l: c - 1, c, v: 10 }; });
const jump = (n, step, d, v) => { const b = trend(n, step), c = b.at(-1).c, x = add(b, c, c + (d > 0 ? 14 : 0.1), c - (d < 0 ? 14 : 0.1), c + d * 13.8, v); return add(x, c + d * 13.8, c + d * 13.8 + 0.1, c + d * 13.8 - 0.1, c + d * 13.8); };
const starOf = q => { const z = planState(q, at(q)); assert.equal(z.state, 'open'); return z.plan.strong; };
assert.equal(starOf(jump(260, 0.05, 1, 60)), true, 'with the trend, big volume');
assert.equal(starOf(jump(260, 0.05, -1, 60)), false, 'against the trend');
assert.equal(starOf(jump(260, -0.05, -1, 60)), true, 'short in a downtrend');
assert.equal(starOf(jump(260, 0.05, 1, 17)), false, 'volume between 1.5x and 2x');
assert.equal(starOf(jump(150, 0.05, 1, 60)), false, 'too few candles for EMA200');
assert.equal(strongAt(flat(80), { t: 1, d: 1 }), false);
const S1 = { ...open, plan: { ...first, strong: true } };
assert.match(planCardHtml(S1, 'BTCUSDT'), /⭐ STRONG[\s\S]*56\.6%/); assert.match(planCardHtml(open, 'BTCUSDT'), /⭐ නැහැ[\s\S]*52\.4%/); assert.doesNotMatch(planCardHtml(S1, 'PEPEUSDT'), /56\.6%/);
assert.equal(sortScan([{ ...open, plan: { ...first, t: first.t + 1 } }, { ...S1, pair: 'STAR' }])[0].pair, 'STAR', 'strong first, even when older');
for (const v of Object.values(METHOD_TEST)) assert.ok(v[2] < 0);
console.log('tradeplan-test: OK');

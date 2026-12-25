// Locked trades: levels never move, SL / TP / time-out, late entries, reload, fees
import assert from 'assert';
import { planSetup } from '../public/js/of-detect.js';
import { advance, openTrade, createBook, netR, MAX_BARS } from '../public/js/of-trade.js';

const bar = (t, l, h, c = (l + h) / 2) => ({ t, o: c, h, l, c, v: 1 });
const A = { trend: 1, mom: 1, atr: 1, price: 100, sup: [{ p: 99.5 }], res: [] };
const S = { ...A, trend: -1, mom: -1, sup: [], res: [{ p: 100.5 }] };

// planning
assert.deepEqual(planSetup(A, 1).plan, { d: 1, entry: 100, sl: 99, tp: 102, rr: 2 });
assert.deepEqual(planSetup(S, -1).plan, { d: -1, entry: 100, sl: 101, tp: 98, rr: 2 });
assert(Math.abs(planSetup({ ...A, res: [{ p: 102.6 }] }, 1).plan.tp - 102.5) < 1e-9, 'TP stops short of resistance');
assert(!planSetup({ ...A, res: [{ p: 101 }] }, 1).plan, 'no trade through a near resistance');
assert(!planSetup({ ...A, atr: 0.1, sup: [{ p: 99.95 }] }, 1).plan, 'stop inside fees rejected');
for (const a of [{ ...A, trend: 0 }, { ...A, mom: -1 }, { ...A, sup: [] }, { ...A, sup: [{ p: 90 }] }]) { const r = planSetup(a, 1); assert(!r.plan && r.why, 'reason given'); }
assert(planSetup(A, -1).why, 'opposite delta');

// outcomes
const L = { d: 1, entry: 100, sl: 99, tp: 102, rr: 2, t: 10 };
assert.equal(advance(L, [bar(9, 90, 110), bar(10, 99.5, 101)], 1), L, 'candles before entry ignored');
assert.equal(advance(L, [bar(10, 99.5, 102)], 1).r, 'win', 'live candle counts');
assert.equal(advance(L, [bar(10, 98, 103)], 1).r, 'loss', 'both touched = loss');
assert.equal(advance({ ...L, d: -1, sl: 101, tp: 98 }, [bar(10, 97.9, 100.5)], 1).r, 'win', 'short');
assert.equal(advance(L, [bar(11, 99, 103)], 1).r, 'unknown', 'gap cannot be verified');
assert.equal(advance({ d: 1, sl: 99, tp: 102, t: 10 }, [bar(10, 98, 103)], 1).r, 'unknown', 'old record without entry');
const flat = Array.from({ length: MAX_BARS + 1 }, (_, i) => bar(10 + i, 99.5, 100.5, 100.2));
assert.equal(advance(L, flat.slice(0, MAX_BARS), 1).r, undefined, 'last bar still open');
assert.equal(advance(L, flat, 1).r, 'time');
assert(Math.abs(netR(L, 102) - 1.89) < 1e-9 && Math.abs(netR(L, 99) + 1.11) < 1e-9, 'fees in R');

// opening
assert(!openTrade(L, [bar(10, 100, 100.6, 100.5)]), 'late');
assert(!openTrade(L, [bar(10, 98.9, 100.1, 100)]), 'SL already touched');

// book: locked while price moves, survives reload, one result, no re-entry on the same candle
const mem = {}, store = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }, log = [];
const mk = () => createBook({ pair: 'X', tf: '1H', ms: 1, store, onOpen: () => log.push('open'), onClose: s => log.push(s.r) });
let b = mk(), plan = planSetup(A, 1).plan;
let r = b.sync([bar(9, 99, 101), bar(10, 99.9, 100.1, 100)], plan);
assert.equal(r.open.entry, 100);
r = b.sync([bar(9, 99, 101), bar(10, 99.9, 101.2, 101)], { ...plan, entry: 101, sl: 100, tp: 103 });
assert(r.open.entry === 100 && r.open.sl === 99 && r.open.tp === 102, 'levels locked');
r = mk().sync([bar(9, 99, 101), bar(10, 99.9, 101.2, 101)], null);
assert.equal(r.open.entry, 100, 'survives reload');
const hit = [bar(9, 99, 101), bar(10, 99.9, 102.1, 100)];
r = b.sync(hit, plan); r = b.sync(hit, plan);
assert(!r.open && r.last.r === 'win' && r.stats.n === 1 && r.stats.tp === 1);
assert.deepEqual(log, ['open', 'win']);
assert(b.sync([...hit, bar(11, 99.9, 100.1, 100)], plan).open, 'next candle may trade again');
mem.of_signals = 'broken'; assert.doesNotThrow(() => b.sync(hit, null));
console.log('of-trade-test OK');

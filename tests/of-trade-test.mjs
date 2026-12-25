// Locked trades: levels never move, SL / TP / time-out, late entries, reload, fees
import assert from 'assert';
import { planSetup } from '../public/js/of-detect.js';
import { spread } from '../public/js/of-chart.js';
import { advance, openTrade, createBook, netR, readiness, summary, MAX_BARS } from '../public/js/of-trade.js';

const bar = (t, l, h, c = (l + h) / 2) => ({ t, o: c, h, l, c, v: 1 });
const range = Array.from({ length: 60 }, (_, i) => ({ t: i, o: 100, h: 101, l: 99, c: 100, v: 10 }));
const after = (o, c, v) => [...range, { t: 60, o, h: Math.max(o, c), l: Math.min(o, c), c, v }];

// planning
const up = planSetup(after(100, 102, 30), 1).plan;
assert.deepEqual(up, { d: 1, entry: 102, sl: 100, tp: 104, rr: 1 });
assert.deepEqual(planSetup(after(100, 98, 30), 1).plan, { d: -1, entry: 98, sl: 100, tp: 96, rr: 1 });
assert(!planSetup(after(100, 102, 10), 1).plan, 'needs volume');
assert(!planSetup(after(100, 100.9, 30), 1).plan, 'inside the range');
assert(!planSetup(after(100, 102, 30), 0.1).plan, 'stop inside fees rejected');
assert(!planSetup(range.slice(0, 40), 1).plan && !planSetup([], 1).plan, 'short data');
assert.equal(planSetup(after(100, 102, 30), 1).hi, 102, 'next level includes the last candle');

// axis labels
for (const ys of [[100, 101, 100], [0, 0, 0, 0], [300, 299, 298], [50, 150, 250]]) {
  const s = spread(ys, 17, 8, 292), o = [...s].sort((a, b) => a - b);
  assert(o.every((y, i) => y >= 8 - 1e-6 && y <= 292 + 1e-6 && (!i || y - o[i - 1] >= 16.9)), 'labels apart and inside: ' + s);
}
assert.deepEqual(spread([50, 150], 17, 8, 292), [50, 150], 'free labels stay');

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
let b = mk(), plan = { d: 1, entry: 100, sl: 99, tp: 102, rr: 2 };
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
assert.equal(r.all.n, 1);
const many = (n, w) => summary(Array.from({ length: n }, (_, i) => ({ entry: 1, r: i % 10 < w ? 'win' : 'loss', net: i % 10 < w ? 1.9 : -1.1 })));
assert(!readiness(many(50, 9)).ok, 'too few'); assert(!readiness(many(100, 4)).ok, 'not clearly positive'); assert(readiness(many(200, 6)).ok);
mem.of_signals = 'broken'; assert.doesNotThrow(() => b.sync(hit, null));
console.log('of-trade-test OK');

// 24h Telegram signals: one message per trade, nothing late, retry after a failed send, no secrets in the text
import assert from 'assert';
const { entryText, newState, step, statusText, usable } = await import('../scripts/telegram-signals.mjs');
const { planState } = await import('../public/js/tradeplan.js');
const { ADDED, COINS, TESTED, testOf } = await import('../public/js/tested.js');
assert.equal(new Set(COINS).size, 20); assert(COINS.every(testOf)); assert.equal(testOf('PEPE'), null);
{ const s = { d: 1, entry: 10, sl: 9, tp: 11, strong: true }; assert.match(entryText('BTC', s, 10, 'x', 0), /win 56\.6%, \+0\.10R/); assert.match(entryText(ADDED[0], s, 10, 'x', 0), /win 53\.3%, \+0\.05R/); assert.match(entryText('ZIL', { ...s, strong: false }, 10, 'x', 0), /win 51\.1%, \+0\.00R/); }

const MS = 4 * 3600e3, t0 = 1000 * MS;
const flat = Array.from({ length: 80 }, (_, i) => ({ t: t0 + i * MS, o: 100, h: 101, l: 99, c: 100, v: 10 }));
const add = (k, o, h, l, c, v = 10) => [...k, { t: k.at(-1).t + MS, o, h, l, c, v }];
const brk = add(flat, 100, 103, 100, 102.8, 40), open = add(brk, 102.8, 103, 102.6, 102.9);
const now = k => k.at(-1).t + 60e3;
let sent = [], st = newState();
const send = async t => { sent.push(t); };
const run = (k, s = st, f = send) => step(s, 'BTC', k, 'Bybit', now(k), f);

await run(flat); await run(brk); assert.equal(sent.length, 0, 'running breakout candle is no signal');
await run(open); assert.equal(sent.length, 1); assert.match(sent[0], /LONG BTC\/USDT/);
assert.deepEqual(st.open.BTC, planState(open, { now: now(open) }).plan, 'same trade as the card on the site');
await run(open); await run(add(open, 102.9, 103, 102.7, 102.9)); assert.equal(sent.length, 1, 'announced once');

const s = st.open.BTC, win = add(open, 102.9, s.tp + 1, 102.7, s.tp);
st = JSON.parse(JSON.stringify(st));                                     // state survives the file between runs
await run(win); assert.equal(sent.length, 2); assert.match(sent[1], /TP වැදුණා/); assert.equal(st.stats.win, 1); assert(st.stats.net > 0.8 && st.stats.net < 1);
assert(!st.open.BTC); await run(win); assert.equal(sent.length, 2, 'result once');

// a trade that is over in the same candle is not announced again
let a = newState(); sent = []; await run(open, a); const sl = [...brk, { t: open.at(-1).t, o: 102.8, h: 103, l: s.sl - 1, c: s.sl - 0.5, v: 10 }];
await run(sl, a); await run(sl, a); assert.equal(sent.length, 2); assert.equal(a.stats.loss, 1);

// late or stale: no entry message
let b = newState(); sent = []; await run(add(brk, 102.8, s.tp - 0.1, 102.7, s.tp - 0.2), b); assert.equal(sent.length, 0, 'price ran away');
await run(add(add(open, 102.9, 103, 102.7, 102.9), 102.9, 103, 102.7, 102.9), b); assert.equal(sent.length, 0, 'third candle');
assert.equal(await step(b, 'BTC', open, 'Bybit', now(open) + MS, send), false); assert.equal(usable(null, 1), false); assert.equal(usable([], 1), false);

// Telegram down: nothing is marked as sent, the next run tries again
const down = async () => { throw new Error('x'); };
await assert.rejects(run(open, b, down)); assert(!b.open.BTC && !b.seen.BTC); await run(open, b); assert.equal(sent.length, 1);
await assert.rejects(run(win, b, down)); assert(b.open.BTC && b.stats.n === 0); await run(win, b); assert.equal(b.stats.n, 1);

// ⭐ and the rest keep separate records; a state file from before the ⭐ still works
assert.equal(st.weak.win, 1); assert.equal(st.strong.n, 0);
const up = Array.from({ length: 260 }, (_, i) => { const c = 100 + i * 0.05; return { t: t0 + i * MS, o: c, h: c + 1, l: c - 1, c, v: 10 }; }), c0 = up.at(-1).c;
const so = add(add(up, c0, c0 + 14, c0, c0 + 13.8, 60), c0 + 13.8, c0 + 13.9, c0 + 13.7, c0 + 13.8);
let g = newState(); sent = []; await run(so, g); assert.match(sent[0], /^⭐ STRONG 🟢 LONG/);
await run(add(so, c0 + 13.8, g.open.BTC.tp + 1, c0 + 13.7, c0 + 14), g); assert.match(sent[1], /TP වැදුණා ⭐/); assert.match(sent[1], /⭐ Strong 1: ✅ 1/); assert.equal(g.weak.n, 0); assert.equal(g.stats.n, 1);
const { stats, open: o1, seen } = b, old = { ...newState(), stats, open: o1, seen }; old.open = { BTC: { d: 1, entry: s.entry, sl: s.sl, tp: s.tp, rr: 1, t: s.t } };
await run(win, old); assert.equal(old.stats.n, 2); assert.equal(old.strong.n + old.weak.n, 0, 'older trades only in the total');
assert.match(statusText(newState(), 20, true), /20\/20/);

// the picture: levels and star of the trade, no NaN, bare chart without a trade; the caption fits Telegram's limit
const { chartSvg } = await import('../scripts/signal-chart.mjs');
let pic; await step(newState(), 'BTC', so, 'Bybit', now(so), async (t, c) => { pic = c; assert(t.length <= 1024); });
const svg = chartSvg(pic.coin, pic.k, pic.s); assert.match(svg, />LONG</); for (const w of ['TP', 'Entry', 'SL', 'Signal candle, volume']) assert(svg.includes(w), w);
assert(!/NaN|undefined|Infinity/.test(svg + chartSvg('BTC', flat, null) + chartSvg('BTC', open, { ...s, t: 1 }))); assert.match(svg, /<path transform/);
console.log('telegram-signals-test: OK');

// Chart Idea: the reading is consistent, never looks ahead, and the page paints every step for every kind of candles
import assert from 'node:assert/strict';
import { ideaPage, readChart } from '../public/js/idea.js';

let seed = 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const walk = (n, p, drift = 0, ms = 144e5) => { let c = p; return Array.from({ length: n }, (_, i) => { const o = c; c *= 1 + (rnd() - 0.5) * 0.03 + drift; return { t: 1.7e12 + i * ms, o, h: Math.max(o, c) * (1 + rnd() * 0.006), l: Math.min(o, c) * (1 - rnd() * 0.006), c }; }); };
const bad = /NaN|undefined|Infinity|\[object/;
let sides = { 1: 0, 0: 0, '-1': 0 };
for (let q = 0; q < 60; q++) {
  const k = walk(300, 10 ** (q % 9 - 5), [0, 0.003, -0.003][q % 3]), big = q % 2 ? walk(100, k.at(-1).c, 0, 864e5) : null, r = readChart(k, big, '1D'), p = k.at(-1).c;
  sides[r.lean]++;
  r.up.forEach(z => assert(z.lo <= z.hi && z.hi > p)); r.down.forEach(z => assert(z.lo <= z.hi && z.lo < p));
  if (r.main) {
    const { d, t1, t2, bad: x, alt, pull } = r.main;
    assert.equal(d, r.lean); assert((t1.p - p) * d > 0, 'the target lies on the side of the idea'); assert((p - x) * d > 0, 'the wrong price lies on the other side');
    assert((x - alt.p) * d > 0); if (t2) assert((t2.p - t1.p) * d > 0); if (pull) assert((p - pull.p) * d > 0 && (pull.p - x) * d > 0);
  } else assert(r.range.lo < p && r.range.hi > p && r.range.up.p > r.range.hi && r.range.down.p < r.range.lo);
  // the idea of an earlier moment is the same whatever came later
  assert.deepEqual(readChart(k.slice(0, 260)), readChart([...k].slice(0, -40)));
  for (const W of [300, 360, 900]) for (const step of ['all', '1', '2', '3', 'x']) for (const back of ['0', '20', '110']) {
    const v = ideaPage(W, { k, tf: '4H', big, bigTf: '1D' }, { step, back }), html = v.chart.top + v.chart.html + v.after;
    assert.doesNotMatch(html, bad); for (const i of [0, v.chart.n - 1, 60]) assert.doesNotMatch(v.chart.info(i), bad);
  }
}
assert(sides[1] > 5 && sides['-1'] > 5, JSON.stringify(sides));
{ const up = readChart(walk(300, 100, 0.006)), dn = readChart(walk(300, 100, -0.006)); assert.equal(up.lean, 1); assert.equal(dn.lean, -1); }
assert.equal(readChart(walk(40, 5)), null); assert.equal(readChart(null), null);
const flat = Array.from({ length: 200 }, (_, i) => ({ t: 1.7e12 + i * 144e5, o: 5, h: 5, l: 5, c: 5 }));
for (const k of [flat, walk(60, 1), walk(30, 1)]) { const v = ideaPage(360, { k, tf: '1D' }, { step: 'all', back: '110' }); assert.doesNotMatch(v.chart.html + v.after, bad); }
console.log('idea ok');

// the 💡 button on the other charts: off by default, the same reading whatever the page counts in, drawing without bad numbers
{
  const { drawIdea, ideaOn, readingFor, svgIdea } = await import('../public/js/ideaview.js');
  const { roads } = await import('../public/js/idea.js'), kit = await import('../public/js/m5kit.js');
  assert.equal(ideaOn(), false);
  globalThis.fetch = async () => { throw new Error('no network in tests'); };
  for (const d of [0, 0.006, -0.006]) {
    const k = walk(400, 2, d), r = readingFor('AAAUSDT', '1W', k); assert(r.t === k.at(-1).t);
    assert.deepEqual(readingFor('AAAUSDT', '1W', k.map(x => ({ time: x.t, open: x.o, high: x.h, low: x.l, close: x.c }))), r);
    assert(roads(r).ends.every(Number.isFinite));
    const nums = [], ctx = new Proxy({}, { get: (_, p) => (p === 'measureText' ? s => ({ width: s.length * 6 }) : (...a) => { nums.push(...a.filter(v => typeof v === 'number')); }), set: () => true });
    for (const axis of [64, 0]) drawIdea(ctx, r, { X: i => 200 + i * 6, Y: p => 300 - p, right: 290, bottom: 220, axis, keep: [100] });
    assert(nums.length > 50 && nums.every(Number.isFinite));
    const last = k.slice(-60).map(x => ({ ...x }));
    kit.setAhead(null); const plain = kit.candleChart(360, 200, last); kit.setAhead(svgIdea(r)); const more = kit.candleChart(360, 200, last), b = kit.block(more.g, i => String(last[i].c), 60); kit.setAhead(null);
    assert(more.st < plain.st && b.n > 60 && b.info(b.n - 1) === String(last[59].c)); assert.doesNotMatch(more.g, bad);
    assert.equal(kit.candleChart(360, 200, last).g, plain.g, 'off again: the chart is as before');
  }
  assert.equal(readingFor('BBBUSDT', '1W', walk(30, 1)), null); assert.equal(readingFor('BBBUSDT', '1W', null), null);
}
console.log('idea button ok');

// swing names wear the colour of their side: HH and HL green, LH and LL red
for (let q = 0; q < 20; q++) {
  const h = ideaPage(360, { k: walk(300, 50, [0.004, -0.004][q % 2]), tf: '4H' }, { step: '1', back: '0' }).chart.html;
  for (const [, c, s] of h.matchAll(/fill:var\(--(green|red)\)[^>]*>(HH|HL|LH|LL)</g)) assert.equal(c, s === 'HH' || s === 'HL' ? 'green' : 'red', s);
}
// the first idea waits for the bigger timeframe, is announced once it is there, and a failed answer does not block it
{
  const { extra, readingFor } = await import('../public/js/ideaview.js'), k = walk(300, 9);
  let told = 0; assert.equal(readingFor('CCCUSDT', '4H', k, () => { told++; }), null); assert.equal(extra('CCCUSDT', '1D').first, true);
  for (let i = 0; i < 600 && !told; i++) await new Promise(go => setTimeout(go, 50));
  assert.equal(told, 1); assert(readingFor('CCCUSDT', '4H', k));
}
console.log('idea scan ok');

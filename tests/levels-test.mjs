// 🎯 Levels and 🎓 Learn: closed candles only, no bad numbers, names apart, everything off by default
import assert from 'node:assert/strict';
globalThis.fetch = async () => { throw new Error('no network in tests'); };
const { atrOf, graded, gradeOf, newest, pattern, turned } = await import('../public/js/levels.js');
const { canvasLevels, learnButtons, levelsFor, listHtml, nextNew, replayHtml, shapes, svgLevels, zoneHtml } = await import('../public/js/levelsview.js');
const { readChart } = await import('../public/js/idea.js'), kit = await import('../public/js/m5kit.js');
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const walk = (n, p, d = 0) => Array.from({ length: n }, (_, i) => { const o = p; p *= 1 + (rnd() - 0.5) * 0.03 + d; return { t: 1.7e12 + i * 144e5, o, h: Math.max(o, p) * (1 + rnd() * 0.006), l: Math.min(o, p) * (1 - rnd() * 0.006), c: p }; });
const bad = /NaN|undefined|Infinity|\[object/, c4 = (o, h, l, c) => ({ o, h, l, c }), dated = a => a.map((x, i) => ({ t: 1.7e12 + i * 144e5, ...x }));
assert.deepEqual([1, 2, 3, 4, 6].map(gradeOf), ['C', 'B', 'B', 'A', 'A']);
assert.equal((learnButtons().match(/aria-pressed="false"/g) || []).length, 2, 'both buttons are off until someone turns them on');

// a gap that is closed through turns over; a close back through ends it
{
  const calm = Array.from({ length: 30 }, () => c4(100, 101, 99, 100)), up = [c4(100, 101, 99.5, 100.8), c4(100.8, 106, 100.7, 105.8), c4(105.8, 107, 103, 106), c4(106, 107, 105, 106)], fall = [c4(106, 106.2, 99, 99.5), c4(99.5, 100, 98.5, 99), c4(99, 100, 98, 99)];
  const z = turned(dated([...calm, ...up, ...fall]), 2).find(q => q.kind === 'Inverse FVG'); assert(z && z.d === -1 && z.lo === 101 && z.hi === 103 && !z.tested);
  assert(turned(dated([...calm, ...up, ...fall, c4(99, 102, 98.5, 99)]), 2).find(q => q.kind === 'Inverse FVG').tested);
  assert(!turned(dated([...calm, ...up, ...fall, c4(99, 105, 98.5, 104)]), 2).some(q => q.kind === 'Inverse FVG' && q.lo === 101 && q.d === -1));
  const e = newest(dated([...calm, ...up.slice(0, 3)]), 2); assert(e.name === 'FVG' && e.d === 1 && e.lo === 101 && e.hi === 103); assert.deepEqual(e.marks, [30, 31, 32]);
}
// a drawn triangle is found, with its lines, and its break
{
  const mk = (n, end) => dated(Array.from({ length: n }, (_, i) => { const w = 20 * (1 - i / 75), m = Math.sin(i / 10 * 2 * Math.PI) * w * 0.5, p = 100 + m, q = 100 + Math.sin((i + 1) / 10 * 2 * Math.PI) * w * 0.5; return i < n - 1 || !end ? c4(p, Math.max(p, q) + 0.1, Math.min(p, q) - 0.1, q) : c4(p, end + 0.1, p - 0.1, end); }));
  const p = pattern(mk(54)); assert.equal(p?.name, 'Symmetrical Triangle'); assert(p.hi > p.lo && p.hs - p.ls > p.hi - p.lo && p.out === 0);
  const q = pattern(mk(54, 116)); assert.equal(q?.out, 1); assert.equal(q.o, 53);
}
const seen = { zone: 0, turn: 0, pat: 0 };
for (let q = 0; q < 60; q++) {
  const all = walk(340, 10 ** (q % 9 - 5), [0, 0.003, -0.003][q % 3]), k = all.slice(0, 300), r = readChart(k), v = levelsFor({ pair: `T${q}USDT`, tf: '1W' }, k, r), p = k.at(-1).c;
  assert.deepEqual(turned(k), turned(all.slice(0, 300))); assert.deepEqual(pattern(k), pattern([...all].slice(0, -40)));
  for (const z of graded(r)) { assert(z.lo <= z.hi && 'ABC'.includes(z.q)); seen.zone++; }
  for (const z of v.turn) { seen.turn++; const rest = k.slice(z.j + 1); assert(z.d < 0 ? k[z.j].c < z.lo && !rest.some(x => x.c > z.hi) : k[z.j].c > z.hi && !rest.some(x => x.c < z.lo)); }
  if (v.pat) { seen.pat++; assert(v.pat.hi > v.pat.lo && [v.pat.hs, v.pat.ls].every(Number.isFinite) && v.pat.end < 300); }
  assert.doesNotMatch(listHtml(v, '1W'), bad); for (const z of [...v.zones, ...v.turn, { ...(v.zones[0] || v.turn[0] || { lo: p, hi: p, d: 1, why: ['FVG'] }), kind: 'big', tf: '1D', q: undefined }]) assert.doesNotMatch(zoneHtml(z, v, '4H'), bad);
  const i = 60 + q * 3, one = replayHtml(320, k, i); assert.doesNotMatch(one.html + one.say + one.count, bad); assert.deepEqual(replayHtml(320, all, i).say, one.say, 'the replay does not know what comes next');
  const j = nextNew(k, i); assert(j > i && j < 300);
}
assert(seen.zone > 60 && seen.turn > 20 && seen.pat > 3, JSON.stringify(seen));

// with the button on: every shape stays inside the chart and no two names stand on each other
{
  const mem = { ca_levels: '{"lv":1,"ln":1,"c":1}' }; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  const L = await import('../public/js/levelsview.js?on'); assert.equal((L.learnButtons().match(/aria-pressed="true"/g) || []).length, 2);
  for (let q = 0; q < 40; q++) {
    const k = walk(300, 50, [0, 0.003, -0.003][q % 3]), v = L.levelsFor({ pair: `U${q}`, tf: '4H' }, k, readChart(k)), w = k.slice(-50), hi = Math.max(...w.map(x => x.h)), lo = Math.min(...w.map(x => x.l));
    v.big = [{ lo: hi * 1.2, hi: hi * 1.3, d: -1, kind: 'big', tf: '1D', hue: 'first', why: ['FVG'] }, { lo: lo * 0.99, hi: (hi + lo) / 2, d: 1, kind: 'big', tf: '1W', hue: 'second', why: ['OB'] }];
    for (const u of [1, 2]) {
      const l = { lv: v, hits: [] }, o = { X: i => (270 + i * 5.4) * u, Y: p => (10 + (hi - p) / (hi - lo) * 200) * u, left: 8 * u, right: 290 * u, top: 5 * u, bottom: 215 * u, u }, S = L.shapes(l, o, s => s.length * 6 * u, []), names = S.filter(s => s.k === 'tag').map(s => s.y).sort((a, b) => a - b);
      names.forEach((y, i) => { assert(y > 5 * u && y < 215 * u); if (i) assert(y - names[i - 1] >= 18 * u - 1e-9); });
      for (const s of S.filter(s => s.k === 'box')) assert(s.x >= 8 * u && s.x + s.w <= 290 * u + 1e-6 && s.y >= 5 * u && s.y + s.h <= 215 * u + 1e-6);
      assert(l.hits.length && l.hits.every(h => h.x0 >= 8 && h.x1 <= 290.001 && h.y1 <= 220)); assert.doesNotMatch(JSON.stringify(S), /null/);
      const nums = [], ctx = new Proxy({}, { get: (_, p) => (p === 'measureText' ? s => ({ width: s.length * 6 }) : (...a) => { nums.push(...a.filter(x => typeof x === 'number')); }), set: () => true }); L.canvasLevels(ctx, l, o, []); assert(nums.length > 10 && nums.every(Number.isFinite));
    }
    kit.setAhead({ t: k.at(-1).t, n: 0, p: [], draw: g => L.svgLevels({ lv: v, hits: [] }, g, []) }); assert.doesNotMatch(kit.candleChart(360, 240, w).g, bad); kit.setAhead(null);
  }
}
assert.equal(svgLevels({ lv: null, hits: [1] }, {}, []), ''); canvasLevels(null, { lv: null, hits: [] }, {}, []); assert(atrOf(walk(3, 5)) > 0 && typeof shapes === 'function');
const flat = dated(Array.from({ length: 200 }, () => c4(5, 5, 5, 5))); assert.deepEqual(turned(flat), []); assert.equal(pattern(flat), null); assert.doesNotMatch(replayHtml(300, flat, 199).html, bad);
console.log('levels ok');

// 🔍 what happened in a candle, 🕰 moments that looked like now, ✕ failed breakouts: closed candles only, right counts, no bad numbers
import assert from 'node:assert/strict';
globalThis.fetch = async () => { throw new Error('no network in tests'); };
const { AFTER, candleFacts, fakes, LEN, twins } = await import('../public/js/past.js');
const { candleHtml, picture } = await import('../public/js/pastview.js');
const { candleAt } = await import('../public/js/levelsview.js');
let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, H4 = 144e5, bad = /NaN|undefined|Infinity|\[object|null/;
const T0 = Date.parse('2026-12-01T00:00Z') - 200 * H4, dated = a => a.map((x, i) => ({ t: T0 + i * H4, v: 10, ...x }));
const walk = (n, p) => dated(Array.from({ length: n }, () => { const o = p; p *= 1 + (rnd() - 0.5) * 0.03; return { o, h: Math.max(o, p) * (1 + rnd() * 0.006), l: Math.min(o, p) * (1 - rnd() * 0.006), c: p, v: 5 + rnd() * 10 }; }));
const c = (o, h, l, q) => ({ o, h, l, c: q }), calm = n => Array.from({ length: n }, () => c(100, 101, 99, 100));

// failed breakout: past the old high, closed back under it. Closed above for good: not one. Not closed yet: not one
{
  const base = [...calm(20), c(100, 105, 99.5, 101), ...calm(10)];
  const [z, ...more] = fakes(dated([...base, c(101, 107, 100, 104), ...calm(3)]), 2).filter(q => q.p === 105); assert(z && !more.length); assert.deepEqual([z.d, z.i, z.j, z.e, z.x], [1, 20, 31, 31, 107]);
  assert(fakes(dated([...base, c(101, 107, 100, 106.5), c(106.5, 107, 103, 104), ...calm(2)]), 2).some(q => q.p === 105 && q.e === 32));
  assert(!fakes(dated([...base, c(101, 107, 100, 106.5), c(106, 109, 105.5, 108), c(108, 110, 106, 109), c(109, 110, 100, 101)]), 2).some(q => q.p === 105));
}
for (let q = 0; q < 40; q++) {      // what is known at a moment does not change later
  const all = walk(340, 10 ** (q % 9 - 5)), k = all.slice(0, 300), a = fakes(k, 1e-3 * k[0].o, 1e9), b = fakes(all, 1e-3 * k[0].o, 1e9).filter(z => z.e < 300);
  for (const z of a) { assert(z.i + 4 <= z.j && z.j <= z.e && z.e <= z.j + 2 && (z.d > 0 ? k[z.e].c < z.p && z.x > z.p : k[z.e].c > z.p && z.x < z.p)); }
  assert.equal(a.length, b.length);
}
// a candle: news inside it, the other coin, volume, the level it broke, and nothing from later candles
{
  const at = Date.parse('2026-12-09T16:00Z'), i0 = (at - T0) / H4, k = walk(i0 + 30, 50), m = walk(i0 + 30, 9); assert.equal(k[i0].t, at);
  Object.assign(k[i0], { h: k[i0].o * 1.2, l: k[i0].o * 0.999, c: k[i0].o * 1.19, v: 40 }); Object.assign(m[i0], { h: m[i0].o * 1.1, l: m[i0].o * 0.999, c: m[i0].o * 1.09 });
  const r = candleFacts(k, i0, m); assert.deepEqual(r.news, ['FOMC']); assert(r.big && r.mate.same && r.vol > 2.5 && r.size > 3 && r.d === 1 && Math.abs(r.move - 19) < 1e-6);
  if (r.level) assert(r.level.s === 1 && !r.level.held && r.level.p < k[i0].c);
  assert.deepEqual(candleFacts(k, i0 - 1, m).news, []); assert.deepEqual(candleFacts(k, i0 + 1, m).news, []);
  assert.deepEqual({ ...candleFacts(k.slice(0, i0 + 1), i0, m.slice(0, i0 + 1)), after: 0 }, { ...r, after: 0 }); assert.equal(candleFacts(k, k.length - 1).after, null);
  const h = candleHtml(r, 'SOLUSDT', '4H'); assert.match(h, /news එක: FOMC/); assert.match(h, /BTC එකත් එක්කම/); assert.match(candleHtml(r, 'BTCUSDT', '4H'), /ETH එකත්/);
  for (let i = 0; i < k.length; i++) for (const mate of [m, null]) assert.doesNotMatch(candleHtml(candleFacts(k, i, mate), 'SOLUSDT', '4H'), bad);
  for (const x of k) delete x.v; assert.equal(candleFacts(k, i0).vol, null); assert.doesNotMatch(candleHtml(candleFacts(k, i0), 'SOLUSDT', '4H'), bad);
  const flat = dated(calm(60).map(() => c(5, 5, 5, 5))); assert.doesNotMatch(candleHtml(candleFacts(flat, 40, flat), 'SOLUSDT', '4H'), bad);
}
// the same shape is found again, and what came after it is counted right
{
  const k = walk(1000, 100), put = (e, after) => { for (let q = 0; q < LEN; q++) k[e - LEN + 1 + q].c = 100 * Math.exp(Math.sin(q / 3) * 0.05 + q * 0.002); const b = k[e].c; for (let q = 1; q <= AFTER; q++) k[e + q].c = b * (1 + after * q / AFTER); };
  put(200, 0.06); put(400, 0.03); put(600, -0.02); put(987 - AFTER, 0); for (let q = 0; q < LEN; q++) k[999 - LEN + 1 + q].c = 100 * Math.exp(Math.sin(q / 3) * 0.05 + q * 0.002);
  const v = twins(k), of = i => v.list.find(p => p.i === i); assert(Math.abs(of(200).move - 6) < 1e-6 && Math.abs(of(400).move - 3) < 1e-6 && Math.abs(of(600).move + 2) < 1e-6);
  assert.equal(v.up + v.down, v.list.length); assert(v.list.every((p, i) => p.i + AFTER < 1000 - LEN && v.list.every((q, j) => i === j || Math.abs(p.i - q.i) >= LEN / 2)));
  assert.doesNotMatch(picture(300, k, v), bad);
  assert.equal(twins(k.slice(0, 200)), null); assert.equal(twins(dated(calm(400))), null);
  for (let q = 0; q < 20; q++) { const w = walk(1000, 10 ** (q % 9 - 5)), t = twins(w); assert(t.usual > 20 && t.usual < 80); if (t.list.length) assert.doesNotMatch(picture(260, w, t), bad); }
}
// the finger finds its candle, on both kinds of canvas
{
  const k = walk(100, 100), lo = Math.min(...k.map(x => x.l)), hi = Math.max(...k.map(x => x.h));
  for (const u of [1, 2]) {
    const g = { X: i => (250 + i * 6) * u, Y: p => (hi - p) / (hi - lo) * 200 * u, left: 0, right: 290 * u, u }, y = i => g.Y((k[i].h + k[i].l) / 2) / u;
    assert.deepEqual(candleAt(g, k, 250, y(99)), { t: k[99].t, on: true }); assert.equal(candleAt(g, k, 251 - 60, y(89)).t, k[89].t); assert.equal(candleAt(g, k, 250, -50).on, false); assert.equal(candleAt(g, k, 262, 50), null); assert.equal(candleAt(g, k, 400, 50), null);
  }
  assert.equal(candleAt(undefined, k, 1, 1), null);
}
console.log('past ok');

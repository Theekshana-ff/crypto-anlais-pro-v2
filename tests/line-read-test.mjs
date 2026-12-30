// v2.87.1: the faults found while reading the code line by line stay fixed
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.localStorage = { getItem: () => null, setItem() {} };
const J = '../public/js/', src = f => readFileSync(new URL(J + f, import.meta.url), 'utf8');
const H4 = 144e5, now = Math.floor(Date.now() / H4) * H4 - H4;

// a pair whose history has a hole shows the part that is there
{
  const { COINS } = await import(J + 'tested.js'), { marketOf } = await import(J + 'methods5.js'), { pairsNow } = await import(J + 'quant.js'), deep = await import(J + 'deep.js');
  const mk = (seed, hole) => { const k = []; let p = 100; for (let i = 499; i >= 0; i--) { if (hole && i === 250) continue; p *= 1 + Math.sin(i * 1.7) * 0.01 + Math.sin(i * seed) * 0.0005; k.push({ t: now - i * H4, o: p, h: p * 1.01, l: p * 0.99, c: p }); } return k; };
  const m = marketOf(Object.fromEntries(COINS.map((c, i) => [c, mk(0.3 + i * 0.1, i === 0)]))), pairs = pairsNow(m, now), p = pairs.find(x => x.a === COINS[0] || x.b === COINS[0]);
  assert(p, 'the test needs a pair with the broken coin');
  Object.assign(deep.pick, { view: 'pairs', pair: `${p.a}-${p.b}` });
  const v = deep.quantPage(360, { m, t: now, pairs, moves: [], check: null, book: null });
  assert.doesNotMatch(v.chart.html + v.after, /NaN|undefined/);
}

// price tags at the bottom of an svg chart stay inside it and never cover each other
{
  const { svgIdea } = await import(J + 'ideaview.js'), { readChart } = await import(J + 'idea.js'), kit = { ...(await import(J + 'm5kit.js')), W: 360 };
  let seed = 5, seen = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let q = 0; q < 40; q++) {
    let c = 100; const k = Array.from({ length: 300 }, (_, i) => { const o = c; c *= 1 + (rnd() - 0.5) * 0.03; return { t: now - (300 - i) * H4, o, h: Math.max(o, c) * 1.004, l: Math.min(o, c) * 0.996, c }; });
    const r = readChart(k); if (!r) continue;
    const bottom = 200, html = svgIdea(r).draw({ X: i => i * 4, Y: () => bottom - 1, right: 300, bottom, last: 40, kit });      // every price squeezed on the bottom edge
    const y = [...html.matchAll(/<rect x="301" y="([\d.]+)"/g)].map(x => +x[1]); seen += y.length;
    y.forEach((v, i) => { assert(v + 16 <= bottom, `tag ends at ${v + 16}`); if (i) assert(v - y[i - 1] >= 16.9); });
  }
  assert(seen > 40);
}

// the SMC backtest says honestly whether real 1D and 4H candles were used
{
  const { runSMCBacktest } = await import(J + 'backtest.js');
  const mk = (n, ms) => Array.from({ length: n }, (_, i) => { const p = 100 + Math.sin(i / 9) * 5 + i * 0.01, time = now - (n - i) * ms; return { time, closeTime: time + ms - 1, open: p, high: p + 1, low: p - 1, close: p + 0.3, volume: 10 + i % 7 }; });
  const k = mk(260, 9e5), d1 = mk(300, 864e5), h4 = mk(300, H4);
  assert.equal(runSMCBacktest(k, { htfMap: { '1D': d1, '4H': h4 } }).usedRealHtf, true);
  assert.equal(runSMCBacktest(k, { htfMap: { '1D': d1.slice(-10), '4H': h4 } }).usedRealHtf, false);
  assert.equal(runSMCBacktest(k, {}).usedRealHtf, false);
}

// small timeframes are not squeezed flat; tiny prices are readable; dates and candles are the right ones
{
  const { framed } = await import(J + 'charts.js'), { fmtPrice } = await import(J + 'aiplan.js');
  const [lo, hi] = framed(60000, 60060); assert(hi - lo < 70); assert(lo < 60000 && hi > 60060);
  const [a, b] = framed(5, 5); assert(b > 5 && a < 5);
  assert.equal(fmtPrice(4.2e-7), '0.00000042');
  assert.match(src('deep.js'), /const fed = \[[^\]]*EVENTS\.filter/);
  assert.match(src('of-extra.js'), /Math\.floor\(\(r\.timestamp - 1\) \/ S\.ms\) \* S\.ms/);
  assert.doesNotMatch(src('theories.js'), /lo \*= 0\.997/);
}

// the zones page does not say "between the zones" while price is inside one
{
  const { renderZonesPage } = await import(J + 'pages.js'), coin = { pair: 'BTCUSDT', base: 'BTC', price: 100 };
  const data = p => ({ price: p, supply: { low: 109, high: 111, status: 'Fresh' }, demand: { low: 89, high: 91, status: 'Fresh' }, distRes: 1, distSup: -1, badgeType: 'amber', positionBadge: '', brokenSupport: null });
  const say = p => renderZonesPage({ coin, tf: '1H', data: data(p), layers: {}, isLive: true });
  assert.match(say(110), /Supply\) ඇතුළේ/); assert.match(say(90), /Demand\) ඇතුළේ/); assert.match(say(100), /කලාප දෙක අතරයි/);
}
// v2.87.2: styles the browser throws away, layers, the OTE stripe, drawings with three points
{
  const { readdirSync } = await import('node:fs'), css = Object.fromEntries(readdirSync(new URL('../public/css/', import.meta.url)).map(f => [f, src('../css/' + f)]));
  for (const [f, s] of Object.entries(css)) assert.doesNotMatch(s, /font:[^;}]*\dpx[^;}]*\binherit\b/, `${f}: "inherit" inside the font shorthand makes the whole line invalid`);
  const all = Object.values(css).join('\n'), top = +css['styles.css'].match(/\.toast-container \{[^}]*z-index: (\d+)/)[1];
  for (const [rule, z] of all.matchAll(/[^{}]*\{[^}]*z-index: ?(\d+)[^}]*\}/g)) if (!/fp-full|toast-container/.test(rule)) assert(top > +z, rule.slice(0, 80));
  const [, l, w] = css['styles.css'].match(/pd-seg-ote \{[^}]*left: (\d+)%; width: (\d+)%/);      // inside the half called discount
  assert.equal(l / 2, 21); assert.equal((+l + +w) / 2, 38);
  const { rotatedCorners } = await import(J + 'chart-analysis.js');
  assert.deepEqual(rotatedCorners([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 13, y: 5 }]).map(p => [p.x, p.y]), [[0, 0], [10, 0], [10, 5], [0, 5]]);
  const q = rotatedCorners([{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 3, y: 4 }]); q.forEach(p => assert(Number.isFinite(p.x + p.y)));
}
console.log('line read ok');

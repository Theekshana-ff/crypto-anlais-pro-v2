// 📏 the day, 🔗 linked coins, 🔊 the words read aloud, 📤 the colours of a picture, 🌅 the day on Home
import assert from 'node:assert/strict';
globalThis.fetch = async () => { throw new Error('no network in tests'); };
const { dayRange, links, pairsOf, together } = await import('../public/js/range.js');
const { rangeHtml } = await import('../public/js/charttools.js');
const { clean, sayings } = await import('../public/js/voice.js');
const { fillVars } = await import('../public/js/shot.js');
const { newsLine, signalLine } = await import('../public/js/today.js');
const { linkedPage, LINK_TEST } = await import('../public/js/linked.js');
const { pick } = await import('../public/js/deep.js'), { marketOf, H4 } = await import('../public/js/methods5.js'), { readChart } = await import('../public/js/idea.js'), { COINS } = await import('../public/js/tested.js');
let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, bad = /NaN|undefined|Infinity|\[object|null/, DAY = 864e5, near = (a, b) => assert(Math.abs(a - b) < 1e-9, `${a} ${b}`);

// the day: 14 days of 10 %, today from 98 to 103
{
  const t = 20000 * DAY, d1 = Array.from({ length: 20 }, (_, i) => ({ t: t - (20 - i) * DAY, o: 100, h: 105, l: 95, c: 100 })), k = [{ t: t - 9e5, h: 200, l: 1 }, { t, h: 103, l: 99 }, { t: t + 9e5, h: 101, l: 98 }], now = t + 5e6;
  const r = dayRange(d1, k, null, now); near(r.usual, 0.1); near(r.far, 0.05); near(r.used, 0.5); near(r.up, 108); near(r.down, 93); assert.deepEqual([r.hi, r.lo], [103, 98], 'yesterday does not count');
  assert.equal(dayRange(d1, k, 109, now).hi, 109); const full = dayRange(d1, k, 109, now); assert(full.used > 1 && full.up === null && full.down === null);
  assert.equal(dayRange(d1, [], null, now), null); near(dayRange(d1, [], 100, now).used, 0); assert.equal(dayRange(d1.slice(0, -1), k, 100, now), null, 'yesterday is missing'); assert.equal(dayRange(d1.slice(-13), k, 100, now), null); assert.equal(dayRange(null, k, 100, now), null);
  assert.equal(dayRange(d1.map(x => ({ ...x, h: 100, l: 100 })), k, 100, now), null);
  for (const q of [r, full, null, dayRange(d1, [], 100, now)]) assert.doesNotMatch(rangeHtml(q), bad); assert.match(rangeHtml(r), /50%/);
}
// links: the same road is 1, the mirror is -1, dice are near 0
{
  const t0 = 1.7e12 - 1.7e12 % H4, mk = f => { let p = 100; return Array.from({ length: 300 }, (_, i) => { p *= Math.exp(f(i)); return { t: t0 + i * H4, o: p, h: p, l: p, c: p }; }); }, a = Array.from({ length: 300 }, () => rnd() - 0.5).map(x => x * 0.02), b = a.map(() => (rnd() - 0.5) * 0.02);
  const m = marketOf({ BTC: mk(i => a[i]), ETH: mk(i => a[i] * 2), SOL: mk(i => -a[i]), XRP: mk(i => b[i]) }), t = t0 + 299 * H4, l = links(m, t); near(l.r.BTC.ETH, 1); near(l.r.BTC.SOL, -1); assert(Math.abs(l.r.BTC.XRP) < 0.25); assert.equal(l.r.ETH.XRP, l.r.XRP.ETH);
  const two = together(l.r, ['BTC', 'ETH']); near(two.real, 1); near(two.swing, 2); assert.equal(together(l.r, ['BTC']).real, 1); const P = pairsOf(l); assert(P.length === 6 && P[0].a === 'BTC' && P[0].b === 'ETH');
  const gap = mk(i => a[i]); gap.splice(200, 1); assert(!links(marketOf({ BTC: gap, ETH: mk(i => a[i]) }), t).coins.includes('BTC'), 'a row with a hole is left out');
  const all = marketOf(Object.fromEntries(COINS.map((c, q) => [c, mk(i => a[i] * (q % 4) / 4 + (rnd() - 0.5) * 0.01)])));
  for (const s of ['BTC,ETH,SOL', 'BTC', 'nope', COINS.slice(0, 6).join(',')]) { pick.link = s; const p = linkedPage(340, { t, m: all }), h = p.chart.html + p.after + p.head.join(); assert.doesNotMatch(h, bad); assert(h.includes(LINK_TEST)); for (const [, v] of h.matchAll(/data-m5-set="link:([^"]*)"/g)) assert(v.split(',').length >= 1 && v.split(',').length <= 6 && v.split(',').every(c => COINS.includes(c))); }
}
// read aloud: no tags, no signs, in both languages
{
  assert.equal(clean('▲ <b>48,812.4</b> (FVG) 4H 1,234,567'), '48812.4 පැය 4 1234567');
  for (let q = 0; q < 40; q++) {
    let p = 10 ** (q % 9 - 5); const k = Array.from({ length: 300 }, (_, i) => { const o = p; p *= 1 + (rnd() - 0.5) * 0.03 + [0, 0.003, -0.003][q % 3]; return { t: 1.7e12 + i * H4, o, h: Math.max(o, p) * 1.003, l: Math.min(o, p) * 0.997, c: p }; }), r = readChart(k); if (!r) continue;
    for (const si of [true, false]) for (const tf of ['5m', '4H', '1D']) { const s = sayings(r, { pair: 'SOLUSDT', tf }, q % 2 ? { used: 0.62 } : null, si); assert(s.length >= 5); assert.doesNotMatch(s.join(' '), /NaN|undefined|null|[<>▲▼]/); if (!si) assert.doesNotMatch(s.join(' '), /[\u0d80-\u0dff]/); }
  }
}
assert.equal(fillVars('fill:var(--a);stroke:var(--b, red);x:var(--c)', n => ({ '--a': 'var(--d)', '--d': '#123' })[n] || ''), 'fill:#123;stroke:red;x:currentColor');
// Home: news by the day in Sri Lanka, the open signals only
{
  const now = Date.parse('2026-12-31T20:00Z'), e = (name, t) => ({ name, t: Date.parse(t) });      // 1 January, 1:30 AM there
  assert.match(newsLine(now, [e('FOMC', '2027-01-01T18:00Z')]), /⚠ FOMC 11:30/); assert.match(newsLine(now, [e('US CPI', '2027-01-01T19:00Z')]), /අද නැහැ.*හෙට/); assert.match(newsLine(now, [e('Jobs', '2027-01-08T13:30Z')]), /දින 7යි/); assert.equal(newsLine(now, []), 'අද නැහැ');
  const row = (pair, state, d, strong) => ({ pair, state, plan: { d, strong } }), s = signalLine({ rows: [row('SOLUSDT', 'open', 1, true), row('XRPUSDT', 'late', -1), row('ADAUSDT', 'open', -1)], at: 1 });
  assert.match(s, /⭐SOL <b class="up">LONG/); assert.match(s, /ADA <b class="down">SHORT/); assert(!s.includes('XRP')); assert.match(signalLine({ rows: [{ pair: 'A', state: 'wait' }], at: 1 }), /දැන් නැහැ/); assert.match(signalLine({ rows: [], loading: true, at: 0 }), /එනවා/); assert.match(signalLine({ rows: [], loading: false, at: 5 }), /ආවේ නැහැ/);
}
console.log('chart tools ok');

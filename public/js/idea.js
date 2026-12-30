// Chart Idea: one chart that tells the whole story. Trend -> the prices that matter -> where price may go next -> the price that proves it wrong.
// readChart() is pure and sees closed candles only. What the reading was worth on old data is in README, v2.85.0.
import { formatPrice } from './coins.js';
import { AM, AX, axisPrice, BL, block, candleChart, card, clock, DIM, DN, key, ln, ohlc, PADL, SOLID, svg, tag, tall, tx, UP, VIO, wide } from './m5kit.js';
import { fvgs, orderBlocks, structure } from './smctd.js';

export const BIGGER = { '1m': '15m', '5m': '1H', '15m': '4H', '30m': '4H', '1H': '4H', '4H': '1D', '12H': '1W', '1D': '1W' };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const old = k => k.map(x => ({ time: x.t, open: x.o, high: x.h, low: x.l, close: x.c }));
const emaAt = (k, n) => { let e = k[0].c; for (const x of k) e += (x.c - e) * 2 / (n + 1); return e; };
const atrAt = k => mean(k.slice(-14).map((x, i, a) => { const p = a[i - 1]?.c ?? x.o; return Math.max(x.h, p) - Math.min(x.l, p); })) || k.at(-1).c * 1e-4;
function rsiAt(k, n = 14) { let g = 0, l = 0; for (let i = 1; i < k.length; i++) { const d = k[i].c - k[i - 1].c, a = i <= n ? 1 / i : 1 / n; g += (Math.max(d, 0) - g) * a; l += (Math.max(-d, 0) - l) * a; } return g + l ? 100 * g / (g + l) : 50; }

// Places price may react to, from one timeframe: { lo, hi, t, why, d } (d = 1 holds price up, -1 holds it down)
function places(c, atr, st, tf = '') {
  const out = [], n = c.length, put = (lo, hi, i, why, d) => out.push({ lo, hi, t: c[i].time, why: tf ? `${tf} ${why}` : why, d, big: !!tf });
  for (const s of st.H) if (n - s.i < 200 && !c.slice(s.i + 1).some(x => x.high > s.p)) put(s.p, s.p, s.i, 'High', -1);
  for (const s of st.L) if (n - s.i < 200 && !c.slice(s.i + 1).some(x => x.low < s.p)) put(s.p, s.p, s.i, 'Low', 1);
  for (const d of [1, -1]) {
    for (const z of fvgs(c, d, atr)) {      // only the part that is still open
      const after = c.slice(z.i + 3), lo = d > 0 ? z.lo : Math.max(z.lo, ...after.map(x => x.high)), hi = d > 0 ? Math.min(z.hi, ...after.map(x => x.low)) : z.hi;
      if (hi - lo > atr * 0.1) put(lo, hi, z.i, 'FVG', d);
    }
    for (const z of orderBlocks(c, d, atr).slice(0, 4)) if (z.hi - z.lo < atr * 2.5) put(z.lo, z.hi, z.i, 'OB', d);
  }
  const e = st.ev.at(-1);      // the level broken last often holds from the other side
  if (e && !c.slice(e.i + 1).some(x => (x.close - e.p) * e.d < 0)) put(e.p, e.p, e.from, 'කැඩුණු level', e.d);
  return out;
}
// neighbours become one zone; more reasons at one price = stronger
function merge(list, atr) {
  const out = [];
  for (const z of [...list].sort((a, b) => a.lo - b.lo)) {
    const q = out.at(-1);
    if (q && z.lo - q.hi < atr * 0.25 && Math.max(q.hi, z.hi) - q.lo < atr * 1.6) { q.hi = Math.max(q.hi, z.hi); q.t = Math.min(q.t, z.t); q.n += z.big ? 2 : 1; if (!q.why.includes(z.why)) q.why.push(z.why); }
    else out.push({ lo: z.lo, hi: z.hi, t: z.t, why: [z.why], n: z.big ? 2 : 1 });
  }
  return out;
}

// k: closed candles; big: closed candles of the bigger timeframe or null
export function readChart(k, big = null, bigTf = '') {
  if (!(k?.length >= 60)) return null;
  const c = old(k), atr = atrAt(k), p = k.at(-1).c, st = structure(c), e50 = emaAt(k, 50), e200 = emaAt(k, 200), rsi = rsiAt(k), n = k.length;
  let B = null, all = places(c, atr, st);
  if (big?.length >= 40) { const bc = old(big), bs = structure(bc); B = { d: bs.trend, tf: bigTf }; all = all.concat(places(bc, atrAt(big), bs, bigTf).filter(z => z.hi - z.lo < atr * 6 && !/level/.test(z.why))); }
  const up = merge(all.filter(z => z.d < 0 && (z.lo + z.hi) / 2 > p), atr), down = merge(all.filter(z => z.d > 0 && (z.lo + z.hi) / 2 < p), atr).reverse();

  // ---- the lean: each reading says up, down or nothing ----
  const w = k.slice(-60), top = Math.max(...w.map(x => x.h)), low = Math.min(...w.map(x => x.l)), at = (p - low) / (top - low || 1), why = [], add = (s, d, v = 1) => why.push({ s, d, v });
  add(st.trend > 0 ? 'Structure: උඩට හැදෙනවා' : st.trend < 0 ? 'Structure: පහළට හැදෙනවා' : 'Structure: පැහැදිලි නැහැ', st.trend, 2);
  if (B) add(`${bigTf} chart: ${B.d > 0 ? 'උඩට' : B.d < 0 ? 'පහළට' : 'පැහැදිලි නැහැ'}`, B.d, 2);
  if (n >= 150) add(`මිල EMA 200 එකට ${p > e200 ? 'උඩින්' : 'යටින්'}`, p > e200 ? 1 : -1);
  add(`මිල EMA 50 එකට ${p > e50 ? 'උඩින්' : 'යටින්'}`, p > e50 ? 1 : -1);
  add(`RSI ${rsi.toFixed(0)}: ${rsi > 55 ? 'ගන්න අය වැඩියි' : rsi < 45 ? 'විකුණන අය වැඩියි' : 'දෙපැත්ත සමානයි'}`, rsi > 55 ? 1 : rsi < 45 ? -1 : 0);
  let sweep = null;
  for (const [S, d] of [[st.L, 1], [st.H, -1]]) for (const s of S.slice(-6)) {
    const after = c.slice(s.i + 1), j = after.findIndex(x => d > 0 ? x.low < s.p : x.high > s.p), x = after[j];
    if (x && s.i + 1 + j >= n - 10 && (x.close - s.p) * d > 0 && !after.slice(j).some(y => (y.close - s.p) * d < 0) && !(sweep?.i > s.i + 1 + j)) sweep = { d, i: s.i + 1 + j, p: s.p };
  }
  if (sweep) add(sweep.d > 0 ? 'යට stops අරගෙන ආපහු උඩට ආවා (sweep)' : 'උඩ stops අරගෙන ආපහු පහළට ආවා (sweep)', sweep.d);
  const sum = why.reduce((a, x) => a + x.d * x.v, 0), max = why.reduce((a, x) => a + x.v, 0), lean = Math.abs(sum) >= max * 0.4 ? Math.sign(sum) : 0, clear = Math.abs(sum) >= max * 0.75;

  // ---- the two roads ----
  const near = (z, d) => (d > 0 ? z.lo : z.hi), far = (z, d) => (d > 0 ? z.hi : z.lo), side = d => (d > 0 ? up : down);
  const target = (from, d, gap) => { const z = side(d).find(q => (near(q, d) - from) * d >= gap * atr && (near(q, d) - p) * d <= 7 * atr); return z ? { p: near(z, d), z } : null; };
  const guess = (from, d, m) => ({ p: Math.max(from + d * m * atr, p * 0.05), z: null });
  const road = d => {
    const b = side(-d)[0], gap = b ? (p - near(b, -d)) * d / atr : 9, pull = gap > 0.4 && gap < 2.2 ? b : null, inside = b && gap <= 0.4 ? b : null, base = pull || inside;
    const floor = base ? far(base, -d) : p - d * atr, S = (d > 0 ? st.L : st.H).filter(s => (floor - s.p) * d >= 0 && (p - s.p) * d <= 4.5 * atr).at(-1);
    const bad = Math.max((S ? S.p : floor) - d * 0.3 * atr, p * 0.05), t1 = target(p, d, 0.8) || guess(p, d, 3), t2 = target(t1.p, d, 1), alt = target(bad, -d, 0.8) || guess(bad, -d, 2.5);
    return { d, pull: pull && { p: near(pull, -d), z: pull }, inside, t1, t2, bad, alt };
  };
  let main, range = null;
  if (lean) main = road(lean);
  else {      // no side: the edges of the box decide
    const u = up.find(z => (z.lo - p) / atr > 0.3), dn = down.find(z => (p - z.hi) / atr > 0.3), hi = u && u.hi - p < 5 * atr ? u.hi : p + 1.5 * atr, lo = dn && p - dn.lo < 5 * atr ? dn.lo : p - 1.5 * atr;
    range = { hi, lo, up: target(hi, 1, 0.8) || guess(hi, 1, 2.5), down: target(lo, -1, 0.8) || guess(lo, -1, 2.5) };
  }
  return { p, atr, st, up, down, why, lean, clear, main, range, sweep, at, big: B, t: k.at(-1).t };
}

// the two roads as points [step 0..22, price], the lines to watch and the prices to name
export function roads(r) {
  const m = r.main, g = r.range, at = [0, r.p], c = d => (d > 0 ? 'up' : 'dn');
  if (!m) return { ends: [g.hi, g.lo, g.up.p, g.down.p], lines: [g.hi, g.lo], ways: [{ d: 1, main: true, pts: [at, [8, g.hi], [18, g.up.p]] }, { d: -1, main: true, pts: [at, [8, g.lo], [18, g.down.p]] }], prices: [{ p: g.hi, c: 'am' }, { p: g.lo, c: 'am' }, { p: g.up.p, c: 'up' }, { p: g.down.p, c: 'dn' }] };
  const t1 = m.t1.p, t2 = m.t2?.p;
  return {
    ends: [m.pull?.p, t1, t2, m.bad, m.alt.p].filter(Number.isFinite), lines: [m.bad],
    ways: [{ d: -m.d, main: false, pts: [at, [9, m.bad], [18, m.alt.p]] }, { d: m.d, main: true, pts: [at, m.pull && [5, m.pull.p], [t2 ? 12 : 16, t1], t2 && [15, t1 - (t2 - t1) * 0.3], t2 && [20, t2]].filter(Boolean) }],
    prices: [{ p: t1, c: c(m.d) }, t2 && { p: t2, c: c(m.d) }, { p: m.bad, c: 'am' }].filter(Boolean)
  };
}
const f = formatPrice, name = z => (z ? z.why.slice(0, 3).join(' + ') : 'ළඟ level එකක් නැහැ, ඇස්තමේන්තුවක්');
// the same story in words
export function words(r, tf) {
  const m = r.main, g0 = r.range;
  const word = d => (d > 0 ? 'උඩට' : 'පහළට'), dir = d => (d > 0 ? 'නගින්න' : 'බහින්න'), opp = d => (d > 0 ? 'බැහැලා' : 'නැගලා'), where = d => (d > 0 ? 'යටින්' : 'උඩින්'), z1 = t => `<b>${f(t.p)}</b> (${name(t.z)})`;
  const state = r.lean ? [r.lean > 0 ? 'green' : 'red', `${r.lean > 0 ? '▲' : '▼'} ${word(r.lean)}${r.clear ? '' : ' (ටිකක්)'}`] : ['amber', '↔ පැත්තක් නැහැ'];
  const now = `${r.st.trend ? `${tf} chart එක ${word(r.st.trend)} හැදෙනවා` : `${tf} chart එකේ පැත්තක් පැහැදිලි නැහැ`}${r.big ? (r.big.d ? `, ${r.big.tf} chart එක${r.big.d === r.st.trend ? 'ත්' : ''} ${word(r.big.d)}` : `, ${r.big.tf} chart එක පැහැදිලි නැහැ`) : ''}. මිල ඉන්නේ පහුගිය candles 60 පරාසයේ ${r.at > 0.66 ? 'උඩ පැත්තේ' : r.at < 0.34 ? 'යට පැත්තේ' : 'මැද'}.${r.sweep ? ` ළඟදී ${r.sweep.d > 0 ? 'යට' : 'උඩ'} stops අරගෙන ආපහු ආවා.` : ''}`;
  const then = m ? `${m.pull ? `මුලින් ${z1(m.pull)} ළඟට ${opp(m.d)}, ඊට පස්සේ ` : m.inside ? `මිල දැන් ${name(m.inside)} zone එකේ. එතන රැඳුණොත් ` : ''}${z1(m.t1)} දක්වා ${dir(m.d)} ඉඩ තියෙනවා.${m.t2 ? ` ඒකත් පැන්නොත් ${z1(m.t2)}.` : ''}`
    : `<b>${f(g0.hi)}</b> ට උඩින් close වුණොත් ${z1(g0.up)} දක්වා. <b>${f(g0.lo)}</b> ට යටින් close වුණොත් ${z1(g0.down)} දක්වා. ඒ දෙක අතර නම් බලාගෙන ඉන්න.`;
  const wrong = m ? `${tf} candle එකක් <b>${f(m.bad)}</b> ට ${where(m.d)} close වුණොත් මේ අදහස වැරදියි. එතකොට ${z1(m.alt)} දක්වා ${dir(-m.d)} ඉඩ තියෙනවා.` : 'Candle එකක් පෙට්ටියෙන් එළියට close වෙනකල් පැත්තක් තෝරන්න එපා.';
  return { state, now, then, wrong };
}

// ---- the page ----
const STEPS = [['all', 'ඔක්කොම'], ['1', '1. Trend'], ['2', '2. වැදගත් මිල'], ['3', '3. ඊළඟට']], BACK = [['0', 'දැන්'], ['20', '20කට කලින්'], ['40', '40කට කලින්'], ['70', '70කට කලින්'], ['110', '110කට කලින්']];
const seg = (k, now, items) => `<div class="dp-seg" role="group">${items.map(([v, s]) => `<button type="button" data-m5-set="${k}:${v}" aria-pressed="${now === v}">${s}</button>`).join('')}</div>`;
const F = 22;
// a soft line through the points with an arrow at the end
export function arrow(P, c, dash = '', w = 3) {
  let d = `M${P[0].map(v => v.toFixed(1)).join(' ')}`;
  for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], m = (a[0] + b[0]) / 2; d += `C${m.toFixed(1)} ${a[1].toFixed(1)} ${m.toFixed(1)} ${b[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`; }
  const [x, y] = P.at(-1), s = Math.sign(y - P.at(-2)[1]) || 1;
  return `<path d="${d}" style="fill:none;stroke:${c};stroke-width:${w};stroke-linecap:round"${dash && ` stroke-dasharray="${dash}"`}/><path d="M${(x - 6).toFixed(1)} ${(y - s * 8).toFixed(1)}L${x.toFixed(1)} ${(y + s * 2).toFixed(1)}L${(x + 6).toFixed(1)} ${(y - s * 8).toFixed(1)}Z" style="fill:${c}"/>`;
}
export function ideaPage(W, { k: all, tf, big, bigTf }, pick) {
  const back = Math.min(Number(pick.back) || 0, Math.max(0, all.length - 80)), k = back ? all.slice(0, -back) : all, end = all[all.length - back]?.t ?? Infinity;
  const step = STEPS.some(x => x[0] === pick.step) ? pick.step : 'all', on = n => step === 'all' || step === String(n);
  const bigMs = big?.length > 1 ? big[1].t - big[0].t : 0, r = readChart(k.slice(-300), big?.filter(x => x.t + bigMs <= Math.min(end, k.at(-1).t + (k.at(-1).t - k.at(-2).t))), bigTf);
  if (!r) return { chart: { html: '<section class="chart-card"><p class="tp-foot m5-wait">මේ coin එකේ candles මදි. ලොකු timeframe එකක් අඩු කරලා බලන්න.</p></section>' }, after: '' };
  const show = Math.min(k.length, W < 520 ? 54 : 100), off = k.length - show, c0 = k.slice(off), next = back ? all.slice(all.length - back).slice(0, F) : [], m = r.main, H = tall(W < 520 ? 400 : 460);
  const c = candleChart(W, H, c0, [...roads(r).ends, ...next.flatMap(x => [x.h, x.l])], F, true), X = i => c.X(i - off), last = k.length - 1, right = W - AX;
  const labels = [], price = (p, col, ink) => labels.push({ p, col, ink, y: c.Y(p) });
  let under = '', over = '';
  under += `<rect x="${(X(last) + c.st / 2).toFixed(1)}" y="0" width="${(right - X(last) - c.st / 2).toFixed(1)}" height="${H - 18}" style="fill:${BL};opacity:.06"/>` + tx((X(last) + right) / 2, 12, back ? 'ඇත්තටම වුණ දේ' : 'ඊළඟට', 'middle', DIM, 11);
  const named = [...c.names];      // heights that already carry a zone name
  if (on(2)) for (const [l, col, solid] of [[r.up, DN, SOLID.dn], [r.down, UP, SOLID.up]]) l.filter(z => { const y = c.Y((z.lo + z.hi) / 2); return y > 8 && y < H - 26; }).slice(0, step === '2' ? 4 : 2).forEach((z, i) => {
    const from = Math.max(PADL, X(Math.max(off, k.findIndex(x => x.t >= z.t)))), y = c.Y(z.hi), h = Math.max(3, c.Y(z.lo) - y);
    under += `<rect x="${from.toFixed(1)}" y="${y.toFixed(1)}" width="${(right - from).toFixed(1)}" height="${h.toFixed(1)}" style="fill:${col};opacity:${Math.min(0.3, 0.12 + z.n * 0.04).toFixed(2)}"/>`;
    const s = z.why.slice(0, 2).join(' + '), ty = l === r.up ? y - 11 : y + h + 11;
    if ((step === '2' || !i) && ty > 20 && ty < H - 24 && !named.some(v => Math.abs(v - ty) < 19)) { named.push(ty); over += tag(W, (step === '2' ? Math.min(from, X(last) - wide(s)) : PADL) + wide(s) / 2, ty, s, solid); }
  });
  if (on(1)) {
    const S = [...r.st.H.map(s => ({ ...s, d: 1 })), ...r.st.L.map(s => ({ ...s, d: -1 }))].sort((a, b) => a.i - b.i);
    for (const s of S.filter(q => q.i >= off).slice(step === '1' ? -12 : -5)) { const q = S.filter(z => z.d === s.d && z.i < s.i).at(-1); if (q) over += tx(X(s.i), c.Y(s.p) + (s.d > 0 ? -5 : 13), s.d > 0 ? (s.p > q.p ? 'HH' : 'LH') : (s.p < q.p ? 'LL' : 'HL'), 'middle', (s.d > 0 ? s.p > q.p : s.p >= q.p) ? UP : DN, 10.5); }
    for (const e of r.st.ev.filter(q => q.i >= off).slice(step === '1' ? -3 : -1)) { const a = Math.max(PADL, X(Math.max(off, e.from))); over += ln(a, c.Y(e.p), X(e.i), c.Y(e.p), VIO, 1.6, '4 3') + tx((a + X(e.i)) / 2, c.Y(e.p) + (e.d > 0 ? 12 : -4), e.type, 'middle', VIO, 10.5); }
  }
  if (on(3)) {
    for (const v of roads(r).lines) over += ln(m ? X(last) : PADL, c.Y(v), right, c.Y(v), AM, 1.8, '6 4');
    for (const q of roads(r).ways) over += arrow(q.pts.map(([i, p]) => [X(last + i), c.Y(p)]), q.main ? (q.d > 0 ? UP : DN) : DIM, q.main ? (m ? '' : '7 5') : '3 5', q.main ? (m ? 3 : 2.6) : 2.2);
    for (const q of roads(r).prices) price(q.p, SOLID[q.c], q.c === 'am' ? '#111' : '');
  }
  next.forEach((x, i) => { const a = X(last + 1 + i), col = x.c >= x.o ? UP : DN, t = c.Y(Math.max(x.o, x.c)); under += `<g opacity=".6">${ln(a, c.Y(x.h), a, c.Y(x.l), col)}<rect x="${(a - c.st * 0.33).toFixed(1)}" y="${t.toFixed(1)}" width="${(c.st * 0.66).toFixed(1)}" height="${Math.max(1, Math.abs(c.Y(x.o) - c.Y(x.c))).toFixed(1)}" style="fill:${col}"/></g>`; });
  price(r.p, SOLID.bl); over += ln(X(last), c.Y(r.p), right, c.Y(r.p), BL, 1, '2 3');
  labels.sort((a, b) => a.y - b.y).forEach((q, i) => { q.y = Math.max(q.y, 10, i ? labels[i - 1].y + 18 : 0); });
  for (let i = labels.length - 1, lim = H - 28; i >= 0; i--) { labels[i].y = Math.min(labels[i].y, lim); lim = labels[i].y - 18; }
  const axis = c.axis.filter(q => !labels.some(z => Math.abs(z.y - q.y) < 16)).map(q => tx(right + 6, q.y + 4, axisPrice(q.p))).join('') + labels.map(q => `<rect x="${right + 1}" y="${(q.y - 8.5).toFixed(1)}" width="${AX - 1}" height="17" rx="3" style="fill:${q.col}"/><text x="${right + AX / 2}" y="${(q.y + 4).toFixed(1)}" text-anchor="middle" style="fill:${q.ink || '#fff'};font-size:10.5px;font-weight:700">${axisPrice(q.p)}</text>`).join('');

  const { state, now, then, wrong } = words(r, tf);
  let result = '';
  if (back && m) {
    const seen = all.slice(all.length - back); let s = ['gray', 'තාම තීරණයක් නැහැ'];
    for (const x of seen) { if ((x.c - m.bad) * m.d < 0) { s = ['red', '✕ අදහස වැරදුණා']; break; } if ((m.d > 0 ? x.h : x.l) * m.d >= m.t1.p * m.d) { s = ['green', '✓ පළමු මිලට ගියා']; break; } }
    result = card(`${clock(k.at(-1).t)} දුන්න අදහස`, s[0], s[1], [], '<p class="tp-foot">දකුණු පැත්තේ ලා පාට candles තමයි ඊට පස්සේ ඇත්තටම වුණ දේ.</p>');
  }
  const story = (b, top, cards) => ({ ...b, top, html: b.html + cards });      // the words stand right under the chart, above the 4H card
  const list = (l, s) => l.slice(0, 3).map((z, i) => [`${s} ${i + 1} · ${name(z)}`, z.hi - z.lo > r.atr * 0.05 ? `${f(z.lo)} – ${f(z.hi)}` : f(z.hi)]);
  return {
    chart: story(block(svg(W, H, c.g + under + over + axis, `Chart idea: ${state[1]}`), i => (i < show ? ohlc(c0[i]) : next[i - show] ? ohlc(next[i - show]) : `<span>${clock(r.t)} වෙනකම් candles වලින්</span><span>මිල <b>${f(r.p)}</b></span>`), show, m ? key(m.d > 0 ? UP : DN, 'ඉඩ වැඩි පාර') + key(DIM, 'වැරදුණොත්') + key(AM, 'වැරදි වෙන මිල') : key(AM, 'පෙට්ටියේ දාර') + key(UP, 'උඩට කැඩුණොත්') + key(DN, 'පහළට කැඩුණොත්')), seg('step', step, STEPS) + seg('back', String(BACK.some(b => b[0] === pick.back) ? pick.back : 0), BACK.filter(b => +b[0] <= all.length - 80)),
      result + card('Chart එක කියන කතාව', state[0], state[1], [], `<ol class="id-story"><li><b>දැන්</b><p>${now}</p></li><li><b>ඊළඟට</b><p>${then}</p></li><li><b>${m ? 'වැරදි වෙන්නේ' : 'එතකල්'}</b><p>${wrong}</p></li></ol>`)),
    after: card('ඇයි එහෙම කියන්නේ', 'gray', `${r.why.filter(x => x.d > 0).length} ▲ · ${r.why.filter(x => x.d < 0).length} ▼`, r.why.map(x => [x.s, x.d > 0 ? '<span class="up">▲</span>' : x.d < 0 ? '<span class="down">▼</span>' : '–']))
      + card('වැදගත් මිල තැන්', 'gray', 'ළඟම ඒවා', [...list(r.up, '▼ උඩ'), ...list(r.down, '▲ යට')])
      + '<section class="card m5-note"><p>මේක chart එකෙන් ගන්න අදහසක්, සහතිකයක් නෙවෙයි. ඊතලේ පෙන්නන්නේ පාර විතරයි, වෙලාව නෙවෙයි.</p><p><b>පරණ test (4H, coins 20, අවුරුදු 4):</b> අදහස් වලින් 62% ක් වැරදි වෙන මිලට කලින් පළමු මිලට ගියා. ඒත් පළමු මිල ළඟ නිසා අහම්බෙන් වුණත් 61% ක් විතර යනවා. ඒ නිසා මේක chart එක කියවන්න උදව්වක්, Entry එකක් නෙවෙයි.</p></section>'
  };
}

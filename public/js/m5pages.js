// Five method pages, each with its own chart: market strength, coin ranking, Fear & Greed + BTC, Supertrend, harmonic patterns.
// They describe the market and give no Entry of their own; the levels come from the tested 4H card (tradeplan.js).
import { fetchCandles } from './api.js';
import { formatPrice } from './coins.js';
import { coinBarHtml, pageHeaderHtml } from './ui.js';
import { btcLead, harmonics, loadMarket, H4, MARKET_TEST, rankAt, strengthAt, supertrend, swings } from './methods5.js';

export const M5 = {
  'market-strength': { title: 'Market Strength', test: 'ටිකක් හොඳයි' },
  'coin-ranking': { title: 'Coin Ranking', test: 'වෙනසක් නැහැ' },
  'fear-greed': { title: 'Fear & Greed + BTC', test: 'වෙනසක් නැහැ' },
  supertrend: { title: 'Supertrend', test: 'වෙනසක් නැහැ', coin: true },
  harmonic: { title: 'Harmonic Patterns', test: 'data මදි', coin: true }
};
const UP = 'var(--green)', DN = 'var(--red)', BL = 'var(--blue)', AM = '#e0a100', DIM = 'var(--text-muted)', LINE = 'var(--border)', VIO = '#7c3aed';
const SOLID = { up: '#15803d', dn: '#c81e1e', bl: '#2563eb', am: '#f0b429', vi: VIO };      // tag backgrounds: white text stays readable in both themes
const AX = 58, PADL = 6;                       // room for prices on the right
const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Colombo' });
const clock = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Colombo' });
const pct = v => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
const own = k => k.map(x => ({ t: x.time ?? x.t, o: x.open ?? x.o, h: x.high ?? x.h, l: x.low ?? x.l, c: x.close ?? x.c }));

// ---- small SVG kit ----
const svg = (w, h, g, label, cross = true) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label}">${g}${cross ? `<line class="m5-x" y1="0" y2="${h}" x1="-9" x2="-9"/>` : ''}</svg>`;
const ln = (x1, y1, x2, y2, c, w = 1, dash = '') => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" style="stroke:${c};stroke-width:${w}"${dash && ` stroke-dasharray="${dash}"`}/>`;
const tx = (x, y, s, a = 'start', c = DIM, size = 11) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${a}" style="fill:${c};font-size:${size}px">${s}</text>`;
const line = (v, X, Y, c, w = 2) => { let pen = false; return `<path d="${v.map((q, i) => { if (q == null) { pen = false; return ''; } const s = `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(q).toFixed(1)}`; pen = true; return s; }).join('')}" style="fill:none;stroke:${c};stroke-width:${w};stroke-linejoin:round"/>`; };
// letters, digits and Sinhala base letters take room; the vowel signs mostly do not
const wide = s => [...String(s)].reduce((a, ch) => a + (/[\u0dca-\u0ddf\u200d]/.test(ch) ? 2 : /[\u0d80-\u0dc6]/.test(ch) ? 9.5 : 6.8), 14);
function tag(W, x, y, s, c, ink = '#fff') {
  const w = wide(s), a = Math.max(2, Math.min(W - AX - w, x - w / 2));
  return `<rect x="${a.toFixed(1)}" y="${(y - 9).toFixed(1)}" width="${w.toFixed(1)}" height="18" rx="4" style="fill:${c}"/><text x="${(a + w / 2).toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" style="fill:${ink};font-size:11px;font-weight:700">${s}</text>`;
}
function candleChart(W, H, k, extra = []) {
  const all = [...k.flatMap(x => [x.h, x.l]), ...extra.filter(Number.isFinite)];
  let hi = Math.max(...all), lo = Math.min(...all);
  const room = (hi - lo) * 0.09 || hi * 0.01; hi += room; lo -= room;
  const st = (W - AX - PADL) / k.length, X = i => PADL + st * (i + 0.5), Y = p => 6 + (hi - p) / (hi - lo) * (H - 26);
  let g = '';
  for (let i = 0; i < 4; i++) { const p = lo + (hi - lo) * (i + 0.5) / 4; g += ln(PADL, Y(p), W - AX, Y(p), LINE) + tx(W - AX + 6, Y(p) + 4, p >= 1000 ? Math.round(p).toLocaleString('en-US') : formatPrice(p)); }
  for (const f of [0.12, 0.5, 0.88]) { const i = Math.floor(f * k.length); g += tx(X(i), H - 3, day(k[i].t), 'middle'); }
  k.forEach((x, i) => {
    const c = x.c >= x.o ? UP : DN, top = Y(Math.max(x.o, x.c));
    g += `${ln(X(i), Y(x.h), X(i), Y(x.l), c)}<rect x="${(X(i) - st * 0.33).toFixed(1)}" y="${top.toFixed(1)}" width="${(st * 0.66).toFixed(1)}" height="${Math.max(1, Math.abs(Y(x.o) - Y(x.c))).toFixed(1)}" style="fill:${c}"/>`;
  });
  return { g, X, Y, st };
}
function lineChart(W, H, v, lo, hi, c, marks) {
  const st = (W - AX - PADL) / v.length, X = i => PADL + st * (i + 0.5), Y = q => 8 + (hi - q) / (hi - lo) * (H - 16);
  return { X, Y, g: marks.map(([q, s, mc]) => ln(PADL, Y(q), W - AX, Y(q), mc || LINE, 1, '4 4') + tx(W - AX + 6, Y(q) + 4, s)).join('') + line(v, X, Y, c, 2.4) };
}
// one block = one or more charts over the same candles, with a line on top that names the candle under the finger
const block = (charts, info, n, legend = '') => ({ html: `<section class="chart-card m5-chart"><div class="m5-tip" aria-live="off">${info(n - 1)}</div>${charts}${legend && `<div class="chart-legend">${legend}</div>`}</section>`, info, n });
const key = (c, s) => `<span class="legend-item"><span class="legend-line" style="background:${c}"></span> ${s}</span>`;
const sub = s => `<div class="m5-sub">${s}</div>`;
const card = (title, tone, state, rows, more = '') => `<section class="card"><div class="card-title-row"><div class="card-title">${title}</div><span class="badge badge-${tone}">${state}</span></div>${rows.map(([a, b]) => `<div class="kv-row"><span>${a}</span><b>${b}</b></div>`).join('')}${more}</section>`;
const note = s => `<section class="card m5-note"><p><b>පරණ test:</b> ${s}</p><p>මේ page එකෙන් වෙනම Entry දෙන්නේ නැහැ. Trade ගන්න 4H card එක බලන්න.</p></section>`;
const chip = (coin, tone, s) => `<button type="button" class="m5-chip ${tone}" data-m5-coin="${coin}USDT">${s}</button>`;
const ohlc = (x, tail = '') => `<span>${clock(x.t)}</span><span>O <b>${formatPrice(x.o)}</b> H <b>${formatPrice(x.h)}</b> L <b>${formatPrice(x.l)}</b> C <b>${formatPrice(x.c)}</b>${tail}</span>`;

// ---- the pages: (width, data) -> { chart, after } ----
export function strengthPage(W, { t, m }) {
  const b = m.BTC, i1 = b.at.get(t) + 1, i0 = i1 - 60, k = b.k.slice(i0, i1), e = b.e.slice(i0, i1), s = k.map(x => strengthAt(m, x.t)), now = s.at(-1), n = s.map(x => x?.n ?? null);
  const c = candleChart(W, 240, k, e), low = lineChart(W, 112, n, 0, now.of, AM, [[now.of, now.of], [now.of / 2, now.of / 2, DIM], [0, 0]]);
  const flip = (f) => { let i = k.length - 1; while (i > 0 && f(i - 1) === f(i)) i--; return i > 0 ? i : -1; };      // where the present state began
  const overBtc = i => k[i].c > e[i];
  const overHalf = i => (s[i] ? Math.sign(s[i].n * 2 - s[i].of) : 0);
  const fb = flip(overBtc), fh = flip(overHalf), last = k.length - 1, h = overHalf(last);
  let g = c.g + line(e, c.X, c.Y, BL), g2 = '';
  if (fb > 0) g += `<circle cx="${c.X(fb).toFixed(1)}" cy="${c.Y(k[fb].c).toFixed(1)}" r="6" style="fill:none;stroke:var(--text);stroke-width:2"/>` + tag(W, c.X(fb), c.Y(k[fb].c) + (overBtc(last) ? -22 : 22), `BTC EMA200 ${overBtc(last) ? 'උඩට' : 'යටට'}`, SOLID.bl);
  const from = fh > 0 ? low.X(fh) : PADL;
  if (h) g2 = `<rect x="${from.toFixed(1)}" y="6" width="${(W - AX - from).toFixed(1)}" height="100" style="fill:${h > 0 ? UP : DN};opacity:.14"/>`;
  g2 += low.g + (h ? tag(W, from + 50, h > 0 ? low.Y(now.of * 0.25) : low.Y(now.of * 0.75), h > 0 ? 'බාගයට වැඩියි' : 'බාගයට අඩුයි', h > 0 ? SOLID.up : SOLID.dn) : '');
  return {
    head: ['Coins ' + now.of + ' · 4H', `${now.n} / ${now.of}`],
    chart: block(svg(W, 240, g, 'BTC 4H candles සහ EMA 200') + sub(`EMA200 එකට උඩින් තියෙන coins (${now.of}න්)`) + svg(W, 112, g2, 'EMA 200 ට උඩින් තියෙන coins ගාණ'), i => ohlc(k[i], ` · coins <b>${n[i] ?? '–'}</b>`), k.length, key(BL, 'BTC EMA200') + key(AM, 'Coins ගාණ')),
    after: card('දැන් market එක', now.side > 0 ? 'green' : now.side < 0 ? 'red' : 'amber', now.side > 0 ? '▲ LONG පැත්තට' : now.side < 0 ? '▼ SHORT පැත්තට' : '↔ පැහැදිලි නැහැ', [[`Coins ${now.of}න් EMA200 උඩින්`, now.n], ['BTC', `EMA200 ට ${now.btc > 0 ? 'උඩින්' : 'යටින්'}`]],
      `<div class="m5-chips">${Object.keys(m).filter(q => m[q].at.has(t)).map(q => { const u = now.above.includes(q); return chip(q, u ? 'g' : 'r', `${u ? '▲' : '▼'} ${q}`); }).join('')}</div>`)
      + note(`🏆 signal එක market එකේ පැත්තටම නම් win ${MARKET_TEST.same[1]}% (trades ${MARKET_TEST.same[0]}), නැත්නම් ${MARKET_TEST.other[1]}% (trades ${MARKET_TEST.other[0]}). ${MARKET_TEST.other[0]}ක් කියන්නේ පොඩි ගාණක්, ඒ නිසා අවවාදයක් විතරයි.`)
  };
}

export function rankingPage(W, { t, m }) {
  const a = rankAt(m, t), lo = Math.min(0, ...a.map(z => z.r)), hi = Math.max(0, ...a.map(z => z.r)), R = 26, H = a.length * R + 8, X = v => 82 + (v - lo) / (hi - lo || 1) * (W - 82 - 62), weak = a.length - 5;
  let g = `<rect x="0" y="2" width="${W}" height="${5 * R + 2}" rx="8" style="fill:${UP};opacity:.12"/><rect x="0" y="${weak * R + 4}" width="${W}" height="${5 * R + 2}" rx="8" style="fill:${DN};opacity:.12"/>` + ln(X(0), 4, X(0), H - 4, DIM);
  a.forEach((z, i) => {
    const y = 4 + i * R, x = Math.min(X(0), X(z.r));
    g += `<g data-m5-coin="${z.coin}USDT" class="m5-row"><rect x="0" y="${y}" width="${W}" height="${R}" style="fill:transparent"/>${tx(8, y + 17, `${i + 1}. ${z.coin}`, 'start', 'var(--text)', 12.5)}<rect x="${x.toFixed(1)}" y="${y + 5}" width="${Math.max(2, Math.abs(X(z.r) - X(0))).toFixed(1)}" height="${R - 10}" rx="3" style="fill:${i < 5 ? UP : i >= weak ? DN : DIM}"/>${tx(W - 6, y + 17, pct(z.r), 'end', 'var(--text)', 12.5)}</g>`;
  });
  return {
    head: ['සති 2ක වෙනස අනුව', `${a[0].coin} #1`],
    chart: { html: `<section class="chart-card">${svg(W, H, g, `Coins ${a.length} ශක්තිය අනුව: ${a.map(z => `${z.coin} ${pct(z.r)}`).join(', ')}`, false)}</section>` },
    after: card('Detect වුණු coins', 'amber', 'සති 2', [['💪 ශක්තිමත්ම 5', a.slice(0, 5).map(z => z.coin).join(', ')], ['🥀 දුර්වලම 5', a.slice(-5).map(z => z.coin).join(', ')]])
      + note('ශක්තිමත් පැත්තේ 🏆 trades: win 57.1%. මේක නැතුව 57.7%. ඒ නිසා බලන්න විතරයි.')
  };
}

const mood = v => (v < 25 ? ['Extreme fear · ලොකු බය', 'red'] : v < 47 ? ['Fear · බය', 'red'] : v < 55 ? ['Neutral · මැද', 'amber'] : v < 76 ? ['Greed · කෑදර', 'green'] : ['Extreme greed · ලොකු කෑදර', 'green']);
// fng: [{t, v}] by UTC day or null; k: BTC day candles; market may be null
export function fearPage(W, { fng, k, market }) {
  k = k.slice(-60);
  const by = new Map((fng || []).map(x => [Math.floor(x.t / 864e5), x.v])), f = k.map(x => by.get(Math.floor(x.t / 864e5)) ?? null), have = f.filter(v => v != null), v = fng?.at(-1)?.v, c = candleChart(W, 210, k);
  const lead = k.map(x => (market ? btcLead(market.m, x.t + 864e5 - H4) : null)), leads = lead.filter(q => q != null), now = market ? btcLead(market.m, market.t) : null;
  let html = '';
  if (v != null) {
    const cx = W / 2, cy = 96, at = (q, r) => { const a = Math.PI * (1 - q / 100); return `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy - r * Math.sin(a)).toFixed(1)}`; };
    const arc = [[0, 25, '#dc2626'], [25, 47, '#e08a3c'], [47, 55, AM], [55, 76, '#7bb84f'], [76, 100, '#16a34a']].map(([a, b, col]) => `<path d="M${at(a + 0.6, 78)}A78 78 0 0 1 ${at(b - 0.6, 78)}" style="fill:none;stroke:${col};stroke-width:15"/>`).join('');
    html += svg(W, 112, `${arc}<path d="M${cx} ${cy}L${at(v, 56)}" style="stroke:var(--text);stroke-width:3;stroke-linecap:round"/><circle cx="${cx}" cy="${cy}" r="5" style="fill:var(--text)"/>${tx(cx + 24, cy + 8, `<tspan font-weight="700">${v}</tspan>`, 'start', 'var(--text)', 20)}${tx(cx - 100, cy + 4, 'බය', 'end', DIM, 12)}${tx(cx + 100, cy + 4, 'කෑදර', 'start', DIM, 12)}`, `Fear & Greed ${v}`, false);
  }
  html += svg(W, 210, c.g, 'BTC 1D candles');
  if (have.length > 5) {
    const l = lineChart(W, 112, f, 0, 100, AM, [[75, 75, UP], [50, 50], [25, 25, DN]]), mn = f.indexOf(Math.min(...have)), mx = f.indexOf(Math.max(...have));
    html += sub('Fear &amp; Greed (0 – 100)') + svg(W, 112, l.g + tag(W, l.X(mx), Math.max(10, l.Y(f[mx]) - 18), `වැඩිම ${f[mx]}`, SOLID.up) + tag(W, l.X(mn), Math.min(102, l.Y(f[mn]) + 18), `අඩුම ${f[mn]}`, SOLID.dn), 'Fear & Greed දවස් 60');
  }
  if (leads.length > 5) html += sub('BTC එක altcoins වලට වඩා (සති 2ක වෙනස, %)') + svg(W, 92, lineChart(W, 92, lead, Math.min(-1, ...leads), Math.max(1, ...leads), BL, [[0, 0, DIM]]).g, 'BTC සහ altcoins අතර වෙනස');
  const rows = [['Fear &amp; Greed', v == null ? 'data නැහැ' : `${v} / 100`], ['ශක්තිය වැඩි', now == null ? 'data නැහැ' : now > 0 ? `BTC (${now.toFixed(1)}% කින්)` : `Altcoins (${(-now).toFixed(1)}% කින්)`]];
  return {
    head: ['BTC/USDT · 1D', formatPrice(k.at(-1).c)],
    chart: block(html, i => ohlc(k[i], f[i] == null ? '' : ` · F&amp;G <b>${f[i]}</b>`), k.length),
    after: card('දැන් market එකේ හිත', v == null ? 'gray' : mood(v)[1], v == null ? 'F&amp;G data නැහැ' : mood(v)[0], rows, '<p class="tp-foot">Fear &amp; Greed data: <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener">alternative.me</a></p>')
      + note('Trade එකේ පැත්තටම නම් win 57.8%, මේක නැතුව 57.7%. තොරතුරක් විතරයි. (Test එකට ගත්තේ Maketo Fear &amp; Greed Index එකේ පරණ data.)')
  };
}

export function supertrendPage(W, { k, tf }) {
  const all = supertrend(k), a = Math.max(0, k.length - 80), c0 = k.slice(a), s = all.slice(a), H = 330, c = candleChart(W, H, c0, s.map(x => x[1]));
  let band = '', tags = '', flips = 0, last = -1;
  for (let i = 1; i < c0.length; i++) {
    const u = s[i][0] > 0, col = u ? UP : DN;
    const mid = q => c.Y((c0[q].o + c0[q].c) / 2).toFixed(1);
    if (s[i][0] === s[i - 1][0]) band += `<path d="M${c.X(i - 1).toFixed(1)} ${c.Y(s[i - 1][1]).toFixed(1)}L${c.X(i).toFixed(1)} ${c.Y(s[i][1]).toFixed(1)}L${c.X(i).toFixed(1)} ${mid(i)}L${c.X(i - 1).toFixed(1)} ${mid(i - 1)}Z" style="fill:${col};opacity:.13"/>${ln(c.X(i - 1), c.Y(s[i - 1][1]), c.X(i), c.Y(s[i][1]), col, 3)}`;
    else { flips++; last = i; tags += `<circle cx="${c.X(i).toFixed(1)}" cy="${c.Y(s[i][1]).toFixed(1)}" r="5" style="fill:${col};stroke:var(--card);stroke-width:1.5"/>${tag(W, c.X(i), Math.min(H - 28, Math.max(12, c.Y(s[i][1]) + (u ? 18 : -18))), u ? '▲ UP' : '▼ DOWN', u ? SOLID.up : SOLID.dn)}`; }
  }
  const [d, v] = s.at(-1), p = c0.at(-1).c;
  return {
    chart: block(svg(W, H, c.g + band + tags, 'Candles සහ Supertrend line'), i => ohlc(c0[i], ` · ST <b>${formatPrice(s[i][1])}</b>`), c0.length, key(UP, 'Up trend') + key(DN, 'Down trend')),
    after: card('දැන් trend එක', d > 0 ? 'green' : 'red', d > 0 ? '▲ ඉහළට' : '▼ පහළට', [['Supertrend line', formatPrice(v)], ['Line එකට දුර', pct(v / p - 1)], ['අන්තිමට හැරුණේ', last < 0 ? 'මේ chart එකට කලින්' : `${day(c0[last].t)} · candles ${c0.length - 1 - last}කට කලින්`], ['Chart එකේ හැරුණු වාර', flips]])
      + note(`${tf === '4H' ? '' : '(4H) '}🏆 trades 605න් 603ක්ම Supertrend එකටත් එකඟයි. ඒ නිසා අලුත් දෙයක් කියන්නේ නැහැ. Trend එක බලන්න ලේසියි.`)
  };
}

export function harmonicPage(W, { k, tf }) {
  const found = harmonics(k), h = found.at(-1), H = 330, end = k.length, a = Math.max(0, h ? Math.min(end - 60, h.pts[0].i - 6) : end - 80), z = Math.min(end, Math.max(h ? h.seen + 12 : end, a + 60)), show = h && h.seen - h.pts[0].i < 160;
  const from = h && !show ? end - 80 : a, c0 = k.slice(Math.max(0, from), show ? z : end), off = Math.max(0, from), c = candleChart(W, H, c0), X = i => c.X(i - off);
  let g = c.g, rows = [], tone = 'gray', state = 'දැන් නැහැ', title = 'Pattern එකක් නැහැ';
  if (show) {
    const P = h.pts.map(q => `${X(q.i).toFixed(1)} ${c.Y(q.p).toFixed(1)}`), col = h.d > 0 ? SOLID.up : SOLID.dn, age = end - 1 - h.seen;
    g += [[0, 1, 2], [2, 3, 4]].map(q => `<path d="M${q.map(i => P[i]).join('L')}Z" style="fill:${VIO};opacity:.2"/>`).join('') + `<path d="M${P.join('L')}" style="fill:none;stroke:#a78bfa;stroke-width:2.4;stroke-linejoin:round"/>`;
    g += ln(X(h.seen), 8, X(h.seen), H - 24, AM, 1.5, '3 4') + tag(W, X(h.seen), H - 30, 'Confirm', SOLID.am, '#111');
    h.pts.forEach((q, i) => { g += tag(W, X(q.i), c.Y(q.p) + (q.side > 0 ? -14 : 14), 'XABCD'[i], i === 4 ? col : SOLID.vi); });
    title = `Detect වුණේ: ${h.name}`; tone = age > 30 ? 'gray' : h.d > 0 ? 'green' : 'red'; state = `${h.d > 0 ? '▲ Bullish' : '▼ Bearish'}${age > 30 ? ' · පරණයි' : ''}`;
    rows = [['AB / XA', h.ab.toFixed(2)], ['BC / AB', h.bc.toFixed(2)], ['AD / XA', h.ad.toFixed(2)], ['D point', formatPrice(h.pts[4].p)], ['Confirm වුණේ', `${day(k[h.seen].t)} · candles ${age}කට කලින්`]];
  } else {
    for (const q of swings(k).filter(q => q.i >= off)) g += `<circle cx="${X(q.i).toFixed(1)}" cy="${c.Y(q.p).toFixed(1)}" r="4" style="fill:${VIO}"/>`;
    rows = [['බැලුවේ', `${tf} candles ${k.length}ක්`], ['බලන හැඩ', 'Gartley, Bat, Butterfly, Crab']];
  }
  return {
    chart: block(svg(W, H, g, show ? `${h.name} pattern එක X A B C D` : 'Candles සහ swing points'), i => ohlc(c0[i]), c0.length, show ? '' : key(VIO, 'Swing points')),
    after: card(title, tone, state, rows) + '<div data-m5-scan></div>'
      + note('4H, coins 20ක, අවුරුදු 4කට patterns 106යි, win 53.8%. තීරණයක් ගන්න මදි. D point එක හරියටම දැනගන්නේ Confirm වුණාට පස්සේ.')
  };
}
// newest patterns of the twenty coins, 4H
export function scanHtml({ m }) {
  const l = Object.keys(m).flatMap(coin => { const h = harmonics(m[coin].k).at(-1); return h ? [{ coin, h, t: m[coin].k[h.seen].t }] : []; }).sort((a, b) => b.t - a.t).slice(0, 6);
  return `<section class="card"><div class="card-title-row"><div class="card-title">Coins ${Object.keys(m).length} scan එක · 4H</div></div>${l.length ? l.map(({ coin, h, t }) => `<button type="button" class="m5-hit" data-m5-coin="${coin}USDT" data-m5-tf="4H"><b>${coin}</b><span>${h.name}</span><span class="${h.d > 0 ? 'up' : 'down'}">${h.d > 0 ? '▲ Bullish' : '▼ Bearish'}</span><small>${day(t)}</small></button>`).join('') : '<p class="tp-foot">අන්තිම මාස 2–3 ඇතුළේ pattern එකක් නැහැ.</p>'}</section>`;
}

// ---- mounting ----
let dayK = null, fngKept = null, timer = null;
async function fearData() {
  const now = Date.now();
  if (!fngKept || now - fngKept.at > 30 * 60e3) {
    try { const j = await (await fetch('/api/fng', { signal: AbortSignal.timeout(9000) })).json(); if (j.ok && j.items?.length) fngKept = { at: now, items: j.items }; } catch (_) {}
  }
  if (!dayK || now - dayK.at > 10 * 60e3) { const r = await fetchCandles('BTCUSDT', '1D', 90); if (r.isLive && !r.isStale) dayK = { at: now, k: own(r.candles) }; }
  return dayK && { fng: fngKept?.items || null, k: dayK.k, market: await loadMarket().catch(() => null) };
}
export function shellHtml(route, { coin, tf, isLive, isStale }) {
  const p = M5[route];
  const bar = p.coin ? `${!isLive ? '<div class="data-banner data-banner-sim">⚠ Live data නැහැ. මේවා ඇත්ත මිල නෙවෙයි.</div>' : isStale ? '<div class="data-banner data-banner-stale">⚠ Data පරක්කුයි.</div>' : ''}${coinBarHtml(coin)}<div class="tf-row"><div class="tf-pills">${['5m', '15m', '1H', '4H', '1D'].map(t => `<button class="tf-btn ${t === tf ? 'active' : ''}" data-tf="${t}">${t}</button>`).join('')}</div></div>` : '<div class="m5-head"><span data-m5-head></span><b data-m5-big></b></div>';
  return `${pageHeaderHtml(p.title)}${bar}<div class="m5-test"><span>Test: ${p.test}</span></div><div data-m5-chart><section class="chart-card"><p class="tp-foot">Data ගන්නවා…</p></section></div>${p.coin ? '<div data-plan-here></div>' : ''}<div class="m5-after" data-m5-after></div>`;
}
// onPick(pair, tf): the reader tapped a coin
export function mountM5(root, route, opts) {
  const { candles, tf, isLive } = opts;
  clearInterval(timer);
  const box = root.querySelector('[data-m5-chart]'), after = root.querySelector('[data-m5-after]');
  if (!box) return;
  let data = null, drawn = '', view = null, width = 0;
  const alive = () => box.isConnected;
  const paint = () => {
    if (!alive() || !data) return;
    const card0 = box.firstElementChild, css = getComputedStyle(card0), W = Math.floor(card0.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
    if (W < 200) return;
    width = box.clientWidth;
    view = { 'market-strength': strengthPage, 'coin-ranking': rankingPage, 'fear-greed': fearPage, supertrend: supertrendPage, harmonic: harmonicPage }[route](W, data);
    const html = view.chart.html + view.after;
    if (html === drawn) return;
    drawn = html; box.innerHTML = view.chart.html; after.innerHTML = view.after;
    if (view.head) { root.querySelector('[data-m5-head]').textContent = view.head[0]; root.querySelector('[data-m5-big]').textContent = view.head[1]; }
    if (route === 'harmonic') loadMarket().then(m => { const el = after.querySelector('[data-m5-scan]'); if (m && el) el.innerHTML = scanHtml(m); }).catch(() => {});
  };
  const fail = () => { if (alive() && !data) { box.innerHTML = '<section class="chart-card"><p class="tp-foot m5-wait">⚠ Live data ආවේ නැහැ. විනාඩියකින් ආයෙ බලනවා.</p></section>'; } };
  const load = async () => {
    try {
      const d = M5[route].coin ? (isLive && candles.length >= 60 ? { k: own(candles), tf } : null) : route === 'fear-greed' ? await fearData() : await loadMarket();
      if (d) { data = d; paint(); } else fail();
    } catch (_) { fail(); }
  };
  const move = e => {
    const sec = e.target.closest('.m5-chart'), s = sec?.querySelector('svg');
    if (!s || !view?.chart.info) return;
    const W = s.viewBox.baseVal.width, x = (e.clientX - s.getBoundingClientRect().left) * W / s.getBoundingClientRect().width, st = (W - AX - PADL) / view.chart.n, i = Math.max(0, Math.min(view.chart.n - 1, Math.floor((x - PADL) / st)));
    sec.querySelector('.m5-tip').innerHTML = view.chart.info(i);
    sec.querySelectorAll('.m5-x').forEach(l => { const at = PADL + st * (i + 0.5); l.setAttribute('x1', at); l.setAttribute('x2', at); });
  };
  box.addEventListener('pointermove', move); box.addEventListener('pointerdown', move);
  for (const el of [box, after]) el.addEventListener('click', e => { const b = e.target.closest('[data-m5-coin]'); if (b) opts.onPick(b.dataset.m5Coin, b.dataset.m5Tf || null); });
  const again = () => { if (!alive()) { window.removeEventListener('resize', again); return; } if (box.clientWidth !== width) paint(); };
  window.addEventListener('resize', again);
  load();
  if (!M5[route].coin) timer = setInterval(() => { if (!alive()) clearInterval(timer); else if (!document.hidden) load(); }, 61e3);
}

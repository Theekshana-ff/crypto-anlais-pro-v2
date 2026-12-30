// Small SVG and card kit shared by the method pages (m5pages.js, m5more.js).
import { formatPrice } from './coins.js';

const UP = 'var(--green)', DN = 'var(--red)', BL = 'var(--blue)', AM = '#e0a100', DIM = 'var(--text-muted)', LINE = 'var(--border)', VIO = '#7c3aed';
const SOLID = { up: '#15803d', dn: '#c81e1e', bl: '#2563eb', am: '#f0b429', vi: VIO };      // tag backgrounds: white text stays readable in both themes
const AX = 58, PADL = 6;                       // room for prices on the right
const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Colombo' });
const clock = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Colombo' });
const pct = v => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
const own = k => k.map(x => ({ t: x.time ?? x.t, o: x.open ?? x.o, h: x.high ?? x.h, l: x.low ?? x.l, c: x.close ?? x.c, v: x.volume ?? x.v }));

// full screen: how much taller the candle chart may be (0 on the page itself)
let more = 0, room = 0;      // room: the whole height there is, so a chart is only made smaller when it could not be seen at once
const setMore = (v, all = 0) => { more = v; room = all; };
const tall = h => (more < 0 ? Math.max(170, h + more, Math.min(h, room)) : h + more);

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
// 0.00000389 does not fit beside the chart: 0.0₅389 (five zeros after the point)
const axisPrice = p => {
  if (p >= 1000) return Math.round(p).toLocaleString('en-US');
  const z = p > 0 && p < 0.0001 ? Math.ceil(-Math.log10(p)) - 1 : 0;
  return z ? `0.0${[...String(z)].map(d => '₀₁₂₃₄₅₆₇₈₉'[d]).join('')}${Math.round(p * 10 ** (z + 3))}` : formatPrice(p);
};
// the 💡 reading for these candles: { t, n, p, draw } (ideaview.js) or null. shift: the empty places it took on the right
let ahead = null, shift = 0;
const setAhead = a => { ahead = a; shift = 0; };
// more: empty places on the right for what may come next; bare: the caller writes the prices itself (from .axis)
function candleChart(W, H, k, extra = [], more = 0, bare = false) {
  const idea = !more && ahead && k.at(-1).t === ahead.t ? ahead : null; shift = more; if (idea) { more = shift = idea.n; extra = [...extra, ...idea.p]; }
  const all = [...k.flatMap(x => [x.h, x.l]), ...extra.filter(Number.isFinite)];
  let hi = Math.max(...all), lo = Math.min(...all);
  const room = (hi - lo) * 0.09 || hi * 0.01; hi += room; lo -= room;
  const st = (W - AX - PADL) / (k.length + more), axis = [], X = i => PADL + st * (i + 0.5), Y = p => 6 + (hi - p) / (hi - lo) * (H - 26);
  let g = '';
  for (let i = 0; i < 4; i++) { const p = lo + (hi - lo) * (i + 0.5) / 4; axis.push({ p, y: Y(p) }); g += ln(PADL, Y(p), W - AX, Y(p), LINE) + (bare ? '' : tx(W - AX + 6, Y(p) + 4, axisPrice(p))); }
  for (const f of [0.12, 0.5, 0.88]) { const i = Math.floor(f * k.length); g += tx(X(i), H - 3, day(k[i].t), 'middle'); }
  k.forEach((x, i) => {
    const c = x.c >= x.o ? UP : DN, top = Y(Math.max(x.o, x.c));
    g += `${ln(X(i), Y(x.h), X(i), Y(x.l), c)}<rect x="${(X(i) - st * 0.33).toFixed(1)}" y="${top.toFixed(1)}" width="${(st * 0.66).toFixed(1)}" height="${Math.max(1, Math.abs(Y(x.o) - Y(x.c))).toFixed(1)}" style="fill:${c}"/>`;
  });
  const own = idea || (bare && ahead?.t === k.at(-1).t ? ahead : null);      // the Chart Idea page draws its road itself, the levels come from here
  const names = [];      // heights where a name stands already
  if (own) g += own.draw({ names, X, Y, right: W - AX, bottom: H - 18, last: k.length - 1, kit: { ln, tag, UP, DN, AM, DIM, SOLID, W, PADL, AX, wide } });
  return { g, X, Y, st, axis, names };
}
function lineChart(W, H, v, lo, hi, c, marks) {
  const st = (W - AX - PADL) / (v.length + shift), X = i => PADL + st * (i + 0.5), Y = q => 8 + (hi - q) / (hi - lo) * (H - 16);
  return { X, Y, g: marks.map(([q, s, mc]) => ln(PADL, Y(q), W - AX, Y(q), mc || LINE, 1, '4 4') + tx(W - AX + 6, Y(q) + 4, s)).join('') + line(v, X, Y, c, 2.4) };
}
// one block = one or more charts over the same candles, with a line on top that names the candle under the finger
const block = (charts, info, n, legend = '') => ({ html: `<section class="chart-card m5-chart"><div class="m5-tip" aria-live="off">${info(n - 1)}</div>${charts}${legend && `<div class="chart-legend">${legend}</div>`}</section>`, info: i => info(Math.min(i, n - 1)), n: n + shift });
const key = (c, s) => `<span class="legend-item"><span class="legend-line" style="background:${c}"></span> ${s}</span>`;
const sub = s => `<div class="m5-sub">${s}</div>`;
const card = (title, tone, state, rows, more = '') => `<section class="card"><div class="card-title-row"><div class="card-title">${title}</div><span class="badge badge-${tone}">${state}</span></div>${rows.map(([a, b]) => `<div class="kv-row"><span>${a}</span><b>${b}</b></div>`).join('')}${more}</section>`;
const note = s => `<section class="card m5-note"><p><b>පරණ test:</b> ${s}</p><p>මේ page එකෙන් වෙනම Entry දෙන්නේ නැහැ. Trade ගන්න 4H card එක බලන්න.</p></section>`;
const chip = (coin, tone, s) => `<button type="button" class="m5-chip ${tone}" data-m5-coin="${coin}USDT">${s}</button>`;
const ohlc = (x, tail = '') => `<span>${clock(x.t)}</span><span>O <b>${formatPrice(x.o)}</b> H <b>${formatPrice(x.h)}</b> L <b>${formatPrice(x.l)}</b> C <b>${formatPrice(x.c)}</b>${tail}</span>`;

export { setMore, tall, setAhead, axisPrice, UP, SOLID, AX, day, clock, pct, own, svg, ln, tx, line, wide, tag, candleChart, lineChart, block, key, sub, card, note, chip, ohlc, DN, BL, AM, DIM, LINE, VIO, PADL };

// Market heatmap, funding + open interest, RSI divergence and best time of day. Descriptions of the market; none of them gives an Entry.
import { fetchCandles, loadAllTickers } from './api.js';
import { coinCatalog, formatPrice, getTickerUpdatedAt, getTopCoins } from './coins.js';
import { HOURS } from './hours.js';
import { AM, AX, block, BL, candleChart, card, day, DIM, DN, lineChart, LINE, ln, note, ohlc, own, PADL, pct, SOLID, sub, svg, tag, tall, tx, UP } from './m5kit.js';

const H = 3600e3, SL = 5.5 * H;
const p1 = v => { const s = v.toFixed(1); return s === '-0.0' ? '0.0%' : `${v > 0 && s !== '0.0' ? '+' : ''}${s}%`; };

// ---- heatmap ----
// squarified treemap: [{ v }] sorted from big to small -> the same items with x, y, w, h
export function treemap(items, x, y, w, h) {
  const out = [];
  let rest = items;
  while (rest.length) {
    const s = w * h / rest.reduce((a, q) => a + q.v, 0), side = Math.min(w, h);
    let n = 0, best = Infinity, thick = 0;
    for (let k = 1; k <= rest.length; k++) {
      const row = rest.slice(0, k), t = row.reduce((a, q) => a + q.v, 0) * s / side, worst = Math.max(...row.map(q => { const l = q.v * s / t; return Math.max(l / t, t / l); }));
      if (worst > best) break;
      best = worst; n = k; thick = t;
    }
    let at = 0;
    for (const q of rest.slice(0, n)) { const l = q.v * s / thick; out.push(w >= h ? { ...q, x, y: y + at, w: thick, h: l } : { ...q, x: x + at, y, w: l, h: thick }); at += l; }
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    rest = rest.slice(n);
  }
  return out;
}
export const heat = p => { const m = Math.min(1, Math.abs(p) / 6), z = [71, 82, 97], e = p >= 0 ? [21, 122, 70] : [190, 40, 46]; return `rgb(${z.map((a, i) => Math.round(a + (e[i] - a) * m)).join(',')})`; };
export async function heatData() {
  const fresh = Date.now() - getTickerUpdatedAt() < 20e3;      // the app has just loaded them
  if ((!fresh && !(await loadAllTickers()).ok) || !coinCatalog.some(c => c.live)) return null;
  return { coins: getTopCoins('volume', 30, 0).map(c => ({ n: c.base, p: c.change, vol: c.vol || 0 })) };
}
export function heatPage(W, { coins }) {
  const Ht = Math.round(Math.max(400, Math.min(520, W * 1.1))), up = coins.filter(c => c.p > 0).length, by = [...coins].sort((a, b) => b.p - a.p), mid = by[by.length >> 1].p, all = coins.length;
  const box = treemap(coins.map(c => ({ ...c, v: Math.sqrt(Math.max(1, c.vol)) })), 0, 0, W, Ht);      // square root: BTC would hide the rest
  const g = box.map(q => {
    const s = Math.max(8, Math.min(26, q.w / 4.2, q.h / 3, q.w * 1.35 / q.n.length)), cx = q.x + q.w / 2, cy = q.y + q.h / 2, small = Math.max(7, Math.min(s * 0.72, q.w / 4.4));
    return `<g data-m5-coin="${q.n}USDT" class="m5-row"><title>${q.n} ${p1(q.p)}</title><rect x="${(q.x + 1).toFixed(1)}" y="${(q.y + 1).toFixed(1)}" width="${Math.max(1, q.w - 2).toFixed(1)}" height="${Math.max(1, q.h - 2).toFixed(1)}" rx="4" style="fill:${heat(q.p)}"/><text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" style="fill:#fff;font-weight:700;font-size:${s.toFixed(1)}px">${q.n}</text>${tx(cx, cy + small + 3, p1(q.p), 'middle', '#fff', small.toFixed(1))}</g>`;
  }).join('');
  const names = l => l.map(c => `${c.n} ${p1(c.p)}`).join(' · '), side = up > all * 0.6 ? ['green', '▲ නගින පැත්තට'] : up < all * 0.4 ? ['red', '▼ බහින පැත්තට'] : ['amber', '↔ දෙපැත්තටම'];
  return {
    head: [`Coins ${all} · පැය 24`, `${up} / ${all}`],
    chart: { html: `<section class="chart-card">${svg(W, Ht, g, `Coins ${all} පැය 24 වෙනස: ${names(by)}`, false)}<div class="chart-legend m5-scale">${[-6, -3, 0, 3, 6].map(v => `<span class="legend-item"><i style="background:${heat(v)}"></i>${v > 0 ? '+' : ''}${v}%</span>`).join('')}</div></section>` },
    after: card('දැන් market එක', side[0], side[1], [['නගින coins', `${up} / ${all}`], ['මැද coin එකේ වෙනස', p1(mid)], ['වැඩියෙන්ම නැග්ගේ', names(by.slice(0, 2))], ['වැඩියෙන්ම බැස්සේ', names(by.slice(-2).reverse())]])
      + '<section class="card m5-note"><p>කොටුව ලොකු නම් volume වැඩියි. කොටුවක් එබුවම ඒ coin එකේ chart එක එනවා.</p><p>මේක දැන් market එක පෙන්නන එකක් විතරයි, test කරපු signal එකක් නෙවෙයි. Trade ගන්න 4H card එක බලන්න.</p></section>'
  };
}

// ---- funding + open interest ----
const kept = new Map();
export async function fundingData(pair) {
  const was = kept.get(pair), now = Date.now();
  if (was && now - was.at < 5 * 60e3) return was.d;
  const [r, k] = await Promise.all([fetch(`/api/futures?history=1&symbol=${pair}`, { signal: AbortSignal.timeout(12000) }), fetchCandles(pair, '4H', 120)]);
  if (!k.isLive || k.isStale) return was?.d || null;
  const j = r.ok || r.status === 404 ? await r.json() : null;
  if (!j) return was?.d || null;
  const d = { pair, k: own(k.candles).slice(-60), f: j.ok ? j : null };
  kept.set(pair, { at: now, d });
  return d;
}
const big = v => (v >= 1e12 ? `${(v / 1e12).toFixed(2)}T` : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `${(v / 1e3).toFixed(1)}K` : v.toFixed(0));
// what price and open interest did over the last 24 h
export const crowdText = (price, oi) => (Math.abs(oi) < 0.01 || Math.abs(price) < 0.005 ? 'ලොකු වෙනසක් නැහැ' : oi > 0 ? (price > 0 ? 'අලුත් trades එනවා, මිල උඩට' : 'අලුත් trades එනවා, මිල පහළට') : price > 0 ? 'SHORT වහනවා, මිල උඩට' : 'LONG වහනවා, මිල පහළට');
export function fundingPage(W, { pair, k, f }) {
  const Hc = tall(210), c = candleChart(W, Hc, k), base = pair.replace(/USDT$/, ''), n = k.length;
  if (!f) return { chart: block(svg(W, Hc, c.g, `${base} 4H candles`), i => ohlc(k[i]), n), after: card('Futures data නැහැ', 'gray', base, [['හේතුව', 'මේ coin එකේ futures data අපේ sources වල නැහැ']]) };
  const slot = t => Math.floor((t - k[0].t) / (4 * H)), put = (rows, sum) => { const v = Array(n).fill(null); for (const [t, x] of rows || []) { const i = slot(t); if (i >= 0 && i < n) v[i] = sum && v[i] != null ? x + v[i] : x; } return v; };
  const fr = put(f.fund), oi = put(f.oi), ls = put(f.ls), have = a => a.filter(v => v != null);
  let html = svg(W, Hc, c.g, `${base} 4H candles`);
  if (have(fr).length > 2) {
    const top = Math.max(0.005, ...have(fr).map(Math.abs)), Y = v => 38 - v / top * 30;
    html += sub('Funding (%, පැය 8කට)') + svg(W, 76, [top, 0, -top].map(v => ln(PADL, Y(v), W - AX, Y(v), LINE, 1, v ? '4 4' : '') + tx(W - AX + 6, Y(v) + 4, v ? v.toFixed(3) : '0')).join('') + fr.map((v, i) => (v == null ? '' : `<rect x="${(c.X(i) - c.st * 0.6).toFixed(1)}" y="${Math.min(38, Y(v)).toFixed(1)}" width="${(c.st * 1.2).toFixed(1)}" height="${Math.max(1, Math.abs(Y(v) - 38)).toFixed(1)}" rx="1.5" style="fill:${v >= 0 ? UP : DN}"/>`)).join(''), 'Funding rate');
  }
  const pane = (v, title, col, fmt) => {
    const a = have(v); if (a.length < 5) return '';
    const lo = Math.min(...a), hi = Math.max(...a), r = (hi - lo) * 0.08 || hi * 0.01 || 1;
    return sub(title) + svg(W, 76, lineChart(W, 76, v, lo - r, hi + r, col, [[hi, fmt(hi)], [lo, fmt(lo)]]).g, title);
  };
  html += pane(oi, `Open Interest (${base})`, BL, big) + pane(ls, 'LONG කාරයෝ ÷ SHORT කාරයෝ', AM, v => v.toFixed(2));
  const now = f.now ?? have(fr).at(-1), L = have(ls).at(-1), a = f.oi.at(-1), b = a && f.oi.findLast(x => x[0] <= a[0] - 24 * H), dOi = b ? a[1] / b[1] - 1 : null, dP = k.length > 6 ? k.at(-1).c / k.at(-7).c - 1 : 0;
  const state = now == null ? ['gray', 'data නැහැ'] : Math.abs(now) < 0.02 ? ['green', 'සාමාන්‍යයි'] : now > 0 ? ['amber', '⚠ LONG පිරිලා'] : ['amber', '⚠ SHORT පිරිලා'];
  const low = (f.all || []).slice().sort((x, y) => x[1] - y[1]), names = l => l.map(x => x[0]).join(', '), nd = 'data නැහැ';
  return {
    chart: block(html, i => ohlc(k[i], `${fr[i] == null ? '' : ` · F <b>${fr[i].toFixed(4)}%</b>`}${ls[i] == null ? '' : ` · L/S <b>${ls[i].toFixed(2)}</b>`}`), n),
    after: card('Futures වල කවුද වැඩි?', state[0], state[1], [['Funding දැන් (පැය 8කට)', now == null ? nd : `${now > 0 ? '+' : ''}${now.toFixed(4)}%`], ['Open Interest (පැය 24)', dOi == null ? nd : pct(dOi)], ['LONG / SHORT accounts', L == null ? nd : `${Math.round(L / (1 + L) * 100)}% / ${100 - Math.round(L / (1 + L) * 100)}%`], ['තේරුම', dOi == null ? nd : crowdText(dP, dOi)], ...(low.length > 9 ? [['Funding වැඩිම coins', names(low.slice(-3).reverse())], ['Funding අඩුම coins', names(low.slice(0, 3))]] : [])], `<p class="tp-foot">Data: ${f.source === 'bybit' ? 'Bybit' : 'OKX'} futures</p>`)
      + note('Funding එකෙන් 🏆 signals වලට පැහැදිලි වෙනසක් නැහැ. Funding 0.02% ට වඩා වැඩි පැත්තටම ගත්ත breakout trades 321න් win 45.8% (ඔක්කොම trades: 52.9%). Open Interest සහ LONG / SHORT ගාණෙන් පැහැදිලි උදව්වක් නැහැ (coins 10ක test එකක්).')
  };
}

// ---- RSI divergence ----
export function rsiOf(k, n = 14) {
  let g = 0, l = 0;
  return k.map((x, i) => { if (!i) return 50; const d = x.c - k[i - 1].c, a = i <= n ? 1 / i : 1 / n; g += (Math.max(d, 0) - g) * a; l += (Math.max(-d, 0) - l) * a; return l ? 100 - 100 / (1 + g / l) : g ? 100 : 50; });
}
// A swing has 5 lower (higher) candles on both sides, so it is known 5 candles later. Two neighbouring swings, price further out and RSI at least 3 points back.
export function divergences(k, W = 5) {
  const r = rsiOf(k), out = [];
  for (const side of [1, -1]) {
    const v = q => (side > 0 ? k[q].h : -k[q].l);
    let p = null;
    for (let i = W; i < k.length - W; i++) {
      let ok = true;
      for (let j = i - W; j <= i + W && ok; j++) if (j !== i && (v(j) > v(i) || (v(j) === v(i) && j < i))) ok = false;
      if (!ok) continue;
      if (p != null && i - p <= 60 && i > 20 && v(i) > v(p) && (r[p] - r[i]) * side >= 3 && (side > 0 ? r[p] >= 55 : r[p] <= 45)) out.push({ d: -side, a: p, b: i, seen: i + W });
      p = i;
    }
  }
  return out.sort((x, y) => x.seen - y.seen);
}
const TEXT = { 1: ['▲ Bullish', 'green', 'මිල පහළට ↘', 'RSI උඩට ↗'], '-1': ['▼ Bearish', 'red', 'මිල උඩට ↗', 'RSI පහළට ↘'] };
export function divergencePage(W, { k, tf }) {
  const last = divergences(k).at(-1), end = k.length, age = last ? end - 1 - last.seen : 0, q = last && age <= 60 ? last : null;
  const from = Math.max(0, q ? Math.min(end - 64, q.a - 6) : end - 70), c0 = k.slice(from), r = rsiOf(k).slice(from), lows = Math.min(...c0.map(x => x.l)), highs = Math.max(...c0.map(x => x.h)), room = (highs - lows) * 0.12, Hc = tall(260), c = candleChart(W, Hc, c0, q ? [q.d > 0 ? lows - room : highs + room] : []), R = lineChart(W, 120, r, 15, 85, '#8b5cf6', [[70, 70], [50, 50], [30, 30]]);
  let g = c.g, g2 = R.g, rows, title = 'Divergence එකක් නැහැ', tone = 'gray', state = 'දැන් නැහැ';
  if (q) {
    const a = q.a - from, b = q.b - from, pv = i => (q.d > 0 ? c0[i].l : c0[i].h), t = TEXT[q.d], col = q.d > 0 ? UP : DN, off = q.d > 0 ? 20 : -20, x = (c.X(a) + c.X(b)) / 2;
    const seg = (Y, p, v) => `${ln(c.X(a), Y(p), c.X(b), Y(v), col, 2.6)}${[[a, p], [b, v]].map(([i, z]) => `<circle cx="${c.X(i).toFixed(1)}" cy="${Y(z).toFixed(1)}" r="4.5" style="fill:${col};stroke:var(--card);stroke-width:1.5"/>`).join('')}`;
    const put = (Y, p, v, h) => Math.max(12, Math.min(h, (q.d > 0 ? Math.max(Y(p), Y(v)) : Math.min(Y(p), Y(v))) + off));
    g += seg(c.Y, pv(a), pv(b)) + tag(W, x, put(c.Y, pv(a), pv(b), Hc - 32), t[2], q.d > 0 ? SOLID.dn : SOLID.up);
    g2 += seg(R.Y, r[a], r[b]) + tag(W, x, put(R.Y, r[a], r[b], 108), t[3], q.d > 0 ? SOLID.up : SOLID.dn);
    title = 'Detect වුණා'; tone = age > 20 ? 'gray' : t[1]; state = t[0] + (age > 20 ? ' · පරණයි' : '');
    rows = [['මිල', `${formatPrice(pv(a))} → ${formatPrice(pv(b))}`], ['RSI', `${r[a].toFixed(0)} → ${r[b].toFixed(0)}`], ['Confirm වුණේ', `${day(k[q.seen].t)} · candles ${age}කට කලින්`]];
  } else rows = [['බැලුවේ', `${tf} candles ${end}ක්`], ['RSI දැන්', r.at(-1).toFixed(0)]];
  return {
    chart: block(svg(W, Hc, g, 'Candles සහ divergence ඉර') + sub('RSI 14') + svg(W, 120, g2, 'RSI සහ divergence ඉර'), i => ohlc(c0[i], ` · RSI <b>${r[i].toFixed(0)}</b>`), c0.length),
    after: card(title, tone, state, rows) + '<div data-m5-scan></div>' + note('4H, coins 20, අවුරුදු 4ක්. Divergence විතරක් බලලා ගත්ත trades 1,382න් win 48.4%, එකකට −0.06R (පාඩුයි). ඒ නිසා Entry එකක් නෙවෙයි.')
  };
}
export function divScanHtml({ m }) {
  const l = Object.keys(m).flatMap(coin => { const k = m[coin].k, q = divergences(k).at(-1); return q && k.length - 1 - q.seen <= 42 ? [{ coin, q, t: k[q.seen].t }] : []; }).sort((a, b) => b.t - a.t);
  return `<section class="card"><div class="card-title-row"><div class="card-title">Coins ${Object.keys(m).length} scan එක · 4H</div><span class="badge badge-gray">${l.length}ක්</span></div>${l.length ? l.slice(0, 8).map(({ coin, q, t }) => `<button type="button" class="m5-hit m5-hit3" data-m5-coin="${coin}USDT" data-m5-tf="4H"><b>${coin}</b><span class="${q.d > 0 ? 'up' : 'down'}">${TEXT[q.d][0]}</span><small>${day(t)}</small></button>`).join('') : '<p class="tp-foot">අන්තිම සතියේ divergence එකක් නැහැ.</p>'}</section>`;
}

// ---- best time ----
const DAYS = ['සඳුදා', 'අඟහරුවාදා', 'බදාදා', 'බ්‍රහස්පතින්දා', 'සිකුරාදා', 'සෙනසුරාදා', 'ඉරිදා'], SHORT = ['සඳු', 'අඟ', 'බදා', 'බ්‍රහ', 'සිකු', 'සෙන', 'ඉරි'];
const hour = h => `${(h + 11) % 12 + 1} ${h % 24 < 12 ? 'AM' : 'PM'}`, mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// 1H candles -> 7 days x 12 blocks, average high-to-low in %
export function grid(k) {
  const g = Array.from({ length: 84 }, () => [0, 0]);
  for (const x of k) { const n = Math.floor((x.t + SL) / H), q = g[(Math.floor(n / 24) + 3) % 7 * 12 + Math.floor(n % 24 / 2)]; q[0] += (x.h - x.l) / x.o * 100; q[1]++; }
  return g.every(q => q[1]) ? g.map(q => q[0] / q[1]) : null;
}
const live = new Map();
export async function timeData(pair) {
  const base = pair.replace(/USDT$/, '');
  if (HOURS[base]) return { base, g: HOURS[base].split(' ').map(v => v / 100), long: true };
  if (!live.has(pair)) {
    const r = await fetchCandles(pair, '1H', 1000), g = r.isLive && !r.isStale ? grid(own(r.candles)) : null;
    if (!g) return null;
    live.set(pair, g);
  }
  return { base, g: live.get(pair), long: false };
}
export function timePage(W, { base, g, long }, now = Date.now()) {
  const row = Array.from({ length: 12 }, (_, h) => mean(Array.from({ length: 7 }, (_, d) => g[d * 12 + h]))), days = DAYS.map((_, d) => mean(g.slice(d * 12, d * 12 + 12)));
  const pair = Array.from({ length: 12 }, (_, h) => row[h] + row[(h + 1) % 12]), at = pair.indexOf(Math.max(...pair)), busy = [at, (at + 1) % 12], quiet = row.indexOf(Math.min(...row)), top = Math.max(...row), all = mean(row);
  const n = Math.floor((now + SL) / H), hNow = Math.floor(n % 24 / 2), dNow = (Math.floor(n / 24) + 3) % 7, L = 40, cw = (W - L - 6) / 12, X = h => L + cw * h, axis = y => [0, 3, 6, 9].map(h => tx(X(h) + 1, y, hour(h * 2), 'start', DIM, 10.5)).join('');
  const bars = row.map((v, h) => { const b = v / top * 100; return `<rect x="${(X(h) + 2).toFixed(1)}" y="${(124 - b).toFixed(1)}" width="${(cw - 4).toFixed(1)}" height="${b.toFixed(1)}" rx="3" style="fill:${busy.includes(h) ? AM : DIM};opacity:${busy.includes(h) ? 1 : 0.55}"/>${v === top ? tx(X(h) + cw / 2, 118 - b, v.toFixed(2), 'middle', 'var(--text)') : ''}`; }).join('') + ln(L, 124.5, W - 6, 124.5, LINE) + axis(140);
  const lo = Math.min(...g), hi = [...g].sort((a, b) => b - a)[3], tone = v => (0.08 + 0.92 * Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)))).toFixed(2);
  const cells = g.map((v, i) => { const d = Math.floor(i / 12), h = i % 12, me = d === dNow && h === hNow; return `<rect x="${(X(h) + 1).toFixed(1)}" y="${2 + d * 27}" width="${(cw - 2).toFixed(1)}" height="25" rx="3" style="fill:${BL};fill-opacity:${tone(v)}${me ? ';stroke:var(--text);stroke-width:2' : ''}"><title>${DAYS[d]} ${hour(h * 2)} – ${hour(h * 2 + 2)}: ${v.toFixed(2)}%</title></rect>`; }).join('') + SHORT.map((s, d) => tx(6, 19 + d * 27, s, 'start', DIM, 11.5)).join('') + axis(206);
  const cur = g[dNow * 12 + hNow] / all, state = cur > 1.12 ? ['amber', 'වැඩියෙන් හෙල්ලෙනවා'] : cur < 0.9 ? ['gray', 'නිහඬයි'] : ['green', 'සාමාන්‍යයි'];
  return {
    chart: { html: `<section class="chart-card">${sub('පැය අනුව හෙල්ලෙන ප්‍රමාණය (පැයකට, %)')}${svg(W, 146, bars, `${base} වැඩියෙන්ම හෙල්ලෙන්නේ ${hour(at * 2)} සිට ${hour(at * 2 + 4)}`, false)}${sub('දවස × පැය')}${svg(W, 212, cells, 'දවස සහ පැය අනුව හෙල්ලෙන ප්‍රමාණය', false)}<div class="chart-legend m5-scale"><span class="legend-item"><i style="background:${BL};opacity:.15"></i>අඩුවෙන්</span><span class="legend-item"><i style="background:${BL}"></i>වැඩියෙන්</span><span class="legend-item"><i class="m5-now"></i>දැන්</span></div></section>` },
    after: card('දැන් වෙලාව', state[0], state[1], [['වැඩියෙන්ම හෙල්ලෙන වෙලාව', `${hour(at * 2)} – ${hour(at * 2 + 4)}`], ['නිහඬම වෙලාව', `${hour(quiet * 2)} – ${hour(quiet * 2 + 2)}`], ...(long ? [['වැඩියෙන්ම හෙල්ලෙන දවස', DAYS[days.indexOf(Math.max(...days))]], ['නිහඬම දවස', DAYS[days.indexOf(Math.min(...days))]]] : []), ['Data', long ? `${base} · 2023 සිට 2026 නොවැ.` : `${base} · අන්තිම දවස් 41 විතරයි`]])
      + card('4H rule එකේ පරණ ප්‍රතිඵල', 'gray', 'Coins 20', [['9:30 PM close', 'win 57.7% · +0.12R'], ['9:30 AM close', 'win 48.7% · −0.06R'], ['හැම වෙලාවම', 'win 52.9% · +0.03R']])
      + '<section class="card m5-note"><p>ලංකාවේ වෙලාවෙන්. වැඩියෙන් හෙල්ලෙනවා කියන්නේ ලාභය වගේම පාඩුවත් ඉක්මන් කියන එක.</p><p><b>පරණ test:</b> 9:30 PM එක කාල දෙකේම (2023–24, 2025–26) හොඳයි. ඒත් වෙලාවල් ගොඩක් බැලුව නිසා අහම්බයක් වෙන්නත් පුළුවන්. ඒ නිසා Entry rule එක වෙනස් කළේ නැහැ.</p></section>'
  };
}

// Method pages, each with its own chart. Here: market strength, coin ranking, Fear & Greed + BTC, Supertrend, harmonic patterns; m5more.js has
// the heatmap, funding + open interest, divergence and best time.
// They describe the market and give no Entry of their own; the levels come from the tested 4H card (tradeplan.js).
import { fetchCandles } from './api.js';
import { formatPrice } from './coins.js';
import { coinBarHtml, pageHeaderHtml } from './ui.js';
import { fullOnly, isFull } from './fullscreen.js';
import { setMore, tall, UP, SOLID, AX, day, pct, own, svg, ln, tx, line, tag, candleChart, lineChart, block, key, sub, card, note, chip, ohlc, DN, BL, AM, DIM, VIO, PADL, setAhead } from './m5kit.js';
import { extra, ideaFor, svgLook } from './ideaview.js';
import { divergencePage, divScanHtml, fundingData, fundingPage, heatData, heatPage, timeData, timePage } from './m5more.js';
import { macroData, macroPage, optionsData, optionsPage, pick, quantData, quantPage } from './deep.js';
import { linkedPage } from './linked.js';
import { BIGGER, ideaPage } from './idea.js';
import { btcLead, harmonics, loadMarket, H4, MARKET_TEST, rankAt, strengthAt, supertrend, swings } from './methods5.js';

export const M5 = {
  'chart-idea': { title: 'Chart Idea', test: 'අදහසක් විතරයි', coin: true },
  'market-strength': { title: 'Market Strength', test: 'ටිකක් හොඳයි' },
  'coin-ranking': { title: 'Coin Ranking', test: 'වෙනසක් නැහැ' },
  'fear-greed': { title: 'Fear & Greed + BTC', test: 'වෙනසක් නැහැ' },
  supertrend: { title: 'Supertrend', test: 'වෙනසක් නැහැ', coin: true },
  harmonic: { title: 'Harmonic Patterns', test: 'data මදි', coin: true },
  heatmap: { title: 'Market Heatmap', test: 'විස්තරයක් විතරයි' },
  funding: { title: 'Funding + Open Interest', test: 'වෙනසක් නැහැ', coin: true, own: true },      // own: loads its data itself, no timeframe buttons
  divergence: { title: 'Divergence Finder', test: 'තනියම පාඩුයි', coin: true },
  'best-time': { title: 'Best Time', test: 'වෙලාව අවුරුදු 4ම සමානයි', coin: true, own: true },
  linked: { title: 'Linked Coins', test: 'තොරතුරක් විතරයි' },
  options: { title: 'Option Flow', test: 'test කරලා නැහැ' },
  macro: { title: 'Macro (ආර්ථිකය)', test: 'තොරතුරක් විතරයි' },
  quants: { title: 'Quants', test: 'එක එකට වෙනස්' }
};
// ---- the pages: (width, data) -> { chart, after } ----
export function strengthPage(W, { t, m }) {
  const b = m.BTC, i1 = b.at.get(t) + 1, i0 = i1 - 60, k = b.k.slice(i0, i1), e = b.e.slice(i0, i1), s = k.map(x => strengthAt(m, x.t)), now = s.at(-1), n = s.map(x => x?.n ?? null);
  const H = tall(240), c = candleChart(W, H, k, e), low = lineChart(W, 112, n, 0, now.of, AM, [[now.of, now.of], [now.of / 2, now.of / 2, DIM], [0, 0]]);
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
    chart: block(svg(W, H, g, 'BTC 4H candles සහ EMA 200') + sub(`EMA200 එකට උඩින් තියෙන coins (${now.of}න්)`) + svg(W, 112, g2, 'EMA 200 ට උඩින් තියෙන coins ගාණ'), i => ohlc(k[i], ` · coins <b>${n[i] ?? '–'}</b>`), k.length, key(BL, 'BTC EMA200') + key(AM, 'Coins ගාණ')),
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
  const by = new Map((fng || []).map(x => [Math.floor(x.t / 864e5), x.v])), f = k.map(x => by.get(Math.floor(x.t / 864e5)) ?? null), have = f.filter(v => v != null), v = fng?.at(-1)?.v, H = tall(210), c = candleChart(W, H, k);
  const lead = k.map(x => (market ? btcLead(market.m, x.t + 864e5 - H4) : null)), leads = lead.filter(q => q != null), now = market ? btcLead(market.m, market.t) : null;
  let html = '';
  if (v != null) {
    const cx = W / 2, cy = 96, at = (q, r) => { const a = Math.PI * (1 - q / 100); return `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy - r * Math.sin(a)).toFixed(1)}`; };
    const arc = [[0, 25, '#dc2626'], [25, 47, '#e08a3c'], [47, 55, AM], [55, 76, '#7bb84f'], [76, 100, '#16a34a']].map(([a, b, col]) => `<path d="M${at(a + 0.6, 78)}A78 78 0 0 1 ${at(b - 0.6, 78)}" style="fill:none;stroke:${col};stroke-width:15"/>`).join('');
    html += svg(W, 112, `${arc}<path d="M${cx} ${cy}L${at(v, 56)}" style="stroke:var(--text);stroke-width:3;stroke-linecap:round"/><circle cx="${cx}" cy="${cy}" r="5" style="fill:var(--text)"/>${tx(cx + 24, cy + 8, `<tspan font-weight="700">${v}</tspan>`, 'start', 'var(--text)', 20)}${tx(cx - 100, cy + 4, 'බය', 'end', DIM, 12)}${tx(cx + 100, cy + 4, 'කෑදර', 'start', DIM, 12)}`, `Fear & Greed ${v}`, false);
  }
  html += svg(W, H, c.g, 'BTC 1D candles');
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
  const all = supertrend(k), a = Math.max(0, k.length - 80), c0 = k.slice(a), s = all.slice(a), H = tall(330), c = candleChart(W, H, c0, s.map(x => x[1]));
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
  const found = harmonics(k), h = found.at(-1), H = tall(330), end = k.length, a = Math.max(0, h ? Math.min(end - 60, h.pts[0].i - 6) : end - 80), z = Math.min(end, Math.max(h ? h.seen + 12 : end, a + 60)), show = h && h.seen - h.pts[0].i < 160;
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
      + note('4H, coins 20ක, අවුරුදු 4කට patterns 120ක් විතරයි, win 51% විතර. කාසියක් උඩ දානවා වගේ, තීරණයක් ගන්න මදි. D point එක හරියටම දැනගන්නේ Confirm වුණාට පස්සේ.')
  };
}
// newest patterns of the twenty coins, 4H
export function scanHtml({ m }) {
  const l = Object.keys(m).flatMap(coin => { const h = harmonics(m[coin].k).at(-1); return h ? [{ coin, h, t: m[coin].k[h.seen].t }] : []; }).sort((a, b) => b.t - a.t).slice(0, 6);
  return `<section class="card"><div class="card-title-row"><div class="card-title">Coins ${Object.keys(m).length} scan එක · 4H</div></div>${l.length ? l.map(({ coin, h, t }) => `<button type="button" class="m5-hit" data-m5-coin="${coin}USDT" data-m5-tf="4H"><b>${coin}</b><span>${h.name}</span><span class="${h.d > 0 ? 'up' : 'down'}">${h.d > 0 ? '▲ Bullish' : '▼ Bearish'}</span><small>${day(t)}</small></button>`).join('') : '<p class="tp-foot">අන්තිම මාස 2–3 ඇතුළේ pattern එකක් නැහැ.</p>'}</section>`;
}

// ---- mounting ----
let dayK = null, fngKept = null, timer = null;
const kept = new Map();      // the last data of the pages that load their own: painted at once when the page is rebuilt, so the chart never blinks
async function fearData() {
  const now = Date.now();
  if (!fngKept || now - fngKept.at > 30 * 60e3) {
    try { const j = await (await fetch('/api/fng', { signal: AbortSignal.timeout(9000) })).json(); if (j.ok && j.items?.length) fngKept = { at: now, items: j.items }; } catch (_) {}
  }
  if (!dayK || now - dayK.at > 10 * 60e3) { const r = await fetchCandles('BTCUSDT', '1D', 90); if (r.isLive && !r.isStale) dayK = { at: now, k: own(r.candles) }; }
  return dayK && { fng: fngKept?.items || null, k: dayK.k, market: await loadMarket().catch(() => null) };
}
const OWN = { heatmap: heatData, funding: fundingData, 'best-time': timeData, options: optionsData, macro: macroData, quants: quantData };
export function shellHtml(route, { coin, tf, isLive, isStale }) {
  const p = M5[route];
  const bar = p.coin ? `${!isLive ? '<div class="data-banner data-banner-sim">⚠ Live data නැහැ. මේවා ඇත්ත මිල නෙවෙයි.</div>' : isStale ? '<div class="data-banner data-banner-stale">⚠ Data පරක්කුයි.</div>' : ''}${coinBarHtml(coin)}${p.own ? '' : `<div class="tf-row"><div class="tf-pills">${['5m', '15m', '1H', '4H', '1D'].map(t => `<button class="tf-btn ${t === tf ? 'active' : ''}" data-tf="${t}">${t}</button>`).join('')}</div></div>`}` : '<div class="m5-head"><span data-m5-head></span><b data-m5-big></b></div>';
  return `${pageHeaderHtml(p.title)}${bar}<div class="m5-test"><span>Test: ${p.test}</span></div><div data-m5-chart><section class="chart-card"><p class="tp-foot">Data ගන්නවා…</p></section></div>${p.coin ? '<div data-plan-here></div>' : ''}<div class="m5-after" data-m5-after></div>`;
}
// onPick(pair, tf): the reader tapped a coin
export function mountM5(root, route, opts) {
  const { candles, tf, isLive, pair } = opts;
  clearInterval(timer);
  const box = root.querySelector('[data-m5-chart]'), after = root.querySelector('[data-m5-after]');
  if (!box) return;
  const mine = !M5[route].coin || M5[route].own, id = route + (M5[route].coin ? '|' + pair : ''), old = mine && kept.get(id);
  let data = old && Date.now() - old.at < 10 * 60e3 ? old.d : null, drawn = '', view = null, width = 0;
  const alive = () => box.isConnected;
  let grown = 0;      // full screen: the candle chart takes the room that is left
  const paint = (second = false) => {
    if (!alive() || !data || data.wait) return;
    if (!isFull(box)) grown = 0; setMore(grown, box.clientHeight - 60);
    const card0 = box.querySelector('.chart-card'), css = getComputedStyle(card0), W = Math.floor(card0.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
    if (W < 200) return;
    width = box.clientWidth;
    const read = idea?.(); setAhead(read ? svgLook(read) : null);
    view = { 'chart-idea': (w, d) => ideaPage(w, d, pick), 'market-strength': strengthPage, 'coin-ranking': rankingPage, 'fear-greed': fearPage, supertrend: supertrendPage, harmonic: harmonicPage, heatmap: heatPage, funding: fundingPage, divergence: divergencePage, 'best-time': timePage, options: optionsPage, macro: macroPage, quants: quantPage, linked: linkedPage }[route](W, data);
    const main = (view.chart.top || '') + view.chart.html, html = main + view.after;
    if (html === drawn && !isFull(box)) return;
    drawn = html; const side = box.querySelector('.dp-seg:nth-of-type(2)')?.scrollLeft || 0;
    box.innerHTML = main; if (side) box.querySelector('.dp-seg:nth-of-type(2)').scrollLeft = side;
    after.innerHTML = view.after;
    if (isFull(box) && !second) { const kids = [...box.children].filter(x => x.offsetHeight), used = kids.at(-1).getBoundingClientRect().bottom - kids[0].getBoundingClientRect().top, free = box.clientHeight - used - 12; if (Math.abs(free) > 3) { grown += free; paint(true); } }
    if (view.head) { root.querySelector('[data-m5-head]').textContent = view.head[0]; root.querySelector('[data-m5-big]').textContent = view.head[1]; }
    const scan = { harmonic: scanHtml, divergence: divScanHtml }[route];
    if (scan) loadMarket().then(m => { const el = after.querySelector('[data-m5-scan]'); if (m && el) el.innerHTML = scan(m); }).catch(() => {});
  };
  // the candle charts here can carry the 💡 reading too
  const CANDLES = { 'chart-idea': d => ({ pair, tf, k: d.k }), 'market-strength': d => ({ pair: 'BTCUSDT', tf: '4H', k: d.m.BTC.k.slice(0, d.m.BTC.at.get(d.t) + 1) }), 'fear-greed': d => ({ pair: 'BTCUSDT', tf: '1D', k: d.k }), funding: d => ({ pair, tf: '4H', k: d.k }), supertrend: d => ({ pair, tf, k: d.k }), harmonic: d => ({ pair, tf, k: d.k }), divergence: d => ({ pair, tf, k: d.k }) };
  const idea = CANDLES[route] ? ideaFor(box, () => data && CANDLES[route](data), () => paint(), { idea: route !== 'chart-idea' }) : (fullOnly(box, () => paint(), M5[route].title), null);
  const fail = () => { if (alive() && !data) { box.innerHTML = '<section class="chart-card"><p class="tp-foot m5-wait">⚠ Live data ආවේ නැහැ. විනාඩියකින් ආයෙ බලනවා.</p></section>'; } };
  const load = async () => {
    try {
      const d = OWN[route] ? await OWN[route](pair) : M5[route].coin ? (isLive && candles.length >= 60 ? { k: own(candles), tf } : null) : route === 'fear-greed' ? await fearData() : await loadMarket();
      if (d && route === 'chart-idea') withBigger(d);
      if (d) { data = d; if (mine) kept.set(id, { at: Date.now(), d }); paint(); } else fail();
    } catch (_) { fail(); }
  };
  // the bigger timeframe comes a moment later; the chart waits for it
  const withBigger = d => { const bigTf = BIGGER[tf]; if (!bigTf) return; const q = extra(pair, bigTf, () => { if (alive() && data) { withBigger(data); paint(); } }); d.big = q.k; d.bigTf = bigTf; d.wait = q.first; };
  const move = e => {
    const sec = e.target.closest('.m5-chart'), s = sec?.querySelector('svg');
    if (!s || !view?.chart.info) return;
    const W = s.viewBox.baseVal.width, x = (e.clientX - s.getBoundingClientRect().left) * W / s.getBoundingClientRect().width, st = (W - AX - PADL) / view.chart.n, i = Math.max(0, Math.min(view.chart.n - 1, Math.floor((x - PADL) / st)));
    sec.querySelector('.m5-tip').innerHTML = view.chart.info(i);
    sec.querySelectorAll('.m5-x').forEach(l => { const at = PADL + st * (i + 0.5); l.setAttribute('x1', at); l.setAttribute('x2', at); });
  };
  box.addEventListener('pointermove', move); box.addEventListener('pointerdown', move);
  for (const el of [box, after]) el.addEventListener('click', e => { const b = e.target.closest('[data-m5-coin]'); if (b) opts.onPick(b.dataset.m5Coin, b.dataset.m5Tf || null); const s = e.target.closest('[data-m5-set]'), g = e.target.closest('[data-m5-go]'); if (g) opts.onGo(g.dataset.m5Go); if (!s) return; const [k, v] = s.dataset.m5Set.split(':'); pick[k] = v; if (k === 'coin') pick.exp = 'all'; paint(); if (k === 'pair') box.scrollIntoView({ block: 'center' }); else box.querySelector(`[data-m5-set="${s.dataset.m5Set}"]`)?.focus({ preventScroll: true }); });
  const again = () => { if (!alive()) { window.removeEventListener('resize', again); return; } if (box.clientWidth !== width) paint(); };
  window.addEventListener('resize', again);
  paint();
  load();
  if (mine) timer = setInterval(() => { if (!alive()) clearInterval(timer); else if (!document.hidden) load(); }, 61e3);
}

// The three deeper layers: Option Flow, Macro (US economy) and Quants. Each describes the market; none of them gives an Entry.
import { fetchCandles } from './api.js';
import { formatPrice } from './coins.js';
import { EVENTS } from './events.js';
import { loadMarket } from './methods5.js';
import { AM, AX, BL, block, card, clock, day, DIM, DN, key, lineChart, ln, own, PADL, SOLID, sub, svg, tag, tx, UP } from './m5kit.js';
import { FEE, ML_TEST, moveCheck, movesNow, PAIR, PAIR_TEST, pairAt, pairsNow, sizeOf, spreadRows } from './quant.js';
import { COINS } from './tested.js';

const DAY = 864e5;
export const pick = { coin: 'BTC', exp: 'all', view: 'pairs', pair: '', step: 'all', back: '0' };      // what the reader chose; kept while the site is open
const seg = (k, items) => `<div class="dp-seg" role="group">${items.map(([v, s]) => `<button type="button" data-m5-set="${k}:${v}" aria-pressed="${String(pick[k]) === String(v)}">${s}</button>`).join('')}</div>`;
const say = (...p) => `<section class="card m5-note">${p.map(x => `<p>${x}</p>`).join('')}</section>`;
const usd = v => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 1e9 ? `${s}$${(a / 1e9).toFixed(1)}B` : a >= 1e6 ? `${s}$${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${s}$${(a / 1e3).toFixed(0)}K` : `${s}$${a.toFixed(0)}`; };
const qty = v => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${(v / 1e3).toFixed(0)}K` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : v >= 10 ? v.toFixed(0) : v.toFixed(1));
const price = v => (v == null ? 'නැහැ' : formatPrice(v));
const pc0 = (v, n) => (v == null ? '-' : `${v.toFixed(n)}%`);
const json = async (u, ms = 15000) => { const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); const j = await r.json(); if (!r.ok || !j.ok) throw new Error('data'); return j; };

// ---- option flow ----
export async function optionsData() {
  const l = await Promise.all(['BTC', 'ETH'].map(c => json(`/api/deep?kind=options&coin=${c}`).catch(() => null)));
  return l[0] || l[1] ? { BTC: l[0], ETH: l[1] } : null;
}
// strikes near the price, put together into at most `max` equal steps: [middle, calls, puts, gamma]
export function bins(k, spot, reach, max) {
  const near = k.filter(q => Math.abs(q[0] / spot - 1) <= reach);
  if (near.length < 2) return [];
  const lo = near[0][0], hi = near.at(-1)[0], raw = (hi - lo) / max, p = 10 ** Math.floor(Math.log10(raw || 1)), step = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= raw && (hi - lo) / x <= max - 1) || 20 * p;
  const from = Math.round(lo / step), out = Array.from({ length: Math.round(hi / step) - from + 1 }, (_, i) => [(from + i) * step, 0, 0, 0]);
  for (const q of near) { const b = out[Math.round(q[0] / step) - from]; b[1] += q[1]; b[2] += q[2]; b[3] += q[3]; }
  return out;
}
export function optionsPage(W, data) {
  const coin = data[pick.coin] ? pick.coin : data.BTC ? 'BTC' : 'ETH', d = data[coin], now = Date.now(), list = d.exp.filter(x => x.e > now), one = list.find(x => String(x.e) === pick.exp), s = one || d.all;
  const near = [...list].filter(x => x.e - now < 100 * DAY).sort((a, b) => b.call + b.put - a.call - a.put)[0], pain = (one || near)?.pain, reach = one ? Math.min(0.6, Math.max(0.06, (one.move || 0.15) * 2.2)) : 0.45;
  const b = bins(s.k, d.spot, reach, Math.min(30, Math.floor((W - AX - PADL) / 10))), n = b.length, st = (W - AX - PADL) / (n || 1), X = p => PADL + st * ((p - b[0][0]) / (b[1][0] - b[0][0]) + 0.5), inside = p => p != null && p >= b[0][0] && p <= b[n - 1][0];
  const both = seg('coin', [['BTC', 'BTC'], ['ETH', 'ETH']]) + seg('exp', [['all', 'ඔක්කොම'], ...list.slice(0, 12).map(x => [x.e, day(x.e)])]);
  let html = '<p class="tp-foot">මේ දවසට options මදි. වෙන දවසක් තෝරන්න.</p>', wall = {};
  if (n > 1) {
    const top = Math.max(...b.map(q => Math.max(q[1], q[2]))) || 1, H = 236, mid = 116, h = v => v / top * 84;
    let g = ln(PADL, mid, W - AX, mid, DIM) + tx(W - AX + 6, mid - 80, qty(top)) + tx(W - AX + 6, mid + 4, '0') + tx(W - AX + 6, mid + 88, qty(top));
    b.forEach((q, i) => { const x = PADL + st * i + st * 0.14, w = st * 0.72; g += `<rect x="${x.toFixed(1)}" y="${(mid - h(q[1])).toFixed(1)}" width="${w.toFixed(1)}" height="${h(q[1]).toFixed(1)}" rx="1.5" style="fill:${UP}"/><rect x="${x.toFixed(1)}" y="${mid}" width="${w.toFixed(1)}" height="${h(q[2]).toFixed(1)}" rx="1.5" style="fill:${DN}"/>`; });
    for (const f of [0.1, 0.5, 0.9]) { const i = Math.min(n - 1, Math.floor(f * n)); g += tx(PADL + st * (i + 0.5), H - 6, formatPrice(b[i][0]), 'middle'); }
    g += ln(X(d.spot), 6, X(d.spot), H - 20, BL, 2) + tag(W, X(d.spot), 13, `මිල ${formatPrice(d.spot)}`, SOLID.bl);
    if (inside(pain)) g += ln(X(pain), 30, X(pain), H - 20, AM, 2, '4 4') + tag(W, X(pain), H - 30, `Max pain ${formatPrice(pain)}`, SOLID.am, '#111');
    const gx = Math.max(...b.map(q => Math.abs(q[3]))) || 1, G = v => 52 - v / gx * 42;
    let g2 = ln(PADL, 52, W - AX, 52, DIM) + tx(W - AX + 6, 14, usd(gx)) + tx(W - AX + 6, 56, '0') + tx(W - AX + 6, 98, usd(-gx));
    b.forEach((q, i) => { g2 += `<rect x="${(PADL + st * i + st * 0.14).toFixed(1)}" y="${Math.min(52, G(q[3])).toFixed(1)}" width="${(st * 0.72).toFixed(1)}" height="${Math.abs(52 - G(q[3])).toFixed(1)}" rx="1.5" style="fill:${q[3] >= 0 ? UP : DN}"/>`; });
    g2 += ln(X(d.spot), 4, X(d.spot), 100, BL, 2);
    if (inside(s.flip)) g2 += ln(X(s.flip), 4, X(s.flip), 100, AM, 2, '4 4');
    const near2 = s.k.filter(q => Math.abs(q[0] / d.spot - 1) <= reach), max = (l, f) => l.reduce((a, q) => (f(q) > (a ? f(a) : 0) ? q : a), null);
    wall = { call: max(near2.filter(q => q[0] >= d.spot), q => q[1])?.[0], put: max(near2.filter(q => q[0] <= d.spot), q => q[2])?.[0] };
    html = sub(`Options කොච්චර තියෙනවද (${coin}), මිල අනුව`) + svg(W, H, g, `${coin} call සහ put open interest මිල අනුව`) + sub('Gamma (මිල 1% යනකොට, ඇස්තමේන්තුවක්)') + svg(W, 104, g2, `${coin} gamma මිල අනුව`);
  }
  const info = i => { const q = b[Math.min(i, n - 1)]; return q ? `<span>මිල <b>${formatPrice(q[0])}</b></span><span>Call <b>${qty(q[1])}</b> · Put <b>${qty(q[2])}</b> · Gamma <b>${usd(q[3])}</b></span>` : ''; };
  const pc = s.call ? s.put / s.call : null, pv = s.cv ? s.pv / s.cv : null, state = pc == null ? ['gray', 'data නැහැ'] : pc < 0.7 ? ['green', 'Call වැඩියි'] : pc > 1 ? ['red', 'Put වැඩියි'] : ['amber', 'දෙපැත්තම'];
  const calm = s.gex > 0, name = x => `${day(x.e)} · ${formatPrice(x.k)} <b class="${x.c ? 'up' : 'down'}">${x.c ? 'Call' : 'Put'}</b>`;
  const rows = (head, l) => `<div class="dp-rows"><div class="dp-h">${head.map(x => `<span>${x}</span>`).join('')}</div>${l.map(r => `<div>${r.map(x => `<span>${x}</span>`).join('')}</div>`).join('')}</div>`;
  const move = one || list.find(x => x.e - now > 5 * DAY);
  return {
    head: [`${coin} · Options`, formatPrice(d.spot)],
    chart: { ...block(html, info, n || 1, key(UP, 'Call (උඩට)') + key(DN, 'Put (පහළට)') + key(BL, 'දැන් මිල') + key(AM, 'Max pain / Gamma flip')), top: both },
    after: card(one ? `${day(one.e)} ඉවර වෙන options` : 'Options ඔක්කොම', state[0], state[1], [
      ['Put ÷ Call (තියෙන ගාණ)', pc == null ? 'නැහැ' : pc.toFixed(2)], ['Put ÷ Call (පැය 24 volume)', pv == null ? 'නැහැ' : pv.toFixed(2)], ['Open interest', `${qty(s.call + s.put)} ${coin} (${usd((s.call + s.put) * d.spot)})`],
      [`Max pain${one || !near ? '' : ` (${day(near.e)})`}`, price(pain)], ...(move?.move ? [[`${day(move.e)} වෙනකම් බලාපොරොත්තු වෙනස`, `±${(move.move * 100).toFixed(1)}%`]] : []), ...(d.dvol ? [['බය මට්ටම (DVOL)', `${d.dvol.now.toFixed(0)} · දින 30: ${d.dvol.lo.toFixed(0)}–${d.dvol.hi.toFixed(0)}`]] : [])],
    `<p class="tp-foot">1 ට අඩු නම් call (උඩට) වැඩියි, 1 ට වැඩි නම් put (පහළට) වැඩියි. Put ගොඩක් ගන්නේ ආරක්ෂාවටත් එක්ක.</p>`)
      + card('Gamma Exposure', s.gex === 0 ? 'gray' : calm ? 'green' : 'amber', calm ? 'සන්සුන් පැත්තට' : 'හෙල්ලෙන පැත්තට', [['එකතුව (1% කට)', usd(s.gex)], ['Gamma flip මිල', price(s.flip)], ['ලොකුම call මිල (උඩ)', price(wall.call)], ['ලොකුම put මිල (යට)', price(wall.put)]],
        `<p class="tp-foot">${calm ? 'ලොකු market makers මිල නගිනකොට විකුණලා, බහිනකොට ගන්න ඉඩ තියෙනවා. ඒකෙන් මිල සන්සුන් වෙනවා.' : 'ලොකු market makers මිල යන පැත්තටම ගනුදෙනු කරන්න ඉඩ තියෙනවා. ඒකෙන් චලන ලොකු වෙනවා.'} ඔවුන් ළඟ තියෙන දේ කවුරුත් හරියටම දන්නේ නැහැ, මේක ඇස්තමේන්තුවක්.</p>`)
      + card('Unusual activity', d.hot.length ? 'amber' : 'gray', d.hot.length ? `${d.hot.length}ක්` : 'නැහැ', [], d.hot.length ? rows(['Option', 'පැය 24', 'තියෙන'], d.hot.map(x => [name(x), qty(x.v), qty(x.oi)])) + '<p class="tp-foot">අද වුණ ගනුදෙනු තියෙන ගාණෙන් බාගයකටත් වැඩි ඒවා. පැත්ත කියන්න බැහැ: හැම එකකටම ගත්ත කෙනෙකුයි විකුණපු කෙනෙකුයි ඉන්නවා.</p>' : '<p class="tp-foot">අද සාමාන්‍ය නැති volume එකක් නැහැ.</p>')
      + (d.big.length ? card('ලොකුම option trades', 'gray', `${clock(d.since)} සිට`, [], rows(['Option', 'පැත්ත', 'ගෙවපු ගාණ'], d.big.map(x => [name(x), x.buy ? 'ගත්තා' : 'වික්කා', usd(x.usd)]))) : '')
      + card('ඉවර වෙන දවස්', 'gray', `${list.length}ක්`, [], rows(['දවස', `ගාණ (${coin})`, 'Put÷Call', 'Max pain'], list.map(x => [day(x.e), qty(x.call + x.put), x.call ? (x.put / x.call).toFixed(2) : '-', price(x.pain)])))
      + say('<b>Test කරලා නැහැ:</b> පරණ options data නොමිලේ නැති නිසා මේවායින් win වැඩි වෙනවද කියන්න බැහැ. Max pain එකට මිල යනවා කියන එකත් සහතික නැහැ.', `Data: ${d.source}, ${clock(d.at)}. Trade ගන්න 4H card එක බලන්න.`)
  };
}

// ---- macro ----
// Only for this page. The list that holds signals back (events.js) stays as it was tested. bls.gov can move a date.
const MORE = ['2027-01-08T13:30Z', '2027-02-05T13:30Z', '2027-03-05T13:30Z', '2027-04-02T12:30Z', '2027-05-07T12:30Z', '2027-06-04T12:30Z', '2027-07-02T12:30Z'].map(t => ['Jobs (NFP)', t]).concat(['2027-05-12T12:30Z', '2027-06-10T12:30Z', '2027-07-14T12:30Z'].map(t => ['US CPI', t]));
export const upcoming = (now = Date.now(), n = 6) => [...EVENTS, ...MORE].map(([name, t]) => ({ name, t: Date.parse(t) })).filter(x => x.t > now).sort((a, b) => a.t - b.t).slice(0, n);
const WHAT = { FOMC: 'පොලිය තීරණය කරනවා', 'US CPI': 'බඩු මිල නැග්ගද', 'Jobs (NFP)': 'රැකියා වැඩි වුණාද' };
const left = ms => (ms >= 2 * DAY ? `දින ${Math.floor(ms / DAY)}යි` : ms >= 36e5 ? `පැය ${Math.floor(ms / 36e5)}යි` : `විනාඩි ${Math.max(1, Math.floor(ms / 6e4))}යි`);
export async function macroData() {
  const [d, k] = await Promise.all([json('/api/deep?kind=macro'), fetchCandles('BTCUSDT', '1D', 1000).catch(() => null)]);
  return { d, btc: k?.isLive && !k.isStale ? own(k.candles) : null };
}
export function macroPage(W, { d, btc }, now = Date.now()) {
  const M = d.months, n = M.length, col = k => M.map(x => x[k]), have = a => a.filter(v => v != null), last = k => M.findLast(x => x[k] != null), before = (k, x) => M.slice(0, M.indexOf(x)).findLast(q => q[k] != null);
  const mon = m => new Date(`${m}-15T00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }), rate = col('rate'), cpi = col('cpi'), jobs = col('jobs'), un = col('un');
  const both = have([...rate, ...cpi]), hi = Math.ceil(Math.max(2, ...both)), lo = Math.max(0, Math.floor(Math.min(...both)) - 1), top = lineChart(W, 190, rate, lo, hi, BL, [[hi, `${hi}%`], [(hi + lo) / 2, `${(hi + lo) / 2}%`], [lo, `${lo}%`], ...(lo < 2 && hi > 2 ? [[2, '2%', DN]] : [])]);
  // a missing month (the 2025 shutdown) is bridged with a thin line
  const join = (v, X, Y, c) => { const p = v.map((q, i) => [q, i]).filter(q => q[0] != null); return `<path d="${p.map(([q, i], j) => `${j ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(q).toFixed(1)}`).join('')}" style="fill:none;stroke:${c};stroke-width:2.4;stroke-linejoin:round"/>`; };
  const ends = [0.1, 0.5, 0.9].map(f => { const i = Math.floor(f * n); return tx(top.X(i), 206, mon(M[i].m), 'middle'); }).join('');
  let html = sub('පොලිය සහ බඩු මිල නැග්ම (CPI, අවුරුද්දකට %)') + svg(W, 210, top.g + join(cpi, top.X, top.Y, AM) + ends, 'පොලිය සහ CPI මාස 36');
  if (have(jobs).length > 5) {
    const m = Math.max(...have(jobs).map(Math.abs)), st = (W - AX - PADL) / n, Y = v => 50 - v / m * 42;
    html += sub('රැකියා වෙනස (NFP, දහස් ගණනින්)') + svg(W, 100, ln(PADL, 50, W - AX, 50, DIM) + tx(W - AX + 6, 13, `+${m}K`) + tx(W - AX + 6, 54, '0') + tx(W - AX + 6, 96, `-${m}K`) + jobs.map((v, i) => (v == null ? '' : `<rect x="${(PADL + st * (i + 0.16)).toFixed(1)}" y="${Math.min(50, Y(v)).toFixed(1)}" width="${(st * 0.68).toFixed(1)}" height="${Math.max(1, Math.abs(50 - Y(v))).toFixed(1)}" rx="1.5" style="fill:${v >= 0 ? UP : DN}"/>`)).join(''), 'රැකියා වෙනස මාස අනුව');
  }
  if (have(un).length > 5) { const a = have(un), h = Math.max(...a), l = Math.min(...a), u = lineChart(W, 72, un.map(() => null), l - 0.1, h + 0.1, BL, [[h, `${h}%`], [l, `${l}%`]]); html += sub('රැකියා නැති අය (%)') + svg(W, 72, u.g + join(un, u.X, u.Y, BL), 'රැකියා විරහිත ප්‍රතිශතය'); }
  const mv = d.moves || [], m1 = mv.at(-1), same = m1 ? mv.slice().reverse().findIndex(x => Math.sign(x.by) !== Math.sign(m1.by)) : 0, run = same < 0 ? mv.length : same, age = m1 ? (now - Date.parse(m1.d)) / DAY : 999;
  const tone = !d.rate ? ['gray', 'data නැහැ'] : age > 200 ? ['gray', 'වෙනසක් නැහැ'] : m1.by > 0 ? ['red', 'පොලිය නගිනවා'] : ['green', 'පොලිය බහිනවා'];
  const c1 = last('cpi'), c0 = c1 && before('cpi', c1), j1 = last('jobs'), u1 = last('un'), next = upcoming(now), y = d.y10;
  // BTC around the Fed: the last closed days, measured now
  const fed = ['2025-01-29', '2025-03-19', '2025-05-07', '2025-06-18', '2025-07-30', '2025-09-17', '2025-10-29', '2025-12-10', '2026-01-28', '2026-03-18', '2026-04-29', '2026-06-17', '2026-07-29', '2026-09-16', '2026-10-28', ...EVENTS.filter(e => e[0] === 'FOMC').map(e => e[1].slice(0, 10))];
  const after = (btc || []).flatMap((x, i) => { const f = fed.includes(new Date(x.t).toISOString().slice(0, 10)), z = btc[i + 1]; return f && z && z.t + DAY <= now ? [z.c / x.o - 1] : []; }), ups = after.filter(v => v > 0).length, avg = after.reduce((a, v) => a + Math.abs(v), 0) / (after.length || 1);
  return {
    head: ['US economy · මාස 36', d.rate ? `${d.rate.lo == null ? '' : `${d.rate.lo.toFixed(2)}–`}${d.rate.hi.toFixed(2)}%` : 'data නැහැ'],
    chart: block(html, i => `<span><b>${mon(M[i].m)}</b></span><span>පොලිය <b>${pc0(M[i].rate, 2)}</b> · CPI <b>${pc0(M[i].cpi, 1)}</b> · NFP <b>${M[i].jobs == null ? '-' : `${M[i].jobs > 0 ? '+' : ''}${M[i].jobs}K`}</b> · රැකියා නැති <b>${pc0(M[i].un, 1)}</b></span>`, n, key(BL, 'පොලිය (Fed)') + key(AM, 'CPI') + key(DN, 'Fed එකේ CPI ඉලක්කය 2%')),
    after: card('දැන් තත්ත්වය', tone[0], tone[1], [
      ['Fed පොලිය', d.rate ? `${d.rate.lo == null ? '' : `${d.rate.lo.toFixed(2)} – `}${d.rate.hi.toFixed(2)}%` : 'data නැහැ'], ...(m1 ? [['අන්තිම වෙනස', `${m1.by > 0 ? '+' : '−'}${Math.abs(m1.by)}% · ${m1.d}${run > 1 ? ` (දිගටම ${run}ක්)` : ''}`]] : []),
      ...(c1 ? [[`CPI (${mon(c1.m)})`, `${c1.cpi.toFixed(1)}%${c0 ? ` · කලින් ${c0.cpi.toFixed(1)}%` : ''}`]] : []), ...(j1 ? [[`රැකියා (${mon(j1.m)})`, `${j1.jobs > 0 ? '+' : ''}${j1.jobs}K`]] : []), ...(u1 ? [['රැකියා නැති අය', pc0(u1.un, 1)]] : []),
      ...(d.ecb != null ? [['යුරෝපයේ පොලිය (ECB)', `${d.ecb}%`]] : []), ...(y ? [['US අවුරුදු 10 පොලිය', `${y.now.toFixed(2)}% · මාසෙකට කලින් ${y.was.toFixed(2)}%`]] : [])])
      + card('ඊළඟ දවස්', next[0] && next[0].t - now < DAY ? 'red' : 'gray', next[0] ? left(next[0].t - now) : 'නැහැ', [], next.length ? `<div class="dp-ev">${next.map(x => `<div><b>${x.name}</b><span>${WHAT[x.name]}</span><span>${clock(x.t)}</span></div>`).join('')}</div><p class="tp-foot">ලංකාවේ වෙලාවෙන්. දවස් වෙනස් වෙන්න පුළුවන්. මේ වෙලාවල් ළඟ අලුත් trade එකක් ගන්න එපා.</p>` : '<p class="tp-foot">දවස් list එක ඉවරයි. Update කරන්න ඕන.</p>')
      + card('Crypto වලට බලපාන හැටි', 'gray', 'සාමාන්‍ය රටාව', [['පොලිය නැග්ගොත්', '▼ අමාරුයි'], ['පොලිය බැස්සොත්', '▲ හොඳයි'], ['CPI හිතුවට වඩා වැඩි නම්', '▼ පොලිය නගින්න ඉඩ'], ['CPI හිතුවට වඩා අඩු නම්', '▲ පොලිය බහින්න ඉඩ'], ['රැකියා ගොඩක් වැඩි නම්', '▼ පොලිය නගින්න ඉඩ']], '<p class="tp-foot">හැම පාරම මෙහෙම වෙන්නේ නැහැ. මිල යන්නේ ඇත්ත ගාණට නෙවෙයි, හිතුවට වඩා වෙනස් වුණ ගාණට.</p>')
      + say(`<b>BTC සහ FOMC:</b> ${after.length >= 5 ? `පහුගිය FOMC ${after.length}න් ${ups}ක් පස්සේ දවස වෙනකොට BTC උඩින්, ${after.length - ups}ක් පහළින්. සාමාන්‍ය වෙනස ±${(avg * 100).toFixed(1)}%. ` : ''}FOMC එන 4H candle එක 1.8% ක් හෙල්ලෙනවා, වෙන බදාදා වල 1.3% (මැද ගාණ, 2025–26, FOMC 15). ඒ නිසා පැත්ත කියන්න බැහැ, හෙල්ලෙන එක විතරයි.`, (d.saved ? `⚠ අලුත් data source එකක් දැන් වැඩ නැහැ. සමහර ගාණ ${d.saved} දවසේ ඒවා. ` : '') + 'Data: BLS, <a href="https://fred.stlouisfed.org" target="_blank" rel="noopener">FRED (St. Louis Fed)</a>, New York Fed. CPI සහ රැකියා මාසෙකට පාරයි අලුත් වෙන්නේ. Trade ගන්න 4H card එක බලන්න.')
  };
}

// ---- quants ----
async function books() {
  const urls = [`https://data-api.binance.vision/api/v3/ticker/bookTicker?symbols=${encodeURIComponent(JSON.stringify(COINS.map(c => `${c}USDT`)))}`, 'https://api.bybit.com/v5/market/tickers?category=linear'];
  for (const u of urls) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(8000) }), j = r.ok ? await r.json() : [], l = spreadRows(j.result?.list || j, COINS);
      if (l.length >= 10) return l;
    } catch (_) { /* the next exchange */ }
  }
  return null;
}
let done = null;
export async function quantData() {
  const [q, book] = await Promise.all([loadMarket().catch(() => null), books()]);
  if (!q) return book && { pairs: null, moves: [], check: null, book };      // the other two views still work
  if (done?.t !== q.t) done = { t: q.t, pairs: pairsNow(q.m, q.t), moves: movesNow(q.m, q.t), check: moveCheck(q.m, q.t) };
  return { ...q, ...done, book };
}
const VIEWS = [['pairs', 'Stat Arb'], ['ml', 'ML'], ['hft', 'HFT'], ['test', 'Backtest']];
export function quantPage(W, data) {
  const top = seg('view', VIEWS), v = VIEWS.some(x => x[0] === pick.view) ? pick.view : 'pairs', r = { pairs: pairsView, ml: mlView, hft: hftView, test: testView }[v](W, data);
  return { ...r, chart: { ...r.chart, top } };
}
const WAIT = '<section class="chart-card"><p class="tp-foot m5-wait">⚠ Coins 20 එකේ candles මදි. ටිකකින් ආයෙ බලනවා.</p></section>';
function pairsView(W, { m, t, pairs }) {
  if (!pairs) return { head: ['Coins 20 · 4H', '-'], chart: { html: WAIT }, after: '' };
  const [a, b] = pick.pair.split('-'), cur = pairs.find(p => p.a === a && p.b === b) || pairs[0], f = PAIR_TEST.first, s = PAIR_TEST.second;
  const test = say(`<b>පරණ test (coins 20, 4H):</b> 2023–24 trades ${f[0].toLocaleString('en-US')}න් win ${f[1]}%, එකකට +${f[2]}%. 2025–26 trades ${s[0].toLocaleString('en-US')}න් win ${s[1]}%, එකකට <b class="down">−${Math.abs(s[2])}%</b> (වියදම් 0.3% එක්ක).`, 'Win වැඩි වුණත් පාඩුයි: දිනන ඒවා පොඩියි, පැරදෙන ඒවා ලොකුයි. ඒ නිසා මේකෙන් Entry දෙන්නේ නැහැ, ඉගෙන ගන්න විතරයි.');
  if (!cur) return { head: ['Coins 20 · 4H', 'නැහැ'], chart: { html: '<section class="chart-card"><p class="tp-foot">දැන් එකට යන coins ජෝඩුවක් නැහැ.</p></section>' }, after: test };
  let N = 120, p; while (!(p = pairAt(m, t, cur.a, cur.b, N)) && N > 1) N--;      // a short or broken history shows the part that is there
  if (!p) return { head: ['Coins 20 · 4H', '-'], chart: { html: WAIT }, after: test };
  const hi = Math.max(3, ...p.list.map(Math.abs)) * 1.05, c = lineChart(W, 220, p.list, -hi, hi, BL, [[2, '+2', DN], [0, '0'], [-2, '−2', DN]]), k = m[p.a].k, i0 = m[p.a].at.get(t) - N + 1;
  const far = Math.abs(p.z) >= PAIR.far, up = p.z > 0 ? p.a : p.b, dn = p.z > 0 ? p.b : p.a, zone = `<rect x="${PADL}" y="${c.Y(hi).toFixed(1)}" width="${W - AX - PADL}" height="${(c.Y(2) - c.Y(hi)).toFixed(1)}" style="fill:${DN};opacity:.1"/><rect x="${PADL}" y="${c.Y(-2).toFixed(1)}" width="${W - AX - PADL}" height="${(c.Y(-hi) - c.Y(-2)).toFixed(1)}" style="fill:${DN};opacity:.1"/>`;
  return {
    head: [`${p.a} / ${p.b} · 4H`, `Z ${p.z.toFixed(1)}`],
    chart: block(sub(`${p.a} සහ ${p.b} අතර දුර (0 = සාමාන්‍ය)`) + svg(W, 220, zone + c.g + `<circle cx="${c.X(N - 1).toFixed(1)}" cy="${c.Y(p.z).toFixed(1)}" r="5" style="fill:${BL};stroke:var(--card);stroke-width:2"/>`, `${p.a} සහ ${p.b} z-score`), i => `<span>${clock(k[i0 + i].t)}</span><span>${p.a} <b>${formatPrice(k[i0 + i].c)}</b> · Z <b>${p.list[i].toFixed(2)}</b></span>`, N),
    after: card(`${p.a} සහ ${p.b}`, far ? 'amber' : 'gray', far ? 'දුරස් වෙලා' : 'සාමාන්‍යයි', [['එකට යන ප්‍රමාණය', `${Math.round(p.corr * 100)}%`], ['සාමාන්‍යයට වඩා ඉහළ', up], ['සාමාන්‍යයට වඩා පහළ', dn]], '<p class="tp-foot">එකට යන coins දෙකක් දුරස් වුණාම, ආපහු ළං වෙයි කියලා බලාගෙන එකක් SHORT කරලා අනික LONG කරන එක තමයි Statistical Arbitrage. ළං නොවී ඉන්නත් පුළුවන්.</p>')
      + `<section class="card"><div class="card-title-row"><div class="card-title">වැඩියෙන්ම දුරස් වෙච්ච ජෝඩු</div><span class="badge badge-gray">${pairs.length}න්</span></div>${pairs.slice(0, 8).map(q => `<button type="button" class="m5-hit m5-hit3" data-m5-set="pair:${q.a}-${q.b}"><b>${q.a} / ${q.b}</b><span>එකට යන ප්‍රමාණය ${Math.round(q.corr * 100)}%</span><span>Z ${q.z.toFixed(1)}</span></button>`).join('')}</section>` + test
  };
}
function mlView(W, { moves, check }) {
  if (!moves.length) return { head: ['ඊළඟ පැය 24', '-'], chart: { html: WAIT }, after: '' };
  const R = 30, H = moves.length * R + 26, max = Math.max(...moves.map(x => x.hi)), X = v => 60 + v / max * (W - 60 - 70), C = { 1: AM, 0: BL, '-1': DIM }, name = { 1: 'ලොකු', 0: 'සාමාන්‍ය', '-1': 'නිහඬ' }, big = moves.filter(x => sizeOf(x.rel) > 0), low = moves.filter(x => sizeOf(x.rel) < 0), all = moves.length;
  const g = [0, 0.5, 1].map(f => ln(X(max * f), 4, X(max * f), H - 22, 'var(--border)') + tx(X(max * f), H - 7, `${(max * f).toFixed(0)}%`, f ? 'middle' : 'start')).join('') + moves.map((q, i) => { const y = 6 + i * R + R / 2, s = sizeOf(q.rel); return `<g><title>${q.coin} ${q.guess.toFixed(1)}%</title>${tx(12, y + 4, q.coin, 'start', 'var(--text)', 12.5)}<rect x="${X(q.lo).toFixed(1)}" y="${y - 6}" width="${(X(q.hi) - X(q.lo)).toFixed(1)}" height="12" rx="4" style="fill:${C[s]};opacity:.32"/>${ln(X(q.usual), y - 9, X(q.usual), y + 9, 'var(--text)', 1.5)}<circle cx="${X(q.guess).toFixed(1)}" cy="${y}" r="5" style="fill:${C[s]};stroke:var(--card);stroke-width:1.5"/>${tx(W - 10, y + 4, `${q.guess.toFixed(1)}%`, 'end', 'var(--text)', 12)}</g>`; }).join('');
  const btc = moves.find(x => x.coin === 'BTC'), state = big.length > all / 2 ? ['amber', 'ලොකු දවසක්'] : low.length > all / 2 ? ['gray', 'නිහඬ දවසක්'] : ['green', 'සාමාන්‍ය දවසක්'];
  return {
    head: ['ඊළඟ පැය 24 · BTC', btc ? `${btc.guess.toFixed(1)}%` : '-'],
    chart: { html: `<section class="chart-card">${sub('මිල කොච්චර හෙල්ලෙයිද: පහළම තැන සිට ඉහළම තැනට (%)')}${svg(W, H, g, moves.map(q => `${q.coin} ${q.guess.toFixed(1)}%`).join(', '), false)}<div class="chart-legend">${key(AM, 'ලොකු')}${key(BL, 'සාමාන්‍ය')}${key(DIM, 'නිහඬ')}<span class="legend-item">| = සාමාන්‍ය දවසක ගාණ</span></div></section>` },
    after: card('Model එක කියන දේ', state[0], state[1], [['ලොකු චලනයක් එන්න ඉඩ', big.length ? big.map(x => x.coin).join(', ') : 'නැහැ'], ['නිහඬව ඉන්න ඉඩ', low.length ? low.map(x => x.coin).join(', ') : 'නැහැ'], ...(btc ? [['BTC', `${btc.lo.toFixed(1)}% – ${btc.hi.toFixed(1)}% (${name[sizeOf(btc.rel)]})`]] : []), ...(check ? [[`අන්තිම දින ${check.days} හරි ගිය ගාණ`, `${check.right.toFixed(0)}%`]] : [])], '<p class="tp-foot">ලොකු දවසක් නම් position එක පොඩි කරන්න, SL එක ළඟට දාන්න එපා. පැහැදිලි තීරුව ඇතුළේ මිල ඉන්න ඉඩ 80% යි.</p>')
      + say(`<b>Test (2025–26, model එක කලින් දැකපු නැති data):</b> "සාමාන්‍යයට වඩා වැඩිද අඩුද" කියන එක ${ML_TEST.right}% ක් හරි. ඊයේ වගේම කියලා හිතුවොත් ${ML_TEST.simple}%. "ලොකු" හරි "නිහඬ" හරි කිව්ව වෙලාවට ${ML_TEST.big}%.`, `<b>උඩටද පහළටද</b> කියන එකත් test කළා: ${ML_TEST.side}% යි. ඒ කියන්නේ කාසියක් උඩ දානවා වගේ. ඒ නිසා ඒක මෙතන පෙන්නන්නේ නැහැ.`)
  };
}
function hftView(W, { book }) {
  const why = card('ඇයි අපිට HFT කරන්න බැරි', 'red', 'Fee එක ලොකුයි', [['එක trade එකක fee (ඇතුල් වීම + පිටවීම)', `${FEE}%`], ['දවසකට trades 20ක් නම් fee විතරක්', `${(FEE * 20).toFixed(1)}%`], ['දවසකට trades 100ක් නම්', `${(FEE * 100).toFixed(0)}%`]], '<p class="tp-foot">HFT companies exchange එක ළඟම servers තියාගෙන, තත්පරෙන් දාහකටත් අඩු වෙලාවකින්, fee නැති තරම් අඩුවට trade කරනවා. Site එකකින් ඒක කරන්න බැහැ. ගාණ පොසිෂන් එකේ ලොකු කමෙන්.</p>') + say('<b>මේකෙන් ගන්න දේ:</b> spread එක පොඩි coins (list එකේ උඩ ඒවා) trade කරන්න ලාබයි. Trades අඩු කරන තරමට fees අඩුයි.', 'මේ page එකෙන් Entry දෙන්නේ නැහැ.');
  if (!book) return { head: ['Spread · live', '-'], chart: { html: '<section class="chart-card"><p class="tp-foot">⚠ Live spread data ආවේ නැහැ.</p></section>' }, after: why };
  const R = 26, H = book.length * R + 30, max = Math.max(FEE * 1.1, book.at(-1).s), X = v => 60 + v / max * (W - 60 - 74), g = book.map((q, i) => { const y = 24 + i * R; return `${tx(12, y + 14, q.coin, 'start', 'var(--text)', 12.5)}<rect x="60" y="${y + 3}" width="${Math.max(2, X(q.s) - 60).toFixed(1)}" height="15" rx="3" style="fill:${BL}"/>${tx(W - 10, y + 14, `${q.s < 0.001 ? '<0.001' : q.s.toFixed(3)}%`, 'end', 'var(--text)', 12)}`; }).join('') + ln(X(FEE), 20, X(FEE), H - 4, DN, 2, '4 4') + tx(X(FEE) - 4, 13, `Fee ${FEE}%`, 'end', DN);
  return { head: ['BTC spread · live', `${book.find(x => x.coin === 'BTC')?.s.toFixed(4) ?? '-'}%`], chart: { html: `<section class="chart-card">${sub('ගන්න මිල සහ විකුණන මිල අතර පරතරය (spread)')}${svg(W, H, g, book.map(q => `${q.coin} ${q.s.toFixed(4)}%`).join(', ').replace(/</g, ''), false)}</section>` }, after: why };
}
const testView = () => ({
  head: ['4H rule · Coins 20', 'win 53%'],
  chart: { html: `<section class="chart-card">${sub('නීතියක් ඇත්ත සල්ලි දාන්න කලින් පරණ data එක්ක බලන එක')}<div class="dp-go"><button type="button" data-m5-go="backtest">Backtester එක අරින්න ›</button><button type="button" data-m5-go="results">Signals වල ඇත්ත ප්‍රතිඵල ›</button></div></section>` },
  after: card('Site එකේ test කරපු දේවල්', 'gray', '2023–2026', [['4H breakout (ඔක්කොම)', 'win 53% · +0.04R'], ['🏆 (⭐ + 3/3 steps)', 'win 57.7%'], ['Pairs trading 2025–26', `win ${PAIR_TEST.second[1]}% · පාඩුයි`], ['ML: පැත්ත', `${ML_TEST.side}% · වැඩක් නැහැ`], ['ML: හෙල්ලෙන ප්‍රමාණය', `${ML_TEST.right}% හරි`]], '<p class="tp-foot">හොඳ test එකක නීති තුනක්: fees එකතු කරන්න, නීතිය හදපු data එකෙන් ලකුණු දෙන්න එපා, trades සියයකටවත් වඩා බලන්න.</p>') + say('පරණ ප්‍රතිඵල හොඳ වුණා කියලා ඉස්සරහට ලාභ සහතික නැහැ.')
});

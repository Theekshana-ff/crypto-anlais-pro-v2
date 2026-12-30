// The words and the small chart for 🔍 "what happened in this candle" and 🕰 "moments that looked like now" (past.js).
import { formatPrice as f } from './coins.js';
import { extra, sized } from './chartdata.js';
import { AFTER, LEN, twins } from './past.js';
import { BL, clock, DIM, DN, LINE, ln, svg, tx, UP } from './m5kit.js';

const pc = v => `${v >= 0 ? '+' : ''}${v.toFixed(Math.abs(v) < 10 ? 2 : 1)}%`, x1 = v => `${v.toFixed(1)}x`;
const mateName = pair => (pair === 'BTCUSDT' ? 'ETH' : 'BTC');
export const mateOf = (pair, tf, ready) => extra(`${mateName(pair)}USDT`, tf, ready).k;

export function candleHtml(r, pair, tf) {
  const wrap = s => `<div class="id-short lv-zone"><button type="button" data-lv-close aria-label="වහන්න">✕</button>${s}</div>`;
  if (!r) return wrap('<p>මේ candle එක පරණ වැඩියි. තව ටිකක් දකුණු පැත්තේ එකක් ඔබන්න.</p>');
  const L = [], add = (i, s) => L.push(`<p>${i} ${s}</p>`), up = r.d >= 0, m = r.mate, who = mateName(pair), l = r.level, lv = l && `${clock(l.t)} හැදුණු ${l.s > 0 ? 'high' : 'low'} එක (<b>${f(l.p)}</b>)`;
  for (const n of r.news) add('📰', `<b>${n}</b> එක තිබුණේ මේ candle එක ඇතුළේ.`);
  if (m) add('🔗', m.same ? `${who} එකත් එක්කම ගියා (<b>${pc(m.move)}</b>).${r.big ? ' Market එකම ගිය ගමනක්.' : ''}` : m.still && r.big ? `${who} එක වැඩිය හෙල්ලුණේ නැහැ (${pc(m.move)}). මේ coin එකේම ගමනක්.` : `${who} එක ඒ වෙලාවේ: ${pc(m.move)}.`);
  if (r.vol !== null) add('📊', r.vol >= 1.8 ? `Volume එක සාමාන්‍යයෙන් <b>${x1(r.vol)}</b>. ගොඩක් අය ගනුදෙනු කරලා.` : r.vol < 0.7 ? `Volume අඩුයි (සාමාන්‍යයෙන් ${x1(r.vol)}).` : r.vol >= 1.3 ? `Volume ටිකක් වැඩියි (සාමාන්‍යයෙන් ${x1(r.vol)}).` : `Volume සාමාන්‍යයි (${x1(r.vol)}).`);
  if (l) add('🎯', l.held ? `${lv} පහු කළා, ඒත් ආපහු ${l.s > 0 ? 'යටින්' : 'උඩින්'} close වුණා.` : `${lv} කඩාගෙන ${l.s > 0 ? 'උඩින්' : 'යටින්'} close වුණා.`);
  if (r.wick) add('🕯', r.wick > 0 ? 'උඩ දිග wick එකක්: නැග්ගා, ඒත් ආපහු තල්ලු කළා.' : 'යට දිග wick එකක්: බැස්සා, ඒත් ආපහු ඇද්දා.');
  const best = !r.big ? 'විශේෂ දෙයක් නැති සාමාන්‍ය candle එකක්.' : r.news.length ? `ලොකුම ඉඟිය news එක: ${r.news.join(', ')}.` : m?.same ? `ලොකුම ඉඟිය market එක: ${who} එකත් එකම පැත්තට ගියා.` : l && !l.held ? 'ලොකුම ඉඟිය level එක කැඩුණු එක.' : l ? 'ලොකුම ඉඟිය level එකෙන් ආපහු හැරුණු එක.' : r.vol >= 1.8 ? 'ලොකුම ඉඟිය volume එක.' : 'පැහැදිලි හේතුවක් මේ data වල නැහැ.';
  return wrap(`<span class="badge badge-${up ? 'green' : 'red'}">🔍 ${up ? '▲' : '▼'} ${pc(r.move)}</span> <span class="wy-t">${tf} · ${clock(r.t)}</span><p><b>${best}</b> තරම: සාමාන්‍යයෙන් ${x1(r.size)}.</p>${L.join('')}${r.after === null ? '' : `<p>⏩ ඊළඟ candles 5න්: <b>${pc(r.after)}</b></p>`}<small>එකම වෙලාවේ වුණු දේවල් විතරයි, හේතුව කියලා ඔප්පු වෙලා නැහැ. News වලින් දන්නේ Fed දින, සහ 2026 දෙසැම්බර් ඉඳන් CPI දින විතරයි.</small>`);
}

const kept = new Map();
function find(id, k) { const sign = `${k.at(-1).t}|${k.at(-1).c}|${k.length}`, was = kept.get(id); if (was?.sign === sign) return was.v; const v = twins(k); kept.set(id, { sign, v }); if (kept.size > 20) kept.delete(kept.keys().next().value); return v; }
export function pastHtml(width, { pair, tf, mul = 1 }, own, ready) {
  const box = s => `<div class="id-short py"><b>🕰 කලින් මේ වගේ වුණාම · ${tf}</b>${s}</div>`, end = own.at(-1).t, q = extra(pair, tf, ready, end, 1000), k = sized(q.k, mul)?.filter(x => x.t <= end);
  if (!k?.length || k.at(-1).t !== end) return box(`<p>${q.first ? 'පරණ candles එනවා…' : 'පරණ candles තාම ආවේ නැහැ.'}</p>`);
  const v = find(`${pair}|${tf}|${mul}`, k); if (!v) return box('<p>මේ coin එකේ පරණ candles මදි.</p>');
  const n = v.list.length; if (n < 4) return box(`<p>සමාන තැන් ${n ? `${n}ක් විතරයි` : 'එකක්වත් නැහැ'}. ඒකෙන් කිසි දෙයක් කියන්න බැහැ.</p>`);
  return box(`${width >= 200 ? picture(Math.floor(width) - 30, k, v) : ''}<p>දැන් candles ${LEN} හැඩයට සමාන පරණ තැන් <b>${n}</b>ක්. ඊට candles ${AFTER}කට පස්සේ:</p><p class="py-n"><span class="up">▲ උඩ <b>${v.up}</b></span><span class="down">▼ පහළ <b>${v.down}</b></span><span>මැද ගමන <b>${pc(v.mid)}</b></span></p><p>මේ coin එකේ ඕනම වෙලාවක උඩට ගිය වාර: ${v.usual.toFixed(0)}%. සමානම තැන්: ${v.list.slice(0, 3).map(p => `${clock(p.t)} (${pc(p.move)})`).join(', ')}.</p><small>${TWIN_TEST} පරණ දේවල් විතරයි, ඊළඟට වෙන දේ නෙවෙයි. Entry එක 4H card එකෙන්.</small>`);
}
// measured on 4H candles of 20 coins over 4 years
export const TWIN_TEST = 'පරණ test (4H, coins 20, අවුරුදු 4): වැඩි පැත්ත හරි ගියේ 53.6%, අහම්බෙන් 50%. Trade එකකට ඒක මදි.';
export function picture(W, k, v, H = 190) {
  const n = k.length, base = k[n - 1].c, now = k.slice(-LEN).map(x => (x.c / base - 1) * 100), roads = v.list.map(p => Array.from({ length: AFTER + 1 }, (_, q) => (k[p.i + q].c / k[p.i].c - 1) * 100));
  const mid = Array.from({ length: AFTER + 1 }, (_, q) => { const s = roads.map(r => r[q]).sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; });
  const all = [...now, ...roads.flat()], hi = Math.max(...all), lo = Math.min(...all), pad = (hi - lo) * 0.08 || 1, right = W - 46, X = i => 6 + (right - 12) * i / (LEN - 1 + AFTER), Y = p => 8 + (hi + pad - p) / (hi - lo + 2 * pad) * (H - 30), z = X(LEN - 1);
  const path = (a, from, c, w, o = 1, dash = '') => `<path d="M${a.map((p, i) => `${X(from + i).toFixed(1)} ${Y(p).toFixed(1)}`).join('L')}" style="fill:none;stroke:${c};stroke-width:${w};stroke-linejoin:round;opacity:${o}"${dash && ` stroke-dasharray="${dash}"`}/>`;
  let g = `<rect x="${z.toFixed(1)}" y="0" width="${(right - z).toFixed(1)}" height="${H - 18}" style="fill:${DIM};opacity:.1"/>` + ln(6, Y(0), right, Y(0), LINE) + ln(z, 0, z, H - 18, DIM, 1, '3 3');
  for (const p of [hi, lo]) if (Math.abs(Y(p) - Y(0)) > 16) g += tx(right + 4, Y(p) + 4, `${p >= 0 ? '+' : ''}${p.toFixed(1)}%`);
  g += tx(right + 4, Y(0) + 4, 'දැන්');
  for (const r of roads) g += path(r, LEN - 1, r.at(-1) >= 0 ? UP : DN, 1.4, 0.5);
  g += path(now, 0, BL, 2.6) + path(mid, LEN - 1, 'var(--text)', 2.6, 1, '5 4');
  g += tx((X(0) + z) / 2, H - 4, 'දැන් හැඩය', 'middle') + tx((z + right) / 2, H - 4, 'පරණ තැන් වල ඊළඟට', 'middle');
  return svg(W, H, g, 'සමාන පරණ තැන් වලට පස්සේ වුණු දේ', false);
}

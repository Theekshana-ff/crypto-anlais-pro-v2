// The 🎯 Levels and 🎓 Learn buttons under every candle chart. Levels: graded zones, zones of bigger timeframes, turned zones, patterns.
// Learn: a replay that explains what forms candle by candle, and the story of a zone that is tapped. Everything is off until someone turns it on.
import { formatPrice as f } from './coins.js';
import { extra, closedBy, rowFor, sized } from './chartdata.js';
import { readChart } from './idea.js';
import { candleFacts, fakes } from './past.js';
import { candleHtml, mateOf, pastHtml } from './pastview.js';
import { atrOf, graded, newest, pattern, turned, UPPER } from './levels.js';
import { BL, block, candleChart, clock, DIM, DN, ln, ohlc, setAhead, SOLID, svg, tag, tx, UP, VIO, wide } from './m5kit.js';

const KEY = 'ca_levels', on = { lv: 0, abc: 1, c: 0, big: 1, turn: 1, pat: 1, fake: 1, ln: 0, why: 1, past: 1, tap: 1, rep: 1 };
try { const was = JSON.parse(localStorage.getItem(KEY)) || {}; for (const k in on) if (k in was) on[k] = was[k] ? 1 : 0; } catch (_) { /* private mode */ }
const MAIN = { lv: ['🎯', 'Levels'], ln: ['🎓', 'Learn'] };
const CHIPS = { lv: [['abc', 'A / B zones'], ['c', 'C zones'], ['big', 'ලොකු TF'], ['turn', 'Breaker / iFVG'], ['pat', 'Patterns'], ['fake', 'බොරු breakout']], ln: [['why', '🔍 මොකද වුණේ?'], ['past', '🕰 කලින් වගේ'], ['tap', '👆 Zone විස්තරේ'], ['rep', '▶ Replay']] };
export const learnButtons = () => Object.entries(MAIN).map(([k, [i, s]]) => `<button type="button" class="id-btn" data-lv="${k}" aria-pressed="${!!on[k]}">${i} ${s} <b>${on[k] ? 'ON' : 'OFF'}</b></button>`).join('');
export const headerButtons = () => Object.entries(MAIN).map(([k, [i, s]]) => `<button type="button" class="ca-hdr-btn id-hdr" data-lv="${k}" aria-pressed="${!!on[k]}" title="${s}" aria-label="${s} on or off">${i}<b hidden></b></button>`).join('');
const chips = () => Object.keys(MAIN).filter(k => on[k]).map(k => `<div class="lv-chips" role="group" aria-label="${MAIN[k][1]}"><span>${MAIN[k][0]}</span>${CHIPS[k].map(([v, s]) => `<button type="button" data-lv="${v}" aria-pressed="${!!on[v]}">${s}</button>`).join('')}</div>`).join('');

// ---- what is there right now ----
const HUE = { up: '#15803d', dn: '#c81e1e', first: '#2563eb', second: '#7c3aed', brk: '#c2410c', inv: '#0f766e', pat: '#be185d', fake: '#a16207' }, GRADE = { A: '#15803d', B: '#2563eb', C: '#6b7280' };
let sel = null;      // what was tapped: { id, z: zone } or { id, k: time of the candle }
const kept = new Map();
export function levelsFor({ pair, tf, mul = 1 }, own, r, ready) {
  const end = own.at(-1), bigs = (UPPER[tf] || []).map(t => ({ t, q: on.lv && on.big ? extra(pair, t, ready) : null }));
  const id = `${pair}|${tf}|${mul}`, sign = [end.t, end.c, own.length, r ? r.up.length + r.down.length : -1, ...bigs.map(b => b.q?.k?.at(-1).t || 0)].join('|'), was = kept.get(id);
  if (was?.sign === sign) return was.v;
  const p = end.c, big = [];
  bigs.forEach(({ t, q }, i) => {
    const k = closedBy(sized(q?.k, mul), own), b = k?.length >= 60 ? readChart(k) : null; if (!b) return;
    for (const [L, d] of [[b.up, -1], [b.down, 1]]) {      // the nearest one on each side that price has not passed since
      const z = L.find(x => !x.why.every(w => /level/.test(w)) && (d < 0 ? x.hi > p : x.lo < p)); if (z) big.push({ ...z, d, kind: 'big', tf: t, hue: i ? 'second' : 'first' });
    }
  });
  const atr = atrOf(own), v = { id: `${pair}|${tf}`, t: end.t, own, atr, p, zones: r ? graded(r) : [], big, turn: turned(own, atr), pat: pattern(own, atr), fake: fakes(own, atr), waiting: bigs.some(b => b.q?.first) };
  kept.set(id, { sign, v }); if (kept.size > 40) kept.delete(kept.keys().next().value);
  return v;
}
// the graded zones that are drawn: two on each side; a zone that is there as a bigger one already is left out; with only "Zone විස්තරේ" on, the nearest on each side, so there is something to tap
const drawn = v => { const same = z => on.big && v.big.some(b => Math.abs(b.lo - z.lo) + Math.abs(b.hi - z.hi) < v.atr * 0.1), L = on.lv ? v.zones.filter(z => (z.q === 'C' ? on.c : on.abc) && !same(z)) : on.ln && on.tap ? v.zones : [], n = on.lv ? 2 : 1; return [-1, 1].flatMap(d => L.filter(z => z.d === d).slice(0, n)); };

// ---- drawing: a list of shapes, painted on a canvas or as svg ----
// X(0) is the last closed candle. all numbers in pixels of the chart; u: pixels per screen pixel; taken: heights of names that are already there
export function shapes(l, { X, Y, left = 0, right, top = 0, bottom, u = 1, nameX = 2 }, size, taken = []) {
  const v = l.lv, out = [], n = v.own.length, at = i => X(i - n + 1), idx = t => { const i = v.own.findIndex(x => x.t >= t); return i < 0 ? 0 : i; };
  const cut = x => Math.max(left, Math.min(right, x)), names = taken, hit = (x0, x1, y0, y1, z) => l.hits.push({ x0: x0 / u, x1: x1 / u, y0: y0 / u, y1: y1 / u, z });
  const rect = (x0, x1, a, b, c, o) => { const y0 = Math.max(top, Y(b)), y1 = Math.min(bottom, Math.max(Y(a), Y(b) + 3 * u)); if (y1 <= y0 || x1 <= x0) return null; out.push({ k: 'box', x: x0, y: y0, w: x1 - x0, h: y1 - y0, c, o }); return [y0, y1]; };
  const name = (s, x, y, c, dir = -1) => {      // the nearest free height, then away from the box
    const w = size(s) + 10 * u, ok = q => q > top + 9 * u && q < bottom - 9 * u && names.every(t => Math.abs(t - q) >= 18 * u);
    y = Math.max(top + 10 * u, Math.min(bottom - 10 * u, y));
    for (let d = 0; d < 70 * u; d += 2 * u) { const q = [y + dir * d, y - dir * d].find(ok); if (q !== undefined) { names.push(q); out.push({ k: 'tag', x: Math.max(left + nameX * u, Math.min(right - w - 26 * u, x)), y: q, w, s, c }); return; } }
  };
  const zone = (z, c, o, from) => { const x0 = cut(from), y = rect(x0, right, z.lo, z.hi, c, o); if (y) hit(x0, right, y[0], y[1], z); return y; };
  if (on.lv && on.big) for (const z of v.big) {
    const y = zone(z, HUE[z.hue], 0.15, left), s = `${z.tf} ${z.why[0]}`;
    if (y) { for (const [q, e] of [[Y(z.hi), y[0]], [Y(z.lo), y[1]]]) if (Math.abs(q - e) < 1) out.push({ k: 'line', a: [left, q], b: [right, q], c: HUE[z.hue], w: 1.2 }); name(s, left, z.d < 0 ? y[0] - 10 * u : y[1] + 10 * u, HUE[z.hue], z.d < 0 ? -1 : 1); }
    else name(`${z.d < 0 ? '▲' : '▼'} ${s} ${f(z.d < 0 ? z.lo : z.hi)}`, left, z.d < 0 ? top + 11 * u : bottom - 11 * u, HUE[z.hue], z.d < 0 ? 1 : -1);      // outside the picture: only its name and price at the edge
  }
  const dots = [];
  for (const z of drawn(v)) {
    const y = zone(z, HUE[z.d > 0 ? 'up' : 'dn'], z.q === 'A' ? 0.26 : z.q === 'B' ? 0.16 : 0.09, at(idx(z.t))); if (!y) continue;
    let q = (y[0] + y[1]) / 2; while (dots.some(t => Math.abs(t - q) < 20 * u)) q += z.d < 0 ? -4 * u : 4 * u;
    dots.push(q); if (q > top + 8 * u && q < bottom - 8 * u) { out.push({ k: 'dot', x: right - 12 * u, y: q, r: 9 * u, c: GRADE[z.q], s: z.q }); hit(right - 24 * u, right, q - 11 * u, q + 11 * u, z); }
  }
  if (on.lv && on.turn) for (const z of v.turn) {
    const c = HUE[z.kind[0] === 'B' ? 'brk' : 'inv'], a = cut(at(z.i)), b = cut(at(z.j)), was = rect(a, b, z.lo, z.hi, HUE[z.d > 0 ? 'dn' : 'up'], 0.13), y = zone(z, c, 0.24, b), e = Y(z.d > 0 ? z.hi : z.lo);
    if (!y) continue;
    if (was && b > left && b < right && e > top && e < bottom) out.push({ k: 'ring', x: b, y: e, r: 6 * u, c });
    name(z.kind, b, z.d < 0 ? y[0] - 10 * u : y[1] + 10 * u, c, z.d < 0 ? -1 : 1);
  }
  if (sel?.k && sel.id === v.id) { const i = v.own.findIndex(x => x.t === sel.k), w = Math.max(6 * u, X(1) - X(0)), a = Math.max(left, at(i) - w / 2), b = Math.min(right, at(i) + w / 2); if (i >= 0 && b > a) out.push({ k: 'box', x: a, y: top, w: b - a, h: bottom - top, c: '#2563eb', o: 0.28 }); }
  if (on.lv && on.fake) v.fake.slice(-6).forEach((z, i, L) => {      // the level, and a cross where price went past it and came back
    const x = at(z.j), y = Y(z.x) - z.d * 11 * u; if (x <= left + 8 * u || x >= right - 8 * u || y < top + 8 * u || y > bottom - 8 * u) return;
    out.push({ k: 'line', a: [cut(at(z.i)), Y(z.p)], b: [cut(at(z.e)), Y(z.p)], c: HUE.fake, w: 1.4 }, { k: 'dot', x, y, r: 7 * u, c: HUE.fake, s: '✕' });
    if (i === L.length - 1) name(`බොරු ${z.d > 0 ? '▲' : '▼'}`, x + 10 * u, y, HUE.fake, -z.d);
  });
  const q = on.lv && on.pat && v.pat;
  if (q && at(q.end) > left) {
    const L = [[q.hs, q.hi], [q.ls, q.lo]].map(([a, b]) => { const x0 = at(q.s), x1 = at(q.end), y = x => Y(a) + (Y(b) - Y(a)) * (x - x0) / (x1 - x0 || 1), s = cut(x0), e = cut(x1); return [[s, y(s)], [e, y(e)]]; });
    out.push({ k: 'area', p: [...L[0], ...[...L[1]].reverse()], c: HUE.pat, o: 0.08 }); for (const [a, b] of L) out.push({ k: 'line', a, b, c: HUE.pat, w: 2.2 });
    for (const [i, p] of [...q.P, ...q.Q]) if (at(i) > left) out.push({ k: 'ring', x: at(i), y: Y(p), r: 3.5 * u, c: HUE.pat });
    name(q.name + (q.out ? ` ${q.out > 0 ? '▲' : '▼'} කැඩුණා` : ''), (L[0][0][0] + L[0][1][0]) / 2 - 50 * u, Math.min(L[0][0][1], L[0][1][1]) - 12 * u, HUE.pat);
  }
  return out;
}
export function canvasLevels(ctx, l, o, taken) {
  l.hits.length = 0; if (!l.lv) return; l.geo = o;
  const { left = 0, right, top = 0, bottom, u = 1, dark = false } = o, soft = { '#2563eb': '#7da9ff', '#7c3aed': '#b79bff', '#be185d': '#ff7ab8', '#c2410c': '#ff9d6b', '#0f766e': '#4fd1c5' }, ink = c => (dark && soft[c]) || c;
  ctx.save(); ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); ctx.clip(); ctx.setLineDash([]); ctx.font = `700 ${10 * u}px Inter, sans-serif`; ctx.textBaseline = 'middle';
  for (const s of shapes(l, o, t => ctx.measureText(t).width, taken)) {
    ctx.fillStyle = ctx.strokeStyle = s.c; ctx.globalAlpha = s.o ?? 1; ctx.beginPath();
    if (s.k === 'box') ctx.fillRect(s.x, s.y, s.w, s.h);
    else if (s.k === 'area') { s.p.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.fill(); }
    else if (s.k === 'line') { ctx.strokeStyle = ink(s.c); ctx.lineWidth = s.w * u; ctx.moveTo(...s.a); ctx.lineTo(...s.b); ctx.stroke(); }
    else if (s.k === 'ring') { ctx.strokeStyle = ink(s.c); ctx.lineWidth = 2 * u; ctx.arc(s.x, s.y, s.r, 0, 7); ctx.stroke(); }
    else if (s.k === 'dot') { ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(s.s, s.x, s.y + 0.5 * u); }
    else { ctx.fillRect(s.x, s.y - 8 * u, s.w, 16 * u); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(s.s, s.x + 5 * u, s.y + 0.5 * u); }
  }
  ctx.restore();
}
export function svgLevels(l, { X, Y, right, bottom, last, kit }, taken) {
  l.hits.length = 0; if (!l.lv) return ''; l.geo = { X: i => X(last + i), Y, left: kit.PADL, right };
  const n = v => v.toFixed(1);
  return shapes(l, { X: i => X(last + i), Y, left: kit.PADL, right, bottom }, s => wide(s) - 10, taken).map(s => (
    s.k === 'box' ? `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.w)}" height="${n(s.h)}" style="fill:${s.c};opacity:${s.o}"/>`
    : s.k === 'area' ? `<path d="M${s.p.map(p => p.map(n).join(' ')).join('L')}Z" style="fill:${s.c};opacity:${s.o}"/>`
    : s.k === 'line' ? ln(...s.a, ...s.b, s.c, s.w)
    : s.k === 'ring' ? `<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${s.r}" style="fill:none;stroke:${s.c};stroke-width:2"/>`
    : s.k === 'dot' ? `<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${s.r}" style="fill:${s.c}"/><text x="${n(s.x)}" y="${n(s.y + 4)}" text-anchor="middle" style="fill:#fff;font-size:11px;font-weight:800">${s.s}</text>`
    : `<rect x="${n(s.x)}" y="${n(s.y - 9)}" width="${n(s.w)}" height="18" rx="4" style="fill:${s.c}"/><text x="${n(s.x + s.w / 2)}" y="${n(s.y + 4)}" text-anchor="middle" style="fill:#fff;font-size:11px;font-weight:700">${s.s}</text>`)).join('');
}

// ---- in words ----
const span = z => (z.hi - z.lo > z.hi * 1e-5 ? `${f(z.lo)} – ${f(z.hi)}` : f(z.hi)), side = z => (z.d < 0 ? '▼ උඩ' : '▲ යට');
export function listHtml(v, tf) {
  const rows = [], row = (c, a, b) => rows.push(`<li><i style="background:${c}"></i><span>${a}</span><b>${b}</b></li>`), none = s => rows.push(`<li class="no"><i></i><span>${s}</span></li>`);
  if (on.abc || on.c) {
    const L = drawn(v); for (const z of L) row(GRADE[z.q], `${z.q} · ${side(z)} · ${z.why.slice(0, 3).join(' + ')}`, span(z));
    const hid = on.c ? 0 : v.zones.filter(z => z.q === 'C').length; if (!L.length) none('ළඟ හොඳ zone එකක් නැහැ'); if (hid) none(`දුර්වල C zones ${hid}ක් හංගලා`);
  }
  if (on.big) { for (const z of v.big) row(HUE[z.hue], `${z.tf} · ${side(z)} · ${z.why.slice(0, 2).join(' + ')}`, span(z)); if (!v.big.length) none(!UPPER[tf] ? `${tf} ට වඩා ලොකු timeframe එකක් නැහැ` : v.waiting ? 'ලොකු timeframe candles එනවා…' : 'ලොකු timeframe zone එකක් ළඟ නැහැ'); }
  if (on.turn) { for (const z of v.turn) row(HUE[z.kind[0] === 'B' ? 'brk' : 'inv'], `${z.kind} · ${side(z)}`, span(z)); if (!v.turn.length) none('Breaker / Inverse FVG දැන් නැහැ'); }
  if (on.pat) { const q = v.pat; if (q) row(HUE.pat, `${q.name} · ${q.out ? (q.out > 0 ? 'උඩට කැඩුණා' : 'පහළට කැඩුණා') : 'තාම කැඩිලා නැහැ'}`, `▲ ${f(q.hi)} · ▼ ${f(q.lo)}`); else none('Triangle / Wedge / Flag එකක් දැන් නැහැ'); }
  if (on.fake) { const z = v.fake.at(-1); if (z) row(HUE.fake, `✕ බොරු breakout ${z.d > 0 ? '▲ උඩට' : '▼ පහළට'} · ${clock(z.t)}`, f(z.p)); else none('බොරු breakout එකක් ළඟදි නැහැ'); }
  return `<div class="id-short lv-list"><b>🎯 Levels · ${tf}</b><ul>${rows.join('')}</ul><small>${on.abc || on.c ? 'A = හේතු ගොඩක් එකම තැන. ඒත් පරණ test එකේ A zones වලින් දිනන වාර වැඩි වුණේ නැහැ. ' : ''}${on.fake ? 'බොරු breakout එකකට පස්සේ අනිත් පැත්තට ගියේ 49% ක් විතරයි (4H, coins 20). ' : ''}මේවා chart එක කියවන්න විතරයි, Entry එක 4H card එකෙන්.</small></div>`;
}
const WHAT = {
  OB: 'Order Block: ලොකු ගමනකට කලින් ආපු අන්තිම විරුද්ධ පාට candle එක.', FVG: 'Fair Value Gap: මිල වේගෙන් ගිය නිසා candles 3ක් මැද ඉතුරු වුණ හිස් ඉඩ.', High: 'කලින් මිල නැගලා ආපහු හැරුණු උඩ තැන. එතනට උඩින් stops තියෙන්න පුළුවන්.', Low: 'කලින් මිල බැහැලා ආපහු හැරුණු යට තැන. එතනට යටින් stops තියෙන්න පුළුවන්.',
  level: 'මිල close එකකින් කඩාගෙන ගිය level එක.', 'Breaker Block': 'Breaker Block: මිල කඩාගෙන ගිය Order Block එකක්. දැන් අනිත් පැත්තට වැඩ කරන්න පුළුවන්.', 'Inverse FVG': 'Inverse FVG: මිල කඩාගෙන ගිය Fair Value Gap එකක්. දැන් අනිත් පැත්තට වැඩ කරන්න පුළුවන්.'
};
// how often price turned at such a zone (4H, 20 coins, 4 years) and how often it would by chance
export const TESTED = { A: [40.6, 44.9], B: [39.6, 42.4], C: [27.4, 29.1], 'Breaker Block': [44.7, 45.4], 'Inverse FVG': [40.8, 40.5] };
export function zoneHtml(z, v, tf) {
  const why = z.why || [z.kind], what = [...new Set(why.map(w => WHAT[/level/.test(w) ? 'level' : w.replace(/^\d+[mHDW] /, '')]).filter(Boolean))], inside = v.p >= z.lo && v.p <= z.hi, up = z.d > 0, t = TESTED[z.q || z.kind], ctf = z.tf || tf, far = (up ? v.p - z.hi : z.lo - v.p) / v.p * 100;
  return `<div class="id-short lv-zone"><button type="button" data-lv-close aria-label="වහන්න">✕</button><span class="badge badge-${up ? 'green' : 'red'}">${up ? '▲ යට zone එක' : '▼ උඩ zone එක'}${z.q ? ` · ${z.q}` : ''}</span><p><b>${span(z)}</b> ${inside ? '(මිල දැන් මේක ඇතුළේ)' : far > 0 ? `(මිලට ${far.toFixed(1)}% ක් දුරින්)` : ''}</p>
<p><b>මොකක්ද:</b> ${what.join('<br>')}</p><p><b>ඇයි වැදගත්:</b> ${z.tf ? `මේක ${z.tf} chart එකේ එකක්, පොඩි chart එකේ zone එකකට වඩා ගොඩක් අය බලනවා.` : why.length > 1 ? `හේතු ${why.length}ක් එකම තැන: ${why.join(' + ')}.` : z.n > 1 ? `එකම මිල ළඟ ${why[0]} කීපයක් තියෙනවා.` : z.kind !== 'zone' ? 'මිල මේ තැන කඩාගෙන ගිය නිසා, ආපහු ආවම මිල හැරෙන්න පුළුවන්.' : 'හේතුව එකයි, ඒ නිසා ඒ තරම් ශක්තිමත් නැහැ.'}</p>
<p><b>මිල ආවොත්:</b> ${ctf} candle එකක් ආපහු ${up ? 'උඩට' : 'පහළට'} හැරිලා close වෙනවද බලන්න. <b>${f(up ? z.lo : z.hi)}</b> ට ${up ? 'යටින්' : 'උඩින්'} close වුණොත් මේ zone එක ඉවරයි.</p>
<small>${t ? `පරණ test (4H, coins 20, අවුරුදු 4): ${t[0]}% ක් හැරුණා, අහම්බෙන් වුණත් ${t[1]}%. ` : ''}Entry එක 4H card එකෙන්.</small></div>`;
}

// ---- replay ----
const reps = new Map(), SPAN = 44, FREE = 8;      // `pair|tf` -> { t: last candle shown, play, fast }: kept while the page is rebuilt
const cutAt = (k, i) => k.slice(Math.max(0, i - 149), i + 1);
export function replayHtml(W, own, i) {
  const seen = cutAt(own, i), vis = seen.slice(-SPAN), off = seen.length - vis.length, e = seen.length > 12 ? newest(seen) : null, H = 270; setAhead(null);
  const c = candleChart(W, H, vis, [], FREE), X = q => c.X(q - off), last = vis.length - 1, x0 = c.X(last) + c.st / 2, right = c.X(last + FREE) + c.st / 2, left = c.X(0) - c.st / 2;
  let g = `<rect x="${x0.toFixed(1)}" y="0" width="${(right - x0).toFixed(1)}" height="${H - 18}" style="fill:${DIM};opacity:.13"/>` + ln(x0, 0, x0, H - 18, BL, 2), say = 'Play ඔබන්න. අලුත් level එකක් හැදෙනකොට මෙතන කියනවා.';
  if (e && e.marks[0] >= off) {
    const col = e.name === 'Breaker Block' ? HUE.brk : e.name === 'Inverse FVG' ? HUE.inv : /BOS|CHoCH/.test(e.name) ? VIO : e.d > 0 ? UP : DN, solid = col === UP ? SOLID.up : col === DN ? SOLID.dn : col, a = Math.max(left, X(e.marks[0])), y0 = c.Y(e.hi), y1 = c.Y(e.lo);
    g += e.hi > e.lo ? `<rect x="${a.toFixed(1)}" y="${y0.toFixed(1)}" width="${(right - a).toFixed(1)}" height="${Math.max(3, y1 - y0).toFixed(1)}" style="fill:${col};opacity:.24"/>` : ln(a, y0, X(e.marks[1]), y0, col, 2, '5 3');
    const row = Math.min(H - 32, Math.max(...e.marks.map(q => c.Y(seen[q].l))) + 20);
    e.marks.forEach((q, n) => { const x = X(q) + (e.marks.length > 2 ? (n - 1) * Math.max(0, 18 - c.st) : 0); g += ln(X(q), c.Y(seen[q].l) + 3, x, row - 9, BL, 1.2, '2 2') + `<circle cx="${x.toFixed(1)}" cy="${row.toFixed(1)}" r="8.5" style="fill:${BL}"/><text x="${x.toFixed(1)}" y="${(row + 4).toFixed(1)}" text-anchor="middle" style="fill:#fff;font-size:11px;font-weight:800">${n + 1}</text>`; });
    g += tag(W, (a + right) / 2, Math.max(12, y0 - 13), e.name, solid);
    const up = e.d > 0, ago = seen.length - 1 - e.i, when = ago ? `candles ${ago}කට කලින්` : '<b>දැන් හැදුණා</b>';
    say = `<b>${up ? '▲' : '▼'} ${e.name}</b> · ${when}<br>` + (e.name === 'FVG' ? `Candle <b>1</b> එකේ ${up ? 'උඩයි' : 'යටයි'} candle <b>3</b> එකේ ${up ? 'යටයි' : 'උඩයි'} අතර හිස් ඉඩක් ඉතුරු වුණා: <b>${f(e.lo)} – ${f(e.hi)}</b>`
      : /BOS|CHoCH/.test(e.name) ? `<b>1</b> තමයි කලින් හැරුණු තැන (<b>${f(e.lo)}</b>). <b>2</b> candle එක ඒකට ${up ? 'උඩින්' : 'යටින්'} close වුණා. ${e.name === 'BOS' ? 'Trend එක එහෙමම ඉස්සරහට යනවා කියන එක.' : 'Trend එක මාරු වෙන්න පටන් ගත්තා වෙන්න පුළුවන්.'}`
        : `<b>1</b> න් හැදුණු zone එක <b>2</b> candle එක ${up ? 'උඩට' : 'පහළට'} කඩාගෙන ගියා. දැන් ඒ zone එක අනිත් පැත්තට වැඩ කරන්න පුළුවන්: <b>${f(e.lo)} – ${f(e.hi)}</b>`);
  }
  return { html: block(svg(W, H, c.g + g, 'Replay'), q => ohlc(vis[Math.min(q, last)]), vis.length).html, say, count: `${i + 1} / ${own.length}` };
}
export function nextNew(own, i) { for (let q = i + 1; q < own.length; q++) { const s = cutAt(own, q); if (newest(s)?.i === s.length - 1) return q; } return own.length - 1; }

// ---- under the chart ----
let timer = null;
// the closed candle under the finger: { t, on: the finger is on the candle itself }
export function candleAt(g, own, x, y) {
  if (!g) return null;
  const u = g.u || 1, st = (g.X(1) - g.X(0)) / u, i = Math.round((x - g.X(0) / u) / st), c = own[own.length - 1 + i];
  if (!c || i > 0 || x < (g.left || 0) / u || x > g.right / u) return null;
  return { t: c.t, on: y >= g.Y(c.h) / u - 4 && y <= g.Y(c.l) / u + 4 };
}
const lives = new Set();      // the replays that are on screen
const tick = () => { let any = false; for (const v of lives) { if (!v.host.isConnected) { lives.delete(v); continue; } const s = reps.get(v.id); if (!s?.play || !on.ln || !on.rep) continue; any = true; if (!document.hidden && (s.fast || (s.n = !s.n))) v.step(1); } if (!any) { clearInterval(timer); timer = null; } };
const RP = '<div class="rp-bar"><button type="button" data-rp="start" aria-label="මුලට">⏮</button><button type="button" data-rp="back" aria-label="එකක් ආපහු">◀ 1</button><button type="button" data-rp="play" class="on">▶ Play</button><button type="button" data-rp="next" aria-label="එකක් ඉස්සරහට">1 ▶</button><button type="button" data-rp="jump">⏭ Level</button><button type="button" data-rp="fast" aria-pressed="false">2x</button></div>';
export function extrasFor(host, area, redraw, tapOk = () => true) {
  const div = c => { const d = document.createElement('div'); if (c) d.className = c; host.append(d); return d; }, bar = div(), top = div(), list = div(), past = div(), rep = div('rp');
  const put = (el, html) => { if (el.now !== html) { el.now = html; el.innerHTML = html; } };
  let own = null, id = '', tf = '', lv = null, pane = null;
  const show = () => {      // the replay chart
    if (!own || !pane) return;
    const s = reps.get(id), i = Math.max(20, own.findLastIndex(x => x.t <= s.t)), css = getComputedStyle(pane.card), W = Math.floor(pane.card.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)); if (!(W >= 160)) return;      // also when the page has just been replaced
    const key = [W, own.at(-1).t, i].join(); if (pane.key !== key) { pane.key = key; const r = replayHtml(W, own, i); pane.chart.innerHTML = r.html; pane.say.innerHTML = r.say; pane.count.textContent = `${clock(own[i].t)} · ${r.count}`; }
    rep.querySelector('[data-rp="play"]').textContent = s.play ? '⏸ නවත්තන්න' : '▶ Play'; rep.querySelector('[data-rp="fast"]').setAttribute('aria-pressed', !!s.fast);
  };
  const me = { host, get id() { return id; }, step: d => { const s = reps.get(id); if (!own || !s) return; const i = Math.max(20, Math.min(own.length - 1, own.findLastIndex(x => x.t <= s.t) + d)); s.t = own[i].t; if (i === own.length - 1) s.play = false; show(); } };
  rep.addEventListener('click', e => {
    const a = e.target.closest('[data-rp]')?.dataset.rp, s = reps.get(id); if (!a || !s || !own) return;
    const at = own.findLastIndex(x => x.t <= s.t);
    if (a === 'play') { s.play = !s.play; if (s.play && at >= own.length - 1) s.t = own[Math.max(20, own.length - 61)].t; if (s.play && !timer) timer = setInterval(tick, 350); show(); return; }
    if (a === 'fast') { s.fast = !s.fast; show(); return; }
    s.play = false; if (a === 'start') s.t = own[Math.max(20, own.length - 121)].t; if (a === 'jump') s.t = own[nextNew(own, at)].t;
    me.step(a === 'back' ? -1 : a === 'next' ? 1 : 0);
  });
  top.addEventListener('click', e => { if (e.target.closest('[data-lv-close]')) { sel = null; put(top, ''); } });
  // a tap on the chart; a drag is not a tap
  let from = null;
  area?.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; }, true);
  area?.addEventListener('pointerup', e => {
    if (!on.ln || !(on.tap || on.why) || !lv || !from || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8 || !tapOk()) return;
    const el = area.matches('canvas') ? area : area.querySelector('canvas, svg[role="img"]'); if (!el || !(el === e.target || el.contains(e.target))) return;
    const r = el.getBoundingClientRect(), m = el.viewBox ? el.viewBox.baseVal.width / r.width : 1, x = (e.clientX - r.left) * m, y = (e.clientY - r.top) * m;
    const g = api.last?.geo, at = candleAt(g, lv.own, x, y), hit = (api.last?.hits || []).filter(h => x >= h.x0 && x <= h.x1 && y >= h.y0 - 5 && y <= h.y1 + 5).sort((a, b) => (a.y1 - a.y0) - (b.y1 - b.y0))[0]?.z, z = on.tap ? hit : null;      // the smallest box under the finger
    // a finger on the candle itself means the candle; beside it, the zone behind it
    sel = on.why && at && (at.on || !z) ? { id, k: at.t } : z ? { id, z } : null; redraw();
  }, true);
  const api = {
    top, last: null, busy: () => !!(on.lv || on.ln),
    read: (g, ready, reading) => {
      put(bar, chips()); lv = null;
      if (!on.lv && !on.ln) { put(top, ''); put(list, ''); put(past, ''); rep.replaceChildren(); pane = null; lives.delete(me); return null; }
      tf = g?.tf || ''; own = g ? rowFor(g.pair, tf, g.k, ready, g.mul) : null; id = `${g?.pair}|${tf}`;
      if (!own) { put(past, ''); put(list, '<p class="id-wait">Live candles ආවම මෙතන පේනවා.</p>'); return null; }
      const need = (on.lv && (on.abc || on.c)) || (on.ln && on.tap), r = need ? reading() : null, wait = need && !r;
      lv = levelsFor(g, own, r, ready);
      put(list, on.lv ? (wait ? '<p class="id-wait">Levels හොයනවා…</p>' : listHtml(lv, tf)) : '');
      const open = on.ln && (on.tap || on.why); if (!open || (sel?.z ? !on.tap : sel && !on.why)) sel = null;
      put(top, !open ? '' : sel?.id === id ? (sel.z ? zoneHtml(sel.z, lv, tf) : candleHtml(candleFacts(own, own.findIndex(x => x.t === sel.k), mateOf(g.pair, tf, ready)), g.pair, tf)) : `<p class="id-wait">👆 Chart එකේ ${[on.why && 'candle එකක්', on.tap && 'පාට කරපු zone එකක්'].filter(Boolean).join(' හරි ')} උඩ ඔබන්න, විස්තරේ මෙතන පේනවා.</p>`);
      put(past, on.ln && on.past ? pastHtml(host.clientWidth, g, own, ready) : '');
      if (on.ln && on.rep) {
        if (!reps.has(id)) reps.set(id, { t: own[Math.max(20, own.length - 61)].t, play: false, fast: false });
        if (!pane) { rep.innerHTML = `<div class="rp-card"><div class="rp-top"><b>▶ Replay · ${tf}</b><span></span></div><div class="rp-chart"></div>${RP}<p class="rp-say"></p></div>`; pane = { card: rep.firstChild, chart: rep.querySelector('.rp-chart'), say: rep.querySelector('.rp-say'), count: rep.querySelector('.rp-top span'), key: '' }; }
        lives.add(me); if (reps.get(id).play && !timer) timer = setInterval(tick, 350); show();
      } else { rep.replaceChildren(); pane = null; lives.delete(me); }
      return on.lv || open ? lv : null;
    }
  };
  return api;
}
let redrawAll = () => {};
export const onSwitch = go => { redrawAll = go; };
if (typeof document !== 'undefined') document.addEventListener?.('click', e => {
  const k = e.target.closest?.('[data-lv]')?.dataset.lv; if (!(k in on)) return;
  on[k] = on[k] ? 0 : 1; try { localStorage.setItem(KEY, JSON.stringify(on)); } catch (_) { /* private mode */ }
  document.querySelectorAll('[data-lv]').forEach(b => { const v = !!on[b.dataset.lv]; b.setAttribute('aria-pressed', v); const s = b.querySelector('b'); if (s) s.textContent = v ? 'ON' : 'OFF'; });
  redrawAll();
});

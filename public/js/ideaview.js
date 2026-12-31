// The 💡 button: puts the reading of idea.js on every candle chart of the site. One switch for all charts, off until someone turns it on.
import { axisPrice } from './coins.js';
import { arrow, BIGGER, readChart, roads, words } from './idea.js';
import { closedBy, extra, rowFor, sized } from './chartdata.js';
import { onRange, toolsFor } from './charttools.js';
import { fullButton, fullFor } from './fullscreen.js';
import { canvasLevels, extrasFor, learnButtons, onSwitch, svgLevels } from './levelsview.js';

export { extra };

export const AHEAD = 14;      // empty candle places on the right for the road
const KEY = 'ca_idea', HUE = { up: '#15803d', dn: '#c81e1e', am: '#f0b429' };
let on = false; try { on = localStorage.getItem(KEY) === '1'; } catch (_) { /* private mode */ }
export const ideaOn = () => on;

// ---- the reading: the same 300 closed candles and the same bigger timeframe on every page ----
const read = new Map();
export function readingFor(pair, tf, k, ready, mul = 1) {
  const own = rowFor(pair, tf, k, ready, mul); if (!own) return null;
  const bigTf = BIGGER[tf], more = bigTf ? extra(pair, bigTf, ready) : null;
  if (more?.first) return null;      // wait for the bigger timeframe: an idea that changes a second later only confuses
  const b = sized(more?.k, mul), id = `${pair}|${tf}|${mul}`, sign = `${own.at(-1).t}|${own.at(-1).c}|${own.length}|${b?.at(-1)?.t}`, was = read.get(id);
  if (was?.sign === sign) return was.r;
  const r = readChart(own, closedBy(b, own), bigTf);
  read.set(id, { sign, r });
  return r;
}

// ---- the button and the short story, right after the chart ----

export const ideaButton = () => `<button type="button" class="id-btn" data-idea aria-pressed="${on}">💡 Idea <b>${on ? 'ON' : 'OFF'}</b></button>`;
const story = (r, tf) => { if (!r) return '<p class="id-wait">Live candles ආවම අදහස මෙතන පේනවා.</p>'; const w = words(r, tf); return `<div class="id-short"><span class="badge badge-${w.state[0]}">${w.state[1]}</span><p><b>ඊළඟට:</b> ${w.then}</p><p><b>${r.main ? 'වැරදි වෙන්නේ' : 'එතකල්'}:</b> ${w.wrong}</p><small>ඉඩක් විතරයි, සහතිකයක් නෙවෙයි. Entry එක 4H card එකෙන්.</small></div>`; };
const views = new Set();
// get: () => ({ pair, tf, k }) with closed candles. redraw: paints the chart again. idea: false on the page that is the idea itself. inside: under the chart but in the same box.
// Returns now(): what to draw on the chart ({ t, idea, lv, hits }), or null when everything is off
export function ideaFor(after, get, redraw, { button = true, idea = true, inside = false, n = 0, tapOk, photo } = {}) {
  const host = document.createElement('div'); host.className = 'id-host'; if (inside) after?.append(host); else after?.after(host);
  let shown = null;
  const buttons = () => (idea ? ideaButton() : '') + learnButtons();
  if (button) { const row = document.createElement('div'); row.className = 'id-row'; row.innerHTML = buttons() + fullButton(); host.append(row); }      // stays the same elements, so the keyboard focus is not lost
  const askIdea = go => { const g = get(); return g && readingFor(g.pair, g.tf, g.k, go, g.mul); }, tools = toolsFor(host, after, get, { reading: askIdea, photo });
  const more = extrasFor(host, after, () => redraw(), tapOk), text = document.createElement('div'); more.top.after(text);
  const now = () => {
    const g = get(), ready = () => host.isConnected && redraw(), reading = () => readingFor(g.pair, g.tf, g.k, ready, g.mul), r = idea && on && g ? reading() : null;
    const html = idea && on ? story(r, g?.tf) : ''; if (html !== shown) { shown = html; text.innerHTML = html; }
    const lv = more.read(g, ready, reading); tools.read(g, ready);
    return more.last = r || lv ? { t: (r || lv).t, idea: r, lv, hits: [] } : null;
  };
  if (button) fullFor({ host, box: after, redraw: () => redraw(), get, buttons, n });
  for (const v of views) if (!v.host.isConnected) views.delete(v);
  views.add({ host, redraw });
  return now;
}
const redrawAll = () => { for (const v of views) if (v.host.isConnected) v.redraw(); else views.delete(v); };
onSwitch(redrawAll); onRange(redrawAll);
if (typeof document !== 'undefined') document.addEventListener?.('click', e => {
  if (!e.target.closest?.('[data-idea]')) return;
  on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) { /* private mode */ }
  document.querySelectorAll('[data-idea]').forEach(b => { b.setAttribute('aria-pressed', on); b.querySelector('b').textContent = on ? 'ON' : 'OFF'; });
  redrawAll();
});

// ---- what the charts ask: room on the right, prices that must fit, price tags, the drawing ----
export const roomFor = l => (l?.idea ? AHEAD : 0);
export const endsFor = l => (l?.idea ? roads(l.idea).ends : []);
export const pricesFor = l => (l?.idea ? roads(l.idea).prices : []);
export function drawLook(ctx, l, o) {
  const taken = l.idea ? drawIdea(ctx, l.idea, o) : [];
  canvasLevels(ctx, l, o, taken);
}
export const svgLook = l => { const i = l.idea ? svgIdea(l.idea) : null; return { t: l.t, n: i?.n || 0, p: i?.p || [], draw: g => { const taken = g.names; return (i ? i.draw(g, taken) : '') + svgLevels(l, g, taken); } }; };

// ---- drawing on a canvas ----
// X(i): place of the i-th candle after the last closed one (0 = that candle); u: canvas pixels per screen pixel; axis: room for prices on the right; keep: heights already taken there
export function drawIdea(ctx, r, { X, Y, right, top = 0, bottom, left = 0, u = 1, axis = 60, keep = [], dark = false, tags = true, nameX = 2 }) {
  const named = [], q = roads(r), n = AHEAD / 22, col = c => (dark ? { up: '#4ade80', dn: '#ff8b94', am: '#f0b429', dim: '#9aa7bd' } : { up: '#15803d', dn: '#c81e1e', am: '#b07800', dim: '#5b6472' })[c];
  const rect = (x, y, w, h, c, a) => { ctx.globalAlpha = a; ctx.fillStyle = c; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1; };
  const line = (P, c, w, dash = []) => { ctx.strokeStyle = c; ctx.lineWidth = w * u; ctx.setLineDash(dash.map(v => v * u)); ctx.beginPath(); P.forEach((p, i) => { if (!i) return ctx.moveTo(...p); const a = P[i - 1], m = (a[0] + p[0]) / 2; ctx.bezierCurveTo(m, a[1], m, p[1], p[0], p[1]); }); ctx.stroke(); ctx.setLineDash([]); };
  ctx.save(); ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); ctx.clip(); ctx.lineCap = 'round'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const x0 = (X(0) + X(1)) / 2; rect(x0, top, right - x0, bottom - top, '#2563eb', dark ? 0.1 : 0.06);
  ctx.font = `700 ${10 * u}px Inter, sans-serif`;
  for (const [z, c] of [[r.up[0], 'dn'], [r.down[0], 'up']]) {
    if (!z) continue;
    const y = Y(z.hi), h = Math.max(3 * u, Y(z.lo) - y); if (y > bottom || y + h < top) continue;
    rect(left, y, right - left, h, HUE[c], 0.14);
    const s = z.why.slice(0, 2).join(' + '), w = ctx.measureText(s).width + 10 * u, ty = Math.max(top + 15 * u, Math.min(bottom - 3 * u, c === 'dn' ? y - 4 * u : y + h + 13 * u));
    rect(left + nameX * u, ty - 11 * u, w, 15 * u, HUE[c], 0.92); ctx.fillStyle = '#fff'; ctx.fillText(s, left + (nameX + 5) * u, ty); named.push(ty - 4 * u);
  }
  for (const p of q.lines) line([[r.main ? X(0) : left, Y(p)], [right, Y(p)]], col('am'), 1.6, [6, 4]);
  for (const w of q.ways) {
    const P = w.pts.map(([i, p]) => [X(i * n), Y(p)]), c = w.main ? col(w.d > 0 ? 'up' : 'dn') : col('dim'), [x, y] = P.at(-1), s = Math.sign(y - P.at(-2)[1]) || 1;
    line(P, c, w.main ? 2.8 : 2, w.main ? (r.main ? [] : [7, 5]) : [3, 5]);
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - 6 * u, y - s * 8 * u); ctx.lineTo(x, y + s * 2 * u); ctx.lineTo(x + 6 * u, y - s * 8 * u); ctx.fill();
  }
  ctx.restore();
  if (!tags) return named;
  const L = q.prices.map(p => ({ ...p, y: Y(p.p) })).sort((a, b) => a.y - b.y);
  let prev = -1e9;
  const taken = [...keep]; ctx.save(); ctx.font = `700 ${10 * u}px Inter, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  for (const [i, p] of L.entries()) {      // nearest free place, in the order of the prices
    const cap = bottom - 6 * u - (L.length - 1 - i) * 17 * u, free = v => v > top + 6 * u && v <= cap && v > prev;
    let y = Math.min(p.y, cap); for (let d = 0; d < 80 * u; d += u) { const at = [p.y - d, p.y + d].find(v => free(v) && taken.every(t => Math.abs(t - v) >= 17 * u)); if (at !== undefined) { y = at; break; } }
    taken.push(y); prev = y;
    const s = axisPrice(p.p), w = Math.max(ctx.measureText(s).width + 8 * u, axis >= 50 * u ? axis - 3 * u : 0), x = axis >= 50 * u ? right + 2 * u : right - w;
    ctx.fillStyle = HUE[p.c]; ctx.fillRect(x, y - 8 * u, w, 16 * u); ctx.fillStyle = p.c === 'am' ? '#111' : '#fff'; ctx.fillText(s, x + 4 * u, y + 0.5 * u);
  }
  ctx.restore(); return named;
}

// ---- drawing in the svg charts of m5kit.js ----
export const svgIdea = r => ({
  t: r.t, n: AHEAD, p: roads(r).ends,
  draw({ X, Y, right, bottom, last, kit }, named = []) {
    const { UP, DN, AM, DIM, SOLID, W, PADL, AX } = kit, q = roads(r), n = AHEAD / 22, x0 = (X(last) + X(last + 1)) / 2;
    let g = `<rect x="${x0.toFixed(1)}" y="0" width="${(right - x0).toFixed(1)}" height="${bottom}" style="fill:var(--blue);opacity:.07"/>`, axis = '';
    for (const [z, c, s] of [[r.up[0], DN, SOLID.dn], [r.down[0], UP, SOLID.up]]) if (z) {
      const y = Math.max(0, Y(z.hi)), h = Math.max(3, Math.min(bottom, Y(z.lo)) - y); if (y > bottom - 4 || Y(z.lo) < 0) continue;
      const t = z.why.slice(0, 2).join(' + '), ty = Math.max(10, Math.min(bottom - 10, c === DN ? y - 11 : y + h + 11)); named.push(ty);
      g += `<rect x="${PADL}" y="${y.toFixed(1)}" width="${right - PADL}" height="${h.toFixed(1)}" style="fill:${c};opacity:.16"/>` + kit.tag(W, PADL + kit.wide(t) / 2, ty, t, s);
    }
    for (const p of q.lines) g += kit.ln(r.main ? X(last) : PADL, Y(p), right, Y(p), AM, 1.6, '6 4');
    for (const w of q.ways) g += arrow(w.pts.map(([i, p]) => [X(last + i * n), Y(p)]), w.main ? (w.d > 0 ? UP : DN) : DIM, w.main ? (r.main ? '' : '7 5') : '3 5', w.main ? 2.8 : 2);
    let at = -99;
    for (const [i, p] of q.prices.map(v => ({ ...v, y: Y(v.p) })).sort((a, b) => a.y - b.y).entries()) { at = Math.max(Math.min(p.y, bottom - 9 - (q.prices.length - 1 - i) * 17), at + 17, 9); axis += `<rect x="${right + 1}" y="${(at - 8).toFixed(1)}" width="${AX - 1}" height="16" rx="3" style="fill:${SOLID[p.c]}"/><text x="${right + AX / 2}" y="${(at + 4).toFixed(1)}" text-anchor="middle" style="fill:${p.c === 'am' ? '#111' : '#fff'};font-size:10.5px;font-weight:700">${axisPrice(p.p)}</text>`; }
    return g + axis;
  }
});

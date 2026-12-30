// What the 🎯 Levels button shows: graded zones, zones of bigger timeframes, broken zones that turned over, triangles / wedges / flags, and the last thing that formed.
// Pure, closed candles only ({t,o,h,l,c}). What each was worth on old data is in README, v2.86.0.
import { structure } from './smctd.js';

export const UPPER = { '1m': ['15m', '1H'], '5m': ['1H', '4H'], '15m': ['4H', '1D'], '30m': ['4H', '1D'], '1H': ['4H', '1D'], '4H': ['1D', '1W'], '12H': ['1D', '1W'], '1D': ['1W'] };
export const atrOf = k => { const s = k.slice(-15); let v = 0; for (let i = 1; i < s.length; i++) v += Math.max(s[i].h, s[i - 1].c) - Math.min(s[i].l, s[i - 1].c); return v / Math.max(1, s.length - 1) || k.at(-1).c * 1e-4; };

// A: four or more reasons at one price (a reason of the bigger timeframe counts twice), B: two or three, C: one
export const gradeOf = n => (n >= 4 ? 'A' : n >= 2 ? 'B' : 'C');
export function graded(r) {
  const put = (L, d) => L.filter(z => (d > 0 ? r.p - z.hi : z.lo - r.p) < 9 * r.atr).map(z => ({ ...z, d, q: gradeOf(z.n), kind: 'zone' }));
  return [...put(r.up, -1), ...put(r.down, 1)];
}

// order blocks and fair value gaps that price closed through: from then on they work from the other side
export function turned(k, atr = atrOf(k)) {
  const n = k.length, p = k.at(-1).c, out = [];
  const add = (kind, i, lo, hi, d, from) => {
    const j = k.findIndex((x, q) => q >= from && (d > 0 ? x.c < lo : x.c > hi)); if (j < 0) return;
    const rest = k.slice(j + 1); if (rest.some(x => (d > 0 ? x.c > hi : x.c < lo))) return;      // closed back through: finished
    if ((d > 0 ? lo - p : p - hi) > 8 * atr) return;
    out.push({ kind, i, j, t: k[j].t, t0: k[i].t, lo, hi, d: -d, tested: rest.some(x => (d > 0 ? x.h >= lo : x.l <= hi)) });
  };
  for (let i = Math.max(1, n - 150); i < n - 4; i++) for (const d of [1, -1]) {
    const a = k[i - 1], b = k[i + 1], x = k[i], lo = d > 0 ? a.h : b.h, hi = d > 0 ? b.l : a.l;
    if (hi - lo > atr * 0.3 && hi - lo < atr * 2.5) add('Inverse FVG', i - 1, lo, hi, d, i + 2);
    if ((x.c - x.o) * d < 0 && x.h - x.l > atr * 0.3 && x.h - x.l < atr * 2.5 && (k[i + 3].c - (d > 0 ? x.h : x.l)) * d > atr * 1.2) add('Breaker Block', i, x.l, x.h, d, i + 4);
  }
  const far = z => Math.max(0, z.lo - p, p - z.hi), pick = [];
  for (const kind of ['Breaker Block', 'Inverse FVG']) {
    const L = []; for (const z of out.filter(q => q.kind === kind).sort((a, b) => far(a) - far(b) || b.j - a.j)) if (!L.length) L.push(z);
    pick.push(...L);
  }
  return pick;
}

const fit = q => { const mx = q.reduce((s, p) => s + p[0], 0) / q.length, my = q.reduce((s, p) => s + p[1], 0) / q.length, b = q.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / (q.reduce((s, p) => s + (p[0] - mx) ** 2, 0) || 1), y = i => my + b * (i - mx); return { b, y, r: Math.max(...q.map(p => Math.abs(p[1] - y(p[0])))) }; };
// the best triangle, wedge or flag that is still open or broke in the last 12 candles, or null
export function pattern(k, atr = atrOf(k)) {
  const n = k.length, H = [], L = [];
  for (let i = Math.max(3, n - 100); i < n - 3; i++) { const w = k.slice(i - 3, i + 4); if (w.every(x => x.h <= k[i].h)) H.push([i, k[i].h]); if (w.every(x => x.l >= k[i].l)) L.push([i, k[i].l]); }
  let best = null;
  for (const a of [3, 4, 5]) for (const b of [3, 4, 5]) for (const sa of [0, 1, 2]) for (const sb of [0, 1, 2]) {
    const P = H.slice(-a - sa, sa ? -sa : undefined), Q = L.slice(-b - sb, sb ? -sb : undefined); if (P.length < a || Q.length < b) continue;
    const s = Math.max(Math.min(P[0][0], Q[0][0]), 0), z = Math.max(P.at(-1)[0], Q.at(-1)[0]), span = z - s, late = Math.min(P.at(-1)[0], Q.at(-1)[0]); if (span < 14 || span > 80 || z < n - 24 || late < s + span * 0.45 || Math.abs(P[0][0] - Q[0][0]) > span * 0.45) continue;
    const h = fit(P), l = fit(Q), w0 = h.y(s) - l.y(s), w1 = h.y(z) - l.y(z); if (h.r > atr * 0.5 || l.r > atr * 0.5 || w0 < atr * 2 || w1 < atr * 0.4) continue;
    if (k.slice(s, z + 1).some((x, i) => x.c > h.y(s + i) + atr * 0.4 || x.c < l.y(s + i) - atr * 0.4)) continue;
    const sh = h.b * span / w0, sl = l.b * span / w0, narrow = w1 / w0, flat = 0.18; let name = '';
    if (narrow < 0.72) name = sh < -flat && sl > flat ? 'Symmetrical Triangle' : Math.abs(sh) <= flat && sl > flat ? 'Ascending Triangle' : sh < -flat && Math.abs(sl) <= flat ? 'Descending Triangle' : sh < 0 && sl < 0 ? 'Falling Wedge' : sh > 0 && sl > 0 ? 'Rising Wedge' : '';
    else if (narrow < 1.3 && span < 45) { const from = k.slice(Math.max(0, s - 12), s + 1), up = h.y(s) - Math.min(...from.map(x => x.l)), dn = Math.max(...from.map(x => x.h)) - l.y(s); if (up > 2 * w0 && up > 4 * atr && sh < 0.1) name = 'Bull Flag'; else if (dn > 2 * w0 && dn > 4 * atr && sl > -0.1) name = 'Bear Flag'; }
    if (!name) continue;
    let o = -1; for (let i = z + 1; i < n; i++) if (k[i].c > h.y(i) + atr * 0.1 || k[i].c < l.y(i) - atr * 0.1) { o = i; break; }
    if (o >= 0 && o < n - 12) continue;
    const end = o >= 0 ? o : n - 1; if (h.y(end) - l.y(end) < atr * 0.15) continue;
    const score = a + b - (h.r + l.r) / atr * 2 + span / 40; if (best && best.score >= score) continue;
    best = { name, s, end, score, P, Q, t: k[s].t, hi: h.y(end), lo: l.y(end), hs: h.y(s), ls: l.y(s), out: o < 0 ? 0 : k[o].c > h.y(o) ? 1 : -1, o };
  }
  return best;
}

// the newest thing that formed, for the replay: { i, name, d, text parts }
export function newest(k, atr = atrOf(k)) {
  const n = k.length, L = [];
  for (let i = Math.max(1, n - 40); i < n - 1; i++) for (const d of [1, -1]) { const a = k[i - 1], b = k[i + 1], lo = d > 0 ? a.h : b.h, hi = d > 0 ? b.l : a.l; if (hi - lo > atr * 0.15) L.push({ i: i + 1, rank: 1, name: 'FVG', d, lo, hi, marks: [i - 1, i, i + 1] }); }
  const e = structure(k.map(x => ({ time: x.t, open: x.o, high: x.h, low: x.l, close: x.c }))).ev.at(-1); if (e) L.push({ i: e.i, rank: 3, name: e.type, d: e.d, lo: e.p, hi: e.p, marks: [e.from, e.i] });
  for (const z of turned(k, atr)) L.push({ i: z.j, rank: 2, name: z.kind, d: z.d, lo: z.lo, hi: z.hi, marks: [z.i, z.j] });
  return L.sort((a, b) => b.i - a.i || b.rank - a.rank)[0] || null;
}

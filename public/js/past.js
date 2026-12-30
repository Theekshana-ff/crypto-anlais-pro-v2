// What a chart can say about itself: breakouts that failed, why one candle was special, and the moments that looked like now.
// Pure, closed candles only ({t,o,h,l,c,v}). What each was worth on old data is in README, v2.88.0.
import { EVENTS } from './events.js';
import { atrOf } from './levels.js';

const turnAt = (k, i, d, w = 3) => { for (let q = i - w; q <= i + w; q++) if (q !== i && (d > 0 ? k[q].h > k[i].h : k[q].l < k[i].l)) return false; return true; };

// price went past an earlier turning point and closed back within three candles. d: 1 = failed above a high, -1 = failed below a low
// { d, p: the level, i: where the level was made, j: first candle beyond it, e: the candle that closed back, x: how far it went }
export function fakes(k, atr = atrOf(k), back = 150) {
  const n = k.length, out = [];
  for (let i = Math.max(3, n - back); i < n - 4; i++) for (const d of [1, -1]) {
    if (!turnAt(k, i, d)) continue;
    const p = d > 0 ? k[i].h : k[i].l, past = x => (d > 0 ? x.h - p : p - x.l);
    let j = i + 1; while (j < n && past(k[j]) <= 0) j++;
    if (j >= n || j < i + 4) continue;      // a turning point is only known three candles later
    let e = -1; for (let q = j; q < Math.min(n, j + 3); q++) if ((k[q].c - p) * d < 0) { e = q; break; }
    if (e < 0) continue;
    const far = Math.max(...k.slice(j, e + 1).map(past)); if (far < atr * 0.1) continue;
    const same = out.findIndex(z => z.d === d && z.j === j), z = { d, p, i, j, e, x: d > 0 ? p + far : p - far, t: k[e].t };
    if (same < 0) out.push(z); else if ((p - out[same].p) * d > 0) out[same] = z;      // one candle through two levels: the outer one
  }
  return out.sort((a, b) => a.e - b.e);
}

const OLD_FED = ['2025-01-29T19', '2025-03-19T18', '2025-05-07T18', '2025-06-18T18', '2025-07-30T18', '2025-09-17T18', '2025-10-29T18', '2025-12-10T19', '2026-01-28T19', '2026-03-18T18', '2026-04-29T18', '2026-06-17T18', '2026-07-29T18', '2026-09-16T18', '2026-10-28T18'].map(t => ['FOMC', `${t}:00Z`]);
const NEWS = [...OLD_FED, ...EVENTS].map(([name, t]) => ({ name, t: Date.parse(t) }));
export const FED_DAYS = OLD_FED.map(e => e[1].slice(0, 10));

// what happened together with candle i. mate: candles of BTC (of ETH on a BTC chart) on the same timeframe, or null
export function candleFacts(k, i, mate = null) {
  if (i < 20 || i >= k.length) return null;
  const x = k[i], ms = k[1].t - k[0].t, before = k.slice(Math.max(0, i - 20), i), atr = atrOf(k.slice(0, i)), d = Math.sign(x.c - x.o), r = { t: x.t, x, d, move: (x.c / x.o - 1) * 100, size: (x.h - x.l) / atr };
  const vols = before.map(q => q.v).filter(v => v > 0); r.vol = vols.length >= 15 && x.v > 0 ? x.v / (vols.reduce((a, b) => a + b, 0) / vols.length) : null;
  r.news = NEWS.filter(q => q.t >= x.t && q.t < x.t + ms).map(q => q.name);
  const j = mate ? mate.findIndex(q => q.t === x.t) : -1;
  if (j >= 15) { const m = mate[j], a = atrOf(mate.slice(0, j)); r.mate = { move: (m.c / m.o - 1) * 100, size: (m.h - m.l) / a, same: d !== 0 && (m.c - m.o) * d > 0 && Math.abs(m.c - m.o) > a * 0.5, still: Math.abs(m.c - m.o) < a * 0.35 }; }
  // the last unbroken high above and low below: broken with the close, or only touched
  r.level = null;
  for (const s of d < 0 ? [-1, 1] : [1, -1]) for (let q = i - 4; q >= Math.max(3, i - 120) && !r.level; q--) {
    if (!turnAt(k, q, s)) continue; const p = s > 0 ? k[q].h : k[q].l;
    if (k.slice(q + 1, i).some(y => (s > 0 ? y.h > p : y.l < p)) || (s > 0 ? x.h <= p : x.l >= p)) continue;
    r.level = { s, p, t: k[q].t, held: (x.c - p) * s < 0 };
  }
  const up = x.h - Math.max(x.o, x.c), dn = Math.min(x.o, x.c) - x.l, all = x.h - x.l; r.wick = all > 0 && r.size > 0.8 ? (up > all * 0.55 ? 1 : dn > all * 0.55 ? -1 : 0) : 0;
  r.big = r.size >= 1.5 || (r.vol ?? 0) >= 1.8;
  r.after = k.length - 1 - i >= 5 ? (k[i + 5].c / x.c - 1) * 100 : null;
  return r;
}

// the moments whose last LEN closes had the same shape as the last LEN closes now, and what came AFTER candles later
export const LEN = 24;
export const AFTER = 12;
const MOST = 10;
const shape = (c, i) => { let m = 0; for (let q = 0; q < LEN; q++) m += c[i - q]; m /= LEN; let s = 0; for (let q = 0; q < LEN; q++) s += (c[i - q] - m) ** 2; s = Math.sqrt(s / LEN); return s > 1e-9 ? Float64Array.from({ length: LEN }, (_, q) => (c[i - LEN + 1 + q] - m) / s) : null; };
export function twins(k) {
  const n = k.length, c = k.map(x => Math.log(x.c)), now = n >= 300 ? shape(c, n - 1) : null; if (!now) return null;
  const all = []; let up = 0, count = 0;
  for (let i = LEN - 1; i + AFTER < n - LEN; i++) {      // the stretch after it must not run into the shape of now
    count++; if (c[i + AFTER] > c[i]) up++;
    const s = shape(c, i); if (!s) continue; let e = 0; for (let q = 0; q < LEN; q++) e += (s[q] - now[q]) ** 2; e /= LEN;
    if (e < 0.5) all.push([e, i]);
  }
  const pick = []; for (const [e, i] of all.sort((a, b) => a[0] - b[0])) { if (pick.every(p => Math.abs(p.i - i) >= LEN / 2)) pick.push({ i, e, t: k[i].t, move: (Math.exp(c[i + AFTER] - c[i]) - 1) * 100 }); if (pick.length === MOST) break; }
  const m = pick.map(p => p.move).sort((a, b) => a - b), h = m.length >> 1;
  return { list: pick, up: m.filter(v => v > 0).length, down: m.filter(v => v < 0).length, mid: m.length ? (m.length % 2 ? m[h] : (m[h - 1] + m[h]) / 2) : 0, usual: up / count * 100, from: k[0].t, n };
}

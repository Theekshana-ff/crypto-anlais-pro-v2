// Quant methods on the twenty coins' 4H candles (methods5.js loads them). No DOM here. The tests are described in README, v2.84.0.
import { H4 } from './methods5.js';

// ---- statistical arbitrage: two coins that move together, and how far apart they are now ----
export const PAIR = { n: 180, near: 0.75, far: 2 };                                                // 180 candles of 4H = 30 days
// the version that did well in 2023-24, then measured on 2025-26 (24 versions were tried; every one of them lost there): [trades, win %, average % after 0.3% costs]
export const PAIR_TEST = { first: [1817, 66.6, 0.73], second: [2808, 59.1, -0.58] };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const dev = (a, m = mean(a)) => Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length);

// the last `show` values of z: how many standard deviations log(A / B) is from its own 30-day mean
export function pairAt(m, t, a, b, show = 1) {
  const A = m[a], B = m[b], n = PAIR.n, ia = A?.at.get(t), ib = B?.at.get(t), len = n + show - 1;
  if (!(ia >= len) || !(ib >= len)) return null;
  const la = [], lb = [];
  for (let j = len; j >= 0; j--) { if (A.k[ia - j].t !== B.k[ib - j].t) return null; la.push(Math.log(A.k[ia - j].c)); lb.push(Math.log(B.k[ib - j].c)); }
  const s = la.map((v, i) => v - lb[i]), ra = la.slice(1).map((v, i) => v - la[i]).slice(-n), rb = lb.slice(1).map((v, i) => v - lb[i]).slice(-n), ma = mean(ra), mb = mean(rb);
  const corr = mean(ra.map((v, i) => (v - ma) * (rb[i] - mb))) / (dev(ra, ma) * dev(rb, mb) || 1), z = [];
  for (let e = s.length - show; e < s.length; e++) { const w = s.slice(e - n + 1, e + 1), q = mean(w); z.push((s[e] - q) / (dev(w, q) || 1)); }
  return { a, b, corr, z: z.at(-1), list: z };
}
export function pairsNow(m, t) {
  const c = Object.keys(m), out = [];
  for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) { const p = pairAt(m, t, c[i], c[j]); if (p && p.corr > PAIR.near) out.push(p); }
  return out.sort((x, y) => Math.abs(y.z) - Math.abs(x.z));
}

// ---- machine learning: how big will the next 24 hours be (high to low)? ----
// A linear model of the logarithm, fitted on the twenty coins of 2023-24 and measured on 2025-26. Order: constant, then the readings below.
const W = [0.37145, 0.12011, 0.27514, 0.34226, 0.16956, 0.01853, -0.21737, 0.17516, -0.29688], LO = -0.5416, HI = 0.5794;
export const ML_TEST = { right: 67, simple: 62.5, big: 75, side: 50.5 };
const lg = v => Math.log(Math.max(v, 1e-6));
const tr = (k, i, n) => { let s = 0; for (let j = i - n + 1; j <= i; j++) s += (k[j].h - k[j].l) / k[j].c; return s / n; };
const range = (k, i) => { let h = -Infinity, l = Infinity; for (let j = i - 5; j <= i; j++) { h = Math.max(h, k[j].h); l = Math.min(l, k[j].l); } return Math.log(h / l); };      // of six candles, 24 h
const weekend = t => { let n = 0; for (let j = 1; j <= 6; j++) { const d = (Math.floor((t + j * H4) / 864e5) + 4) % 7; if (d === 0 || d === 6) n++; } return n / 6; };

// { usual, guess, lo, hi } in %, for the 24 h after the close of candle t
export function moveAt(m, coin, t) {
  const at = m[coin]?.at.get(t), k = m[coin]?.k, all = Object.keys(m).filter(c => m[c].at.get(t) >= 6);
  if (!(at >= 365) || all.length < 15 || !(m.BTC?.at.get(t) >= 6)) return null;
  const six = c => lg(tr(m[c].k, m[c].at.get(t), 6)), x = [1, lg(tr(k, at, 1)), lg(tr(k, at, 6)), lg(tr(k, at, 42)), lg(tr(k, at, 360)), lg(range(k, at)), six('BTC'), mean(all.map(six)), weekend(t)];
  const y = x.reduce((a, v, i) => a + v * W[i], 0), past = Array.from({ length: 360 }, (_, j) => range(k, at - j)).sort((a, b) => a - b), mid = (past[179] + past[180]) / 2, pc = v => (Math.exp(v) - 1) * 100;
  return { coin, usual: pc(mid), guess: pc(Math.exp(y)), lo: pc(Math.exp(y + LO)), hi: pc(Math.exp(y + HI)), log: y, rel: y - Math.log(mid) };
}
export const sizeOf = rel => (rel > 0.15 ? 1 : rel < -0.15 ? -1 : 0);
export const movesNow = (m, t) => Object.keys(m).map(c => moveAt(m, c, t)).filter(Boolean).sort((a, b) => b.rel - a.rel);
// the same model on the loaded candles whose next 24 h are over: how often was "more / less than usual" right
export function moveCheck(m, t) {
  let n = 0, ok = 0, from = null;
  for (const c of Object.keys(m)) {
    const k = m[c].k, end = m[c].at.get(t);
    for (let i = 365; i + 6 <= end; i += 3) { const p = moveAt(m, c, k[i].t); if (!p) continue; n++; if ((p.rel > 0) === (range(k, i + 6) > Math.log(1 + p.usual / 100))) ok++; if (from == null || k[i].t < from) from = k[i].t; }
  }
  return n >= 100 ? { n, right: ok / n * 100, days: Math.round((t - from) / 864e5) } : null;
}

// ---- high-frequency trading: is the gap between buyer and seller worth the fee? ----
export const FEE = 0.11;                                                                             // %, in and out with market orders, futures
export function spreadRows(list, coins) {
  const by = new Map(list.map(x => [x.symbol, x]));
  return coins.flatMap(c => { const x = by.get(`${c}USDT`), b = Number(x?.bidPrice ?? x?.bid1Price), a = Number(x?.askPrice ?? x?.ask1Price); return b > 0 && a >= b ? [{ coin: c, s: (a - b) / ((a + b) / 2) * 100 }] : []; }).sort((p, q) => p.s - q.s);
}

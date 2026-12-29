// Market strength, coin ranking, Fear & Greed + BTC, Supertrend and harmonic patterns: the readings. No DOM here; Telegram uses this file too.
// Candles are closed ones: { t, o, h, l, c }. What each method did to past trades is in README, v2.81.0.
import { COINS } from './tested.js';

export const H4 = 144e5, RANK_LOOK = 84;                              // 84 candles of 4H = 14 days
// 3-of-3 trades with the star, split by the market: [trades, win %, average R]
export const MARKET_TEST = { same: [566, 58.8, 0.16], other: [39, 41, -0.21] };

export function emaOf(k, n = 200) { let e = k[0]?.c; return k.map(x => (e += (x.c - e) * 2 / (n + 1))); }

// ---- the whole market, 4H ----
export function marketOf(lists) {
  const m = {};
  for (const [coin, k] of Object.entries(lists)) if (k?.length >= 260) m[coin] = { k, e: emaOf(k), at: new Map(k.map((x, i) => [x.t, i])) };
  return m;
}
// Coins above their EMA 200 at the close of candle t; null when too few coins (or BTC) have that candle
export function strengthAt(m, t) {
  const on = Object.keys(m).filter(c => m[c].at.get(t) >= 200);
  if (on.length < 15 || !on.includes('BTC')) return null;
  const above = on.filter(c => { const i = m[c].at.get(t); return m[c].k[i].c > m[c].e[i]; }), btc = above.includes('BTC') ? 1 : -1;
  const side = btc > 0 && above.length * 2 > on.length ? 1 : btc < 0 && above.length * 2 < on.length ? -1 : 0;
  return { t, above, n: above.length, of: on.length, btc, side };
}
export function rankAt(m, t, look = RANK_LOOK) {
  return Object.keys(m).flatMap(coin => { const i = m[coin].at.get(t); return i >= look ? [{ coin, r: m[coin].k[i].c / m[coin].k[i - look].c - 1 }] : []; }).sort((a, b) => b.r - a.r);
}
// BTC's two weeks minus the middle altcoin's two weeks, in %
export function btcLead(m, t) {
  const r = rankAt(m, t), b = r.find(x => x.coin === 'BTC'), a = r.filter(x => x.coin !== 'BTC');
  return b && a.length >= 10 ? (b.r - a[a.length >> 1].r) * 100 : null;
}

// ---- Supertrend: [direction, line] for every candle ----
export function supertrend(k, n = 10, mult = 3) {
  let atr = 0, up = 0, lo = 0, d = 1;
  return k.map((x, i) => {
    const p = k[i - 1], tr = p ? Math.max(x.h - x.l, Math.abs(x.h - p.c), Math.abs(x.l - p.c)) : x.h - x.l;
    atr = i ? atr + (tr - atr) / n : tr;
    const mid = (x.h + x.l) / 2;
    let U = mid + mult * atr, L = mid - mult * atr;
    if (p) {
      if (!(U < up || p.c > up)) U = up;
      if (!(L > lo || p.c < lo)) L = lo;
      if (x.c > up) d = 1; else if (x.c < lo) d = -1;
    }
    up = U; lo = L;
    return [d, d > 0 ? L : U];
  });
}

// ---- harmonic patterns on swings of 3 ATR ----
// A swing point is known only after price turned 3 ATR away from it: i = where it is, seen = the candle that proved it
export function swings(k, mult = 3) {
  // the new leg starts at the turn, not at the candle that proved it: its extreme may already be behind us
  const far = (from, to, v) => { let b = to; for (let j = from + 1; j < to; j++) if (v(j) > v(b)) b = j; return b; };
  const out = [];
  if (!k.length) return out;
  let atr = k[0].h - k[0].l, hi = k[0].h, lo = k[0].l, ih = 0, il = 0, d = 0;
  k.forEach((x, i) => {
    atr += (x.h - x.l - atr) / 14;
    if (d >= 0) {
      if (x.h >= hi) { hi = x.h; ih = i; }
      if (hi - x.l > mult * atr && x.h < hi) { out.push({ i: ih, p: hi, side: 1, seen: i }); d = -1; il = far(ih, i, j => -k[j].l); lo = k[il].l; return; }
    }
    if (d <= 0) {
      if (x.l <= lo) { lo = x.l; il = i; }
      if (x.h - lo > mult * atr && x.l > lo) { out.push({ i: il, p: lo, side: -1, seen: i }); d = 1; ih = far(il, i, j => k[j].h); hi = k[ih].h; }
    }
  });
  return out;
}
const SHAPES = [['Gartley', 0.55, 0.68, 0.73, 0.84], ['Bat', 0.35, 0.55, 0.83, 0.93], ['Butterfly', 0.73, 0.84, 1.2, 1.7], ['Crab', 0.35, 0.66, 1.55, 1.7]];
export function harmonics(k) {
  const z = swings(k), out = [];
  for (let i = 4; i < z.length; i++) {
    const pts = z.slice(i - 4, i + 1), [x, a, b, c, e] = pts.map(q => q.p), xa = Math.abs(a - x), ab = Math.abs(b - a) / xa, bc = Math.abs(c - b) / Math.abs(b - a), ad = Math.abs(e - a) / xa;
    const s = bc >= 0.35 && bc <= 0.92 && SHAPES.find(q => ab >= q[1] && ab <= q[2] && ad >= q[3] && ad <= q[4]);
    if (s) out.push({ name: s[0], d: -pts[4].side, pts, seen: pts[4].seen, ab, bc, ad });
  }
  return out;
}

// ---- data ----
const row = x => ({ t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4] });
async function candles(coin, now, get) {
  try {
    const r = await get(`https://data-api.binance.vision/api/v3/klines?symbol=${coin}USDT&interval=4h&limit=500`);
    if (r.ok) return (await r.json()).map(row).filter(x => x.t + H4 <= now);
  } catch (_) {}
  try {
    const j = await (await get(`https://api.bybit.com/v5/market/kline?category=linear&symbol=${coin}USDT&interval=240&limit=500`)).json();
    return [...j.result.list].reverse().map(row).filter(x => x.t + H4 <= now);
  } catch (_) {}
  // both exchanges refused on this network: the site's own server has the same candles
  return (await (await get(`/api/klines?symbol=${coin}USDT&interval=4h&limit=500`)).json()).map(row).filter(x => x.t + H4 <= now);
}
let have = null, busy = null, tried = 0;
export const lastClosed = now => Math.floor(now / H4) * H4 - H4;
// The twenty coins, asked again once per 4H candle. A failed or incomplete load is tried again after a minute.
export function loadMarket(now = Date.now(), get = u => fetch(u, { signal: AbortSignal.timeout(9000) })) {
  if (have?.t === lastClosed(now)) return Promise.resolve(have);
  if (busy) return busy;
  if (now - tried < 60e3) return Promise.resolve(have);
  tried = now;
  busy = Promise.all(COINS.map(c => candles(c, now, get).catch(() => null))).then(l => {
    const m = marketOf(Object.fromEntries(COINS.map((c, i) => [c, l[i]]))), t = lastClosed(now);
    if (strengthAt(m, t)) have = { t, m };
    return have;
  }).finally(() => { busy = null; });
  return busy;
}
export const cachedMarket = () => have;

// 📏 How far a coin usually goes in a day and how much of that today has gone. 🔗 Which coins move together. Pure, candles are {t,o,h,l,c}.
// What both were worth on old data is in README, v2.89.0.
const DAY = 864e5;

// d1: closed day candles; small: closed candles of any smaller timeframe that cover today; price: the live one. The day starts 00:00 UTC (5:30 AM in Sri Lanka)
export const dayStart = (now = Date.now()) => Math.floor(now / DAY) * DAY;
export function dayRange(d1, small = [], price = null, now = Date.now()) {
  const t = dayStart(now), past = (d1 || []).filter(x => x.t < t).slice(-14); if (past.length < 14 || past.at(-1).t !== t - DAY) return null;
  const k = small.filter(x => x.t >= t), live = price > 0 ? [price] : []; if (!k.length && !live.length) return null;
  const o = past.at(-1).c, hi = Math.max(o, ...live, ...k.map(x => x.h)), lo = Math.min(o, ...live, ...k.map(x => x.l));
  const usual = past.reduce((a, x) => a + (x.h - x.l) / x.o, 0) / 14; if (!(usual > 0)) return null;
  const far = (hi - lo) / o, used = far / usual, room = usual * o;
  return { t, usual, far, used, hi, lo, up: used < 1 ? lo + room : null, down: used < 1 ? hi - room : null };
}

export const LOOK = 180;      // 30 days of 4H candles
// how alike the last LOOK moves of the coins are: { coins, r: { A: { B: -1..1 } } }
export function links(m, t, look = LOOK) {
  const moves = {};
  for (const coin of Object.keys(m)) { const i = m[coin].at.get(t), k = m[coin].k; if (i >= look && k[i - look].t === t - look * 144e5) moves[coin] = Array.from({ length: look }, (_, q) => Math.log(k[i - q].c / k[i - q - 1].c)); }
  const coins = Object.keys(moves), z = {}, r = {};
  for (const c of coins) { const v = moves[c], a = v.reduce((x, y) => x + y, 0) / look, s = Math.sqrt(v.reduce((x, y) => x + (y - a) ** 2, 0)); z[c] = v.map(x => (s > 0 ? (x - a) / s : 0)); }
  for (const a of coins) { r[a] = {}; for (const b of coins) r[a][b] = a === b ? 1 : Math.max(-1, Math.min(1, z[a].reduce((s, v, i) => s + v * z[b][i], 0))); }
  return { coins, r };
}
// n trades of the same size and side: how many separate trades that is, and how much more it swings than one
export function together(r, list) {
  let sum = 0; for (const a of list) for (const b of list) sum += r[a][b];
  sum = Math.max(sum, 1e-9); return { n: list.length, real: Math.min(list.length, list.length ** 2 / sum), swing: Math.sqrt(sum) };
}
export function pairsOf({ coins, r }) { const out = []; coins.forEach((a, i) => coins.slice(i + 1).forEach(b => out.push({ a, b, v: r[a][b] }))); return out.sort((x, y) => y.v - x.v); }

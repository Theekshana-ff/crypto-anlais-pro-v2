// Pure order-flow / structure detection on closed candles {t,o,h,l,c,v}
export function detect(k) {
  const n = k.length, z = [], marks = [], H = [], L = [];
  if (n < 30) return null;
  const atr = k.slice(-14).reduce((a, x) => a + x.h - x.l, 0) / 14 || k[n-1].c * 0.001;
  const avgV = k.reduce((a, x) => a + x.v, 0) / n;
  let trend = 0, hi = null, lo = null;
  for (let i = 6; i < n; i++) {
    const p = i - 3, w = k.slice(p - 3, p + 4);       // swing confirmed 3 bars later
    if (w.length === 7 && w.every(x => x.h <= k[p].h) && !(hi && hi.i === p)) { hi = { i: p, p: k[p].h }; H.push(hi); }
    if (w.length === 7 && w.every(x => x.l >= k[p].l) && !(lo && lo.i === p)) { lo = { i: p, p: k[p].l }; L.push(lo); }
    for (const [s, d] of [[hi, 1], [lo, -1]]) {
      if (!s || s.used || (k[i].c - s.p) * d <= 0) continue;
      s.used = 1;
      marks.push({ i, from: s.i, p: s.p, d, text: trend === -d ? 'CHoCH' : 'BOS' });
      trend = d;
      for (let j = i - 1; j > Math.max(0, i - 15); j--) if ((k[j].c - k[j].o) * d < 0) {   // order block
        const after = k.slice(i + 1);
        if (!after.some(x => (x.c - (d > 0 ? k[j].l : k[j].h)) * d < 0)) {
          const touched = after.some(x => d > 0 ? x.l <= k[j].h : x.h >= k[j].l);
          z.push({ type: 'ob', i: j, top: k[j].h, bot: k[j].l, d, tested: touched, text: (touched ? 'Tested ' : '') + (d > 0 ? 'Buy OB' : 'Sell OB') });
        }
        break;
      }
    }
    const x = k[i], range = x.h - x.l, body = Math.abs(x.c - x.o);
    if (x.v > avgV * 2 && body < range * 0.3) marks.push({ i, p: x.c > x.o ? x.l : x.h, d: x.c > x.o ? 1 : -1, text: 'ABS' });
  }
  for (let i = 2; i < n; i++) for (const d of [1, -1]) {                                   // open FVG
    const bot = d > 0 ? k[i-2].h : k[i].h, top = d > 0 ? k[i].l : k[i-2].l;
    if (top - bot > atr * 0.25) {
      let t2 = top, b2 = bot;
      for (const x of k.slice(i + 1)) { if (d > 0) t2 = Math.min(t2, x.l); else b2 = Math.max(b2, x.h); }
      if (t2 - b2 > atr * 0.1) z.push({ type: 'fvg', i: i - 1, top: t2, bot: b2, d, tested: t2 < top || b2 > bot, text: t2 < top || b2 > bot ? 'FVG½' : 'FVG' });
    }
  }
  const price = k[n-1].c, levels = [];
  for (const s of [...H, ...L]) {
    const g = levels.find(v => Math.abs(v.p - s.p) < atr * 0.4);
    if (g) { g.p = (g.p * g.n + s.p) / (g.n + 1); g.n++; g.i = Math.min(g.i, s.i); } else levels.push({ p: s.p, n: 1, i: s.i });
  }
  const sup = levels.filter(v => v.p < price).sort((a, b) => b.p - a.p).slice(0, 2);
  const res = levels.filter(v => v.p > price).sort((a, b) => a.p - b.p).slice(0, 2);
  for (const [arr, text, d] of [[H, 'EQH liquidity', -1], [L, 'EQL liquidity', 1]]) {
    const [a, b] = arr.slice(-2);
    if (b && Math.abs(a.p - b.p) < atr * 0.15 && !k.slice(b.i + 1).some(x => d < 0 ? x.h > b.p : x.l < b.p)) z.push({ type: 'liq', i: a.i, top: b.p, bot: b.p, d, text });
  }
  const min = Math.min(...k.map(x => x.l)), max = Math.max(...k.map(x => x.h)), step = (max - min) / 40 || 1;
  const bins = Array(40).fill(0);
  for (const x of k) {
    const a = Math.min(39, Math.floor((x.l - min) / step)), b = Math.min(39, Math.floor((x.h - min) / step));
    for (let j = a; j <= b; j++) bins[j] += x.v / (b - a + 1);
  }
  const poc = bins.indexOf(Math.max(...bins)), total = bins.reduce((a, b) => a + b, 0);
  let a = poc, b = poc, s = bins[poc];
  while (s < total * 0.7 && (a > 0 || b < 39)) (b > 38 || (a > 0 && bins[a-1] >= bins[b+1])) ? s += bins[--a] : s += bins[++b];
  const profile = { bins, min, step, poc: min + (poc + 0.5) * step, val: min + a * step, vah: min + (b + 1) * step };
  const mom = (price - k[n-11].c) / atr;
  const v3 = k.slice(-3).map(x => x.v), exhaust = v3[0] > v3[1] && v3[1] > v3[2] && Math.abs(price - k[n-4].c) > atr;
  return { atr, z: z.slice(-12), marks: marks.slice(-10), sup, res, profile, trend, mom, exhaust, price };
}

export const FEE_RT = 0.0011;      // taker fee, entry + exit (Bybit 0.055% per side)
const MIN_RISK = FEE_RT * 4;       // a tighter stop loses a quarter or more of the risk to fees
// names Bybit may use for one coin: PEPEUSDT, 1000PEPEUSDT, SHIB1000USDT -> [symbol, coins in one contract]
export const perpNames = pair => [[pair, 1], ['1000' + pair, 1000], [pair.replace(/USDT$/, '1000USDT'), 1000]];
export const TRADE_TF = '4H';      // the only timeframe where this rule was not a clear loser in the 2023-2026 test

// Volume breakout on the last closed candle k.at(-1): close beyond the previous 48 candles with 1.5x volume. SL 2 ATR, TP 2 ATR (1R).
// TP was moved from 2R to 1R at the owner's request for more wins (54% instead of 39%); the average per trade is lower. See README.
export function planSetup(k, atr) {
  if (k.length < 50 || !(atr > 0)) return { plan: null, hi: null, lo: null, volX: 0 };
  const x = k.at(-1), prev = k.slice(-49, -1), hi = Math.max(...prev.map(y => y.h)), lo = Math.min(...prev.map(y => y.l));
  const avg = k.slice(-20).reduce((s, y) => s + y.v, 0) / 20, volX = avg ? x.v / avg : 0;
  const d = x.c > hi && x.c > x.o ? 1 : x.c < lo && x.c < x.o ? -1 : 0, risk = 2 * atr, entry = x.c;
  const plan = d && volX > 1.5 && risk >= entry * MIN_RISK && risk < entry ? { d, entry, sl: entry - d * risk, tp: entry + d * risk, rr: 1 } : null;
  // levels the NEXT close has to break
  const n = k.slice(-48);
  return { plan, volX, hi: Math.max(...n.map(y => y.h)), lo: Math.min(...n.map(y => y.l)) };
}

// ⭐ Strong: a breakout with more than 2x volume, in the direction of the 4H trend (EMA50 against EMA200).
// k = closed candles up to and including the signal candle. Fewer than 200 candles: no trend to read, so not strong.
export function isStrong(k, d) {
  if (k.length < 200) return false;
  const ema = n => { let e = k[0].c; for (const x of k) e += (x.c - e) * 2 / (n + 1); return e; };
  return planSetup(k.slice(-50), 1).volX > 2 && (ema(50) - ema(200)) * d > 0;
}

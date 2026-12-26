// Market data + features for the AI trade plan (v2.47.0).
// The AI Analyst builds its own Entry / SL / TP from RAW market data, not from the app's SMC / Fib / MSNR engines:
//   candles (3 timeframes + daily), key levels (PDH/PDL/PWH/PWL/PMH/PML, opens, sessions, VWAP, volume profile),
//   liquidity (equal highs/lows, unswept swings, recent sweeps, order-book walls), order flow (taker delta / CVD,
//   volume, absorption), derivatives (funding, open interest, long/short ratios) and news (added by the caller).
// Everything here is plain functions over closed candles, so it is testable without a network.
const deps = require('./ai-deps');
const futures = require('./futures-data');

const DAY = 86400000;
const TF_MS = { '5m': 300000, '15m': 900000, '1H': 3600000, '4H': 14400000, '1D': DAY };
const IV = { '5m': '5m', '15m': '15m', '1H': '1h', '4H': '4h', '1D': '1d' };
const SPOT_BASES = ['https://data-api.binance.vision/api/v3', 'https://api.binance.com/api/v3'];
const FAPI = 'https://fapi.binance.com';
const BYBIT = 'https://api.bybit.com';
const BYBIT_IV = { '5m': '5', '15m': '15', '1H': '60', '4H': '240', '1D': 'D' };
const FETCH_TIMEOUT_MS = 5500;

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

// 6 significant digits keeps the prompt short and the numbers honest.
function rp(v) {
  if (!finite(v)) return null;
  if (v === 0) return 0;
  const m = Math.pow(10, 5 - Math.floor(Math.log10(Math.abs(v))));
  return Math.round(v * m) / m;
}
const pct = (v, d = 2) => (finite(v) ? Number(v.toFixed(d)) : null);

// ---------------------------------------------------------------- network
async function getJson(url, ms = FETCH_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await deps.fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!r || !r.ok) return null;
    return await r.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function spotJson(path) {
  for (const base of SPOT_BASES) {
    const j = await getJson(base + path);
    if (j) return j;
  }
  return null;
}

// Closed candles only: the forming candle is dropped, exactly like the rest of the app.
function parseKlines(rows, now = Date.now()) {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 7) continue;
    const c = { time: num(r[0]), open: num(r[1]), high: num(r[2]), low: num(r[3]), close: num(r[4]), volume: num(r[5]), closeTime: num(r[6]), takerBuy: num(r[9]) };
    if (![c.time, c.open, c.high, c.low, c.close, c.volume, c.closeTime].every(finite)) continue;
    if (c.high < c.low || c.high < Math.max(c.open, c.close) - 1e-12 || c.low > Math.min(c.open, c.close) + 1e-12) continue;
    if (c.closeTime >= now) continue;
    out.push(c);
  }
  return out;
}

// v2.54.0: coins that are not on Binance spot (Bybit-only listings, perp-only coins) fall back to Bybit spot, then Bybit perp.
// Bybit candles have no taker-buy volume, so those candles simply carry no taker delta (the analysis already handles that).
async function getBybitKlines(pair, tf, limit, now) {
  if (!BYBIT_IV[tf]) return null;
  for (const category of ['spot', 'linear']) {
    const j = await getJson(`${BYBIT}/v5/market/kline?category=${category}&symbol=${pair}&interval=${BYBIT_IV[tf]}&limit=${limit}`);
    const list = j && j.result && Array.isArray(j.result.list) ? j.result.list : null;
    if (!list || !list.length) continue;
    const rows = list.slice().reverse().map((r) => [Number(r[0]), r[1], r[2], r[3], r[4], r[5], Number(r[0]) + TF_MS[tf] - 1]);
    const c = parseKlines(rows, now);
    if (c.length) return c;
  }
  return null;
}

async function getKlines(pair, tf, limit, now) {
  const j = await spotJson(`/klines?symbol=${pair}&interval=${IV[tf]}&limit=${limit}`);
  const c = parseKlines(j, now);
  if (c.length) return c;
  return getBybitKlines(pair, tf, limit, now);
}

async function getPrice(pair) {
  const j = await spotJson(`/ticker/price?symbol=${pair}`);
  const p = j && num(j.price);
  if (finite(p) && p > 0) return p;
  for (const category of ['spot', 'linear']) {
    const b = await getJson(`${BYBIT}/v5/market/tickers?category=${category}&symbol=${pair}`);
    const row = b && b.result && Array.isArray(b.result.list) ? b.result.list[0] : null;
    const bp = row && num(row.lastPrice);
    if (finite(bp) && bp > 0) return bp;
  }
  return null;
}

async function getDepth(pair) {
  const f = (a) => a.map((x) => [num(x[0]), num(x[1])]).filter((x) => finite(x[0]) && finite(x[1]) && x[1] > 0);
  const j = await spotJson(`/depth?symbol=${pair}&limit=100`);
  if (j && Array.isArray(j.bids) && Array.isArray(j.asks) && j.bids.length && j.asks.length) return { bids: f(j.bids), asks: f(j.asks) };
  for (const category of ['spot', 'linear']) {
    const b = await getJson(`${BYBIT}/v5/market/orderbook?category=${category}&symbol=${pair}&limit=50`);
    const r = b && b.result;
    if (r && Array.isArray(r.b) && Array.isArray(r.a) && r.b.length && r.a.length) return { bids: f(r.b), asks: f(r.a) };
  }
  return null;
}

// Real taker flow: the last 1000 Bybit perp prints (side = the aggressor). Not reachable from every region, so it is optional.
async function getLiveTrades(pair) {
  const j = await getJson(`${BYBIT}/v5/market/recent-trade?category=linear&symbol=${pair}&limit=1000`);
  const list = j && j.result && Array.isArray(j.result.list) ? j.result.list : null;
  if (!list) return null;
  const out = [];
  for (const x of list) {
    const t = num(x.time), p = num(x.price), v = num(x.size);
    if (finite(t) && finite(p) && finite(v) && p > 0 && v > 0 && (x.side === 'Buy' || x.side === 'Sell')) out.push({ t, p, v, buy: x.side === 'Buy' });
  }
  return out.length >= 50 ? out : null;
}

async function getDerivs(pair) {
  const f = `${FAPI}/fapi/v1`;
  const d = `${FAPI}/futures/data`;
  const [prem, fund, oiNow, oiHist, ls, top, taker] = await Promise.all([
    getJson(`${f}/premiumIndex?symbol=${pair}`),
    getJson(`${f}/fundingRate?symbol=${pair}&limit=8`),
    getJson(`${f}/openInterest?symbol=${pair}`),
    getJson(`${d}/openInterestHist?symbol=${pair}&period=1h&limit=25`),
    getJson(`${d}/globalLongShortAccountRatio?symbol=${pair}&period=1h&limit=1`),
    getJson(`${d}/topLongShortPositionRatio?symbol=${pair}&period=1h&limit=1`),
    getJson(`${d}/takerlongshortRatio?symbol=${pair}&period=1h&limit=6`)
  ]);
  const out = { prem, fund, oiNow, oiHist, ls, top, taker };
  if (prem || oiHist) return { ...out, source: 'binance' };
  return futures.other(getJson, pair);
}

// data: { pair, now, price, candles: { tf: [...] }, depth, derivs, missing: [tf] }
async function collect(pair, tfs, now = Date.now()) {
  const need = [...new Set([...tfs, '1H', '1D'])];
  const [kl, price, depth, derivs, liveTrades] = await Promise.all([
    Promise.all(need.map((tf) => getKlines(pair, tf, tf === '1D' ? 120 : 600, now))),
    getPrice(pair),
    getDepth(pair),
    getDerivs(pair),
    getLiveTrades(pair)
  ]);
  const candles = {};
  const missing = [];
  need.forEach((tf, i) => {
    candles[tf] = kl[i];
    const min = tf === '1D' && !tfs.includes('1D') ? 20 : 60;
    if (!kl[i] || kl[i].length < min) missing.push(tf);
  });
  return { pair, now, price, candles, depth, derivs, liveTrades, missing };
}

// ---------------------------------------------------------------- indicators
function atr(c, p = 14) {
  if (!Array.isArray(c) || c.length < p + 1) return null;
  let s = 0;
  for (let i = c.length - p; i < c.length; i++) {
    const pc = c[i - 1].close;
    s += Math.max(c[i].high - c[i].low, Math.abs(c[i].high - pc), Math.abs(c[i].low - pc));
  }
  const v = s / p;
  return v > 0 ? v : null;
}

function ema(values, p) {
  if (!values || values.length < p) return null;
  const k = 2 / (p + 1);
  let e = values.slice(0, p).reduce((a, b) => a + b, 0) / p;
  for (let i = p; i < values.length; i++) e = values[i] * k + e * (1 - k);
  return e;
}

function rsi(c, p = 14) {
  if (!c || c.length < p + 1) return null;
  let g = 0, l = 0;
  for (let i = c.length - p; i < c.length; i++) {
    const d = c[i].close - c[i - 1].close;
    if (d >= 0) g += d; else l -= d;
  }
  if (g + l === 0) return 50;
  return 100 - 100 / (1 + g / (l || 1e-12));
}

function pivots(c, k = 3) {
  const highs = [], lows = [];
  if (!c || c.length < 2 * k + 1) return { highs, lows };
  for (let i = k; i < c.length - k; i++) {
    let h = true, l = true;
    for (let j = i - k; j <= i + k; j++) {
      if (j === i) continue;
      if (c[j].high >= c[i].high) h = false;
      if (c[j].low <= c[i].low) l = false;
    }
    if (h) highs.push({ i, p: c[i].high });
    if (l) lows.push({ i, p: c[i].low });
  }
  return { highs, lows };
}

function trendOf(c) {
  if (!c || c.length < 60) return null;
  const closes = c.map((x) => x.close);
  const last = closes[closes.length - 1];
  const e21 = ema(closes, 21), e50 = ema(closes, 50), e200 = closes.length >= 200 ? ema(closes, 200) : null;
  const pv = pivots(c, 3);
  const h = pv.highs.slice(-2), l = pv.lows.slice(-2);
  let structure = 'range';
  if (h.length === 2 && l.length === 2) {
    const hh = h[1].p > h[0].p, hl = l[1].p > l[0].p;
    structure = hh && hl ? 'uptrend (HH+HL)' : (!hh && !hl ? 'downtrend (LH+LL)' : 'mixed');
  }
  const stack = last > e21 && e21 > e50 ? 'bullish' : (last < e21 && e21 < e50 ? 'bearish' : 'mixed');
  const w = c.slice(-50);
  const hi = Math.max(...w.map((x) => x.high)), lo = Math.min(...w.map((x) => x.low));
  const a = atr(c);
  return {
    structure, emaStack: stack, ema21: rp(e21), ema50: rp(e50), ema200: rp(e200), rsi: pct(rsi(c), 0),
    atr: rp(a), atrPct: pct(a / last * 100, 2), rangeHigh: rp(hi), rangeLow: rp(lo),
    rangePosPct: hi > lo ? pct((last - lo) / (hi - lo) * 100, 0) : null, lastClose: rp(last)
  };
}

// Resting liquidity: clusters of 2+ pivots at nearly the same price that price has not traded through since.
function equalLevels(c, tol, k = 3) {
  const pv = pivots(c, k);
  const make = (arr, dir) => {
    const sorted = arr.slice().sort((a, b) => a.p - b.p);
    const out = [];
    let g = [];
    const flush = () => {
      if (g.length >= 2) {
        const last = g.reduce((m, x) => Math.max(m, x.i), 0);
        const level = dir > 0 ? Math.max(...g.map((x) => x.p)) : Math.min(...g.map((x) => x.p));
        const later = c.slice(last + 1);
        const swept = dir > 0 ? later.some((x) => x.high > level) : later.some((x) => x.low < level);
        if (!swept) out.push({ price: level, count: g.length, i: last });
      }
      g = [];
    };
    for (const p of sorted) {
      if (g.length && p.p - g[0].p > tol) flush();
      g.push(p);
    }
    flush();
    return out.sort((a, b) => b.i - a.i).slice(0, 3);
  };
  return { eqh: make(pv.highs.slice(-12), 1), eql: make(pv.lows.slice(-12), -1) };
}

// Swing highs / lows that were never traded through again.
function unsweptSwings(c, k = 5, look = 150) {
  const start = Math.max(0, c.length - look);
  const pv = pivots(c, k);
  const highs = pv.highs.filter((x) => x.i >= start && !c.slice(x.i + 1).some((y) => y.high > x.p));
  const lows = pv.lows.filter((x) => x.i >= start && !c.slice(x.i + 1).some((y) => y.low < x.p));
  return { highs, lows };
}

// A sweep: a candle trades beyond an older swing extreme and closes back inside it.
function recentSweeps(c, window = 30, k = 3) {
  const pv = pivots(c, k);
  const out = [];
  const n = c.length;
  for (let j = Math.max(k + 3, n - window); j < n; j++) {
    for (const h of pv.highs) {
      if (h.i > j - 3) continue;
      if (c.slice(h.i + 1, j).some((x) => x.high > h.p)) continue;
      if (c[j].high > h.p && c[j].close < h.p) out.push({ side: 'highs swept (buy-side liquidity taken)', level: h.p, age: n - 1 - j });
    }
    for (const l of pv.lows) {
      if (l.i > j - 3) continue;
      if (c.slice(l.i + 1, j).some((x) => x.low < l.p)) continue;
      if (c[j].low < l.p && c[j].close > l.p) out.push({ side: 'lows swept (sell-side liquidity taken)', level: l.p, age: n - 1 - j });
    }
  }
  return out.sort((a, b) => a.age - b.age).slice(0, 3);
}

// Unfilled imbalances (3-candle gaps). Counted as filled once price trades back to the middle of the gap.
function fvgs(c, atrv, win = 120) {
  const out = [];
  if (!c || c.length < 5 || !atrv) return out;
  for (let i = Math.max(2, c.length - win); i < c.length; i++) {
    const bullGap = c[i].low - c[i - 2].high;
    const bearGap = c[i - 2].low - c[i].high;
    if (bullGap >= 0.25 * atrv) {
      const mid = c[i - 2].high + bullGap / 2;
      if (!c.slice(i + 1).some((x) => x.low <= mid)) out.push({ kind: 'bull', lo: c[i - 2].high, hi: c[i].low, age: c.length - 1 - i });
    } else if (bearGap >= 0.25 * atrv) {
      const mid = c[i].high + bearGap / 2;
      if (!c.slice(i + 1).some((x) => x.high >= mid)) out.push({ kind: 'bear', lo: c[i].high, hi: c[i - 2].low, age: c.length - 1 - i });
    }
  }
  return out;
}

function volumeProfile(c, bins = 48) {
  if (!c || c.length < 30) return null;
  const lo = Math.min(...c.map((x) => x.low)), hi = Math.max(...c.map((x) => x.high));
  if (!(hi > lo)) return null;
  const step = (hi - lo) / bins;
  const v = new Array(bins).fill(0);
  for (const x of c) {
    const a = Math.max(0, Math.min(bins - 1, Math.floor((x.low - lo) / step)));
    const b = Math.max(0, Math.min(bins - 1, Math.floor((x.high - lo) / step)));
    const share = x.volume / (b - a + 1);
    for (let i = a; i <= b; i++) v[i] += share;
  }
  const total = v.reduce((s, x) => s + x, 0);
  if (!(total > 0)) return null;
  let poc = 0;
  for (let i = 1; i < bins; i++) if (v[i] > v[poc]) poc = i;
  let a = poc, b = poc, acc = v[poc];
  while (acc < total * 0.7 && (a > 0 || b < bins - 1)) {
    const up = b < bins - 1 ? v[b + 1] : -1, dn = a > 0 ? v[a - 1] : -1;
    if (up >= dn) { b++; acc += v[b]; } else { a--; acc += v[a]; }
  }
  const mid = (i) => lo + step * (i + 0.5);
  return { poc: mid(poc), vah: lo + step * (b + 1), val: lo + step * a };
}

function vwap(c, startMs) {
  let pv = 0, vv = 0;
  for (const x of c) {
    if (x.time < startMs) continue;
    pv += (x.high + x.low + x.close) / 3 * x.volume;
    vv += x.volume;
  }
  return vv > 0 ? pv / vv : null;
}

// ---------------------------------------------------------------- key levels
function dayKeyLevels(d1, h1, now) {
  const out = {};
  const todayStart = Math.floor(now / DAY) * DAY;
  const dow = (new Date(todayStart).getUTCDay() + 6) % 7;   // Mon=0
  const weekStart = todayStart - dow * DAY;
  const prevWeekStart = weekStart - 7 * DAY;
  const d = new Date(todayStart);
  const monthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const prevMonthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1);
  const hl = (arr) => (arr.length ? { hi: Math.max(...arr.map((x) => x.high)), lo: Math.min(...arr.map((x) => x.low)), n: arr.length } : null);
  if (d1 && d1.length) {
    const pd = d1.filter((x) => x.time === todayStart - DAY);
    if (pd.length) { out.PDH = pd[0].high; out.PDL = pd[0].low; }
    const pw = hl(d1.filter((x) => x.time >= prevWeekStart && x.time < weekStart));
    if (pw && pw.n >= 5) { out.PWH = pw.hi; out.PWL = pw.lo; }
    const pm = hl(d1.filter((x) => x.time >= prevMonthStart && x.time < monthStart));
    if (pm && pm.n >= 27) { out.PMH = pm.hi; out.PML = pm.lo; }
    const mo = d1.find((x) => x.time === monthStart);
    if (mo) out.monthOpen = mo.open;
  }
  if (h1 && h1.length) {
    const t = h1.find((x) => x.time >= todayStart);
    if (t) out.dayOpen = t.open;
    const w = h1.find((x) => x.time >= weekStart);
    if (w) out.weekOpen = w.open;
  }
  return { levels: out, todayStart, weekStart };
}

// kill zones follow New York time: 1h earlier (UTC) during US daylight saving (same rule as public/js/datetime.js)
const NY_HOUR = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' });
function sessionLevels(h1, now) {
  const out = {};
  const todayStart = Math.floor(now / DAY) * DAY;
  const hour = new Date(now).getUTCHours();
  const asiaDay = hour >= 7 ? todayStart : todayStart - DAY;
  const asia = h1.filter((x) => x.time >= asiaDay && x.time < asiaDay + 7 * 3600000);
  if (asia.length >= 5) { out.AsiaHigh = Math.max(...asia.map((x) => x.high)); out.AsiaLow = Math.min(...asia.map((x) => x.low)); }
  if (hour >= 8) {
    const lon = h1.filter((x) => x.time >= todayStart + 7 * 3600000 && x.time < todayStart + 16 * 3600000);
    if (lon.length >= 1) { out.LondonHigh = Math.max(...lon.map((x) => x.high)); out.LondonLow = Math.min(...lon.map((x) => x.low)); }
  }
  let name = 'Asia / off-hours';
  if (hour >= 7 && hour < 12) name = 'London';
  else if (hour >= 12 && hour < 16) name = 'London + New York overlap';
  else if (hour >= 16 && hour < 21) name = 'New York';
  const s = ((hour - Number(NY_HOUR.format(new Date(now))) + 24) % 24) === 4 ? -1 : 0;
  const killzone = (hour >= 7 + s && hour < 10 + s) ? 'London killzone' : ((hour >= 12 + s && hour < 15 + s) ? 'New York killzone' : null);
  return { levels: out, session: name, killzone, utcHour: hour };
}

function roundLevels(price) {
  if (!(price > 0)) return [];
  const mag = Math.pow(10, Math.floor(Math.log10(price)));
  const step = mag / 10;
  const dn = Math.floor(price / step) * step;
  const up = dn + step;
  const major = mag / 2;
  const out = [{ price: dn, kind: 'round' }, { price: up, kind: 'round' }];
  const mdn = Math.floor(price / major) * major;
  if (mdn !== dn) out.push({ price: mdn, kind: 'round (major)' });
  if (mdn + major !== up) out.push({ price: mdn + major, kind: 'round (major)' });
  return out;
}

// ---------------------------------------------------------------- order flow
function flowOf(c, atrv, n = 20) {
  if (!c || c.length < n + 2) return null;
  const s = c.slice(-n);
  if (!s.every((x) => finite(x.takerBuy) && x.volume >= 0)) return null;
  const delta = s.map((x) => 2 * x.takerBuy - x.volume);
  let run = 0;
  const cvd = delta.map((d) => (run += d));
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const vol = (a) => sum(a.map((x) => x.volume));
  const dp = (k) => { const v = vol(s.slice(-k)); return v > 0 ? sum(delta.slice(-k)) / v * 100 : 0; };
  const avgVol = vol(c.slice(-n - 1, -1)) / n;
  const last = c[c.length - 1];
  const closes = s.map((x) => x.close);
  const cmax = Math.max(...cvd), cmin = Math.min(...cvd), crange = cmax - cmin;
  let divergence = 'none';
  if (atrv && crange > 0) {
    const pmax = Math.max(...closes), pmin = Math.min(...closes);
    if (last.close >= pmax - 0.2 * atrv && cvd[cvd.length - 1] < cmax - 0.35 * crange) divergence = 'bearish (price at the high, CVD fading)';
    else if (last.close <= pmin + 0.2 * atrv && cvd[cvd.length - 1] > cmin + 0.35 * crange) divergence = 'bullish (price at the low, CVD rising)';
  }
  let absorption = null;
  if (atrv && avgVol > 0) {
    for (let k = 1; k <= 3; k++) {
      const x = c[c.length - k];
      if (x.volume > 1.8 * avgVol && Math.abs(x.close - x.open) < 0.35 * atrv) {
        const d = 2 * x.takerBuy - x.volume;
        absorption = `${k - 1} candle(s) ago: big volume, small body, delta ${d >= 0 ? 'buy' : 'sell'}-heavy`;
        break;
      }
    }
  }
  return {
    deltaPct1: pct(dp(1), 1), deltaPct5: pct(dp(5), 1), deltaPct20: pct(dp(20), 1),
    cvdTrend: cvd[cvd.length - 1] > cvd[Math.floor(cvd.length / 2)] ? 'rising' : 'falling',
    divergence, rvol: avgVol > 0 ? pct(last.volume / avgVol, 2) : null, absorption
  };
}

// Taker delta from the real prints (never guessed): whole window, the last minute, and the biggest prints.
function liveFlowOf(trades) {
  if (!Array.isArray(trades) || trades.length < 50) return null;
  const tMax = Math.max(...trades.map((x) => x.t)), tMin = Math.min(...trades.map((x) => x.t));
  const win = (from) => {
    let b = 0, s = 0;
    for (const x of trades) if (x.t >= from) { if (x.buy) b += x.v; else s += x.v; }
    return { b, s, d: b + s > 0 ? (b - s) / (b + s) * 100 : 0 };
  };
  const all = win(tMin), last = win(tMax - 60000);
  const avg = trades.reduce((a, x) => a + x.v, 0) / trades.length;
  const big = trades.filter((x) => x.v >= avg * 10);
  const bigBuy = big.filter((x) => x.buy).reduce((a, x) => a + x.v, 0), bigSell = big.filter((x) => !x.buy).reduce((a, x) => a + x.v, 0);
  return {
    source: 'Bybit perp, last 1000 prints', windowSec: Math.round((tMax - tMin) / 1000),
    deltaPctWindow: pct(all.d, 1), deltaPctLast60s: pct(last.d, 1),
    bigPrints: big.length, bigPrintsRead: big.length < 2 ? 'few' : (bigBuy > bigSell * 1.5 ? 'big buyers' : (bigSell > bigBuy * 1.5 ? 'big sellers' : 'balanced'))
  };
}

function derivsOf(raw, h1) {
  if (!raw) return null;
  const out = raw.source ? { source: raw.source } : {};
  const pr = raw.prem && !Array.isArray(raw.prem) ? raw.prem : null;
  if (pr && num(pr.lastFundingRate) != null) out.fundingPct = pct(num(pr.lastFundingRate) * 100, 4);
  if (Array.isArray(raw.fund) && raw.fund.length) {
    const v = raw.fund.map((x) => num(x.fundingRate)).filter(finite);
    if (v.length) out.fundingAvg8Pct = pct(v.reduce((a, b) => a + b, 0) / v.length * 100, 4);
  }
  if (finite(out.fundingPct)) out.fundingRead = out.fundingPct > 0.05 ? 'crowded longs (squeeze risk down)' : (out.fundingPct < -0.05 ? 'crowded shorts (squeeze risk up)' : 'neutral');
  const hist = Array.isArray(raw.oiHist) ? raw.oiHist.map((x) => num(x.sumOpenInterestValue)).filter(finite) : [];
  const closes = h1 ? h1.map((x) => x.close) : [];
  const chg = (a, k) => (a.length > k && a[a.length - 1 - k] > 0 ? (a[a.length - 1] / a[a.length - 1 - k] - 1) * 100 : null);
  const read = (oi, px) => {
    if (!finite(oi) || !finite(px)) return null;
    if (Math.abs(oi) < 0.3) return 'OI flat';
    if (oi > 0) return px >= 0 ? 'OI up + price up: new longs' : 'OI up + price down: new shorts';
    return px >= 0 ? 'OI down + price up: short covering' : 'OI down + price down: longs closing';
  };
  if (hist.length >= 5) {
    out.oiChange4hPct = pct(chg(hist, 4), 2);
    out.oiChange24hPct = pct(chg(hist, 24), 2);
    out.oiRead4h = read(chg(hist, 4), chg(closes, 4));
    out.oiRead24h = read(chg(hist, 24), chg(closes, 24));
  }
  const ls = Array.isArray(raw.ls) && raw.ls[0] ? num(raw.ls[0].longShortRatio) : null;
  if (finite(ls)) out.accountsLongShortRatio = pct(ls, 2);
  const top = Array.isArray(raw.top) && raw.top[0] ? num(raw.top[0].longShortRatio) : null;
  if (finite(top)) out.topTradersLongShortRatio = pct(top, 2);
  if (Array.isArray(raw.taker) && raw.taker.length) {
    const v = raw.taker.map((x) => num(x.buySellRatio)).filter(finite);
    if (v.length) out.takerBuySellRatio6h = pct(v.reduce((a, b) => a + b, 0) / v.length, 3);
  }
  return Object.keys(out).some((k) => k !== 'source') ? out : null;
}

function depthOf(d, price) {
  if (!d) return null;
  const bestBid = d.bids[0][0], bestAsk = d.asks[0][0];
  const mid = (bestBid + bestAsk) / 2;
  const notion = (a, lim, dir) => a.filter((x) => (dir > 0 ? x[0] <= mid * (1 + lim) : x[0] >= mid * (1 - lim))).reduce((s, x) => s + x[0] * x[1], 0);
  const b1 = notion(d.bids, 0.01, -1), a1 = notion(d.asks, 0.01, 1);
  const bucket = mid * 0.0005;
  const walls = (arr) => {
    const m = new Map();
    for (const [p, q] of arr) { const k = Math.round(p / bucket); m.set(k, (m.get(k) || 0) + p * q); }
    const vals = [...m.values()].sort((x, y) => x - y);
    const med = vals.length ? vals[Math.floor(vals.length / 2)] : 0;
    return [...m.entries()].map(([k, usd]) => ({ price: k * bucket, usd })).filter((x) => x.usd >= 3 * med && med > 0).sort((x, y) => y.usd - x.usd).slice(0, 2);
  };
  const w = (arr, side) => arr.map((x) => ({ side, price: x.price, usd: Math.round(x.usd), distPct: pct((x.price - price) / price * 100, 2) }));
  return {
    imbalance1pct: (a1 + b1) > 0 ? pct((b1 - a1) / (a1 + b1) * 100, 0) : null,
    bidsUsd1pct: Math.round(b1), asksUsd1pct: Math.round(a1),
    bidWalls: w(walls(d.bids), 'bid'), askWalls: w(walls(d.asks), 'ask'),
    note: 'spot order book, top 100 levels; walls can be spoofed and move fast'
  };
}

// ---------------------------------------------------------------- levels table
const PRIORITY = { PDH: 1, PDL: 1, PWH: 1, PWL: 1, PMH: 1, PML: 1, EQH: 1, EQL: 1, Asia: 2, London: 2, dayOpen: 2, weekOpen: 2, monthOpen: 2, VWAP: 3, POC: 3, VAH: 3, VAL: 3, wall: 3, Swing: 4, FVG: 5, round: 6 };
const LIQ = /^(PDH|PDL|PWH|PWL|PMH|PML|EQH|EQL|Asia|London|Swing)/;

function buildLevels(cand, price, atrM) {
  if (!atrM) return [];
  const clean = cand.filter((x) => finite(x.price) && x.price > 0 && Math.abs(x.price - price) <= 8 * atrM);
  const pri = (k) => { const w = String(k).split(/[ (]/)[0]; return PRIORITY[w] || 7; };
  clean.sort((a, b) => a.price - b.price);
  const groups = [];
  const tol = 0.08 * atrM;
  for (const x of clean) {
    const g = groups[groups.length - 1];
    if (g && x.price - g.first <= tol) g.items.push(x); else groups.push({ first: x.price, items: [x] });
  }
  const merged = groups.map((g) => {
    const best = g.items.slice().sort((a, b) => pri(a.kind) - pri(b.kind))[0];
    return { price: best.price, kind: [...new Set(g.items.map((x) => x.kind))].slice(0, 3).join(' + '), liq: g.items.some((x) => LIQ.test(x.kind)) };
  });
  const above = merged.filter((x) => x.price > price).sort((a, b) => a.price - b.price).slice(0, 10);
  const below = merged.filter((x) => x.price <= price).sort((a, b) => b.price - a.price).slice(0, 10);
  const fin = (arr, p) => arr.map((x, i) => ({ id: `${p}${i + 1}`, price: rp(x.price), kind: x.kind, liq: x.liq, distAtr: pct(Math.abs(x.price - price) / atrM, 2), distPct: pct((x.price - price) / price * 100, 2) }));
  return [...fin(above, 'U'), ...fin(below, 'D')];
}

// ---------------------------------------------------------------- main analysis
// tfs = [higher, middle, lower] timeframe. Returns everything the prompt and the validator need.
function analyze(data, tfs, now = data.now || Date.now()) {
  const [hTf, mTf, lTf] = tfs;
  const C = data.candles;
  const price = finite(data.price) && data.price > 0 ? data.price : C[lTf][C[lTf].length - 1].close;
  const atrH = atr(C[hTf]), atrM = atr(C[mTf]), atrL = atr(C[lTf]);
  const h1 = C['1H'] || [];
  const cand = [];
  const add = (price2, kind) => { if (finite(price2)) cand.push({ price: price2, kind }); };

  const dk = dayKeyLevels(C['1D'], h1, now);
  for (const [k, v] of Object.entries(dk.levels)) add(v, k);
  const ses = sessionLevels(h1, now);
  const sesNames = { AsiaHigh: 'Asia High', AsiaLow: 'Asia Low', LondonHigh: 'London High', LondonLow: 'London Low' };
  for (const [k, v] of Object.entries(ses.levels)) add(v, sesNames[k] || k);

  const lowC = C[lTf];
  const dV = vwap(lowC.length ? lowC : h1, dk.todayStart);
  const wV = vwap(h1, dk.weekStart);
  add(dV, 'VWAP day'); add(wV, 'VWAP week');
  const vp = volumeProfile(h1.slice(-168));
  if (vp) { add(vp.poc, 'POC 7d'); add(vp.vah, 'VAH 7d'); add(vp.val, 'VAL 7d'); }

  const trend = {};
  for (const tf of tfs) trend[tf] = trendOf(C[tf]);

  const sweepsBy = {};
  for (const [tf, a] of [[hTf, atrH], [mTf, atrM]]) {
    const c = C[tf];
    if (!c || !a) continue;
    const eq = equalLevels(c, 0.15 * a);
    for (const x of eq.eqh) add(x.price, `EQH ${tf}`);
    for (const x of eq.eql) add(x.price, `EQL ${tf}`);
    const sw = unsweptSwings(c);
    sw.highs.filter((x) => x.p > price).sort((p, q) => p.p - q.p).slice(0, 3).forEach((x) => add(x.p, `Swing High ${tf}`));
    sw.lows.filter((x) => x.p < price).sort((p, q) => q.p - p.p).slice(0, 3).forEach((x) => add(x.p, `Swing Low ${tf}`));
    fvgs(c, a).sort((p, q) => p.age - q.age).slice(0, 4).forEach((g) => { add(g.lo, `FVG ${g.kind} ${tf} low`); add(g.hi, `FVG ${g.kind} ${tf} high`); });
    sweepsBy[tf] = recentSweeps(c);
  }
  for (const r of roundLevels(price)) add(r.price, r.kind);

  const depth = depthOf(data.depth, price);
  if (depth) {
    for (const w of depth.bidWalls) add(w.price, 'bid wall');
    for (const w of depth.askWalls) add(w.price, 'ask wall');
  }

  const levels = buildLevels(cand, price, atrM);
  const flow = {};
  for (const [tf, a] of [[mTf, atrM], [lTf, atrL]]) flow[tf] = flowOf(C[tf], a);
  const derivs = derivsOf(data.derivs, h1);
  const liveFlow = liveFlowOf(data.liveTrades);

  return {
    price, tfs: tfs.slice(), atr: { [hTf]: atrH, [mTf]: atrM, [lTf]: atrL }, atrM, atrL,
    trend, levels, flow, liveFlow, derivs, depth, session: ses.session, killzone: ses.killzone, utcHour: ses.utcHour,
    sweeps: sweepsBy, profile: vp, vwap: { day: dV, week: wV }, dayLevels: dk.levels
  };
}

module.exports = {
  collect, analyze, parseKlines, atr, ema, rsi, pivots, trendOf, equalLevels, unsweptSwings, recentSweeps, fvgs,
  volumeProfile, vwap, dayKeyLevels, sessionLevels, roundLevels, flowOf, liveFlowOf, derivsOf, depthOf, buildLevels, rp, pct, TF_MS, getBybitKlines, getPrice, getDepth
};

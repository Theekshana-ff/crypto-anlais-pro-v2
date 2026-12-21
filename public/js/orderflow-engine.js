// Live Order Flow engine (CryptoAnlais Pro). Pure logic, no DOM, so it can be tested in Node.
// Ported from the order-flow-mcp project (AbsorptionDetector, IcebergDetector, imbalance rules, CVD, book imbalance and walls)
// and extended with a signal + Entry / SL / TP builder that uses the same fee and stop rules as every other plan on the site.
import { buildForecastPlan } from './theories.js';
import { formatPrice } from './coins.js';

// v2.54.1: 4H / 12H / 1D added. The live tape only exists while the page is open, so on the long timeframes the candle history comes from the
// exchange (volume-based estimates) and only the forming candle (and anything after it) has real bid / ask data.
export const OF_TFS = ['1m', '5m', '15m', '1H', '4H', '12H', '1D'];
const TF_MS_OF = { '1m': 60e3, '5m': 300e3, '15m': 900e3, '1H': 3600e3, '4H': 14400e3, '12H': 43200e3, '1D': 86400e3 };
export const ofTfMs = (tf) => TF_MS_OF[tf] || 300e3;
export const ofTfMinutes = (tf) => ofTfMs(tf) / 60e3;
export const ofTfLabel = (ms) => (ms >= 86400e3 ? Math.round(ms / 86400e3) + 'D' : ms >= 3600e3 ? Math.round(ms / 3600e3) + 'H' : Math.round(ms / 60e3) + 'm');
// mm:ss under an hour, h:mm:ss above (a 1D candle closes in up to 24 hours)
export function ofClock(ms) {
  const t = Math.max(0, Math.round((Number(ms) || 0) / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}
// Signal lifetime: unchanged up to 1H (3 candles, 5 to 30 min). On 4H and longer, 30 minutes would always expire before a 4H-sized stop or target can be reached.
export const ofSignalTtl = (tfMs) => (tfMs <= 3600e3 ? Math.min(30 * 60e3, Math.max(5 * 60e3, 3 * tfMs)) : Math.min(12 * 3600e3, Math.max(2 * 3600e3, tfMs)));
const MAX_TRADE_AGE = 20 * 60e3;
const MAX_BARS = 200;

export function niceTick(raw) {
  if (!(raw > 0) || !Number.isFinite(raw)) return 0.01;
  const e = Math.floor(Math.log10(raw));
  const m = raw / 10 ** e;
  const n = m < 1.5 ? 1 : (m < 3.5 ? 2 : (m < 7.5 ? 5 : 10));
  return Number((n * 10 ** e).toPrecision(12));
}

export function atrOf(candles, period = 14) {
  if (!candles || candles.length < 2) return 0;
  let sum = 0, cnt = 0;
  for (let i = Math.max(1, candles.length - period); i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    sum += Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
    cnt++;
  }
  return cnt ? sum / cnt : 0;
}

// ---------------------------------------------------------------- detectors (ported from microstructure.ts)
const ABS = { windowMs: 10000, minRatio: 1, minShare: 0.5, slackTicks: 1, warmupWindows: 6 };
class AbsorptionDetector {
  constructor(tick) { this.tick = tick; this.w = null; this.totals = []; }
  onTrade(tr) {
    if (!(this.tick > 0)) return [];
    const start = Math.floor(tr.t / ABS.windowMs) * ABS.windowMs;
    let out = [];
    if (this.w && start > this.w.start) { out = this.close(this.w); this.w = null; }
    if (!this.w) this.w = { start, buy: new Map(), sell: new Map(), buyTotal: 0, sellTotal: 0, high: -Infinity, low: Infinity, close: 0 };
    const w = this.w, idx = Math.round(tr.p / this.tick);
    const m = tr.side === 'buy' ? w.buy : w.sell;
    m.set(idx, (m.get(idx) || 0) + tr.v);
    if (tr.side === 'buy') w.buyTotal += tr.v; else w.sellTotal += tr.v;
    w.high = Math.max(w.high, idx); w.low = Math.min(w.low, idx); w.close = idx;
    return out;
  }
  close(w) {
    const total = w.buyTotal + w.sellTotal;
    const ready = this.totals.length >= ABS.warmupWindows;
    const avg = ready ? this.totals.reduce((a, b) => a + b, 0) / this.totals.length : 0;
    this.totals.push(total);
    if (this.totals.length > 30) this.totals.shift();
    if (!ready || avg <= 0) return [];
    const out = [], end = w.start + ABS.windowMs;
    for (const [idx, vol] of w.sell) {            // sellers hit one bid price while price holds at or above it
      if (vol < avg * ABS.minRatio || vol < w.sellTotal * ABS.minShare) continue;
      if (w.low < idx - ABS.slackTicks || w.close < idx) continue;
      out.push({ kind: 'absorption', side: 'bid', price: idx * this.tick, t: end, volume: vol, ratio: vol / avg });
    }
    for (const [idx, vol] of w.buy) {             // buyers lift one offer while price holds at or below it
      if (vol < avg * ABS.minRatio || vol < w.buyTotal * ABS.minShare) continue;
      if (w.high > idx + ABS.slackTicks || w.close > idx) continue;
      out.push({ kind: 'absorption', side: 'ask', price: idx * this.tick, t: end, volume: vol, ratio: vol / avg });
    }
    return out;
  }
}

const ICE = { minTradedRatio: 1.5, minRefillShare: 0.5, idleMs: 3000, maxAgeMs: 30000 };
const sizeAt = (levels, price) => { for (const l of levels) if (l[0] === price) return l[1]; return 0; };
class IcebergDetector {
  constructor() { this.c = new Map(); }
  onTrade(tr, book) {
    if (!book) return;
    const side = tr.side === 'sell' ? 'bid' : 'ask';
    const key = `${side}:${tr.p}`;
    let c = this.c.get(key);
    if (!c) {
      const displayed = sizeAt(side === 'bid' ? book.bids : book.asks, tr.p);
      if (!(displayed > 0)) return;
      c = { side, price: tr.p, displayed, shown: displayed, traded: 0, refills: 0, first: tr.t, last: tr.t };
      this.c.set(key, c);
    }
    c.traded += tr.v; c.last = tr.t;
  }
  onBook(book) {
    for (const c of this.c.values()) {
      const size = sizeAt(c.side === 'bid' ? book.bids : book.asks, c.price);
      if (size > c.shown) c.refills++;
      c.shown = size;
    }
  }
  evaluate(now, minVolume) {
    const out = [];
    for (const [key, c] of this.c) {
      const idle = now - c.last >= ICE.idleMs;
      if (!idle && now - c.first < ICE.maxAgeMs) continue;
      this.c.delete(key);
      if (c.traded < minVolume || c.traded < c.displayed * ICE.minTradedRatio) continue;
      if (c.shown < c.displayed * ICE.minRefillShare || c.refills === 0) continue;
      out.push({ kind: 'iceberg', side: c.side, price: c.price, t: c.last, volume: c.traded, ratio: c.traded / c.displayed });
    }
    return out;
  }
}

// ---------------------------------------------------------------- store
export function createFlowStore({ tfMs, tick }) {
  return {
    tfMs, tick, bars: new Map(), trades: [], spot: [], liqs: [], book: null,
    nTrades: 0, nSpot: 0, firstTradeAt: 0, lastTradeAt: 0, lastSpotAt: 0, avgSize: 0,
    sumPV: 0, sumV: 0, events: [], bigPrints: [],
    abs: new AbsorptionDetector(tick), ice: new IcebergDetector()
  };
}

function trim(arr, from) {
  if (arr.length > 4000 && arr[0].t < from) {
    let i = 0; while (i < arr.length && arr[i].t < from) i++;
    arr.splice(0, i);
  }
}

// tr = { t (ms), p (price), v (base size), side: 'buy' | 'sell' (the aggressor) }
export function addTrade(store, tr) {
  // Reject malformed exchange payloads before they can poison timestamps, candle keys, VWAP or detectors.
  if (!tr || !Number.isFinite(tr.t) || tr.t <= 0 || !Number.isFinite(tr.p) || !(tr.p > 0) ||
      !Number.isFinite(tr.v) || !(tr.v > 0) || (tr.side !== 'buy' && tr.side !== 'sell')) return false;
  store.nTrades++;
  store.liveFirstT = Math.min(store.liveFirstT || Infinity, tr.t);
  if (!store.firstTradeAt) store.firstTradeAt = tr.t;
  store.lastTradeAt = Math.max(store.lastTradeAt, tr.t);
  const open = Math.floor(tr.t / store.tfMs) * store.tfMs;
  let bar = store.bars.get(open);
  if (!bar) {
    bar = { t: open, open: tr.p, high: tr.p, low: tr.p, close: tr.p, buy: 0, sell: 0, levels: new Map() };
    store.bars.set(open, bar);
    if (store.bars.size > MAX_BARS) { let mn = Infinity; for (const k of store.bars.keys()) mn = Math.min(mn, k); store.bars.delete(mn); }
  }
  bar.high = Math.max(bar.high, tr.p); bar.low = Math.min(bar.low, tr.p); bar.close = tr.p;
  const idx = Math.round(tr.p / store.tick);
  let lv = bar.levels.get(idx);
  if (!lv) { lv = [0, 0]; bar.levels.set(idx, lv); }          // [bid volume (sellers hit the bid), ask volume (buyers lift the offer)]
  if (tr.side === 'buy') { lv[1] += tr.v; bar.buy += tr.v; } else { lv[0] += tr.v; bar.sell += tr.v; }
  store.trades.push(tr);
  trim(store.trades, store.lastTradeAt - MAX_TRADE_AGE);
  store.sumPV += tr.p * tr.v; store.sumV += tr.v;
  store.avgSize = store.avgSize ? store.avgSize * 0.998 + tr.v * 0.002 : tr.v;
  if (store.nTrades > 200 && tr.v >= store.avgSize * 10) {
    store.bigPrints.push({ t: tr.t, p: tr.p, v: tr.v, side: tr.side });
    if (store.bigPrints.length > 60) store.bigPrints.shift();
  }
  for (const e of store.abs.onTrade(tr)) pushEvent(store, e);
  store.ice.onTrade(tr, store.book);
  return true;
}

// Merge REST-fetched older prints without disturbing live state: detectors are not fed, tape stays time-ordered, bar closes stay live.
export function seedTrades(store, list) {
  const { abs, ice } = store;
  const live = new Map([...store.bars].map(([k, b]) => [k, b.close]));
  store.abs = { onTrade: () => [] }; store.ice = { onTrade: () => {} };
  let n = 0;
  for (const tr of [...list].sort((a, b) => a.t - b.t)) if (addTrade(store, tr)) n++;
  store.abs = abs; store.ice = ice;
  for (const [k, close] of live) { const b = store.bars.get(k); if (b) b.close = close; }
  store.trades.sort((a, b) => a.t - b.t);
  store.bigPrints.sort((a, b) => a.t - b.t);
  if (store.trades.length) store.firstTradeAt = store.trades[0].t;
  return n;
}

// v2.56: history trades (real executed trades fetched for candles that closed before the page opened). They only fill footprint bars:
// no detectors, no signal inputs, no live tape - so the live signal logic is untouched.
export function addHistTrade(store, tr) {
  if (!tr || !Number.isFinite(tr.t) || tr.t <= 0 || !Number.isFinite(tr.p) || !(tr.p > 0) ||
      !Number.isFinite(tr.v) || !(tr.v > 0) || (tr.side !== 'buy' && tr.side !== 'sell')) return false;
  const open = Math.floor(tr.t / store.tfMs) * store.tfMs;
  let bar = store.bars.get(open);
  const liveFirst = store.liveFirstT || Infinity;
  if (!bar) {
    bar = { t: open, open: tr.p, high: tr.p, low: tr.p, close: tr.p, buy: 0, sell: 0, levels: new Map(), hist: true, firstT: tr.t, lastT: tr.t };
    store.bars.set(open, bar);
  } else if (!bar.hist && !(tr.t < liveFirst - 1500)) return false;   // a bar the live feed owns only accepts trades from BEFORE its first live print (no double counting)
  else if (!bar.hist) { if (bar.firstT === undefined) bar.firstT = liveFirst; if (tr.t < bar.firstT) { bar.firstT = tr.t; bar.open = tr.p; bar.partialFilled = true; } }
  if (bar.hist) {
    if (tr.t < bar.firstT) { bar.firstT = tr.t; bar.open = tr.p; }
    if (tr.t >= bar.lastT) { bar.lastT = tr.t; bar.close = tr.p; }
  }
  bar.high = Math.max(bar.high, tr.p); bar.low = Math.min(bar.low, tr.p);
  const idx = Math.round(tr.p / store.tick);
  let lv = bar.levels.get(idx);
  if (!lv) { lv = [0, 0]; bar.levels.set(idx, lv); }
  if (tr.side === 'buy') { lv[1] += tr.v; bar.buy += tr.v; } else { lv[0] += tr.v; bar.sell += tr.v; }
  while (store.bars.size > MAX_BARS) { let mn = Infinity; for (const k of store.bars.keys()) mn = Math.min(mn, k); store.bars.delete(mn); }
  return true;
}

// Which history to ask for: bars that closed before the first live print (plus the missing start of the first live bar). Returns { startMs, endMs, nBars } or null.
export function histWindow(store, now = Date.now(), maxMs = 3600e3, maxBars = 20) {
  const liveFirst = store.liveFirstT || now;
  const nBars = Math.min(maxBars, Math.floor(maxMs / store.tfMs));
  if (nBars < 1) return null;
  const startMs = Math.floor(liveFirst / store.tfMs) * store.tfMs - nBars * store.tfMs;
  return { startMs, endMs: liveFirst - 1500, nBars };
}

// Older candles that no executed-trade data could be fetched for: an ESTIMATED footprint from exchange klines (flagged est + hist, drawn dashed,
// never used for the signal, the profile or the HVN zones). Each source candle's volume is spread over its own high-low range (heavier inside the body);
// the buy / sell split is the exchange taker-buy volume when the kline carries it (Binance k[9]), otherwise a split from the candle direction.
export const estSourceInterval = (tfMs) => (tfMs <= 60e3 ? '1m' : tfMs <= 300e3 ? '1m' : tfMs <= 900e3 ? '5m' : tfMs <= 3600e3 ? '15m' : tfMs <= 14400e3 ? '1h' : '4h');
export function addEstimatedBars(store, klines, { maxRows = 160 } = {}) {
  let made = 0;
  const liveFirstBar = store.liveFirstT ? Math.floor(store.liveFirstT / store.tfMs) * store.tfMs : Infinity;
  for (const k of klines || []) {
    const t = Number(k[0]), o = Number(k[1]), h = Number(k[2]), l = Number(k[3]), c = Number(k[4]), vol = Number(k[5]);
    if (![t, o, h, l, c, vol].every(Number.isFinite) || !(vol > 0) || !(l > 0) || h < l) continue;
    const barT = Math.floor(t / store.tfMs) * store.tfMs;
    const ex = store.bars.get(barT);
    if (barT >= liveFirstBar || (ex && !ex.est)) continue;                 // real data always wins
    let bar = ex;
    if (!bar) { bar = { t: barT, open: o, high: h, low: l, close: c, buy: 0, sell: 0, levels: new Map(), hist: true, est: true, firstT: t, lastT: t }; store.bars.set(barT, bar); }
    if (t < bar.firstT) { bar.firstT = t; bar.open = o; }
    if (t >= bar.lastT) { bar.lastT = t; bar.close = c; }
    bar.high = Math.max(bar.high, h); bar.low = Math.min(bar.low, l);
    const lo = Math.round(l / store.tick), hi = Math.round(h / store.tick), n = hi - lo + 1, g = Math.max(1, Math.ceil(n / maxRows));
    const bLo = Math.min(o, c), bHi = Math.max(o, c);
    const idxs = [], w = []; let wsum = 0;
    for (let i = lo; i <= hi; i += g) { const px = i * store.tick, wt = px >= bLo - store.tick && px <= bHi + store.tick ? 2.2 : 1; idxs.push(i); w.push(wt); wsum += wt; }
    const tb = Number(k[9]);
    const range = h - l;
    let buyV = Number.isFinite(tb) && tb >= 0 && tb <= vol * 1.0001 ? tb : vol * Math.min(0.9, Math.max(0.1, 0.5 + (range > 0 ? (c - o) / range : 0) * 0.4));
    const sellV = vol - buyV;
    idxs.forEach((i, j) => {
      let lv = bar.levels.get(i); if (!lv) { lv = [0, 0]; bar.levels.set(i, lv); }
      lv[1] += buyV * w[j] / wsum; lv[0] += sellV * w[j] / wsum;
    });
    bar.buy += buyV; bar.sell += sellV;
    made++;
  }
  while (store.bars.size > MAX_BARS) { let mn = Infinity; for (const k of store.bars.keys()) mn = Math.min(mn, k); store.bars.delete(mn); }
  return made;
}

export function addSpotTrade(store, tr) {
  if (!tr || !Number.isFinite(tr.t) || tr.t <= 0 || !Number.isFinite(tr.p) || !(tr.p > 0) ||
      !Number.isFinite(tr.v) || !(tr.v > 0) || (tr.side !== 'buy' && tr.side !== 'sell')) return false;
  store.nSpot++; store.lastSpotAt = Math.max(store.lastSpotAt, tr.t);
  store.spot.push(tr);
  trim(store.spot, store.lastSpotAt - MAX_TRADE_AGE);
  return true;
}

// l = { t, p, v, longLiquidated: boolean }
export function addLiquidation(store, l) {
  if (!l || !Number.isFinite(l.t) || l.t <= 0 || !Number.isFinite(l.p) || !(l.p > 0) ||
      !Number.isFinite(l.v) || !(l.v > 0) || typeof l.longLiquidated !== 'boolean') return false;
  store.liqs.push(l);
  if (store.liqs.length > 200) store.liqs.shift();
  return true;
}

// book = { bids: [[price, size]...] best first, asks: [[price, size]...] best first }
export function setBook(store, book, now = Date.now()) {
  store.book = book;
  store.ice.onBook(book);
  // liquidity heatmap memory: 1s snapshots for the last 20 minutes (store.heat) + 30s snapshots of the top 30 levels for the last 24h (store.heatSlow).
  // This is only what this page has seen live; exchanges do not publish resting-order history.
  const heat = store.heat || (store.heat = []);
  if (!heat.length || now - heat[heat.length - 1].t >= 1000) {
    heat.push({ t: now, bids: book.bids.slice(0, 50), asks: book.asks.slice(0, 50) });
    if (heat.length > 1200) heat.splice(0, heat.length - 1200);
  }
  const slow = store.heatSlow || (store.heatSlow = []);
  if (!slow.length || now - slow[slow.length - 1].t >= 30000) {
    slow.push({ t: now, bids: book.bids.slice(0, 30), asks: book.asks.slice(0, 30) });
    if (slow.length > 2880) slow.splice(0, slow.length - 2880);
  }
}

function pushEvent(store, e) {
  store.events.push(e);
  if (store.events.length > 80) store.events.shift();
}

// ---------------------------------------------------------------- measurements
export function sumWin(arr, from) {
  let buy = 0, sell = 0;
  for (let i = arr.length - 1; i >= 0; i--) {
    const x = arr[i];
    if (x.t < from) break;
    if (x.side === 'buy') buy += x.v; else sell += x.v;
  }
  return { buy, sell, delta: buy - sell, vol: buy + sell };
}

export function sessionProfile(store) {
  const tot = new Map();
  for (const bar of store.bars.values()) if (!bar.est) for (const [idx, lv] of bar.levels) tot.set(idx, (tot.get(idx) || 0) + lv[0] + lv[1]);
  if (!tot.size) return null;
  const idxs = [...tot.keys()].sort((a, b) => a - b);
  let pocI = idxs[0], max = -1, all = 0;
  for (const i of idxs) { const v = tot.get(i); all += v; if (v > max) { max = v; pocI = i; } }
  let lo = pocI, hi = pocI, got = max;
  const pos = new Map(idxs.map((v, k) => [v, k]));
  let a = pos.get(pocI), b = a;
  while (got < all * 0.7 && (a > 0 || b < idxs.length - 1)) {
    const up = b < idxs.length - 1 ? tot.get(idxs[b + 1]) : -1;
    const dn = a > 0 ? tot.get(idxs[a - 1]) : -1;
    if (up >= dn) { b++; got += up; } else { a--; got += dn; }
  }
  lo = idxs[a]; hi = idxs[b];
  return { poc: pocI * store.tick, vah: hi * store.tick, val: lo * store.tick, total: all };
}

export function bookMetrics(book, price, bandPct = 0.0025) {
  if (!book || !book.bids.length || !book.asks.length || !(price > 0)) return { ok: false };
  const lo = price * (1 - bandPct), hi = price * (1 + bandPct);
  const bids = book.bids.filter((l) => l[0] >= lo), asks = book.asks.filter((l) => l[0] <= hi);
  const bidVol = bids.reduce((s, l) => s + l[1], 0), askVol = asks.reduce((s, l) => s + l[1], 0);
  const tot = bidVol + askVol;
  const med = (a) => { const s = a.map((l) => l[1]).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  const mB = med(bids), mA = med(asks);
  const bidWall = bids.filter((l) => mB > 0 && l[1] >= mB * 4 && l[0] < price).sort((x, y) => y[0] - x[0])[0] || null;
  const askWall = asks.filter((l) => mA > 0 && l[1] >= mA * 4 && l[0] > price).sort((x, y) => x[0] - y[0])[0] || null;
  const bb = book.bids[0][0], ba = book.asks[0][0];
  return {
    ok: tot > 0, bidVol, askVol, obi: tot > 0 ? (bidVol - askVol) / tot : 0,
    bidWall: bidWall ? { p: bidWall[0], s: bidWall[1] } : null, askWall: askWall ? { p: askWall[0], s: askWall[1] } : null,
    bestBid: bb, bestAsk: ba, spreadPct: ba > 0 ? ((ba - bb) / ba) * 100 : 0
  };
}

// Footprint imbalance rules (from imbalance.ts)
export function imbalanceOf(lv, ratio = 3) {
  const bid = lv[0], ask = lv[1];
  if (bid > 0 && ask / bid >= ratio) return 'buy';
  if (ask > 0 && bid / ask >= ratio) return 'sell';
  return null;
}

// Price vs net delta over the last few minutes: they disagree = divergence (price falling while buyers dominate = absorption, and the reverse).
export function flowDivergence(store, atr, tfMinutes = 5) {
  const winMs = Math.min(15, Math.max(3, tfMinutes * 3)) * 60e3;
  const ref = store.lastTradeAt, from = ref - winMs;
  const first = store.trades.find((x) => x.t >= from);
  const last = store.trades[store.trades.length - 1];
  if (!first || !last || ref - first.t < winMs * 0.6 || !(atr > 0)) return { dir: 0, ready: false };
  const w = sumWin(store.trades, from);
  const priceChg = last.p - first.p, dPct = w.vol > 0 ? w.delta / w.vol : 0;
  if (Math.abs(priceChg) > atr * 0.2 && Math.abs(dPct) > 0.06 && Math.sign(priceChg) !== Math.sign(dPct)) {
    return { dir: dPct > 0 ? 1 : -1, ready: true, priceChg, dPct };
  }
  return { dir: 0, ready: true, priceChg, dPct };
}

// ---------------------------------------------------------------- data-quality gates + trend (v2.51.0)
export const BOOK_MAX_AGE_MS = 15000;     // an order book older than this is not "live" any more
const MAX_SPREAD_PCT = 0.15;              // wider than this = thin market, no signal
const MIN_TRADES_1M = 12;                 // fewer prints than this in the last minute = dead market, no signal

// How many prints arrived since `from`, and the price range they covered (the 500 ms tick can miss a spike, the tape cannot).
export function rangeSince(store, from) {
  let hi = -Infinity, lo = Infinity, n = 0;
  for (let i = store.trades.length - 1; i >= 0; i--) {
    const x = store.trades[i];
    if (x.t < from) break;
    n++; if (x.p > hi) hi = x.p; if (x.p < lo) lo = x.p;
  }
  return { n, hi: n ? hi : null, lo: n ? lo : null };
}

const emaLast = (vals, p) => {
  if (!vals || vals.length < p) return null;
  const k = 2 / (p + 1);
  let e = vals.slice(0, p).reduce((a, b) => a + b, 0) / p;
  for (let i = p; i < vals.length; i++) e = vals[i] * k + e * (1 - k);
  return e;
};

// Trend of the selected timeframe from closed candles: price vs EMA21 vs EMA50 and the slope of EMA21.
export function trendBias(candles) {
  if (!Array.isArray(candles) || candles.length < 60) return { dir: 0, ready: false, label: 'n/a' };
  const closes = candles.map((c) => c.close);
  const last = closes[closes.length - 1];
  const e21 = emaLast(closes, 21), e50 = emaLast(closes, 50), e21b = emaLast(closes.slice(0, -5), 21);
  if (e21 == null || e50 == null || e21b == null) return { dir: 0, ready: false, label: 'n/a' };
  let dir = 0;
  if (last > e21 && e21 > e50 && e21 > e21b) dir = 1;
  else if (last < e21 && e21 < e50 && e21 < e21b) dir = -1;
  return { dir, ready: true, e21, e50, label: dir > 0 ? 'Up' : (dir < 0 ? 'Down' : 'Range') };
}

const FLOW_GROUPS = [
  { id: 'aggr', label: 'Aggression (delta · CVD)', ids: ['delta1', 'delta5', 'div'] },
  { id: 'spot', label: 'Spot confirm', ids: ['spot'] },
  { id: 'book', label: 'Order book', ids: ['obi'] },
  { id: 'hidden', label: 'Absorption · iceberg', ids: ['abs', 'ice'] },
  { id: 'prints', label: 'Big prints · liquidations', ids: ['big', 'liq'] }
];
const GRADE_ORDER = { A: 0, B: 1, C: 2 };
const capGrade = (g, cap) => (GRADE_ORDER[g] < GRADE_ORDER[cap] ? cap : g);

// ---------------------------------------------------------------- signal
export function analyzeFlow(store, { price, atr, candles = [], tfMinutes = 5, feedLive = true, recentMs = 120e3, bookAgeMs = 0, event = null } = {}) {
  const ref = store.lastTradeAt;
  const elapsed = store.firstTradeAt ? ref - store.firstTradeAt : 0;
  const bookStale = bookAgeMs > BOOK_MAX_AGE_MS;
  const book = bookStale ? { ok: false, stale: true } : bookMetrics(store.book, price);
  for (const e of store.ice.evaluate(ref, Math.max(store.avgSize * 10, 0))) pushEvent(store, e);
  const profile = sessionProfile(store);
  const vwap = store.sumV > 0 ? store.sumPV / store.sumV : null;
  const w1 = sumWin(store.trades, ref - 60e3), w5 = sumWin(store.trades, ref - 300e3);
  const s5 = sumWin(store.spot, store.lastSpotAt - 300e3);
  const d1 = w1.vol > 0 ? w1.delta / w1.vol : 0, d5 = w5.vol > 0 ? w5.delta / w5.vol : 0, sp5 = s5.vol > 0 ? s5.delta / s5.vol : 0;
  const div = flowDivergence(store, atr, tfMinutes);
  const recentEv = store.events.filter((e) => e.t >= ref - 600e3);
  const evNet = (kind) => {
    const e = recentEv.filter((x) => x.kind === kind && x.t >= ref - recentMs);
    const bid = e.filter((x) => x.side === 'bid').length, ask = e.filter((x) => x.side === 'ask').length;
    return bid > ask ? 1 : (ask > bid ? -1 : 0);
  };
  const bp = store.bigPrints.filter((x) => x.t >= ref - recentMs);
  const bpBuy = bp.filter((x) => x.side === 'buy').reduce((s, x) => s + x.v, 0), bpSell = bp.filter((x) => x.side === 'sell').reduce((s, x) => s + x.v, 0);
  const bpDir = bp.length >= 2 && Math.abs(bpBuy - bpSell) / (bpBuy + bpSell) > 0.3 ? Math.sign(bpBuy - bpSell) : 0;
  const lq = store.liqs.filter((x) => x.t >= ref - 300e3);
  const lqLong = lq.filter((x) => x.longLiquidated).reduce((s, x) => s + x.v * x.p, 0), lqShort = lq.filter((x) => !x.longLiquidated).reduce((s, x) => s + x.v * x.p, 0);
  const lqDir = lqShort > lqLong * 1.5 && lqShort > 0 ? 1 : (lqLong > lqShort * 1.5 && lqLong > 0 ? -1 : 0);

  const comps = [
    { id: 'delta1', label: 'Delta (1 min)', dir: Math.abs(d1) > 0.12 ? Math.sign(d1) : 0, w: 1, val: `${(d1 * 100).toFixed(0)}%` },
    { id: 'delta5', label: 'Delta (5 min)', dir: Math.abs(d5) > 0.08 ? Math.sign(d5) : 0, w: 1.2, val: `${(d5 * 100).toFixed(0)}%` },
    { id: 'div', label: 'CVD divergence', dir: div.dir, w: 1.5, val: div.dir > 0 ? 'Bullish' : (div.dir < 0 ? 'Bearish' : (div.ready ? 'None' : 'collecting')) },
    { id: 'spot', label: 'Spot CVD (5 min)', dir: Math.abs(sp5) > 0.05 ? Math.sign(sp5) : 0, w: 0.8, val: store.nSpot ? `${(sp5 * 100).toFixed(0)}%` : 'no spot feed' },
    { id: 'obi', label: 'Book imbalance', dir: book.ok && Math.abs(book.obi) > 0.2 ? Math.sign(book.obi) : 0, w: 1, val: book.ok ? (book.obi >= 0 ? '+' : '') + book.obi.toFixed(2) : 'n/a' },
    { id: 'abs', label: 'Absorption', dir: evNet('absorption'), w: 1.5, val: evNet('absorption') > 0 ? 'Bid held' : (evNet('absorption') < 0 ? 'Offer held' : 'none') },
    { id: 'ice', label: 'Iceberg', dir: evNet('iceberg'), w: 1, val: evNet('iceberg') > 0 ? 'Bid iceberg' : (evNet('iceberg') < 0 ? 'Offer iceberg' : 'none') },
    { id: 'big', label: 'Big prints (2 min)', dir: bpDir, w: 0.7, val: bp.length ? `${bp.length} prints` : 'none' },
    { id: 'liq', label: 'Liquidations (5 min)', dir: lqDir, w: 0.5, val: lq.length ? (lqDir > 0 ? 'Shorts squeezed' : (lqDir < 0 ? 'Longs flushed' : 'mixed')) : 'none' }
  ];
  const score = comps.reduce((s, c) => s + c.dir * c.w, 0);
  const sup = (d) => comps.filter((c) => c.dir === d).reduce((s, c) => s + c.w, 0);
  const supN = (d) => comps.filter((c) => c.dir === d).length;

  const ready = feedLive && elapsed >= 45e3 && store.nTrades >= 40 && book.ok;
  const tape = rangeSince(store, ref - 60e3);
  let signal = 'WAIT', reason = null;
  if (!feedLive) reason = 'Live feed එක නෑ.';
  else if (!ready) reason = `Live data එකතු කරමින් (${Math.min(45, Math.round(elapsed / 1000))}/45s, trades ${store.nTrades}/40${book.ok ? '' : (book.stale ? ', order book stale' : ', order book නෑ')}).`;
  else if (book.spreadPct > MAX_SPREAD_PCT) reason = `Spread ${book.spreadPct.toFixed(3)}% ඉහළයි — market එක තුනීයි, signal නෑ.`;
  else if (tape.n < MIN_TRADES_1M) reason = `Market එක නිසලයි (පසුගිය විනාඩියේ trades ${tape.n}). Signal නෑ.`;
  else if (score >= 2.5 && supN(1) >= 2 && sup(-1) <= sup(1) * 0.6) signal = 'LONG';
  else if (score <= -2.5 && supN(-1) >= 2 && sup(1) <= sup(-1) * 0.6) signal = 'SHORT';
  else reason = 'Order flow signals තවම එකම පැත්තකට එකඟ නෑ (score ' + score.toFixed(1) + ').';

  let confidence = 50;
  if (signal !== 'WAIT') {
    const spotAgree = comps.find((c) => c.id === 'spot').dir === (signal === 'LONG' ? 1 : -1);
    confidence = Math.round(Math.min(88, 50 + Math.abs(score) * 5 + (spotAgree ? 3 : 0)));
  }

  const plan = signal === 'WAIT' ? buildForecastPlan('WAIT', price, atr, null, null, null, null, false) : buildLevels(store, signal, { price, atr, candles, book, profile, vwap, recentEv });
  if (signal !== 'WAIT' && plan.signal === 'WAIT') { reason = plan.why || 'Plan එක risk rules පසු කළේ නෑ.'; signal = 'WAIT'; confidence = 50; }

  // Evidence groups: every group votes with its own components; the grade comes from HOW MANY INDEPENDENT groups agree (not from the raw score).
  const trend = trendBias(candles);
  const groups = FLOW_GROUPS.map((g) => {
    const sum = comps.filter((c) => g.ids.includes(c.id)).reduce((s, c) => s + c.dir * c.w, 0);
    return { id: g.id, label: g.label, stance: Math.sign(sum) };
  });
  groups.push({ id: 'trend', label: `Trend (${trend.label})`, stance: trend.dir });
  const want = signal === 'LONG' ? 1 : (signal === 'SHORT' ? -1 : 0);
  const aligned = want ? groups.filter((g) => g.stance === want).length : 0;
  const against = want ? groups.filter((g) => g.stance === -want).length : 0;
  const warnings = [];
  let grade = '-';
  if (want) {
    const hiddenOk = groups.find((g) => g.id === 'hidden').stance === want;
    grade = aligned >= 4 && against === 0 && plan.rr1 >= 1.2 ? 'A' : (aligned >= 3 && against <= 1 ? 'B' : 'C');
    if (trend.dir === -want) {
      grade = hiddenOk ? capGrade(grade, 'B') : 'C';
      warnings.push('Trend (EMA) එකට විරුද්ධ signal එකක්. Absorption / iceberg confirm නැත්නම් skip කරන්න.');
    }
    if (groups.find((g) => g.id === 'spot').stance === -want) { grade = capGrade(grade, 'B'); warnings.push('Spot flow එක විරුද්ධයි (perp පමණක් එකඟයි).'); }
    if (groups.find((g) => g.id === 'book').stance === -want) warnings.push('Order book imbalance එක විරුද්ධයි.');
    if (!store.nSpot) warnings.push('Spot feed නෑ — spot confirm කරන්න බෑ.');
    if (event && event.name) { grade = 'C'; warnings.push(`${event.name} ළඟයි — hasty moves / whipsaw. Size අඩු කරන්න හෝ skip කරන්න.`); }
    confidence = Math.min(confidence, grade === 'A' ? 88 : (grade === 'B' ? 72 : 62));
  }
  const quality = { bookAgeS: store.book ? Math.round(bookAgeMs / 1000) : null, tradesPerMin: tape.n, spreadPct: book.ok ? book.spreadPct : null, spot: !!store.nSpot, trendReady: trend.ready };
  return { ok: true, ready, reason, signal, confidence, grade, groups, aligned, against, warnings, quality, trend, score: Number(score.toFixed(2)), comps, plan, book, profile, vwap, d1, d5, sp5, elapsed, events: recentEv };
}

// Return the closest protective structural level on the correct side of price.
// LONG stops anchor to the highest support below price; SHORT stops to the lowest resistance above.
export function nearestProtectiveLevel(levels, dir, price) {
  if (!Array.isArray(levels) || !(price > 0) || !Number.isFinite(price)) return null;
  const valid = levels.map(Number).filter(p => Number.isFinite(p) && p > 0 && (dir === 'LONG' ? p < price : p > price));
  if (!valid.length) return null;
  return dir === 'LONG' ? Math.max(...valid) : Math.min(...valid);
}

function buildLevels(store, dir, { price, atr, candles, book, profile, vwap, recentEv }) {
  const long = dir === 'LONG';
  const ref = store.lastTradeAt;
  const evPrices = recentEv.filter((e) => e.side === (long ? 'bid' : 'ask')).map((e) => e.price);
  const struct = [...evPrices];
  const wall = long ? book.bidWall : book.askWall;
  if (wall) struct.push(wall.p);
  const bars = [...store.bars.values()].filter((b) => !b.hist).sort((a, b) => a.t - b.t).slice(-2);
  if (bars.length) struct.push(long ? Math.min(...bars.map((b) => b.low)) : Math.max(...bars.map((b) => b.high)));
  const near = struct.filter((p) => (long ? p < price && price - p <= atr * 1.5 : p > price && p - price <= atr * 1.5));
  // For LONG, the nearest valid support is the highest level below price.
  // For SHORT, the nearest valid resistance is the lowest level above price.
  const base = nearestProtectiveLevel(near, dir, price);
  const sl = base != null ? (long ? base - atr * 0.3 : base + atr * 0.3) : null;

  const first = buildForecastPlan(dir, price, atr, price, sl, null, null, true);
  if (first.signal === 'WAIT') return first;
  const risk = Math.abs(first.entry - first.sl), fee = first.entry * 0.0011, minReach = risk + fee * 2;
  const hi30 = candles.length ? Math.max(...candles.slice(-30).map((c) => c.high)) : null;
  const lo30 = candles.length ? Math.min(...candles.slice(-30).map((c) => c.low)) : null;
  const opp = book && (long ? book.askWall : book.bidWall);
  const cands = [];
  if (opp) cands.push({ p: opp.p, label: long ? 'Ask wall' : 'Bid wall' });
  if (profile) { cands.push({ p: profile.poc, label: 'Session POC' }, { p: long ? profile.vah : profile.val, label: long ? 'VAH' : 'VAL' }); }
  if (vwap) cands.push({ p: vwap, label: 'VWAP' });
  if (long && hi30) cands.push({ p: hi30, label: 'Swing high' });
  if (!long && lo30) cands.push({ p: lo30, label: 'Swing low' });
  const ahead = cands.filter((c) => (long ? c.p - first.entry : first.entry - c.p) >= minReach).sort((a, b) => (long ? a.p - b.p : b.p - a.p));
  const t1 = ahead[0] || null;
  const t2 = t1 ? ahead.find((c) => (long ? c.p > t1.p + risk * 0.5 : c.p < t1.p - risk * 0.5)) || null : null;
  const plan = buildForecastPlan(dir, price, atr, price, sl, t1 ? t1.p : null, t2 ? t2.p : null, true);
  if (plan.signal === 'WAIT') return plan;
  plan.tp1Basis = t1 && plan.tp1 === t1.p ? t1.label : '1.6R';
  plan.tp2Basis = t2 && plan.tp2 === t2.p ? t2.label : 'extension';
  plan.slBasis = base != null ? 'Absorption / wall / swing' : '1.6 ATR';
  return plan;
}

// ---------------------------------------------------------------- Market Direction (v2.50): live-candle footprint, verdict, "what to look at" table, step-by-step guide
// All of it is computed from the same live store as the signal, so nothing here is static text.
const fv = (v) => {
  if (!(v > 0)) return '0';
  if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e3) return (v / 1e3).toFixed(1) + 'k';
  if (v >= 100) return v.toFixed(0);
  if (v >= 10) return v.toFixed(1);
  if (v >= 1) return v.toFixed(2);
  return v.toFixed(3);
};
const pctTxt = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(0)}%`;

// The live (still forming) candle as footprint rows: high price first, [bid x ask] per price, per-row delta, POC, imbalance, absorption / iceberg marks.
export function liveCandleView(store, price, maxRows = 9, now = store.lastTradeAt) {
  let bar = null;
  for (const b of store.bars.values()) if (!b.hist && (!bar || b.t > bar.t)) bar = b;
  if (!bar || !bar.levels.size) return null;
  const tick = store.tick;
  const idxs = [...bar.levels.keys()];
  const hi = Math.max(...idxs), lo = Math.min(...idxs);
  let all;
  if (hi - lo + 1 <= 60) { all = []; for (let i = hi; i >= lo; i--) all.push([i, bar.levels.get(i) || [0, 0]]); }   // continuous price ladder, empty prices show as 0 x 0
  else all = [...bar.levels.entries()].sort((a, b) => b[0] - a[0]);
  let pocIdx = all[0][0], pocVol = -1;
  for (const [i, lv] of all) { const v = lv[0] + lv[1]; if (v > pocVol) { pocVol = v; pocIdx = i; } }
  const pIdx = Math.round(price / tick);
  let rows = all;
  if (all.length > maxRows) {
    let c = all.findIndex(([i]) => i <= pIdx); if (c < 0) c = all.length - 1;
    const start = Math.max(0, Math.min(all.length - maxRows, c - Math.floor(maxRows / 2)));
    rows = all.slice(start, start + maxRows);
  }
  const evs = store.events.filter((e) => e.t >= bar.t);
  const out = rows.map(([idx, lv]) => ({
    idx, price: idx * tick, bid: lv[0], ask: lv[1], delta: lv[1] - lv[0],
    imb: imbalanceOf(lv), isPoc: idx === pocIdx, isPrice: idx === pIdx,
    abs: evs.find((e) => e.kind === 'absorption' && Math.round(e.price / tick) === idx) || null,
    ice: evs.find((e) => e.kind === 'iceberg' && Math.round(e.price / tick) === idx) || null
  }));
  const vol = bar.buy + bar.sell;
  return {
    bar: { t: bar.t, open: bar.open, high: bar.high, low: bar.low, close: bar.close, buy: bar.buy, sell: bar.sell, vol, delta: bar.buy - bar.sell, deltaPct: vol > 0 ? (bar.buy - bar.sell) / vol : 0 },
    rows: out, maxVol: Math.max(1e-12, ...out.map((r) => Math.max(r.bid, r.ask))),
    sumBid: out.reduce((s, r) => s + r.bid, 0), sumAsk: out.reduce((s, r) => s + r.ask, 0),
    pocPrice: pocIdx * tick, closesInMs: Math.max(0, bar.t + store.tfMs - now), clipped: all.length > rows.length
  };
}

// Who is in control right now: live-candle delta, 1m delta, 5m delta and the 10 minute CVD vote.
export function marketDirection(store, res, view) {
  if (!res || !store.nTrades) return { dir: 0, strength: 'none', ready: false, label: 'Live data එකතු කරමින්…', votes: [], cvd: { state: 'flat', pct: 0, spotDir: 0 } };
  const ref = store.lastTradeAt;
  const w10 = sumWin(store.trades, ref - 600e3), w5 = sumWin(store.trades, ref - 300e3);
  const p10 = w10.vol > 0 ? w10.delta / w10.vol : 0, p5 = w5.vol > 0 ? w5.delta / w5.vol : 0;
  const cvdState = p10 > 0.05 && p5 > 0 ? 'rising' : (p10 < -0.05 && p5 < 0 ? 'falling' : 'flat');
  const sg = (x, th) => (Math.abs(x) > th ? Math.sign(x) : 0);
  const votes = [
    { id: 'candle', label: 'Live candle delta', dir: view ? sg(view.bar.deltaPct, 0.08) : 0, val: view ? pctTxt(view.bar.deltaPct) : 'n/a' },
    { id: 'd1', label: 'Delta 1m', dir: sg(res.d1, 0.12), val: pctTxt(res.d1) },
    { id: 'd5', label: 'Delta 5m', dir: sg(res.d5, 0.08), val: pctTxt(res.d5) },
    { id: 'cvd', label: 'CVD', dir: cvdState === 'rising' ? 1 : (cvdState === 'falling' ? -1 : 0), val: cvdState }
  ];
  const up = votes.filter((v) => v.dir > 0).length, dn = votes.filter((v) => v.dir < 0).length;
  const dir = up >= 2 && up > dn ? 1 : (dn >= 2 && dn > up ? -1 : 0);
  const strong = Math.max(up, dn) >= 3 && dir !== 0;
  const label = dir > 0 ? (strong ? '▲ Buyers ඉතා බලවත්' : '▲ Buyers බලවත්') : (dir < 0 ? (strong ? '▼ Sellers ඉතා බලවත්' : '▼ Sellers බලවත්') : '⚖ දිශාව පැහැදිලි නෑ');
  return {
    dir, strength: dir === 0 ? 'none' : (strong ? 'strong' : 'normal'), ready: store.nTrades >= 40, label, votes, up, dn,
    cvd: { state: cvdState, pct: p10, spotDir: store.nSpot ? sg(res.sp5, 0.05) : 0 }
  };
}

// The "what to look at / what it means / right now" table (Delta, CVD, Footprint, Absorption, Iceberg, POC), every reading is live.
export function flowGuide(store, res, view, price, md) {
  const rows = [];
  const cls = (d) => (d > 0 ? 'up' : (d < 0 ? 'down' : ''));
  const aggr = (x, th) => (x > th ? 'Buyers aggressive' : (x < -th ? 'Sellers aggressive' : 'සමතුලිතයි'));
  rows.push({ id: 'delta', name: 'Delta', meaning: 'කවුද Aggressive?', reading: `1m ${pctTxt(res.d1)} · 5m ${pctTxt(res.d5)} · ${aggr(res.d5, 0.08)}`, cls: cls(Math.abs(res.d5) > 0.08 ? Math.sign(res.d5) : 0) });
  const cvdTxt = md.cvd.state === 'rising' ? 'ඉහළට (Buyers දිගටම)' : (md.cvd.state === 'falling' ? 'පහළට (Sellers දිගටම)' : 'පැත්තකට (පැහැදිලි නෑ)');
  const spotTxt = store.nSpot ? (md.cvd.spotDir === 0 ? ' · Spot මධ්‍යස්ථයි' : (md.cvd.state !== 'flat' && md.cvd.spotDir === (md.cvd.state === 'rising' ? 1 : -1) ? ' · Perp + Spot එකඟයි' : ' · Spot විරුද්ධයි')) : '';
  rows.push({ id: 'cvd', name: 'CVD', meaning: 'කවුද දිගටම Buy/Sell කරන්නේ?', reading: `${cvdTxt}${spotTxt}`, cls: cls(md.cvd.state === 'rising' ? 1 : (md.cvd.state === 'falling' ? -1 : 0)) });
  if (view && view.rows.length) {
    const top = view.rows.reduce((a, r) => (r.bid + r.ask > a.bid + a.ask ? r : a), view.rows[0]);
    const imb = view.rows.filter((r) => r.imb).length;
    rows.push({ id: 'footprint', name: 'Footprint', meaning: 'කොතැනද Orders ගැටෙන්නේ?', reading: `${formatPrice(top.price)} හි ලොකුම volume (${fv(top.bid + top.ask)})${imb ? ` · imbalance ${imb}ක්` : ''}`, cls: '' });
  } else rows.push({ id: 'footprint', name: 'Footprint', meaning: 'කොතැනද Orders ගැටෙන්නේ?', reading: 'candle data එකතු කරමින්…', cls: '' });
  const lastOf = (kind) => { for (let i = res.events.length - 1; i >= 0; i--) if (res.events[i].kind === kind) return res.events[i]; return null; };
  const ab = lastOf('absorption');
  rows.push({ id: 'absorption', name: 'Absorption', meaning: 'කවුද Orders අවශෝෂණය කරන්නේ?', reading: ab ? `${ab.side === 'bid' ? 'Bid' : 'Offer'} එක ${formatPrice(ab.price)} හි අල්ලගත්තා` : 'තවම නෑ', cls: ab ? (ab.side === 'bid' ? 'up' : 'down') : '' });
  const ic = lastOf('iceberg');
  rows.push({ id: 'iceberg', name: 'Iceberg', meaning: 'සැඟවුණු විශාල Orders තිබෙනවාද?', reading: ic ? `${ic.side === 'bid' ? 'Bid' : 'Offer'} iceberg ${formatPrice(ic.price)} හි` : 'තවම නෑ', cls: ic ? (ic.side === 'bid' ? 'up' : 'down') : '' });
  if (res.profile) {
    const poc = res.profile.poc, near = Math.abs(price - poc) <= store.tick * 2;
    rows.push({ id: 'poc', name: 'POC', meaning: 'වැඩිම Volume එක සිදුවූ Price එක', reading: `Session ${formatPrice(poc)} (${near ? 'price ළඟයි' : (price > poc ? 'price ට පහළින් · support' : 'price ට ඉහළින් · resistance')})${view ? ` · candle ${formatPrice(view.pocPrice)}` : ''}`, cls: near ? '' : (price > poc ? 'up' : 'down') });
  } else rows.push({ id: 'poc', name: 'POC', meaning: 'වැඩිම Volume එක සිදුවූ Price එක', reading: 'එකතු කරමින්…', cls: '' });
  return rows;
}

// Six steps of reading order flow; each one shows whether the live data agrees (ok), disagrees (against) or says nothing (neutral) with the market direction.
export function flowSteps(store, res, view, price, md) {
  const d = md.dir;
  const st = (dirOfSignal) => (d === 0 || dirOfSignal === 0 ? 'neutral' : (dirOfSignal === d ? 'ok' : 'against'));
  const sgn = (x, th) => (Math.abs(x) > th ? Math.sign(x) : 0);
  const lastOf = (kind) => { for (let i = res.events.length - 1; i >= 0; i--) if (res.events[i].kind === kind) return res.events[i]; return null; };
  const ab = lastOf('absorption'), ic = lastOf('iceberg');
  const abDir = ab ? (ab.side === 'bid' ? 1 : -1) : 0, icDir = ic ? (ic.side === 'bid' ? 1 : -1) : 0;
  const poc = res.profile ? res.profile.poc : null;
  const pocDir = poc == null || Math.abs(price - poc) <= store.tick * 2 ? 0 : (price > poc ? 1 : -1);
  const top = view && view.rows.length ? view.rows.reduce((a, r) => (r.bid + r.ask > a.bid + a.ask ? r : a), view.rows[0]) : null;
  const steps = [
    { n: 1, title: 'දිශාව බලන්න (Delta)', text: 'Delta + නම් Buyers, − නම් Sellers aggressive. Live candle එකේ සහ 1m / 5m delta බලන්න.', state: st(sgn(res.d5, 0.08)), note: `${pctTxt(res.d5)}${view ? ` · candle ${pctTxt(view.bar.deltaPct)}` : ''}` },
    { n: 2, title: 'CVD බලන්න', text: 'CVD දිගටම ඉහළ යනවා නම් Buyers, පහළ යනවා නම් Sellers. Perp සහ Spot දෙකම එකඟ නම් වඩා විශ්වාසයි.', state: st(md.cvd.state === 'rising' ? 1 : (md.cvd.state === 'falling' ? -1 : 0)), note: md.cvd.state === 'rising' ? 'ඉහළට' : (md.cvd.state === 'falling' ? 'පහළට' : 'පැත්තකට') },
    { n: 3, title: 'Footprint බලන්න', text: 'ලොකු volume තියෙන price වල Orders ගැටෙනවා. එක පැත්තක් 3x ඉක්මවුවොත් (imbalance) ඒ පැත්ත ප්‍රබලයි.', state: 'neutral', note: top ? formatPrice(top.price) : 'එකතු කරමින්' },
    { n: 4, title: 'Absorption හොයන්න', text: 'Volume ලොකුයි, ඒත් price නොසැලෙනවා = ඒ පැත්ත Orders අල්ලගන්නවා. Bid එක අල්ලගත්තා නම් Buyers ට හිතකරයි.', state: st(abDir), note: ab ? `${ab.side === 'bid' ? 'Bid' : 'Offer'} ${formatPrice(ab.price)}` : 'තවම නෑ' },
    { n: 5, title: 'POC සහ Iceberg බලන්න', text: 'POC එක support / resistance වගේ වැඩ කරනවා. Price එක POC එකට ඉහළින් නම් Buyers ට හොඳයි. Iceberg = සැඟවුණු විශාල order.', state: pocDir !== 0 ? st(pocDir) : st(icDir), note: `${poc != null ? 'POC ' + formatPrice(poc) : 'POC n/a'}${ic ? ' · iceberg ' + (ic.side === 'bid' ? 'bid' : 'offer') : ''}` }
  ];
  const agree = steps.filter((s) => s.state === 'ok').length, against = steps.filter((s) => s.state === 'against').length;
  const sig = res.signal;
  steps.push({
    n: 6, title: 'Entry / SL / TP ගන්න', text: 'ඉහළ 1–5 අතරින් බහුතරයක් එකඟ නම් විතරක් Signal card එකේ Entry / SL / TP පාවිච්චි කරන්න. නැත්නම් බලා ඉන්න (WAIT).',
    state: sig === 'WAIT' ? 'neutral' : 'ok', note: sig === 'WAIT' ? `WAIT · එකඟ ${agree}/5` : `${sig} · එකඟ ${agree}/5${against ? ` · විරුද්ධ ${against}` : ''}`
  });
  return { steps, agree, against };
}

// ---------------------------------------------------------------- signal lock + live forward-test (v2.51.0)
// The raw signal is recomputed every 500 ms, so on its own it flickers and its Entry moves with every tick. A trader cannot use that.
// The tracker (1) confirms a signal only after it held for `confirmMs`, (2) FREEZES Entry / SL / TP at that moment,
// (3) follows the frozen plan on the real tape (max / min price of every print, not only the last tick) until it hits SL, TP1 / TP2,
// expires, or the opposite signal is confirmed, and (4) records the result. The result list is an honest live forward-test:
// "if I had taken every locked signal at its Entry, what happened". Same-moment SL + TP counts as SL (the safe assumption).
const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function trackStats(history, pred = null) {
  const h = (history || []).filter((x) => x && x.outcome && (!pred || pred(x)));
  const wins = h.filter((x) => x.outcome === 'TP1' || x.outcome === 'TP2').length;
  const losses = h.filter((x) => x.outcome === 'SL').length;
  const other = h.length - wins - losses;
  const sumR = h.reduce((s, x) => s + (Number.isFinite(x.r) ? x.r : 0), 0);
  return { n: h.length, wins, losses, other, winRate: wins + losses ? wins / (wins + losses) : null, avgR: h.length ? sumR / h.length : null, sumR };
}

export function createSignalTracker({ confirmMs = 6000, flickerMs = 2500, fadeMs = 20000, cooldownMs = 30000, maxHistory = 100, history = [], onClose = null } = {}) {
  const T = { lock: null, cand: null, lastClosed: null, lastCloseAt: -Infinity, history: Array.isArray(history) ? history.slice(-maxHistory) : [], seq: 0 };

  const close = (L, outcome, r, now) => {
    L.status = 'closed'; L.outcome = outcome; L.r = Number.isFinite(r) ? Number(r.toFixed(2)) : 0; L.closedAt = now;
    const rec = { id: L.id, pair: L.pair, tf: L.tf, dir: L.dir, grade: L.grade, t: L.t, closedAt: now, entry: L.plan.entry, sl: L.plan.sl, tp1: L.plan.tp1, tp2: L.plan.tp2, outcome, r: L.r, mfe: Number(L.mfe.toFixed(2)), mae: Number(L.mae.toFixed(2)) };
    T.history.push(rec); if (T.history.length > maxHistory) T.history.shift();
    T.lastClosed = L; T.lock = null; T.lastCloseAt = now;
    if (onClose) { try { onClose(rec, T.history); } catch (_) { /* a storage problem never stops the tracker */ } }
  };

  const open = (res, now, price, ctx) => {
    const p = res.plan;
    const ttl = ofSignalTtl(ctx.tfMs || 300e3);
    T.lock = {
      id: ++T.seq + '-' + now, pair: ctx.pair || '', tf: ctx.tf || '', t: now, dir: res.signal, ttlMs: ttl, status: 'active',
      plan: { entry: p.entry, entryLow: p.entryLow, entryHigh: p.entryHigh, sl: p.sl, tp1: p.tp1, tp2: p.tp2, rr1: p.rr1, rr2: p.rr2, slPct: p.slPct, tp1Basis: p.tp1Basis, tp2Basis: p.tp2Basis, slBasis: p.slBasis },
      grade: res.grade, aligned: res.aligned, against: res.against, confidence: res.confidence, score: res.score,
      groups: res.groups.map((g) => ({ ...g })), warnings: (res.warnings || []).slice(), faded: false, waitSince: null, late: false, mfe: 0, mae: 0, price0: price, outcome: null, r: null
    };
    T.cand = null;
  };

  // price / hi / lo: last print and the extremes of every print since the previous update.
  T.update = (res, now, { price, hi = null, lo = null, tfMs = 300e3, pair = '', tf = '' } = {}) => {
    const hiP = Math.max(Number.isFinite(hi) ? hi : price, price), loP = Math.min(Number.isFinite(lo) ? lo : price, price);
    const L = T.lock;
    if (L) {
      const long = L.dir === 'LONG', p = L.plan, risk = Math.abs(p.entry - p.sl) || 1e-12;
      const favour = long ? (hiP - p.entry) / risk : (p.entry - loP) / risk;
      const adverse = long ? (p.entry - loP) / risk : (hiP - p.entry) / risk;
      L.mfe = Math.max(L.mfe, favour); L.mae = Math.max(L.mae, adverse);
      const hitSl = long ? loP <= p.sl : hiP >= p.sl;
      const hitTp1 = long ? hiP >= p.tp1 : loP <= p.tp1;
      const hitTp2 = long ? hiP >= p.tp2 : loP <= p.tp2;
      const unreal = ((long ? price - p.entry : p.entry - price) / risk);
      if (L.status === 'active') {
        if (hitSl) close(L, 'SL', -1, now);
        else if (hitTp1) { if (hitTp2) close(L, 'TP2', p.rr2, now); else { L.status = 'tp1'; L.tp1At = now; } }
        else if (now - L.t >= L.ttlMs) close(L, 'EXP', clampN(unreal, -1, p.rr1), now);
      } else if (L.status === 'tp1') {
        const backToEntry = long ? loP <= p.entry : hiP >= p.entry;
        if (hitTp2) close(L, 'TP2', p.rr2, now);
        else if (backToEntry || now - L.t >= L.ttlMs) close(L, 'TP1', p.rr1, now);
      }
      if (T.lock === L) {                                     // still open: fade / late flags
        if (res.signal === L.dir) { L.waitSince = null; L.faded = false; }
        else { if (L.waitSince == null) L.waitSince = now; if (now - L.waitSince >= fadeMs) L.faded = true; }
        L.late = L.status === 'active' && ((long ? price - p.entryHigh : p.entryLow - price) / risk) > 0.5;
      }
    }
    const sigDir = res.ready && (res.signal === 'LONG' || res.signal === 'SHORT') && res.plan && res.plan.signal !== 'WAIT' ? res.signal : null;
    if (sigDir) { if (!T.cand || T.cand.dir !== sigDir) T.cand = { dir: sigDir, since: now, last: now }; else T.cand.last = now; }
    else if (T.cand && now - T.cand.last > flickerMs) T.cand = null;
    if (T.cand && sigDir === T.cand.dir && now - T.cand.since >= confirmMs) {
      if (T.lock && T.lock.dir !== sigDir) {                  // the opposite signal held long enough: the old idea is over
        const p = T.lock.plan, risk = Math.abs(p.entry - p.sl) || 1e-12;
        close(T.lock, 'FLIP', clampN(((T.lock.dir === 'LONG' ? price - p.entry : p.entry - price) / risk), -1, p.rr1), now);
        T.lastCloseAt = -Infinity;                            // a confirmed reversal may lock at once; the cooldown is for same-direction churn
      }
      if (!T.lock && now - T.lastCloseAt >= cooldownMs) open(res, now, price, { tfMs, pair, tf });
    }
    return T.view(now);
  };

  T.view = (now) => ({
    state: T.lock ? 'locked' : (T.cand ? 'confirming' : 'idle'),
    cand: T.cand ? { dir: T.cand.dir, secs: Math.max(0, (now - T.cand.since) / 1000), need: confirmMs / 1000 } : null,
    lock: T.lock, lastClosed: T.lastClosed, stats: trackStats(T.history)
  });
  T.reset = () => { T.lock = null; T.cand = null; T.lastClosed = null; T.lastCloseAt = -Infinity; };
  return T;
}

// Rule-based exhaustion hint: directional aggressor delta contracts across three completed trade bars.
// This is a heuristic, not proof of reversal; it requires executed-trade volume in each bar.
export function detectExhaustion(store) {
  const bars=[...store.bars.values()].filter((b)=>!b.hist).sort((a,b)=>a.t-b.t).slice(-3);
  if (bars.length<3) return { ready:false, side:null, reason:'Need three trade-populated bars.' };
  const d=bars.map(b=>b.buy-b.sell), v=bars.map(b=>b.buy+b.sell);
  if (v.some(x=>!(x>0)) || d.some(x=>!Number.isFinite(x))) return {ready:false,side:null,reason:'Insufficient executed volume.'};
  const sign=Math.sign(d[0]);
  if (!sign || Math.sign(d[1])!==sign || Math.sign(d[2])!==sign) return {ready:true,side:null,reason:'No consistent directional pressure.'};
  const shrinking=Math.abs(d[1])<Math.abs(d[0])*0.75 && Math.abs(d[2])<Math.abs(d[1])*0.75;
  const stall=Math.abs(bars[2].close-bars[1].close) <= Math.max(store.tick*2, Math.abs(bars[1].close-bars[1].open)*0.35);
  return shrinking && stall ? {ready:true,side:sign>0?'buy':'sell',reason:sign>0?'Buying pressure fading':'Selling pressure fading',deltas:d} : {ready:true,side:null,reason:'No exhaustion pattern confirmed.',deltas:d};
}

// Live Order Flow engine (CryptoAnlais Pro). Pure logic, no DOM, so it can be tested in Node.
// Ported from the order-flow-mcp project (AbsorptionDetector, IcebergDetector, imbalance rules, CVD, book imbalance and walls)
// and extended with a signal + Entry / SL / TP builder that uses the same fee and stop rules as every other plan on the site.
import { buildForecastPlan } from './theories.js';
import { formatPrice } from './coins.js';

export const OF_TFS = ['1m', '5m', '15m', '1H'];
const TF_MS_OF = { '1m': 60e3, '5m': 300e3, '15m': 900e3, '1H': 3600e3 };
export const ofTfMs = (tf) => TF_MS_OF[tf] || 300e3;
const MAX_TRADE_AGE = 20 * 60e3;
const MAX_BARS = 80;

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
  if (!tr || !(tr.p > 0) || !(tr.v > 0) || (tr.side !== 'buy' && tr.side !== 'sell')) return;
  store.nTrades++;
  if (!store.firstTradeAt) store.firstTradeAt = tr.t;
  store.lastTradeAt = Math.max(store.lastTradeAt, tr.t);
  const open = Math.floor(tr.t / store.tfMs) * store.tfMs;
  let bar = store.bars.get(open);
  if (!bar) {
    bar = { t: open, open: tr.p, high: tr.p, low: tr.p, close: tr.p, buy: 0, sell: 0, levels: new Map() };
    store.bars.set(open, bar);
    if (store.bars.size > MAX_BARS) store.bars.delete(store.bars.keys().next().value);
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
}

export function addSpotTrade(store, tr) {
  if (!tr || !(tr.p > 0) || !(tr.v > 0) || (tr.side !== 'buy' && tr.side !== 'sell')) return;
  store.nSpot++; store.lastSpotAt = Math.max(store.lastSpotAt, tr.t);
  store.spot.push(tr);
  trim(store.spot, store.lastSpotAt - MAX_TRADE_AGE);
}

// l = { t, p, v, longLiquidated: boolean }
export function addLiquidation(store, l) {
  if (!l || !(l.p > 0) || !(l.v > 0)) return;
  store.liqs.push(l);
  if (store.liqs.length > 200) store.liqs.shift();
}

// book = { bids: [[price, size]...] best first, asks: [[price, size]...] best first }
export function setBook(store, book) {
  store.book = book;
  store.ice.onBook(book);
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
  for (const bar of store.bars.values()) for (const [idx, lv] of bar.levels) tot.set(idx, (tot.get(idx) || 0) + lv[0] + lv[1]);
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

// ---------------------------------------------------------------- signal
export function analyzeFlow(store, { price, atr, candles = [], tfMinutes = 5, feedLive = true, recentMs = 120e3 } = {}) {
  const ref = store.lastTradeAt;
  const elapsed = store.firstTradeAt ? ref - store.firstTradeAt : 0;
  const book = bookMetrics(store.book, price);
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
  let signal = 'WAIT', reason = null;
  if (!feedLive) reason = 'Live feed එක නෑ.';
  else if (!ready) reason = `Live data එකතු කරමින් (${Math.min(45, Math.round(elapsed / 1000))}/45s, trades ${store.nTrades}/40${book.ok ? '' : ', order book නෑ'}).`;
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
  return { ok: true, ready, reason, signal, confidence, score: Number(score.toFixed(2)), comps, plan, book, profile, vwap, d1, d5, sp5, elapsed, events: recentEv };
}

function buildLevels(store, dir, { price, atr, candles, book, profile, vwap, recentEv }) {
  const long = dir === 'LONG';
  const ref = store.lastTradeAt;
  const evPrices = recentEv.filter((e) => e.side === (long ? 'bid' : 'ask')).map((e) => e.price);
  const struct = [...evPrices];
  const wall = long ? book.bidWall : book.askWall;
  if (wall) struct.push(wall.p);
  const bars = [...store.bars.values()].slice(-2);
  if (bars.length) struct.push(long ? Math.min(...bars.map((b) => b.low)) : Math.max(...bars.map((b) => b.high)));
  const near = struct.filter((p) => (long ? p < price && price - p <= atr * 1.5 : p > price && p - price <= atr * 1.5));
  const base = near.length ? (long ? Math.min(...near) : Math.max(...near)) : null;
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
  for (const b of store.bars.values()) if (!bar || b.t > bar.t) bar = b;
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
  rows.push({ id: 'iceberg', name: 'Iceberg', meaning: 'සැඟවුණු විශාල Orders තිබෙනවාද?', reading: ic ? `${ic.side === 'bid' ? 'Bid' : 'Offer'} iceberg ${formatPrice(ic.price)} හි` : 'දැන්: නෑ', cls: ic ? (ic.side === 'bid' ? 'up' : 'down') : '' });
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

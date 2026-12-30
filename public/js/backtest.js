import { calcEMA, calcATR, analyzeRSI, analyzeSMC } from './indicators.js';

/**
 * Simulates a single closed-candle window with ZERO look-ahead bias.
 * Strategy tested: EMA 20/50 trend alignment + RSI momentum filter + ATR structural SL/TP (1:2 RR).
 * Entries execute on NEXT bar open (i + 1) after closed-candle signal at bar i, with fees + slippage.
 */
function simulateSegment(candles, options = {}) {
  const {
    initialEquity = 1000,
    riskPct = 0.01,
    feeRate = 0.001,      // 0.10% per side
    slippageRate = 0.0005, // 0.05% per side
    slAtrMult = 1.5,
    tpAtrMult = 3.0
  } = options;

  if (!Array.isArray(candles) || candles.length < 65) {
    return {
      insufficientData: true,
      totalTrades: 0,
      winRate: 0,
      profitFactor: 0,
      maxDrawdownPct: 0,
      avgRR: 0,
      netReturnPct: 0,
      longStats: { trades: 0, wins: 0, winRate: 0, pnl: 0 },
      shortStats: { trades: 0, wins: 0, winRate: 0, pnl: 0 },
      trades: []
    };
  }

  const closes = candles.map(c => c.close);
  const ema20 = calcEMA(closes, 20);
  const ema50 = calcEMA(closes, 50);
  const atr = calcATR(candles, 14);
  const rsiRes = analyzeRSI(candles, 14);
  const rsi = rsiRes.rsi;

  let equity = initialEquity;
  let peakEquity = initialEquity;
  let maxDrawdownPct = 0;
  let activeTrade = null;
  const trades = [];

  for (let i = 55; i < candles.length; i++) {
    const bar = candles[i];

    // 1. Manage open trade on current bar OHLC (conservative: SL checked before TP if both touched in same bar)
    if (activeTrade) {
      let exitPrice = null;
      let outcome = null;

      if (activeTrade.dir === 'LONG') {
        if (bar.low <= activeTrade.sl) { exitPrice = Math.min(activeTrade.sl, bar.open) * (1 - slippageRate); outcome = 'LOSS'; }
        else if (bar.high >= activeTrade.tp) { exitPrice = activeTrade.tp * (1 - slippageRate); outcome = 'WIN'; }
      } else {
        if (bar.high >= activeTrade.sl) { exitPrice = Math.max(activeTrade.sl, bar.open) * (1 + slippageRate); outcome = 'LOSS'; }
        else if (bar.low <= activeTrade.tp) { exitPrice = activeTrade.tp * (1 + slippageRate); outcome = 'WIN'; }
      }

      if (exitPrice != null) {
        const grossPnl = activeTrade.dir === 'LONG'
          ? (exitPrice - activeTrade.entry) * activeTrade.qty
          : (activeTrade.entry - exitPrice) * activeTrade.qty;
        const fees = (activeTrade.entry * activeTrade.qty + exitPrice * activeTrade.qty) * feeRate;
        const netPnl = grossPnl - fees;
        const realizedR = activeTrade.riskUsd > 0 ? netPnl / activeTrade.riskUsd : 0;

        equity += netPnl;
        if (equity > peakEquity) peakEquity = equity;
        const dd = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
        if (dd > maxDrawdownPct) maxDrawdownPct = dd;

        trades.push({
          ...activeTrade,
          exitBar: i,
          exitPrice,
          outcome: netPnl > 0 ? 'WIN' : 'LOSS',
          netPnl,
          realizedR
        });
        activeTrade = null;
      }
      continue;
    }

    // 2. Evaluate closed-candle signal STRICTLY using data up to bar i (zero look-ahead)
    const e20 = ema20[i], e50 = ema50[i], a = atr[i], r = rsi[i];
    const prevE20 = ema20[i - 1], prevE50 = ema50[i - 1];
    if (e20 == null || e50 == null || a == null || r == null || prevE20 == null || prevE50 == null || a <= 0) continue;

    const longSignal = bar.close > e20 && e20 > e50 && bar.close > bar.open && r >= 48 && r <= 68 && bar.low <= e20 * 1.005;
    const shortSignal = bar.close < e20 && e20 < e50 && bar.close < bar.open && r <= 52 && r >= 32 && bar.high >= e20 * 0.995;

    if ((!longSignal && !shortSignal) || i + 1 >= candles.length) continue;

    // Execute on NEXT bar open (i + 1) to prevent look-ahead / repainting
    const nextBar = candles[i + 1];
    const dir = longSignal ? 'LONG' : 'SHORT';
    const entry = dir === 'LONG' ? nextBar.open * (1 + slippageRate) : nextBar.open * (1 - slippageRate);
    const slDist = a * slAtrMult;
    const tpDist = a * tpAtrMult;
    const sl = dir === 'LONG' ? entry - slDist : entry + slDist;
    const tp = dir === 'LONG' ? entry + tpDist : entry - tpDist;

    if (sl <= 0 || tp <= 0) continue;
    const riskUsd = equity * riskPct;
    const qty = riskUsd / slDist;
    if (!Number.isFinite(qty) || qty <= 0) continue;

    activeTrade = { dir, entryBar: i + 1, entry, sl, tp, qty, riskUsd };
  }

  const wins = trades.filter(t => t.netPnl > 0);
  const losses = trades.filter(t => t.netPnl <= 0);
  const grossWin = wins.reduce((s, t) => s + t.netPnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netPnl, 0));
  const profitFactor = grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? 99.9 : 0);
  const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
  const avgRR = trades.length ? trades.reduce((s, t) => s + t.realizedR, 0) / trades.length : 0;

  const longs = trades.filter(t => t.dir === 'LONG');
  const shorts = trades.filter(t => t.dir === 'SHORT');

  return {
    insufficientData: false,
    totalTrades: trades.length,
    winRate: Number(winRate.toFixed(1)),
    profitFactor: Number(profitFactor.toFixed(2)),
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    avgRR: Number(avgRR.toFixed(2)),
    netReturnPct: Number((((equity - initialEquity) / initialEquity) * 100).toFixed(2)),
    feesPctPerSide: Number((feeRate * 100).toFixed(2)),
    slippagePctPerSide: Number((slippageRate * 100).toFixed(2)),
    longStats: {
      trades: longs.length,
      wins: longs.filter(t => t.netPnl > 0).length,
      winRate: longs.length ? Number(((longs.filter(t => t.netPnl > 0).length / longs.length) * 100).toFixed(1)) : 0,
      pnl: Number(longs.reduce((s, t) => s + t.netPnl, 0).toFixed(2))
    },
    shortStats: {
      trades: shorts.length,
      wins: shorts.filter(t => t.netPnl > 0).length,
      winRate: shorts.length ? Number(((shorts.filter(t => t.netPnl > 0).length / shorts.length) * 100).toFixed(1)) : 0,
      pnl: Number(shorts.reduce((s, t) => s + t.netPnl, 0).toFixed(2))
    },
    trades
  };
}

/**
 * Full Historical Backtest with Out-of-Sample (70/30) Split & Walk-Forward Validation.
 */
export function runBacktest(candles, options = {}) {
  const full = simulateSegment(candles, options);
  if (full.insufficientData) {
    return { ...full, inSample: null, outOfSample: null, walkForward: [] };
  }

  const splitIdx = Math.floor(candles.length * 0.7);
  const inSample = simulateSegment(candles.slice(0, splitIdx), options);
  const outOfSample = simulateSegment(candles.slice(Math.max(0, splitIdx - 55)), options);

  // 3-fold Walk-Forward Validation
  const walkForward = [];
  const foldSize = Math.floor(candles.length / 3);
  if (foldSize >= 70) {
    for (let f = 0; f < 3; f++) {
      const start = f * foldSize;
      const end = f === 2 ? candles.length : (f + 1) * foldSize;
      const res = simulateSegment(candles.slice(start, end), options);
      walkForward.push({
        fold: f + 1,
        bars: end - start,
        trades: res.totalTrades,
        winRate: res.winRate,
        profitFactor: res.profitFactor,
        netReturnPct: res.netReturnPct
      });
    }
  }

  return {
    ...full,
    inSample: { trades: inSample.totalTrades, winRate: inSample.winRate, profitFactor: inSample.profitFactor, netReturnPct: inSample.netReturnPct },
    outOfSample: { trades: outOfSample.totalTrades, winRate: outOfSample.winRate, profitFactor: outOfSample.profitFactor, netReturnPct: outOfSample.netReturnPct },
    walkForward
  };
}


/**
 * Walk-forward backtest of the SITE'S OWN SMC engine (the same sweep -> structure break -> OB/FVG zone ->
 * structural SL/TP logic that produces the Entry / SL / TP shown on the SMC page).
 *
 * - At bar i the engine sees candles up to i ONLY (no look-ahead).
 * - "ENTRY CONFIRMED" -> market entry at the NEXT bar open (+ slippage).
 * - "SETUP DETECTED" / "WAITING FOR ENTRY" -> a LIMIT order at the zone mid exactly as the site shows it. It fills only if price
 *   trades down/up to it within `limitExpiryBars`; it is cancelled if the stop level trades first (plan is frozen otherwise).
 * - SL / TP1 / TP2 are the engine's levels (frozen when the plan is created).
 * - Management: 50% closes at TP1, stop moves to break-even, remainder runs to TP2 (all at TP1 if there is no TP2).
 * - SL is checked before TP inside the same bar (pessimistic). Trade is closed at market after maxBarsInTrade.
 * - Higher-timeframe bias is approximated from the SAME timeframe series (no real multi-timeframe data here),
 *   so treat results as a sanity check of entry/SL/TP geometry, not a guarantee.
 */
export function runSMCBacktest(candles, options = {}) {
  const {
    initialEquity = 1000,
    riskPct = 0.01,
    feeRate = 0.0006,       // 0.06% per side (typical futures taker)
    slippageRate = 0.0005,  // 0.05% per side
    warmup = 120,
    maxBarsInTrade = 96,
    limitExpiryBars = 30,
    analyze = analyzeSMC,  // injectable for deterministic tests
    htfMap = null          // optional real { '1D': candles, '4H': candles } for zero-look-ahead MTF
  } = options;

  const empty = (extra = {}) => ({
    insufficientData: true, totalTrades: 0, winRate: 0, profitFactor: 0, maxDrawdownPct: 0, avgRR: 0, netReturnPct: 0,
    longStats: { trades: 0, wins: 0, winRate: 0, pnl: 0 }, shortStats: { trades: 0, wins: 0, winRate: 0, pnl: 0 },
    barsTested: 0, reliable: false, trades: [], ...extra
  });
  if (!Array.isArray(candles) || candles.length < warmup + 40) return empty();

  const dq = { isLive: true, isStale: false, valid: true };
  let equity = initialEquity;
  let peak = initialEquity;
  let maxDd = 0;
  let active = null;
  let pending = null;
  let shortHtf = false;    // true when any bar had to use this timeframe in place of real 1D or 4H candles
  let ordersPlaced = 0;
  let ordersFilled = 0;
  const trades = [];
  const ACTIONABLE = ['ENTRY CONFIRMED', 'WAITING FOR ENTRY', 'SETUP DETECTED'];

  const closeLeg = (t, exitPrice, fraction) => {
    const qty = t.qty * fraction;
    const gross = t.dir === 'LONG' ? (exitPrice - t.entry) * qty : (t.entry - exitPrice) * qty;
    const fees = (t.entry * qty + exitPrice * qty) * feeRate;
    t.netPnl += gross - fees;
    t.remaining -= fraction;
  };
  const finish = (t, bar) => {
    equity += t.netPnl;
    if (equity > peak) peak = equity;
    const dd = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
    if (dd > maxDd) maxDd = dd;
    trades.push({ dir: t.dir, entryBar: t.entryBar, exitBar: bar, entry: t.entry, sl0: t.sl0, tp1: t.tp1, tp2: t.tp2, netPnl: t.netPnl, realizedR: t.riskUsd > 0 ? t.netPnl / t.riskUsd : 0, outcome: t.netPnl > 0 ? 'WIN' : 'LOSS' });
  };

  for (let i = warmup; i < candles.length; i++) {
    const bar = candles[i];
    const isLastBar = i >= candles.length - 1;

    if (active) {
      const t = active;
      const L = t.dir === 'LONG';
      const slHit = L ? bar.low <= t.sl : bar.high >= t.sl;
      const hit1 = L ? bar.high >= t.tp1 : bar.low <= t.tp1;
      const hit2 = t.tp2 != null && (L ? bar.high >= t.tp2 : bar.low <= t.tp2);
      const slip = (px, isExit) => (L ? px * (1 - slippageRate) : px * (1 + slippageRate));

      if (slHit) {
        closeLeg(t, slip(t.sl, true), t.remaining);
        finish(t, i); active = null;
      } else if (t.stage === 0 && hit1) {
        if (t.tp2 == null) {
          closeLeg(t, slip(t.tp1, true), t.remaining);
          finish(t, i); active = null;
        } else {
          closeLeg(t, slip(t.tp1, true), 0.5);
          t.stage = 1;
          t.sl = t.entry; // break-even on the remainder
        }
      } else if (t.stage === 1 && hit2) {
        closeLeg(t, slip(t.tp2, true), t.remaining);
        finish(t, i); active = null;
      } else if (i - t.entryBar >= maxBarsInTrade) {
        closeLeg(t, bar.close, t.remaining);
        finish(t, i); active = null;
      }
      continue;
    }
    if (isLastBar && !pending) break;

    const win = candles.slice(Math.max(0, i - 299), i + 1);
    const htfSlice = (arr) => {
      if (!Array.isArray(arr) || arr.length < 40) { shortHtf = true; return win; }
      const cut = arr.filter(c => (c.closeTime || c.time) <= bar.time);
      if (cut.length < 40) { shortHtf = true; return win; }
      return cut.slice(-200);
    };
    const hasRealHtf = !!(htfMap && ((Array.isArray(htfMap['1D']) && htfMap['1D'].length >= 40) || (Array.isArray(htfMap['4H']) && htfMap['4H'].length >= 40)));
    const mtfWin = hasRealHtf
      ? { '1D': htfSlice(htfMap['1D']), '4H': htfSlice(htfMap['4H']), '1H': win, '15m': win, '5m': win }
      : (shortHtf = true, { '1D': win, '4H': win, '1H': win, '15m': win, '5m': win });
    const r = analyze(win, mtfWin, dq);
    const st = r.setup;
    const actionable = !!st && ACTIONABLE.includes(st.status) && st.direction !== 'NONE';

    // ---- pending LIMIT order: try to fill on this bar (bar i is after the signal bar) ----
    if (pending) {
      const o = pending;
      const L = o.dir === 'LONG';
      const stopFirst = L ? bar.low <= o.sl : bar.high >= o.sl;
      const touched = L ? bar.low <= o.limit : bar.high >= o.limit;
      if (touched && !(stopFirst && !touched)) {
        // filled at the limit price; if the same bar also trades through the stop, assume the worst (stopped out)
        ordersFilled++;
        const slDist = Math.abs(o.limit - o.sl);
        const riskUsd = equity * riskPct;
        const qty = riskUsd / slDist;
        const t = { dir: o.dir, entryBar: i, entry: o.limit, sl: o.sl, sl0: o.sl, tp1: o.tp1, tp2: o.tp2, qty, riskUsd, remaining: 1, stage: 0, netPnl: 0 };
        pending = null;
        if (stopFirst) {
          closeLeg(t, L ? o.sl * (1 - slippageRate) : o.sl * (1 + slippageRate), 1);
          finish(t, i);
        } else {
          active = t;
        }
        continue;
      }
      if (stopFirst || i - o.signalBar > limitExpiryBars) pending = null; // stop level traded first, or order expired
      else continue;
    }

    if (!actionable) continue;

    if (st.status === 'ENTRY CONFIRMED') {
      if (isLastBar) continue;
      const nextBar = candles[i + 1];
      const L = st.direction === 'LONG';
      const entry = L ? nextBar.open * (1 + slippageRate) : nextBar.open * (1 - slippageRate);
      const slDist = Math.abs(entry - st.stopLoss);
      if (!(slDist > 0) || (L ? (entry <= st.stopLoss || entry >= st.tp1) : (entry >= st.stopLoss || entry <= st.tp1))) continue; // gap made the setup invalid
      const riskUsd = equity * riskPct;
      const qty = riskUsd / slDist;
      if (!Number.isFinite(qty) || qty <= 0) continue;
      ordersPlaced++; ordersFilled++;
      active = { dir: st.direction, entryBar: i + 1, entry, sl: st.stopLoss, sl0: st.stopLoss, tp1: st.tp1, tp2: st.tp2, qty, riskUsd, remaining: 1, stage: 0, netPnl: 0 };
    } else if (st.entryType === 'LIMIT' && Number.isFinite(st.entryPrice)) {
      const L = st.direction === 'LONG';
      // the limit must still be on the correct side of the market (below price for longs, above for shorts)
      if (L ? st.entryPrice >= candles[i].close : st.entryPrice <= candles[i].close) continue;
      ordersPlaced++;
      pending = { dir: st.direction, limit: st.entryPrice, sl: st.stopLoss, tp1: st.tp1, tp2: st.tp2, signalBar: i };
    }
  }

  // Mark any still-open trade to the last close so it is not silently dropped.
  if (active) {
    closeLeg(active, candles[candles.length - 1].close, active.remaining);
    finish(active, candles.length - 1);
    active = null;
  }

  const wins = trades.filter(t => t.netPnl > 0);
  const losses = trades.filter(t => t.netPnl <= 0);
  const grossWin = wins.reduce((s, t) => s + t.netPnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netPnl, 0));
  const longs = trades.filter(t => t.dir === 'LONG');
  const shorts = trades.filter(t => t.dir === 'SHORT');
  const stat = arr => ({
    trades: arr.length,
    wins: arr.filter(t => t.netPnl > 0).length,
    winRate: arr.length ? Number(((arr.filter(t => t.netPnl > 0).length / arr.length) * 100).toFixed(1)) : 0,
    pnl: Number(arr.reduce((s, t) => s + t.netPnl, 0).toFixed(2))
  });
  const splitBar = Math.floor(candles.length * 0.7);
  const part = arr => {
    const w = arr.filter(t => t.netPnl > 0).length;
    const gw = arr.filter(t => t.netPnl > 0).reduce((s, t) => s + t.netPnl, 0);
    const gl = Math.abs(arr.filter(t => t.netPnl <= 0).reduce((s, t) => s + t.netPnl, 0));
    return { trades: arr.length, winRate: arr.length ? Number(((w / arr.length) * 100).toFixed(1)) : 0, profitFactor: gl > 0 ? Number((gw / gl).toFixed(2)) : (gw > 0 ? 99.9 : 0) };
  };

  return {
    insufficientData: false,
    totalTrades: trades.length,
    winRate: trades.length ? Number(((wins.length / trades.length) * 100).toFixed(1)) : 0,
    profitFactor: Number((grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? 99.9 : 0)).toFixed(2)),
    maxDrawdownPct: Number(maxDd.toFixed(2)),
    avgRR: Number((trades.length ? trades.reduce((s, t) => s + t.realizedR, 0) / trades.length : 0).toFixed(2)),
    netReturnPct: Number((((equity - initialEquity) / initialEquity) * 100).toFixed(2)),
    feesPctPerSide: Number((feeRate * 100).toFixed(2)),
    slippagePctPerSide: Number((slippageRate * 100).toFixed(2)),
    longStats: stat(longs),
    shortStats: stat(shorts),
    inSample: part(trades.filter(t => t.entryBar < splitBar)),
    outOfSample: part(trades.filter(t => t.entryBar >= splitBar)),
    barsTested: candles.length - warmup - 1,
    ordersPlaced,
    ordersFilled,
    reliable: trades.length >= 30,
    usedRealHtf: !shortHtf,
    trades
  };
}

import { calcEMA, calcATR, analyzeRSI } from './indicators.js';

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

  for (let i = 55; i < candles.length - 1; i++) {
    const bar = candles[i];

    // 1. Manage open trade on current bar OHLC (conservative: SL checked before TP if both touched in same bar)
    if (activeTrade) {
      let exitPrice = null;
      let outcome = null;

      if (activeTrade.dir === 'LONG') {
        if (bar.low <= activeTrade.sl) { exitPrice = activeTrade.sl * (1 - slippageRate); outcome = 'LOSS'; }
        else if (bar.high >= activeTrade.tp) { exitPrice = activeTrade.tp * (1 - slippageRate); outcome = 'WIN'; }
      } else {
        if (bar.high >= activeTrade.sl) { exitPrice = activeTrade.sl * (1 + slippageRate); outcome = 'LOSS'; }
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

    if (!longSignal && !shortSignal) continue;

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
  const outOfSample = simulateSegment(candles.slice(Math.max(0, splitIdx - 60)), options);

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

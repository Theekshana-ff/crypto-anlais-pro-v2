// Signal Reliability evaluator.
// Turns a backtest result into an honest "how much evidence backs this signal?" verdict.
// Pure functions only (no DOM, no network) so it can be unit-tested.

const Z95 = 1.96;
const MIN_TRADES_ANY = 10;
const MIN_TRADES_RELIABLE = 30;
const MIN_OOS_TRADES = 8;
const STRESS_EXTRA_ROUND_TRIP = 0.0022; // one extra full set of fee+slippage (0.06% + 0.05%) x 2 sides

const round = (x, d = 2) => (Number.isFinite(x) ? Number(x.toFixed(d)) : 0);

/** Wilson score interval for a proportion (95%). Far better than a raw win rate on small samples. */
export function wilsonInterval(wins, n, z = Z95) {
  if (!(n > 0)) return { low: 0, high: 0 };
  const p = wins / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { low: Math.max(0, centre - margin), high: Math.min(1, centre + margin) };
}

function profitFactorR(rs) {
  const gw = rs.filter(r => r > 0).reduce((s, r) => s + r, 0);
  const gl = Math.abs(rs.filter(r => r <= 0).reduce((s, r) => s + r, 0));
  if (gl > 0) return gw / gl;
  return gw > 0 ? 99.9 : 0;
}

function maxLosingStreak(rs) {
  let cur = 0;
  let best = 0;
  for (const r of rs) {
    if (r <= 0) { cur++; if (cur > best) best = cur; } else cur = 0;
  }
  return best;
}

/**
 * @param {object} bt        result of runSMCBacktest()
 * @param {object} ctx       { isLive, isStale, htfApproximated }
 */
export function evaluateSignalReliability(bt, ctx = {}) {
  const { isLive = true, isStale = false, htfApproximated = true } = ctx;
  const trades = Array.isArray(bt?.trades) ? bt.trades : [];
  const n = trades.length;

  const base = {
    n,
    grade: '?',
    label: 'NO EVIDENCE',
    tone: 'gray',
    allowTrust: false,
    headline: '',
    advice: '',
    checks: [],
    notes: [],
    stats: {}
  };

  if (!bt || bt.insufficientData || n < MIN_TRADES_ANY) {
    return {
      ...base,
      headline: n === 0
        ? 'No completed backtest trades for this coin and timeframe.'
        : `Only ${n} backtest trade${n === 1 ? '' : 's'}: far too few to say anything.`,
      advice: 'Treat every signal here as an idea to paper-trade, not a validated edge. Try more candles, other timeframes or other coins.',
      notes: ['Needs at least 30 completed trades before any verdict is meaningful.']
    };
  }

  const rs = trades.map(t => (Number.isFinite(t.realizedR) ? t.realizedR : 0));
  const wins = rs.filter(r => r > 0).length;
  const winRate = wins / n;
  const wilson = wilsonInterval(wins, n);
  const avgR = rs.reduce((s, r) => s + r, 0) / n;
  const variance = n > 1 ? rs.reduce((s, r) => s + (r - avgR) ** 2, 0) / (n - 1) : 0;
  const seR = Math.sqrt(variance / n);
  const avgRLow = avgR - Z95 * seR;
  const avgRHigh = avgR + Z95 * seR;
  const pf = profitFactorR(rs);

  const winsR = rs.filter(r => r > 0);
  const lossR = rs.filter(r => r <= 0);
  const avgWin = winsR.length ? winsR.reduce((s, r) => s + r, 0) / winsR.length : 0;
  const avgLossAbs = lossR.length ? Math.abs(lossR.reduce((s, r) => s + r, 0) / lossR.length) : 0;
  const breakEvenWR = avgWin + avgLossAbs > 0 ? avgLossAbs / (avgWin + avgLossAbs) : 0.5;

  // Cost stress test: one extra full set of fees + slippage on every trade.
  const stressedRs = trades.map((t, i) => {
    const slDist = Math.abs((t.entry ?? 0) - (t.sl0 ?? 0));
    const notionalPerRisk = slDist > 0 ? t.entry / slDist : 0;
    return rs[i] - notionalPerRisk * STRESS_EXTRA_ROUND_TRIP;
  });
  const stressedPF = profitFactorR(stressedRs);
  const stressedAvgR = stressedRs.reduce((s, r) => s + r, 0) / n;

  // Does the profit depend on a handful of lucky trades?
  const sortedDesc = [...rs].sort((a, b) => b - a);
  const total = rs.reduce((s, r) => s + r, 0);
  const withoutTop3 = total - sortedDesc.slice(0, 3).reduce((s, r) => s + r, 0);

  const oos = bt.outOfSample || null;
  const oosEnough = !!oos && oos.trades >= MIN_OOS_TRADES;
  const streak = maxLosingStreak(rs);
  const maxDd = Number(bt.maxDrawdownPct) || 0;

  const checks = [
    { key: 'sample', label: `At least ${MIN_TRADES_RELIABLE} completed trades (${n})`, ok: n >= MIN_TRADES_RELIABLE, weight: 3 },
    { key: 'expectancy', label: `Positive average R after costs (${round(avgR)}R)`, ok: avgR > 0, weight: 3 },
    { key: 'confidence', label: `Average R is positive even at the pessimistic end of the 95% range (${round(avgRLow)}R)`, ok: avgRLow > 0, weight: 2 },
    { key: 'pf', label: `Profit factor at least 1.3 (${round(pf)})`, ok: pf >= 1.3, weight: 2 },
    {
      key: 'oos',
      label: oosEnough ? `Last 30% of data still profitable (PF ${oos.profitFactor})` : 'Last 30% of data has enough trades to judge',
      ok: oosEnough ? oos.profitFactor >= 1 : false,
      na: !oosEnough,
      weight: 3
    },
    { key: 'stress', label: `Still profitable if costs are doubled (PF ${round(stressedPF)})`, ok: stressedPF >= 1, weight: 2 },
    { key: 'concentration', label: 'Not dependent on the 3 best trades', ok: withoutTop3 > 0, weight: 2 },
    { key: 'drawdown', label: `Max drawdown at most 20% (${round(maxDd)}%)`, ok: maxDd <= 20, weight: 1 },
    { key: 'data', label: 'Live, fresh market data right now', ok: !!isLive && !isStale, weight: 1 }
  ];

  const scored = checks.filter(c => !c.na);
  const maxScore = scored.reduce((s, c) => s + c.weight, 0);
  const score = scored.reduce((s, c) => s + (c.ok ? c.weight : 0), 0);
  const pct = maxScore > 0 ? score / maxScore : 0;

  const notes = [];
  if (htfApproximated) {
    notes.push('For some or all of the test there were not enough real 1D and 4H candles, so the higher-timeframe bias came from this timeframe and the grade is capped at B.');
  }
  notes.push('Backtest covers one coin and a limited history. Markets change; past results never guarantee future ones.');
  if (stressedAvgR <= 0 && avgR > 0) notes.push('The small edge disappears when costs are doubled, so it is fragile in real trading.');
  if (oosEnough && oos.profitFactor < 1) notes.push('It made money early and lost money recently: a classic sign of over-fitting or a changed market.');
  if (streak >= 6) notes.push(`Longest losing streak in the test: ${streak} trades in a row. Be ready for that before trusting it.`);
  if (winRate < breakEvenWR) notes.push(`Win rate ${round(winRate * 100, 1)}% is below the ${round(breakEvenWR * 100, 1)}% needed to break even at this reward-to-risk.`);

  let grade;
  let label;
  let tone;
  let headline;
  let advice;
  let allowTrust = false;

  if (n < MIN_TRADES_RELIABLE) {
    grade = '?'; label = 'UNPROVEN'; tone = 'amber';
    headline = `Only ${n} trades so far: results this small are mostly luck. The 95% range for the true win rate is ${round(wilson.low * 100, 0)}% to ${round(wilson.high * 100, 0)}%.`;
    advice = 'Paper-trade this signal. Do not risk real money on it until 30+ trades support it.';
  } else if (avgR <= 0 || pf < 1) {
    grade = 'F'; label = 'NEGATIVE EDGE'; tone = 'red';
    headline = `This signal lost money after costs on this coin and timeframe (${round(avgR)}R per trade, PF ${round(pf)}).`;
    advice = 'Do not trade this signal here. Check other coins or timeframes, or treat the levels as reference only.';
  } else if (pct >= 0.85 && avgRLow > 0 && oosEnough && oos.profitFactor >= 1 && stressedPF >= 1) {
    grade = 'B'; label = 'PROMISING'; tone = 'green'; allowTrust = true;
    headline = `Positive after costs, held up on the most recent data and under doubled costs (${round(avgR)}R per trade, PF ${round(pf)}).`;
    advice = 'Best case this tool can show. Still size small, always use the stop, and keep tracking live results.';
  } else if (pct >= 0.6) {
    grade = 'C'; label = 'MIXED'; tone = 'amber';
    headline = `Some evidence for an edge, but important checks failed (${round(avgR)}R per trade, PF ${round(pf)}).`;
    advice = 'Use as one input only. Prefer paper trading or very small size.';
  } else {
    grade = 'D'; label = 'WEAK'; tone = 'red';
    headline = `Marginally positive on paper, but it fails too many robustness checks (${round(avgR)}R per trade).`;
    advice = 'Likely noise. Do not rely on it.';
  }

  return {
    n,
    grade,
    label,
    tone,
    allowTrust,
    headline,
    advice,
    score: round(pct * 100, 0),
    checks,
    notes,
    stats: {
      winRatePct: round(winRate * 100, 1),
      winRateLowPct: round(wilson.low * 100, 1),
      winRateHighPct: round(wilson.high * 100, 1),
      breakEvenWinRatePct: round(breakEvenWR * 100, 1),
      avgR: round(avgR),
      avgRLow: round(avgRLow),
      avgRHigh: round(avgRHigh),
      profitFactor: round(pf),
      stressedProfitFactor: round(stressedPF),
      stressedAvgR: round(stressedAvgR),
      maxLosingStreak: streak,
      maxDrawdownPct: round(maxDd)
    }
  };
}

/** Compact object safe to cache (localStorage) and show on other pages. */
export function summarizeReliability(rel, meta = {}) {
  return {
    grade: rel.grade,
    label: rel.label,
    tone: rel.tone,
    n: rel.n,
    headline: rel.headline,
    advice: rel.advice,
    avgR: rel.stats?.avgR ?? null,
    pf: rel.stats?.profitFactor ?? null,
    at: meta.at || Date.now(),
    candles: meta.candles || 0
  };
}

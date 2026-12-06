// Multi-Timeframe (MTF) Bias engine.
// Pure logic, no DOM. Re-uses the existing analyzers so every number matches the single-timeframe pages.
//
// Trust rules (the whole point of this module):
//  1. A timeframe is only used when its data is LIVE, not stale and has enough CLOSED candles.
//     Simulated / offline / stale / too-short data is "Unavailable" and is NEVER counted as Bullish or Bearish.
//  2. Each method needs its own minimum history (EMA200 needs 200 candles, Ichimoku 78 ...). Otherwise "Unavailable".
//  3. The verdict is computed only from available timeframes and always reports its coverage.
//  4. Fewer than 3 timeframes, or less than 60% of the weight, = "Not enough reliable data" (no direction given).
//  5. A higher-timeframe vs lower-timeframe disagreement is reported as a conflict, not averaged away.
//  6. Bias is a rule-based description of the current state. It is NOT a forecast or a win probability.
import {
  analyzeSMC, analyzeMA, analyzeIchimoku, analyzeRSI, analyzeMACD,
  analyzeBollinger, analyzeVolumeProfile, analyzeFibonacci
} from './indicators.js';
import { TF_MS } from './api.js';

export const MTF_TIMEFRAMES = ['1D', '4H', '1H', '15m', '5m'];
export const MTF_WEIGHTS = { '1D': 30, '4H': 25, '1H': 20, '15m': 15, '5m': 10 };
export const MTF_HTF = ['1D', '4H'];
export const MTF_LTF = ['1H', '15m', '5m'];
export const MTF_MIN_CANDLES = 55;
export const MTF_MIN_TFS = 3;
export const MTF_MIN_COVERAGE = 60;      // % of total timeframe weight that must be available
export const MTF_DIR_THRESHOLD = 35;     // |net %| needed for a directional bias
export const MTF_STRONG_THRESHOLD = 70;  // |net %| needed for "Strong" (also needs HTF agreement)

export const MTF_METHODS = [
  { id: 'all', label: 'All methods', desc: 'Every method below on every timeframe, side by side.' },
  { id: 'smc', label: 'SMC', desc: 'Market structure: last BOS / CHoCH direction, with premium / discount zone.' },
  { id: 'ict', label: 'ICT', desc: 'Vote of 3: structure break, latest liquidity sweep and the newest open FVG.' },
  { id: 'fibonacci', label: 'Fibonacci', desc: 'Impulse direction of the last 55 candles and how deep the retracement is (golden pocket 61.8%).' },
  { id: 'ema', label: 'EMA Trend', desc: 'Price vs EMA200 and EMA20 vs EMA50 stack.' },
  { id: 'ichimoku', label: 'Ichimoku', desc: 'Price vs cloud, confirmed by Tenkan/Kijun and Chikou.' },
  { id: 'rsi', label: 'RSI', desc: 'RSI(14) above 53 / below 47. Divergence and extremes are shown as notes.' },
  { id: 'macd', label: 'MACD', desc: 'MACD vs signal AND vs zero line. If they disagree the result is Neutral.' },
  { id: 'bollinger', label: 'Bollinger', desc: 'Price position inside the bands (%B) around the mid line.' },
  { id: 'vpvr', label: 'VPVR / VWAP', desc: 'Price vs Point of Control and VWAP.' }
];
export const MTF_METHOD_IDS = MTF_METHODS.filter(m => m.id !== 'all').map(m => m.id);

const GOOD_QUALITY = { isLive: true, isStale: false, valid: true };

function clamp(v, lo = -1, hi = 1) { return Math.max(lo, Math.min(hi, v)); }
function dirFromScore(s, thr = 0.25) { return s >= thr ? 'Bullish' : (s <= -thr ? 'Bearish' : 'Neutral'); }
function mk(dir, score, note) { return { dir, score: clamp(score), note, valid: true }; }
function unavailable(reason) { return { dir: 'Unavailable', score: 0, note: reason, valid: false }; }
const fmt = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '—');

// ---------------------------------------------------------------------------
// Per-method bias on ONE timeframe. `ctx.smc()` is memoised so SMC and ICT share one run.
// ---------------------------------------------------------------------------
const METHOD_FNS = {
  smc(candles, ctx) {
    const d = ctx.smc();
    if (d.insufficientData) return unavailable('Needs at least 40 closed candles');
    const ev = d.latestStructureEvent;
    if (!ev || d.structureTrend === 'Ranging') return mk('Neutral', 0, `No confirmed BOS/CHoCH · ${d.zoneBadge}`);
    const windowLen = Math.min(candles.length, 80);
    const age = windowLen - 1 - ev.index;
    const sign = ev.dir === 'Bullish' ? 1 : -1;
    let strength = ev.type === 'BOS' ? 1 : 0.6;   // CHoCH is an earlier, less confirmed signal
    if (age > 50) strength *= 0.6;                // old break: weaker
    return mk(ev.dir, sign * strength, `${ev.type} ${ev.dir} (${age} bars ago) · ${d.zoneBadge}`);
  },

  ict(candles, ctx) {
    const d = ctx.smc();
    if (d.insufficientData) return unavailable('Needs at least 40 closed candles');
    const votes = [];
    const ev = d.latestStructureEvent;
    if (ev) votes.push({ label: `${ev.type} ${ev.dir}`, v: ev.dir === 'Bullish' ? 1 : -1 });
    // Sell-side liquidity swept then price reclaimed = bullish; buy-side swept = bearish.
    const ssl = d.sslSweep, bsl = d.bslSweep;
    if (ssl || bsl) {
      const bullSweep = ssl && (!bsl || ssl.index >= bsl.index);
      votes.push({ label: bullSweep ? 'SSL swept' : 'BSL swept', v: bullSweep ? 1 : -1 });
    }
    if (d.fvg && d.fvg.valid) votes.push({ label: d.fvg.type, v: d.fvg.type.startsWith('Bullish') ? 1 : -1 });
    const net = votes.reduce((s, x) => s + x.v, 0);
    const score = net / 3;                        // always divide by 3 so missing evidence stays weak
    const note = (votes.length ? votes.map(x => x.label).join(' + ') : 'No ICT evidence') + ` · ${d.zoneBadge}`;
    return mk(dirFromScore(score, 0.33), score, note);
  },

  fibonacci(candles) {
    const d = analyzeFibonacci(candles);
    if (d.insufficientData || !(d.price > 0)) return unavailable('Needs at least 15 closed candles');
    const diff = d.swingHigh - d.swingLow;
    if (diff / d.price * 100 < 1.5) return mk('Neutral', 0, 'Swing range under 1.5%, too small to read');
    const ratio = d.bullishImpulse ? (d.swingHigh - d.price) / diff : (d.price - d.swingLow) / diff;
    const dir = d.bullishImpulse ? 'Bullish' : 'Bearish';
    const sign = d.bullishImpulse ? 1 : -1;
    const pctTxt = `${fmt(ratio * 100)}%`;
    if (ratio > 0.786) return mk('Neutral', 0, `Retraced ${pctTxt} of the ${dir.toLowerCase()} impulse (deeper than 78.6%, impulse weak)`);
    const zone = ratio <= 0.5 ? 'shallow' : (ratio <= 0.618 ? 'golden pocket' : 'deep');
    const strength = ratio <= 0.5 ? 1 : (ratio <= 0.618 ? 0.7 : 0.4);
    return mk(dir, sign * strength, `${dir} impulse · retraced ${pctTxt} (${zone})`);
  },

  ema(candles) {
    const d = analyzeMA(candles);
    if (d.insufficientData || d.v200 == null) return unavailable('Needs at least 200 closed candles for EMA200');
    const note = `Price ${d.price >= d.v200 ? '>' : '<'} EMA200 · EMA20 ${d.v20 >= d.v50 ? '>' : '<'} EMA50`;
    if (d.trendType === 'green') return mk('Bullish', 1, note);
    if (d.trendType === 'red') return mk('Bearish', -1, note);
    return mk('Neutral', 0, `Mixed stack · ${note}`);
  },

  ichimoku(candles) {
    const d = analyzeIchimoku(candles);
    if (d.insufficientData || d.t == null || d.k == null) return unavailable('Needs at least 78 closed candles');
    if (!d.aboveCloud && !d.belowCloud) return mk('Neutral', 0, 'Price inside the cloud');
    const cloud = d.aboveCloud ? 1 : -1;
    const tk = d.t > d.k ? 1 : (d.t < d.k ? -1 : 0);
    const ch = d.chikouBull === true ? 1 : (d.chikouBull === false ? -1 : 0);
    const score = cloud * 0.5 + tk * 0.25 + ch * 0.25;
    const note = `${d.aboveCloud ? 'Above' : 'Below'} cloud · Tenkan ${tk > 0 ? '>' : (tk < 0 ? '<' : '=')} Kijun · Chikou ${ch > 0 ? 'clear' : (ch < 0 ? 'blocked' : 'n/a')}`;
    return mk(dirFromScore(score, 0.25), score, note);
  },

  rsi(candles) {
    const d = analyzeRSI(candles);
    if (d.insufficientData || d.current == null) return unavailable('Needs at least 15 closed candles');
    const score = (d.current - 50) / 20;
    const extra = d.divergence ? ` · ${d.divergence.type} divergence` : (d.current >= 70 ? ' · overbought' : (d.current <= 30 ? ' · oversold' : ''));
    return mk(dirFromScore(score, 0.15), score, `RSI ${fmt(d.current)}${extra}`);
  },

  macd(candles) {
    const d = analyzeMACD(candles);
    if (d.insufficientData) return unavailable('Needs at least 35 closed candles');
    // Two independent facts: MACD vs signal (momentum direction) and MACD vs zero (trend side).
    // When they disagree the honest answer is Neutral, not a coin flip.
    const score = (d.bullish ? 0.5 : -0.5) + (d.aboveZero ? 0.5 : -0.5);
    const note = `MACD ${d.bullish ? '>' : '<'} signal · ${d.aboveZero ? 'above' : 'below'} zero${score === 0 ? ' (mixed)' : ''}`;
    return mk(dirFromScore(score, 0.25), score, note);
  },

  bollinger(candles) {
    const d = analyzeBollinger(candles);
    if (d.insufficientData || !Number.isFinite(d.pctB)) return unavailable('Needs at least 20 closed candles');
    const score = (d.pctB - 0.5) * 2;
    const sq = d.badgeType === 'purple' ? ' · squeeze' : '';
    return mk(dirFromScore(score, 0.1), score, `%B ${fmt(d.pctB, 2)}${sq}`);
  },

  vpvr(candles) {
    const d = analyzeVolumeProfile(candles);
    if (d.insufficientData || d.poc == null || d.currentVwap == null) return unavailable('Needs at least 15 closed candles');
    const aboveP = d.price >= d.poc, aboveV = d.price >= d.currentVwap;
    if (aboveP && aboveV) return mk('Bullish', 1, 'Above POC and VWAP');
    if (!aboveP && !aboveV) return mk('Bearish', -1, 'Below POC and VWAP');
    return mk('Neutral', 0, `${aboveP ? 'Above' : 'Below'} POC, ${aboveV ? 'above' : 'below'} VWAP (mixed)`);
  }
};

// ---------------------------------------------------------------------------
// Data gate: decides whether a timeframe may be used at all.
// ---------------------------------------------------------------------------
export function tfUsability(entry) {
  if (!entry || !Array.isArray(entry.candles) || !entry.candles.length) return { usable: false, reason: 'No data' };
  if (!entry.isLive) return { usable: false, reason: 'Simulated / offline data' };
  if (entry.isStale) return { usable: false, reason: 'Stale data' };
  if (entry.candles.length < MTF_MIN_CANDLES) return { usable: false, reason: `Only ${entry.candles.length} closed candles (min ${MTF_MIN_CANDLES})` };
  const missing = entry.dataQuality?.missingCount || 0;
  return { usable: true, reason: 'OK', warning: entry.dataQuality?.hasGaps ? `${missing} missing candle(s) in history` : null };
}

// tfData: { '1D': fetchCandles-result, '4H': ..., ... }
export function buildMTFMatrix(tfData, nowMs = Date.now()) {
  const tfStatus = {};
  const cells = {};
  for (const id of MTF_METHOD_IDS) cells[id] = {};

  for (const tf of MTF_TIMEFRAMES) {
    const entry = tfData ? tfData[tf] : null;
    const gate = tfUsability(entry);
    const n = entry?.candles?.length || 0;
    const last = n ? entry.candles[n - 1] : null;
    const lastCloseTime = last ? (last.closeTime || (last.time + TF_MS[tf])) : null;
    tfStatus[tf] = {
      usable: gate.usable,
      reason: gate.reason,
      warning: gate.warning || null,
      candles: n,
      lastCloseTime,
      ageMs: lastCloseTime ? Math.max(0, nowMs - lastCloseTime) : null,
      source: entry?.dataSource || 'none'
    };

    let smcMemo = null;
    const ctx = { smc: () => (smcMemo ||= analyzeSMC(entry.candles, {}, GOOD_QUALITY)) };

    for (const id of MTF_METHOD_IDS) {
      if (!gate.usable) { cells[id][tf] = unavailable(gate.reason); continue; }
      try {
        cells[id][tf] = METHOD_FNS[id](entry.candles, ctx);
      } catch (_) {
        cells[id][tf] = unavailable('Calculation error');
      }
    }
  }
  return { tfStatus, cells };
}

// ---------------------------------------------------------------------------
// Weighted alignment across timeframes.
// ---------------------------------------------------------------------------
function groupNet(rows, tfs) {
  let w = 0, s = 0, n = 0;
  for (const r of rows) {
    if (!tfs.includes(r.tf) || r.dir === 'Unavailable') continue;
    const wt = MTF_WEIGHTS[r.tf];
    w += wt; n += 1;
    if (r.dir === 'Bullish') s += wt;
    else if (r.dir === 'Bearish') s -= wt;
  }
  if (!w) return null;
  const net = s / w * 100;
  return { net, count: n, dir: net >= MTF_DIR_THRESHOLD ? 'Bullish' : (net <= -MTF_DIR_THRESHOLD ? 'Bearish' : 'Neutral') };
}

export function alignRows(rows) {
  let bull = 0, bear = 0, neutral = 0, unavail = 0, usableCount = 0;
  for (const r of rows) {
    const w = MTF_WEIGHTS[r.tf];
    if (r.dir === 'Bullish') { bull += w; usableCount++; }
    else if (r.dir === 'Bearish') { bear += w; usableCount++; }
    else if (r.dir === 'Neutral') { neutral += w; usableCount++; }
    else unavail += w;
  }
  const coverage = bull + bear + neutral;
  const net = coverage > 0 ? (bull - bear) / coverage * 100 : 0;
  const htf = groupNet(rows, MTF_HTF);
  const ltf = groupNet(rows, MTF_LTF);
  const reliable = usableCount >= MTF_MIN_TFS && coverage >= MTF_MIN_COVERAGE;
  const conflict = !!(htf && ltf && htf.dir !== 'Neutral' && ltf.dir !== 'Neutral' && htf.dir !== ltf.dir);

  let verdict, tone, direction;
  if (!reliable) {
    verdict = 'Not enough reliable data'; tone = 'gray'; direction = 'None';
  } else if (conflict) {
    verdict = 'HTF vs LTF conflict: wait for alignment'; tone = 'amber'; direction = 'Conflict';
  } else if (net >= MTF_STRONG_THRESHOLD && htf?.dir === 'Bullish') {
    verdict = 'Strong Bullish alignment'; tone = 'green'; direction = 'Bullish';
  } else if (net <= -MTF_STRONG_THRESHOLD && htf?.dir === 'Bearish') {
    verdict = 'Strong Bearish alignment'; tone = 'red'; direction = 'Bearish';
  } else if (net >= MTF_DIR_THRESHOLD) {
    verdict = htf ? 'Bullish bias' : 'Bullish bias (no 1D/4H confirmation)'; tone = 'green'; direction = 'Bullish';
  } else if (net <= -MTF_DIR_THRESHOLD) {
    verdict = htf ? 'Bearish bias' : 'Bearish bias (no 1D/4H confirmation)'; tone = 'red'; direction = 'Bearish';
  } else {
    verdict = 'Mixed / No clear bias'; tone = 'amber'; direction = 'Neutral';
  }
  return { bull, bear, neutral, unavail, coverage, usableCount, net, htf, ltf, conflict, reliable, verdict, tone, direction };
}

export function methodRows(matrix, methodId) {
  return MTF_TIMEFRAMES.map(tf => {
    const c = matrix.cells[methodId][tf];
    return { tf, dir: c.dir, score: c.score, note: c.note, tally: null };
  });
}

// "All methods": per timeframe, average the scores of the methods that produced a valid answer.
export function consensusRows(matrix) {
  return MTF_TIMEFRAMES.map(tf => {
    const st = matrix.tfStatus[tf];
    if (!st.usable) return { tf, dir: 'Unavailable', score: 0, note: st.reason, tally: null };
    const valid = MTF_METHOD_IDS.map(id => matrix.cells[id][tf]).filter(c => c.valid);
    if (valid.length < 4) return { tf, dir: 'Unavailable', score: 0, note: `Only ${valid.length} methods could be computed`, tally: null };
    const score = valid.reduce((s, c) => s + c.score, 0) / valid.length;
    const tally = {
      bull: valid.filter(c => c.dir === 'Bullish').length,
      bear: valid.filter(c => c.dir === 'Bearish').length,
      neutral: valid.filter(c => c.dir === 'Neutral').length
    };
    return { tf, dir: dirFromScore(score, 0.2), score, note: `${tally.bull} bullish · ${tally.bear} bearish · ${tally.neutral} neutral`, tally };
  });
}

export function summarizeMTF(matrix, methodId = 'all') {
  const id = MTF_METHODS.some(m => m.id === methodId) ? methodId : 'all';
  const rows = id === 'all' ? consensusRows(matrix) : methodRows(matrix, id);
  const align = alignRows(rows);
  const excluded = MTF_TIMEFRAMES.filter(tf => !matrix.tfStatus[tf].usable).map(tf => ({ tf, reason: matrix.tfStatus[tf].reason }));
  const warnings = MTF_TIMEFRAMES.filter(tf => matrix.tfStatus[tf].warning).map(tf => ({ tf, warning: matrix.tfStatus[tf].warning }));
  return { method: id, rows, ...align, excluded, warnings, tfStatus: matrix.tfStatus };
}

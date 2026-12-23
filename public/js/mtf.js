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
import { THEORY_METHODS, analyzeTheory } from './theories.js';
import {
  analyzeSMC, analyzeMA, analyzeIchimoku, analyzeRSI, analyzeMACD,
  analyzeBollinger, analyzeVolumeProfile, analyzeFibonacci, findPivots
} from './indicators.js';
import { smcTrendTf, aggregateSmcTrend } from './smctrend.js';
import { TF_MS } from './api.js';

export const MTF_TIMEFRAMES = ['1D', '4H', '1H', '15m', '5m'];   // classic five (kept for the SMC page and the audit tests)
export const MTF_WEIGHTS = { '1D': 30, '4H': 25, '1H': 20, '15m': 15, '5m': 10 };
export const MTF_HTF = ['1D', '4H'];
export const MTF_LTF = ['1H', '15m', '5m'];

// Every timeframe the user may pick on the MTF page (ascending). Manual selection: 2 to MTF_MAX_TFS of these.
export const MTF_ALL_TFS = ['5m', '15m', '30m', '1H', '2H', '4H', '6H', '12H', '1D', '3D', '1W'];
export const MTF_MIN_SELECT = 2;
export const MTF_MAX_TFS = 8;
export const MTF_DEFAULT_TFS = ['5m', '15m', '30m', '1H', '4H', '12H', '1D'];
export const MTF_PRESETS = [
  { id: 'short', label: 'Preset 1: Short Term', options: [
    ['15m', '30m', '1H', '4H'], ['5m', '15m', '30m', '1H'], ['5m', '15m', '1H', '4H']
  ] },
  { id: 'swing', label: 'Preset 2: Swing Trade', options: [
    ['1H', '4H', '12H', '1D'], ['4H', '12H', '1D', '3D'], ['4H', '1D', '3D', '1W']
  ] }
];

const TF_MINUTES = { '5m': 5, '15m': 15, '30m': 30, '1H': 60, '2H': 120, '4H': 240, '6H': 360, '12H': 720, '1D': 1440, '3D': 4320, '1W': 10080 };
export const tfMinutes = (tf) => TF_MINUTES[tf] || 0;
// Validate + sort a user selection (ascending by length, no duplicates, only known timeframes, max MTF_MAX_TFS).
export function normalizeTfs(list) {
  const set = new Set((Array.isArray(list) ? list : []).filter(tf => MTF_ALL_TFS.includes(tf)));
  return MTF_ALL_TFS.filter(tf => set.has(tf)).slice(0, MTF_MAX_TFS);
}
// Weight of a timeframe in the verdict. The classic five keep their fixed weights; the others sit on the same
// logarithmic scale (5m = 10 ... 1D = 30), so a higher timeframe always counts more than a lower one.
export function weightOf(tf) {
  if (MTF_WEIGHTS[tf] != null) return MTF_WEIGHTS[tf];
  const m = TF_MINUTES[tf];
  if (!m) return 10;
  const w = 10 + 20 * Math.log(m / 5) / Math.log(1440 / 5);
  return Math.round(Math.max(8, Math.min(34, w)));
}
export function presetLabel(tfs) { return tfs.join(' / '); }
export function sameTfs(a, b) { return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]); }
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
// v2.31: the 11 market theories as MTF methods (Dow, Wyckoff, Elliott, AMT, SMC, Mean Reversion, Reflexivity, EMH, MPT, MSNR, Order Flow).
// They are kept OUT of MTF_METHOD_IDS so the classic 'All methods' consensus does not change; '11 Theories' is their own consensus.
export const MTF_THEORY_IDS = THEORY_METHODS.map(m => m.id);
export const MTF_THEORY_SHORT = {
  'theory-dow': 'Dow', 'theory-wyckoff': 'Wyckoff', 'theory-elliott': 'Elliott', 'theory-amt': 'AMT', 'theory-smc': 'SMC·Liq',
  'theory-meanrev': 'Mean Rev', 'theory-reflexivity': 'Reflexivity', 'theory-emh': 'EMH', 'theory-mpt': 'MPT', 'theory-msnr': 'MSNR', 'theory-orderflow': 'Order Flow'
};
MTF_METHODS.push({ id: 'theories', label: '11 Theories', desc: 'Consensus of the 11 market theories below, on every timeframe.', group: 'theory' });
for (const t of THEORY_METHODS) MTF_METHODS.push({ id: t.id, label: MTF_THEORY_SHORT[t.id] || t.title, desc: t.short, group: 'theory' });
export const MTF_METHOD_IDS = MTF_METHODS.filter(m => m.id !== 'all' && m.group !== 'theory').map(m => m.id);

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
  // v2.42.0: the SMC row is now a real trend read (structure + swing sequence + EMA stack + premium/discount, up to 300 candles)
  // instead of "last BOS/CHoCH inside the last 80 candles", which showed Neutral on every quiet timeframe.
  smc(candles, ctx) {
    const t = ctx.trend();
    if (!t.valid) return unavailable(t.reason);
    return mk(t.dir, t.score, t.note);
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

// One market theory on one timeframe (closed candles only, last 300 like the Theory pages).
function theoryCell(id, candles) {
  const r = analyzeTheory(id, candles.slice(-300), GOOD_QUALITY);
  if (!r || !r.ok) return unavailable((r && r.reason) || 'Needs at least 40 closed candles');
  const sign = r.bias === 'Bullish' ? 1 : (r.bias === 'Bearish' ? -1 : 0);
  const conf = Number(r.confidence) || 50;
  const strength = sign ? 0.5 + 0.5 * clamp((conf - 50) / 40, 0, 1) : 0;
  return mk(sign > 0 ? 'Bullish' : (sign < 0 ? 'Bearish' : 'Neutral'), sign * strength, `${r.summary || r.bias} (${Math.round(conf)}%)`);
}

// ---------------------------------------------------------------------------
// Data gate: decides whether a timeframe may be used at all.
// ---------------------------------------------------------------------------
export function tfUsability(entry) {
  if (!entry || !Array.isArray(entry.candles) || !entry.candles.length) return { usable: false, reason: 'No data' };
  if (!entry.isLive) return { usable: false, reason: 'Simulated / offline data' };
  if (entry.isStale) return { usable: false, reason: 'Stale data' };
  if (entry.candles.length < MTF_MIN_CANDLES) return { usable: false, reason: `Only ${entry.candles.length} closed candles (min ${MTF_MIN_CANDLES})` };
  const missing = Math.max(0, Number(entry.dataQuality?.missingCount) || 0);
  const gapRatio = missing / Math.max(1, entry.candles.length + missing);
  // Small isolated gaps are disclosed; materially incomplete histories are excluded from the verdict.
  // A gap count alone is not enough to fail a timeframe unless it is both meaningful and corroborated by hasGaps.
  if (entry.dataQuality?.hasGaps && (gapRatio >= 0.10 || missing >= 20)) {
    return { usable: false, reason: `Incomplete history: ${missing} missing candle(s) (${Math.round(gapRatio * 100)}%)`, warning: null };
  }
  return { usable: true, reason: 'OK', warning: entry.dataQuality?.hasGaps ? `${missing} missing candle(s) in history (${Math.round(gapRatio * 100)}%)` : null };
}

// tfData: { '1D': fetchCandles-result, '4H': ..., ... }
export function buildMTFMatrix(tfData, nowMs = Date.now(), tfs = MTF_TIMEFRAMES) {
  const tfStatus = {};
  const cells = {};
  const trendRows = [];
  for (const id of [...MTF_METHOD_IDS, ...MTF_THEORY_IDS]) cells[id] = {};

  for (const tf of tfs) {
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

    let smcMemo = null, trendMemo = null;
    const ctx = {
      smc: () => (smcMemo ||= analyzeSMC(entry.candles, {}, GOOD_QUALITY)),
      trend: () => (trendMemo ||= smcTrendTf(entry.candles))
    };

    for (const id of [...MTF_METHOD_IDS, ...MTF_THEORY_IDS]) {
      if (!gate.usable) { cells[id][tf] = unavailable(gate.reason); continue; }
      try {
        cells[id][tf] = METHOD_FNS[id] ? METHOD_FNS[id](entry.candles, ctx) : theoryCell(id, entry.candles);
      } catch (_) {
        cells[id][tf] = unavailable('Calculation error');
      }
    }
    trendRows.push({ tf, minutes: TF_MINUTES[tf] || 0, weight: weightOf(tf), res: (() => { if (!gate.usable) return null; try { return ctx.trend(); } catch (_) { return null; } })() });
  }
  return { tfStatus, cells, tfs: [...tfs], smcTrend: aggregateSmcTrend(trendRows) };
}

// ---------------------------------------------------------------------------
// Weighted alignment across timeframes.
// ---------------------------------------------------------------------------
function groupNet(rows, tfs) {
  let w = 0, s = 0, n = 0;
  for (const r of rows) {
    if (!tfs.includes(r.tf) || r.dir === 'Unavailable') continue;
    const wt = weightOf(r.tf);
    w += wt; n += 1;
    if (r.dir === 'Bullish') s += wt;
    else if (r.dir === 'Bearish') s -= wt;
  }
  if (!w) return null;
  const net = s / w * 100;
  return { net, count: n, dir: net >= MTF_DIR_THRESHOLD ? 'Bullish' : (net <= -MTF_DIR_THRESHOLD ? 'Bearish' : 'Neutral') };
}

// Higher group = the longer half of the SELECTED timeframes (top floor(n/2), at least 1); the rest is the lower group.
// For the classic five this is exactly 1D+4H vs 1H+15m+5m.
export function splitGroups(tfsIn) {
  const tfs = [...tfsIn].sort((a, b) => tfMinutes(b) - tfMinutes(a));
  const k = Math.max(1, Math.floor(tfs.length / 2));
  return { htf: tfs.slice(0, k), ltf: tfs.slice(k) };
}

export function alignRows(rows) {
  let bull = 0, bear = 0, neutral = 0, unavail = 0, usableCount = 0;
  for (const r of rows) {
    const w = weightOf(r.tf);
    if (r.dir === 'Bullish') { bull += w; usableCount++; }
    else if (r.dir === 'Bearish') { bear += w; usableCount++; }
    else if (r.dir === 'Neutral') { neutral += w; usableCount++; }
    else unavail += w;
  }
  const totalW = bull + bear + neutral + unavail;
  const covW = bull + bear + neutral;
  const coverage = totalW > 0 ? Math.round(covW / totalW * 100) : 0;   // % of the selected weight that is usable
  const net = covW > 0 ? (bull - bear) / covW * 100 : 0;
  const groups = splitGroups(rows.map(r => r.tf));
  const htf = groupNet(rows, groups.htf);
  const ltf = groupNet(rows, groups.ltf);
  const reliable = usableCount >= Math.min(MTF_MIN_TFS, rows.length) && coverage >= MTF_MIN_COVERAGE;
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
    verdict = htf ? 'Bullish bias' : 'Bullish bias (no higher-timeframe confirmation)'; tone = 'green'; direction = 'Bullish';
  } else if (net <= -MTF_DIR_THRESHOLD) {
    verdict = htf ? 'Bearish bias' : 'Bearish bias (no higher-timeframe confirmation)'; tone = 'red'; direction = 'Bearish';
  } else {
    verdict = 'Mixed / No clear bias'; tone = 'amber'; direction = 'Neutral';
  }
  // "Alignment confidence": the share of the usable weight that points the same way as the final bias.
  // It measures how much the timeframes agree. It is NOT a probability that price will move that way.
  let confidence = null;
  if (reliable && (direction === 'Bullish' || direction === 'Bearish') && covW > 0) {
    confidence = Math.round((direction === 'Bullish' ? bull : bear) / covW * 100);
  }
  return { bull, bear, neutral, unavail, coverage, usableCount, net, htf, ltf, htfTfs: groups.htf, ltfTfs: groups.ltf, conflict, reliable, verdict, tone, direction, confidence };
}

const matrixTfs = (matrix) => (matrix && Array.isArray(matrix.tfs) ? matrix.tfs : MTF_TIMEFRAMES);

// 0 (fully bearish) .. 100 (fully bullish). Neutral sits near 50. Null when the timeframe is not usable.
export function biasStrength(row) {
  if (!row || row.dir === 'Unavailable') return null;
  return Math.round((Math.max(-1, Math.min(1, row.score)) + 1) / 2 * 100);
}

export function methodRows(matrix, methodId) {
  return matrixTfs(matrix).map(tf => {
    const c = matrix.cells[methodId][tf];
    return { tf, dir: c.dir, score: c.score, note: c.note, tally: null };
  });
}

// "All methods": per timeframe, average the scores of the methods that produced a valid answer.
export function consensusRows(matrix) {
  return matrixTfs(matrix).map(tf => {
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

// "11 Theories": per timeframe, the average score of the theories that produced a valid answer.
export function theoryConsensusRows(matrix) {
  return matrixTfs(matrix).map(tf => {
    const st = matrix.tfStatus[tf];
    if (!st.usable) return { tf, dir: 'Unavailable', score: 0, note: st.reason, tally: null };
    const valid = MTF_THEORY_IDS.map(id => matrix.cells[id][tf]).filter(c => c && c.valid);
    if (valid.length < 5) return { tf, dir: 'Unavailable', score: 0, note: `Only ${valid.length} theories could be computed`, tally: null };
    const score = valid.reduce((a, c) => a + c.score, 0) / valid.length;
    const tally = { bull: valid.filter(c => c.dir === 'Bullish').length, bear: valid.filter(c => c.dir === 'Bearish').length, neutral: valid.filter(c => c.dir === 'Neutral').length };
    return { tf, dir: dirFromScore(score, 0.2), score, note: `${tally.bull} bullish · ${tally.bear} bearish · ${tally.neutral} neutral (11 theories)`, tally };
  });
}

export function summarizeMTF(matrix, methodId = 'all') {
  const id = MTF_METHODS.some(m => m.id === methodId) ? methodId : 'all';
  const rows = id === 'all' ? consensusRows(matrix) : (id === 'theories' ? theoryConsensusRows(matrix) : methodRows(matrix, id));
  const align = alignRows(rows);
  const tfs = matrixTfs(matrix);
  const excluded = tfs.filter(tf => !matrix.tfStatus[tf].usable).map(tf => ({ tf, reason: matrix.tfStatus[tf].reason }));
  const warnings = tfs.filter(tf => matrix.tfStatus[tf].warning).map(tf => ({ tf, warning: matrix.tfStatus[tf].warning }));
  return { method: id, rows, ...align, excluded, warnings, tfStatus: matrix.tfStatus, tfs, smcTrend: matrix.smcTrend || null };
}

// ---------------------------------------------------------------------------
// Focus-timeframe report: SMC & ICT insights, market summary and trade suggestion.
// Everything is derived from the same closed-candle data and the same SMC engine as the SMC page.
// ---------------------------------------------------------------------------
const CLASSIC_TFS = ['1D', '4H', '1H', '15m', '5m'];

// SMC higher / lower context for ONE timeframe, built from the timeframes the person actually selected.
// Before v2.12 the context was hard-wired to 1D / 4H / 1H / 15m / 5m, so a selection such as 15m / 30m / 2H or
// 6H / 12H / 3D / 1W had no higher-timeframe bias at all and every SMC / ICT plan was rejected with "HTF bias unavailable".
//  - higher context = the two highest usable selected timeframes ABOVE `tf` (if none, `tf` itself is the reference)
//  - lower context  = the three highest usable selected timeframes BELOW `tf`
//  - real 1D candles (when selected) are kept in map['1D'] only for PDH / PDL / PWH / PWL.
export function smcContextMap(tfData, tf) {
  const map = {};
  if (!tfData) return map;
  const own = tfData[tf];
  const m = tfMinutes(tf);
  const usable = Object.keys(tfData).filter(k => k !== tf && tfMinutes(k) > 0 && tfUsability(tfData[k]).usable);
  const higher = usable.filter(k => tfMinutes(k) > m).sort((a, b) => tfMinutes(b) - tfMinutes(a)).slice(0, 2);
  const lower = usable.filter(k => tfMinutes(k) < m).sort((a, b) => tfMinutes(b) - tfMinutes(a)).slice(0, 3);
  const htf = higher.map(k => ({ tf: k, candles: tfData[k].candles }));
  if (!htf.length && own && Array.isArray(own.candles)) htf.push({ tf, candles: own.candles });
  const ltf = lower.map(k => ({ tf: k, candles: tfData[k].candles }));
  map.__ctx = { htf, ltf };
  const d1 = tfData['1D'];
  if (d1 && tfUsability(d1).usable) map['1D'] = d1.candles;
  return map;
}

function listTf(list) { return list.length ? list.join(' / ') : '—'; }

export function buildMarketSummary(summary, cons = null) {
  const rows = summary.rows.filter(r => r.dir !== 'Unavailable');
  const dir = summary.direction;
  const directional = dir === 'Bullish' || dir === 'Bearish';
  const opposite = dir === 'Bullish' ? 'Bearish' : 'Bullish';
  const covW = rows.reduce((s, r) => s + weightOf(r.tf), 0);

  let dominant = [];
  let counter = [];
  let oppShare = 0;
  if (directional) {
    dominant = rows.filter(r => r.dir === dir)
      .sort((a, b) => weightOf(b.tf) * Math.abs(b.score) - weightOf(a.tf) * Math.abs(a.score))
      .slice(0, 2).map(r => r.tf).sort((a, b) => tfMinutes(a) - tfMinutes(b));
    const against = rows.filter(r => r.dir === opposite);
    counter = against.map(r => r.tf).sort((a, b) => tfMinutes(a) - tfMinutes(b));
    // Neutral higher timeframes are also listed as "not confirming".
    const neutralHtf = rows.filter(r => r.dir === 'Neutral' && summary.htfTfs.includes(r.tf)).map(r => r.tf);
    counter = [...new Set([...neutralHtf, ...counter])].sort((a, b) => tfMinutes(a) - tfMinutes(b));
    oppShare = covW ? against.reduce((s, r) => s + weightOf(r.tf), 0) / covW : 0;
  }
  const neutralShare = covW ? rows.filter(r => r.dir === 'Neutral').reduce((s, r) => s + weightOf(r.tf), 0) / covW : 0;

  let risk, riskWhy;
  if (!summary.reliable) { risk = 'High'; riskWhy = 'Not enough reliable data'; }
  else if (summary.conflict) { risk = 'High'; riskWhy = 'Higher and lower timeframes disagree'; }
  else if (!directional) { risk = 'Medium'; riskWhy = 'No clear direction'; }
  else if (oppShare >= 0.35) { risk = 'High'; riskWhy = `${Math.round(oppShare * 100)}% of the weight points the other way`; }
  else if (oppShare > 0.10 || neutralShare > 0.25) { risk = 'Medium'; riskWhy = 'Some timeframes do not confirm'; }
  else { risk = 'Low'; riskWhy = 'Almost all timeframes agree'; }

  // v2.34: the method plans (SMC / ICT / Fibonacci) are part of the picture. A timeframe where most plans point against the bias
  // is a counter-trend timeframe, and a split timeframe stops the risk from being called Low.
  let agreement = 'All methods agree';
  if (cons && directional) {
    counter = [...new Set([...counter, ...cons.counterTfs])].sort((a, b) => tfMinutes(a) - tfMinutes(b));
    const parts = [];
    if (cons.counterTfs.length) parts.push(`against on ${listTf(cons.counterTfs.map(t => t.toUpperCase()))}`);
    if (cons.splitTfs.length) parts.push(`split on ${listTf(cons.splitTfs.map(t => t.toUpperCase()))}`);
    if (parts.length) agreement = parts.join(' · ');
    const focusBad = cons.focus && (cons.focus.state === 'against' || cons.focus.state === 'split');
    if (cons.counterTfs.length && risk !== 'High') { risk = focusBad && cons.focus.state === 'against' ? 'High' : 'Medium'; riskWhy = `Method plans point against the bias on ${listTf(cons.counterTfs.map(t => t.toUpperCase()))}`; }
    else if (cons.splitTfs.length && risk === 'Low') { risk = 'Medium'; riskWhy = `Method plans are split on ${listTf(cons.splitTfs.map(t => t.toUpperCase()))}`; }
  }

  const trendLabel = !summary.reliable ? 'No reliable data'
    : (summary.conflict ? 'Conflict' : (directional ? dir : 'Mixed'));
  return { trend: trendLabel, dominant: listTf(dominant), counter: counter.length ? listTf(counter) : 'None', risk, riskWhy, agreement };
}

export function buildFocusReport(tfData, focusTf, summary) {
  const entry = tfData ? tfData[focusTf] : null;
  const gate = tfUsability(entry);
  if (!gate.usable) return { focusTf, ok: false, reason: gate.reason, insights: [], suggestion: null };

  // SMC context follows the timeframes the person selected (higher ones above the focus, lower ones below).
  const mtfMap = smcContextMap(tfData, focusTf);
  let smc;
  try { smc = analyzeSMC(entry.candles, mtfMap, GOOD_QUALITY); } catch (_) { smc = null; }
  if (!smc || smc.insufficientData) return { focusTf, ok: false, reason: 'Needs at least 40 closed candles', insights: [], suggestion: null };

  const len = Math.min(entry.candles.length, 80);
  const age = (ev) => (ev ? Math.max(0, len - 1 - ev.index) : null);
  const tone = (d) => (d === 'Bullish' ? 'bull' : (d === 'Bearish' ? 'bear' : 'neutral'));
  const insights = [];

  const bos = smc.lastBOS, choch = smc.lastCHoCH;
  insights.push(bos
    ? { label: 'BOS', value: bos.dir, tone: tone(bos.dir), note: `${age(bos)} bars ago` }
    : { label: 'BOS', value: 'None', tone: 'neutral', note: '' });
  insights.push(choch
    ? { label: 'CHoCH', value: choch.dir, tone: tone(choch.dir), note: `${age(choch)} bars ago` }
    : { label: 'CHoCH', value: 'None', tone: 'neutral', note: '' });

  const fvg = smc.fvg && smc.fvg.valid ? smc.fvg : null;
  insights.push(fvg
    ? { label: 'FVG', value: fvg.type.startsWith('Bullish') ? 'Bullish' : 'Bearish', tone: tone(fvg.type.startsWith('Bullish') ? 'Bullish' : 'Bearish'), note: `${fvg.status}` }
    : { label: 'FVG', value: 'None open', tone: 'neutral', note: '' });

  const obs = [
    smc.bullishOB && smc.bullishOB.valid ? { dir: 'Bullish', ob: smc.bullishOB } : null,
    smc.bearishOB && smc.bearishOB.valid ? { dir: 'Bearish', ob: smc.bearishOB } : null
  ].filter(Boolean).sort((a, b) => a.ob.age - b.ob.age);
  insights.push(obs.length
    ? { label: 'Order Blocks', value: obs[0].dir, tone: tone(obs[0].dir), note: obs[0].ob.status }
    : { label: 'Order Blocks', value: 'None valid', tone: 'neutral', note: '' });

  const ssl = smc.sslSweep, bsl = smc.bslSweep;
  if (ssl || bsl) {
    const bullSweep = ssl && (!bsl || ssl.index >= bsl.index);
    insights.push({ label: 'Liquidity', value: bullSweep ? 'Sell side swept' : 'Buy side swept', tone: bullSweep ? 'bull' : 'bear', note: bullSweep ? 'lows taken, then reclaimed' : 'highs taken, then rejected' });
  } else if (smc.eqh || smc.eql) {
    insights.push({ label: 'Liquidity', value: smc.eqh && smc.eql ? 'Equal highs + lows' : (smc.eqh ? 'Equal highs above' : 'Equal lows below'), tone: 'neutral', note: 'resting liquidity' });
  } else {
    insights.push({ label: 'Liquidity', value: 'No sweep', tone: 'neutral', note: '' });
  }

  // ---- Trading suggestion: direction comes from the MTF bias, levels come from the SMC setup engine ----
  const dir = summary.direction;
  let headline, sub = '', tone2;
  if (!summary.reliable) { headline = 'Not enough reliable data'; tone2 = 'gray'; }
  else if (summary.conflict) { headline = 'Stay out: timeframes disagree'; sub = 'Wait for higher and lower timeframes to line up.'; tone2 = 'amber'; }
  else if (dir === 'Bullish') { headline = 'Look for Buy opportunities'; sub = `with confirmation from ${listTf([...summary.htfTfs].sort((a, b) => tfMinutes(a) - tfMinutes(b)))} charts.`; tone2 = 'green'; }
  else if (dir === 'Bearish') { headline = 'Look for Sell opportunities'; sub = `with confirmation from ${listTf([...summary.htfTfs].sort((a, b) => tfMinutes(a) - tfMinutes(b)))} charts.`; tone2 = 'red'; }
  else { headline = 'No clear bias: wait'; sub = 'Mixed timeframes. No trade bias.'; tone2 = 'amber'; }

  const setup = smc.setup;
  const wantDir = dir === 'Bullish' ? 'LONG' : (dir === 'Bearish' ? 'SHORT' : null);
  let levels = null, levelsNote = '';
  if (!wantDir) levelsNote = 'No levels: the bias is not directional.';
  else if (!setup || setup.signalsDisabled) levelsNote = (setup && setup.reason) || 'Signals disabled.';
  else if (setup.direction !== wantDir) levelsNote = `No ${wantDir} setup on ${focusTf} right now. ${setup.reason || ''}`.trim();
  else levels = {
    confirmed: true,
    tf: focusTf,
    status: setup.status,
    entryType: setup.entryType,
    entryLow: Math.min(setup.entryLow, setup.entryHigh),
    entryHigh: Math.max(setup.entryLow, setup.entryHigh),
    stopLoss: setup.stopLoss,
    tp1: setup.tp1,
    tp2: setup.tp2 != null ? setup.tp2 : setup.tp1,
    rr1: setup.rr1, rr2: setup.rr2
  };
  // No confirmed setup: still show a clearly labelled, UNCONFIRMED plan when the SMC engine can draw valid levels
  // (zone, stop beyond the sweep / zone, structural targets) for the bias direction. The missing conditions are listed.
  let plan = null;
  if (!levels && wantDir && summary.reliable && !summary.conflict) {
    const ref = wantDir === 'LONG' ? smc.longSetup : smc.shortSetup;
    if (ref && ref.geometryValid && ref.tp1 != null && Number.isFinite(ref.stopLoss) && Number.isFinite(ref.entryLow)) {
      plan = {
        confirmed: false,
        tf: focusTf,
        status: ref.signalState,
        entryType: 'LIMIT',
        entryLow: Math.min(ref.entryLow, ref.entryHigh),
        entryHigh: Math.max(ref.entryLow, ref.entryHigh),
        stopLoss: ref.stopLoss,
        tp1: ref.tp1,
        tp2: ref.tp2 != null ? ref.tp2 : ref.tp1,
        rr1: ref.rr1, rr2: ref.rr2,
        why: (ref.rejectionReasons || []).slice(0, 3)
      };
    }
  }
  return { focusTf, ok: true, insights, suggestion: { headline, sub, tone: tone2, levels: levels || plan, levelsNote, direction: dir } };
}

// ---------------------------------------------------------------------------
// Deep-link helpers (#mtf?pair=ETHUSDT&tf=1H,4H&focus=4H)
// ---------------------------------------------------------------------------
export function parseMtfHash(hash) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  const q = raw.indexOf('?');
  if (q < 0) return null;
  const params = new URLSearchParams(raw.slice(q + 1));
  const pair = String(params.get('pair') || '').toUpperCase();
  const tfs = normalizeTfs(String(params.get('tf') || '').split(',').map(x => x.trim()));
  const focus = String(params.get('focus') || '');
  return {
    pair: /^[A-Z0-9]{2,20}USDT$/.test(pair) ? pair : null,
    tfs: tfs.length >= MTF_MIN_SELECT ? tfs : null,
    focus: MTF_ALL_TFS.includes(focus) ? focus : null
  };
}
export function buildMtfHash(pair, tfs, focus) {
  const p = new URLSearchParams();
  p.set('pair', pair);
  p.set('tf', tfs.join(','));
  if (focus) p.set('focus', focus);
  return `#mtf?${p.toString()}`;
}
// Add `tf` to the selection when missing (dropping the shortest one if the list is full) and keep it sorted.
export function withTimeframe(tfs, tf) {
  if (!MTF_ALL_TFS.includes(tf)) return normalizeTfs(tfs);
  if (tfs.includes(tf)) return normalizeTfs(tfs);
  const next = [...tfs, tf];
  while (next.length > MTF_MAX_TFS) { const i = next.findIndex(x => x !== tf); next.splice(i, 1); }
  return normalizeTfs(next);
}

// ---------------------------------------------------------------------------
// v2.8: Entry / Stop-loss / Take-profit for EVERY selected timeframe.
//
// Rules (same trust principle as the rest of the module, nothing is invented):
//  1. Levels come ONLY from the SMC setup engine (analyzeSMC longSetup / shortSetup) of that timeframe's own
//     closed candles, with the 1D/4H context of the classic timeframes. No new formulas.
//  2. Every plan is re-checked for geometry here (SL on the loss side, TPs beyond entry, TP1 < TP2 < TP3, RR after
//     fees >= 1.0 for TP1). A plan that fails is NEVER shown as numbers, only as "no valid levels" with a reason.
//  3. Tiers: confirmed (closed-candle trigger fired) > waiting (price at the zone) > detected (setup valid, price far,
//     use a LIMIT) > plan (levels are structurally valid but some SMC conditions are still missing: NOT a signal).
//  4. Direction follows the Final MTF bias. A plan that points the other way is shown but flagged "counter-bias".
//     With no reliable bias (conflict / mixed / no data) every plan is flagged "no MTF bias".
//  5. "Quality" is how many of the 8 SMC checks pass (0 to 8). It is NOT a win probability.
// ---------------------------------------------------------------------------
export const PLAN_TIER_RANK = { confirmed: 4, waiting: 3, detected: 2, plan: 1, none: 0 };
const STATE_TO_TIER = { 'ENTRY CONFIRMED': 'confirmed', 'WAITING FOR ENTRY': 'waiting', 'SETUP DETECTED': 'detected' };

// Defensive geometry check, independent of the engine. Returns true only for a sane, tradeable level set.
export function planGeometryOk(p) {
  if (!p) return false;
  const nums = [p.entryLow, p.entryHigh, p.entryPrice, p.stopLoss, p.tp1];
  if (!nums.every(Number.isFinite)) return false;
  if (p.entryLow > p.entryHigh) return false;
  const long = p.direction === 'LONG';
  const tps = [p.tp1, p.tp2, p.tp3].filter(Number.isFinite);
  if (long) {
    if (!(p.stopLoss < p.entryLow && p.entryPrice > p.stopLoss && p.tp1 > p.entryPrice)) return false;
    for (let i = 1; i < tps.length; i++) if (!(tps[i] > tps[i - 1])) return false;
  } else {
    if (!(p.stopLoss > p.entryHigh && p.entryPrice < p.stopLoss && p.tp1 < p.entryPrice)) return false;
    for (let i = 1; i < tps.length; i++) if (!(tps[i] < tps[i - 1])) return false;
  }
  return Number.isFinite(p.rr1) && p.rr1 >= 1.0;
}

// Every target must still be AHEAD of the live price (a level price already passed is consumed liquidity, not a target).
export function planLevelsFresh(p, price) {
  if (!p || !Number.isFinite(price)) return false;
  const long = p.direction === 'LONG';
  return [p.tp1, p.tp2, p.tp3].filter(Number.isFinite).every(t => (long ? t > price : t < price));
}

function shapePlan(ref, tf, tier, wantDir, biasUsable) {
  const counter = !!(biasUsable && wantDir && ref.direction !== wantDir);
  const p = {
    tf, ok: true, tier,
    direction: ref.direction,
    aligned: !!(biasUsable && wantDir && ref.direction === wantDir),
    counterBias: counter,
    noBias: !biasUsable,
    status: ref.signalState,
    entryType: tier === 'confirmed' ? 'MARKET' : 'LIMIT',
    entrySource: ref.entrySource,
    entryLow: Math.min(ref.entryLow, ref.entryHigh),
    entryHigh: Math.max(ref.entryLow, ref.entryHigh),
    entryPrice: ref.entryPrice,
    stopLoss: ref.stopLoss,
    slPct: ref.slPct,
    riskInAtr: ref.riskInAtr,
    tp1: ref.tp1,
    tp2: ref.tp2 != null ? ref.tp2 : null,
    tp3: ref.tp3 != null ? ref.tp3 : null,
    rr1: ref.rr1, rr2: ref.rr2 != null ? ref.rr2 : ref.rr1, rr3: ref.rr3,
    checksOk: ref.score,
    checksTotal: Array.isArray(ref.checks) ? ref.checks.length : 8,
    distancePct: ref.proximity ? ref.proximity.distancePct : null,
    why: tier === 'plan' ? (ref.rejectionReasons || []).slice(0, 3) : []
  };
  return p;
}

function noPlan(tf, reason, extra = {}) {
  return { tf, ok: false, tier: 'none', reason, ...extra };
}

export function buildTradePlans(tfData, summary) {
  const tfs = (summary && Array.isArray(summary.tfs)) ? summary.tfs : [];
  const biasUsable = !!(summary && summary.reliable && !summary.conflict && (summary.direction === 'Bullish' || summary.direction === 'Bearish'));
  const wantDir = biasUsable ? (summary.direction === 'Bullish' ? 'LONG' : 'SHORT') : null;

  const plans = tfs.map(tf => {
    const entry = tfData ? tfData[tf] : null;
    const gate = tfUsability(entry);
    if (!gate.usable) return noPlan(tf, gate.reason);
    const mtfMap = smcContextMap(tfData, tf);
    let smc;
    try { smc = analyzeSMC(entry.candles, mtfMap, GOOD_QUALITY); } catch (_) { return noPlan(tf, 'Calculation error'); }
    if (!smc || smc.insufficientData) return noPlan(tf, 'Needs at least 40 closed candles');

    const sides = [smc.longSetup, smc.shortSetup].filter(Boolean);
    const candidates = [];
    for (const ref of sides) {
      if (!ref || ref.signalState === 'INVALIDATED') continue;
      const hasLevels = ref.geometryValid && ref.tp1 != null && Number.isFinite(ref.stopLoss) && Number.isFinite(ref.entryLow) && Number.isFinite(ref.entryHigh) && Number.isFinite(ref.entryPrice);
      if (!hasLevels) continue;
      const tier = STATE_TO_TIER[ref.signalState] || 'plan';
      const p = shapePlan(ref, tf, tier, wantDir, biasUsable);
      const lastC = entry.candles[entry.candles.length - 1];
      if (ref.direction === 'LONG' ? lastC.low <= p.stopLoss : lastC.high >= p.stopLoss) continue;   // stop already touched: dead plan
      if (planGeometryOk(p) && planLevelsFresh(p, lastC.close)) candidates.push(p);
    }
    if (!candidates.length) {
      const why = (smc.setup && smc.setup.reason) || 'No valid entry, stop-loss and target on this timeframe right now.';
      return noPlan(tf, why);
    }
    // Prefer the bias direction. A counter-bias plan is only used when it is actually ready (confirmed / waiting)
    // and the bias-direction plan is not.
    const rankOf = (p) => PLAN_TIER_RANK[p.tier] * 100 + p.checksOk * 10 + Math.min(p.rr2 || 0, 5);
    candidates.sort((a, b) => rankOf(b) - rankOf(a));
    let chosen = candidates[0];
    if (biasUsable) {
      const same = candidates.filter(p => p.aligned);
      if (same.length && !(PLAN_TIER_RANK[candidates[0].tier] >= 3 && PLAN_TIER_RANK[same[0].tier] < 3)) chosen = same[0];
    }
    return chosen;
  });

  return { plans, best: pickBestPlan(plans), biasUsable, wantDir };
}

// Best timeframe to act on: a ready plan (confirmed / waiting / detected) that follows the MTF bias first,
// then by tier, SMC checks passed, reward:risk and finally the higher timeframe. No ready plan = null.
export function pickBestPlan(plans) {
  const ready = (plans || []).filter(p => p && p.ok && PLAN_TIER_RANK[p.tier] >= 2 && !p.counterBias);
  if (!ready.length) return null;
  const score = (p) => (p.aligned ? 1000 : 0) + PLAN_TIER_RANK[p.tier] * 100 + p.checksOk * 10 + Math.min(p.rr2 || 0, 5) + weightOf(p.tf) / 100;
  return ready.slice().sort((a, b) => score(b) - score(a))[0];
}

// ---------------------------------------------------------------------------
// v2.9: Entry / SL / TP for EACH method (SMC, ICT, Fibonacci) on every timeframe + chart overlay data.
//  - SMC levels still come from the SMC setup engine (buildTradePlans above).
//  - ICT levels: order block / FVG zone (refined by OTE), stop beyond the zone, targets = real liquidity
//    (equal highs/lows, previous day/week high/low, swing). No invented targets.
//  - Fibonacci levels: golden pocket 0.618-0.65 entry, stop beyond 0.786, targets = swing + 1.272 / 1.618 extensions.
//  Every plan passes planGeometryOk (SL on the loss side, targets in order, TP1 >= 1:1 after fees) or shows no numbers.
// ---------------------------------------------------------------------------
export const PLAN_METHODS = [
  { id: 'smc', label: 'SMC', checksLabel: 'SMC' },
  { id: 'ict', label: 'ICT', checksLabel: 'ICT' },
  { id: 'fib', label: 'Fibonacci', checksLabel: 'Fib' },
  { id: 'fc', label: 'Forecast', checksLabel: 'Forecast' }
];
const PLAN_FEE_RT = 0.0011;
const netRRof = (entry, risk, tp) => (Math.abs(tp - entry) - entry * PLAN_FEE_RT) / (risk + entry * PLAN_FEE_RT);

// Builds one plan object (same shape as shapePlan) from a zone, stop and candidate target levels.
function buildZonePlan(o) {
  const { method, tf, direction, zoneLow, zoneHigh, stopLoss, targetLevels, source, checks, atr, candles, wantDir, biasUsable, coreOk } = o;
  const isLong = direction === 'LONG';
  const last = candles[candles.length - 1];
  const price = last.close;
  const low = Math.min(zoneLow, zoneHigh), high = Math.max(zoneLow, zoneHigh);
  const mid = (low + high) / 2;
  const why = [];

  // already invalidated: price traded through the stop
  if (isLong ? last.low <= stopLoss : last.high >= stopLoss) return noPlan(tf, 'Price already traded through the stop-loss level, setup invalidated.', { method });

  // closed-candle reaction at the zone (touched in the last 3 candles, closed back in the trade direction)
  const lastN = candles.slice(-3);
  const touched = lastN.some(c => (isLong ? c.low <= high : c.high >= low));
  const reaction = touched && (isLong ? (last.close > last.open && last.close > mid) : (last.close < last.open && last.close < mid));
  const nearGap = isLong ? price - high : low - price;   // >0 = price still outside the zone on the entry side
  const inZone = price >= low && price <= high;
  const confirmedOk = reaction && coreOk && Math.abs(isLong ? price - high : low - price) <= atr * 0.5 + (inZone ? 1e9 : 0);

  // a limit order must be reachable: price already inside the zone on the wrong side of the mid fills at the live price
  const entryPrice = confirmedOk ? price : (inZone ? (isLong ? Math.min(mid, price) : Math.max(mid, price)) : mid);
  const risk = Math.abs(entryPrice - stopLoss);
  if (!(risk > 0)) return noPlan(tf, 'Stop-loss sits on the entry price.', { method });
  const riskInAtr = atr > 0 ? risk / atr : 0;
  if (atr > 0 && riskInAtr > 6) return noPlan(tf, `Stop would be ${riskInAtr.toFixed(1)} ATR away, too wide to trade.`, { method });

  // targets: beyond entry in trade direction, ordered nearest first, spaced, each at least 1:1 after fees
  const sorted = targetLevels.filter(Number.isFinite).filter(v => (isLong ? v > Math.max(entryPrice, price) : v < Math.min(entryPrice, price)))
    .sort((a, b) => (isLong ? a - b : b - a));
  const tps = [];
  for (const v of sorted) {
    if (netRRof(entryPrice, risk, v) < 1.0) continue;                 // too close: price stalls there
    if (tps.length && Math.abs(v - tps[tps.length - 1]) < atr * 0.3) continue;   // duplicate liquidity
    tps.push(v);
    if (tps.length === 3) break;
  }
  if (!tps.length) return noPlan(tf, 'No target still ahead of price pays at least 1:1 after fees.', { method });


  const rr = tps.map(t => Number(netRRof(entryPrice, risk, t).toFixed(2)));
  const checkList = checks.concat([{ label: `RR after fees 1:${rr[0]} / 1:${rr[1] != null ? rr[1] : rr[0]}`, ok: rr[0] >= 1.0 && (rr[1] != null ? rr[1] >= 1.5 : rr[0] >= 1.5) }]);

  let tier;
  if (confirmedOk) tier = 'confirmed';
  else if (coreOk && (inZone || (nearGap >= 0 && nearGap <= atr * 0.5) || (!isLong && nearGap >= 0 && nearGap <= atr * 0.5))) tier = 'waiting';
  else if (coreOk && Math.abs(nearGap) <= atr * 4) tier = 'detected';
  else tier = 'plan';
  // price already past the zone against us (but not stopped): only a watch plan
  if ((isLong && price < low) || (!isLong && price > high)) { tier = 'plan'; why.push('Price is already through the zone. Wait for it to be reclaimed.'); }
  if (!coreOk) checkList.filter(c => !c.ok).slice(0, 3).forEach(c => why.push(c.label));

  const p = {
    tf, ok: true, tier, method,
    direction,
    aligned: !!(biasUsable && wantDir && direction === wantDir),
    counterBias: !!(biasUsable && wantDir && direction !== wantDir),
    noBias: !biasUsable,
    status: tier === 'confirmed' ? 'ENTRY CONFIRMED' : (tier === 'waiting' ? 'WAITING FOR ENTRY' : (tier === 'detected' ? 'SETUP DETECTED' : 'UNCONFIRMED PLAN')),
    entryType: tier === 'confirmed' ? 'MARKET' : 'LIMIT',
    entrySource: source,
    entryLow: low, entryHigh: high, entryPrice,
    stopLoss,
    slPct: Number(((risk / entryPrice) * 100).toFixed(2)),
    riskInAtr: Number(riskInAtr.toFixed(2)),
    tp1: tps[0], tp2: tps[1] != null ? tps[1] : null, tp3: tps[2] != null ? tps[2] : null,
    rr1: rr[0], rr2: rr[1] != null ? rr[1] : rr[0], rr3: rr[2] != null ? rr[2] : (rr[1] != null ? rr[1] : rr[0]),
    checks: checkList,
    checksOk: checkList.filter(c => c.ok).length,
    checksTotal: checkList.length,
    distancePct: price > 0 ? Number((Math.abs(inZone ? 0 : (isLong ? price - high : low - price)) / price * 100).toFixed(2)) : null,
    why: tier === 'plan' ? why.slice(0, 3) : []
  };
  return planGeometryOk(p) ? p : noPlan(tf, 'Levels failed the geometry check (stop, entry, targets).', { method });
}

function ictPlanForSide(tf, candles, smc, direction, wantDir, biasUsable) {
  const isLong = direction === 'LONG';
  const atr = smc.atr > 0 ? smc.atr : candles[candles.length - 1].close * 0.01;
  const ob = isLong ? smc.bullishOB : smc.bearishOB;
  const obOk = !!(ob && ob.valid);
  const fvg = smc.fvg && smc.fvg.valid && smc.fvg.type.startsWith(isLong ? 'Bullish' : 'Bearish') ? smc.fvg : null;
  const oteLo = isLong ? smc.oteLow : smc.oteShortLow, oteHi = isLong ? smc.oteHigh : smc.oteShortHigh;
  const overlap = (a, b) => a && b && a.low <= b.high && b.low <= a.high;
  const confluence = obOk && fvg && overlap(ob, fvg);
  let zone = null, source = '';
  if (obOk) { zone = { low: ob.low, high: ob.high }; source = confluence ? 'Order block + FVG confluence' : 'Order block'; }
  else if (fvg) { zone = { low: fvg.low, high: fvg.high }; source = 'Fair value gap'; }
  if (!zone) return null;
  const oteZone = { low: Math.min(oteLo, oteHi), high: Math.max(oteLo, oteHi) };
  const inOte = overlap(zone, oteZone);
  if (inOte) {   // refine to the overlap with the OTE band (62-78.6%)
    zone = { low: Math.max(zone.low, oteZone.low), high: Math.min(zone.high, oteZone.high) };
    source += ' in OTE';
  }
  if (!(zone.high > zone.low)) return null;
  // stop: beyond the zone, and beyond the liquidity sweep that started the move when there is one
  const sweep = isLong ? smc.sslSweep : smc.bslSweep;
  const sweepLvl = sweep ? (isLong ? sweep.sweepLow : sweep.sweepHigh) : null;
  let stopLoss = isLong ? zone.low - atr * 0.25 : zone.high + atr * 0.25;
  if (Number.isFinite(sweepLvl) && (isLong ? sweepLvl < zone.low : sweepLvl > zone.high)) stopLoss = isLong ? Math.min(stopLoss, sweepLvl - atr * 0.15) : Math.max(stopLoss, sweepLvl + atr * 0.15);
  // targets: real liquidity only
  const kl = smc.keyLevels || {};
  const targetLevels = isLong
    ? [smc.eqh && smc.eqh.level, kl.pdh, kl.pwh, smc.swingHigh, smc.bearishOB && smc.bearishOB.valid ? smc.bearishOB.low : null]
    : [smc.eql && smc.eql.level, kl.pdl, kl.pwl, smc.swingLow, smc.bullishOB && smc.bullishOB.valid ? smc.bullishOB.high : null];
  const ev = smc.latestStructureEvent;
  const wantTrend = isLong ? 'Bullish' : 'Bearish';
  const structureOk = !!(ev && ev.dir === wantTrend && (candles.length - 1 - 0) >= 0 && (Math.min(candles.length, 80) - 1 - ev.index) <= 40);
  const sweepOk = !!sweep;
  const pdOk = isLong ? smc.pctInRange < 50 : smc.pctInRange > 50;
  const biasOk = biasUsable ? direction === wantDir : smc.structureTrend === wantTrend;
  const checks = [
    { label: biasUsable ? 'Direction follows the MTF bias' : `Structure trend ${wantTrend}`, ok: biasOk },
    { label: `Fresh ${wantTrend} BOS / CHoCH`, ok: structureOk },
    { label: `${isLong ? 'Sell-side' : 'Buy-side'} liquidity swept first`, ok: sweepOk },
    { label: `Valid zone: ${source}`, ok: true },
    { label: 'Order block and FVG overlap', ok: !!confluence },
    { label: `${isLong ? 'Discount' : 'Premium'} of the range (${Math.round(smc.pctInRange)}%)`, ok: pdOk },
    { label: 'Inside OTE band (62-78.6%)', ok: inOte }
  ];
  const coreOk = structureOk && biasOk && pdOk;
  return buildZonePlan({ method: 'ict', tf, direction, zoneLow: zone.low, zoneHigh: zone.high, stopLoss, targetLevels, source, checks, atr, candles, wantDir, biasUsable, coreOk });
}

function fibPlanFor(tf, candles, smc, wantDir, biasUsable) {
  const fib = analyzeFibonacci(candles);
  if (!fib || fib.insufficientData) return noPlan(tf, 'Needs at least 15 closed candles for Fibonacci.', { method: 'fib' });
  const atr = smc.atr > 0 ? smc.atr : fib.price * 0.01;
  const diff = fib.swingHigh - fib.swingLow;
  if (!(diff >= atr * 2.5)) return noPlan(tf, 'Impulse leg is too small for Fibonacci (needs at least 2.5 ATR).', { method: 'fib' });
  const isLong = fib.bullishImpulse;
  const direction = isLong ? 'LONG' : 'SHORT';
  const at = (r) => (isLong ? fib.swingHigh - diff * r : fib.swingLow + diff * r);
  const gpA = at(0.618), gpB = at(0.65);
  const r786 = at(0.786);
  const price = fib.price;
  if (isLong ? price < r786 - atr * 0.25 : price > r786 + atr * 0.25) return noPlan(tf, 'Retracement is deeper than 0.786: the impulse leg has failed.', { method: 'fib' });
  const stopLoss = isLong ? r786 - atr * 0.25 : r786 + atr * 0.25;
  const targetLevels = [isLong ? fib.swingHigh : fib.swingLow, ...fib.extensions.slice(1).map(e => e.price)];
  const gp = { low: Math.min(gpA, gpB), high: Math.max(gpA, gpB) };
  const wantTrend = isLong ? 'Bullish' : 'Bearish';
  const ob = isLong ? smc.bullishOB : smc.bearishOB;
  const fvg = smc.fvg && smc.fvg.valid && smc.fvg.type.startsWith(isLong ? 'Bullish' : 'Bearish') ? smc.fvg : null;
  const touches = (z) => z && z.valid !== false && z.low <= gp.high && gp.low <= z.high;
  const retraced = isLong ? price <= at(0.5) + atr : price >= at(0.5) - atr;
  const biasOk = biasUsable ? direction === wantDir : true;
  const checks = [
    { label: 'Clear impulse leg (>= 2.5 ATR)', ok: true },
    { label: biasUsable ? 'Direction follows the MTF bias' : 'No MTF bias to compare', ok: biasUsable ? biasOk : false },
    { label: `Market structure is ${wantTrend}`, ok: smc.structureTrend === wantTrend },
    { label: 'Price has retraced to the 0.5 or deeper', ok: retraced },
    { label: 'Order block or FVG inside the golden pocket', ok: touches(ob) || touches(fvg) }
  ];
  const coreOk = biasOk && smc.structureTrend === wantTrend && retraced;
  return buildZonePlan({ method: 'fib', tf, direction, zoneLow: gp.low, zoneHigh: gp.high, stopLoss, targetLevels, source: 'Golden pocket 0.618 - 0.65', checks, atr, candles, wantDir, biasUsable, coreOk });
}

// Plans for every selected timeframe and every method. Returns { smc, ict, fib } each shaped like buildTradePlans().
export function buildAllMethodPlans(tfData, summary) {
  const smcSet = buildTradePlans(tfData, summary);
  smcSet.plans = smcSet.plans.map(p => ({ ...p, method: 'smc', checks: p.checks || null }));
  const tfs = (summary && Array.isArray(summary.tfs)) ? summary.tfs : [];
  const biasUsable = smcSet.biasUsable, wantDir = smcSet.wantDir;
  const ictPlans = [], fibPlans = [];
  for (const tf of tfs) {
    const entry = tfData ? tfData[tf] : null;
    const gate = tfUsability(entry);
    if (!gate.usable) { ictPlans.push(noPlan(tf, gate.reason, { method: 'ict' })); fibPlans.push(noPlan(tf, gate.reason, { method: 'fib' })); continue; }
    let smc;
    const mtfMap = smcContextMap(tfData, tf);
    try { smc = analyzeSMC(entry.candles, mtfMap, GOOD_QUALITY); } catch (_) { smc = null; }
    if (!smc || smc.insufficientData) {
      ictPlans.push(noPlan(tf, 'Needs at least 40 closed candles', { method: 'ict' }));
      fibPlans.push(noPlan(tf, 'Needs at least 40 closed candles', { method: 'fib' }));
      continue;
    }
    // ICT: pick the side that follows the bias, else the side with the better tier
    const sides = ['LONG', 'SHORT'].map(d => { try { return ictPlanForSide(tf, entry.candles, smc, d, wantDir, biasUsable); } catch (_) { return null; } }).filter(p => p && p.ok);
    if (!sides.length) ictPlans.push(noPlan(tf, 'No valid order block / FVG with a clean stop and target on this timeframe.', { method: 'ict' }));
    else {
      sides.sort((a, b) => (PLAN_TIER_RANK[b.tier] * 100 + b.checksOk * 10) - (PLAN_TIER_RANK[a.tier] * 100 + a.checksOk * 10));
      const same = sides.find(p => p.aligned);
      ictPlans.push(same && !(PLAN_TIER_RANK[sides[0].tier] >= 3 && PLAN_TIER_RANK[same.tier] < 3) ? same : sides[0]);
    }
    try { fibPlans.push(fibPlanFor(tf, entry.candles, smc, wantDir, biasUsable)); } catch (_) { fibPlans.push(noPlan(tf, 'Calculation error', { method: 'fib' })); }
  }
  return {
    smc: smcSet,
    ict: { plans: ictPlans, best: pickBestPlan(ictPlans), biasUsable, wantDir },
    fib: { plans: fibPlans, best: pickBestPlan(fibPlans), biasUsable, wantDir }
  };
}

// Everything the chart needs, in ABSOLUTE candle indexes (so the renderer can map them onto any visible window).
export function buildChartOverlay(tfData, focusTf) {
  const entry = tfData ? tfData[focusTf] : null;
  if (!tfUsability(entry).usable) return null;
  const candles = entry.candles;
  const mtfMap = smcContextMap(tfData, focusTf);
  let smc;
  try { smc = analyzeSMC(candles, mtfMap, GOOD_QUALITY); } catch (_) { return null; }
  if (!smc || smc.insufficientData) return null;
  const n = candles.length;
  const recentLen = Math.min(80, n);
  const abs = (i) => n - recentLen + i;
  const recent = candles.slice(-recentLen);
  const { highs, lows } = findPivotsLocal(recent);
  const originOf = (ev) => {
    if (!ev) return null;
    const list = ev.dir === 'Bullish' ? highs : lows;
    const hit = list.filter(p => p.index < ev.index && Math.abs(p.price - ev.level) <= Math.abs(ev.level) * 1e-9).pop();
    return hit ? abs(hit.index) : Math.max(0, abs(ev.index) - 10);
  };
  const evOut = (ev) => (ev ? { dir: ev.dir, level: ev.level, index: abs(ev.index), origin: originOf(ev) } : null);
  const zoneOut = (z, kind) => (z ? { kind, low: z.low, high: z.high, index: abs(z.index), status: z.status, valid: z.valid !== false } : null);

  // Fibonacci anchors (same 55-candle window as analyzeFibonacci)
  const fib = analyzeFibonacci(candles);
  let fibOut = null;
  if (fib && !fib.insufficientData) {
    const rl = fib.recent.length, base = n - rl;
    let hiIdx = 0, loIdx = 0;
    for (let i = 1; i < rl; i++) { if (fib.recent[i].high > fib.recent[hiIdx].high) hiIdx = i; if (fib.recent[i].low < fib.recent[loIdx].low) loIdx = i; }
    const diff = fib.swingHigh - fib.swingLow;
    const up = fib.bullishImpulse;
    const at = (r) => (up ? fib.swingHigh - diff * r : fib.swingLow + diff * r);
    fibOut = {
      up, swingHigh: fib.swingHigh, swingLow: fib.swingLow, hiIdx: base + hiIdx, loIdx: base + loIdx,
      levels: [0.382, 0.5, 0.786].map(r => ({ ratio: String(r), price: at(r) })),
      gp: { low: Math.min(at(0.618), at(0.65)), high: Math.max(at(0.618), at(0.65)) },
      ext: fib.extensions.slice(1).map(e => ({ ratio: e.ratio, price: e.price }))
    };
  }
  const kl = smc.keyLevels || {};
  return {
    n, price: smc.price, eq: smc.eq, swingHigh: smc.swingHigh, swingLow: smc.swingLow,
    bos: evOut(smc.lastBOS), choch: evOut(smc.lastCHoCH),
    obs: [zoneOut(smc.bullishOB, 'Bullish OB'), zoneOut(smc.bearishOB, 'Bearish OB')].filter(Boolean),
    fvg: smc.fvg ? zoneOut(smc.fvg, smc.fvg.type) : null,
    ote: { long: [smc.oteLow, smc.oteHigh], short: [smc.oteShortLow, smc.oteShortHigh] },
    eqh: smc.eqh ? { level: smc.eqh.level, index: abs(smc.eqh.index) } : null,
    eql: smc.eql ? { level: smc.eql.level, index: abs(smc.eql.index) } : null,
    ssl: smc.sslSweep ? { index: abs(smc.sslSweep.index), level: smc.sslSweep.sweepLow } : null,
    bsl: smc.bslSweep ? { index: abs(smc.bslSweep.index), level: smc.bslSweep.sweepHigh } : null,
    keyLevels: { pdh: kl.pdh, pdl: kl.pdl, pwh: kl.pwh, pwl: kl.pwl },
    fib: fibOut
  };
}
function findPivotsLocal(recent) { return findPivots(recent, 3, 2); }

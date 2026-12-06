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
export function buildMTFMatrix(tfData, nowMs = Date.now(), tfs = MTF_TIMEFRAMES) {
  const tfStatus = {};
  const cells = {};
  for (const id of MTF_METHOD_IDS) cells[id] = {};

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
  return { tfStatus, cells, tfs: [...tfs] };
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

export function summarizeMTF(matrix, methodId = 'all') {
  const id = MTF_METHODS.some(m => m.id === methodId) ? methodId : 'all';
  const rows = id === 'all' ? consensusRows(matrix) : methodRows(matrix, id);
  const align = alignRows(rows);
  const tfs = matrixTfs(matrix);
  const excluded = tfs.filter(tf => !matrix.tfStatus[tf].usable).map(tf => ({ tf, reason: matrix.tfStatus[tf].reason }));
  const warnings = tfs.filter(tf => matrix.tfStatus[tf].warning).map(tf => ({ tf, warning: matrix.tfStatus[tf].warning }));
  return { method: id, rows, ...align, excluded, warnings, tfStatus: matrix.tfStatus, tfs };
}

// ---------------------------------------------------------------------------
// Focus-timeframe report: SMC & ICT insights, market summary and trade suggestion.
// Everything is derived from the same closed-candle data and the same SMC engine as the SMC page.
// ---------------------------------------------------------------------------
const CLASSIC_TFS = ['1D', '4H', '1H', '15m', '5m'];

function listTf(list) { return list.length ? list.join(' / ') : '—'; }

export function buildMarketSummary(summary) {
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

  const trendLabel = !summary.reliable ? 'No reliable data'
    : (summary.conflict ? 'Conflict' : (directional ? dir : 'Mixed'));
  return { trend: trendLabel, dominant: listTf(dominant), counter: counter.length ? listTf(counter) : 'None', risk, riskWhy };
}

export function buildFocusReport(tfData, focusTf, summary) {
  const entry = tfData ? tfData[focusTf] : null;
  const gate = tfUsability(entry);
  if (!gate.usable) return { focusTf, ok: false, reason: gate.reason, insights: [], suggestion: null };

  // SMC context: use whichever of the classic five timeframes the user selected and that are usable.
  const mtfMap = {};
  for (const tf of CLASSIC_TFS) {
    const e = tfData[tf];
    if (e && tfUsability(e).usable) mtfMap[tf] = e.candles;
  }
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

// v2.33 "Smart Entry": staged multi-timeframe pipeline (pure logic, no DOM).
//
// The person picks 2-8 timeframes and ONE entry timeframe. Every timeframe gets a ROLE and each role is judged only
// by the methods that fit that job (like a trader would do it by hand):
//   1. DIRECTION (highest timeframe)   : Dow, MSNR support/resistance, Mean Reversion, Wyckoff, Elliott, AMT, EMA, Ichimoku, MPT, EMH
//   2. SETUP ZONES (next timeframe)    : SMC, ICT, SMC liquidity, Fibonacci, VPVR / VWAP, Order Flow, MSNR
//   3. TRIGGER (timeframes in between) : RSI, MACD, Bollinger, Order Flow, Reflexivity, ICT, SMC
//   4. ENTRY (the timeframe chosen)    : ALL methods (9 classic + 11 theories) plus the Entry / SL / TP plans of SMC, ICT, Fibonacci, Forecast
// The stage scores are combined (direction counts most). A trade is only called "ENTER" when every gate passes.
// Trust rules are the same as mtf.js: unusable data is never counted, nothing is invented, and this is NOT a win probability.
import { MTF_METHOD_IDS, MTF_THEORY_IDS, weightOf, tfMinutes, tfUsability, buildMTFMatrix, buildAllMethodPlans, PLAN_TIER_RANK, MTF_METHODS } from './mtf.js';
import { findPivots } from './indicators.js';
import { analyzeTheory } from './theories.js';

const ALL_IDS = [...MTF_METHOD_IDS, ...MTF_THEORY_IDS];
const GOOD_QUALITY = { isLive: true, isStale: false, valid: true };

export const STAGE_ROLES = {
  htf: {
    id: 'htf', icon: '🧭', label: 'Direction', short: 'Big picture',
    hint: 'Trend, support / resistance and cycle on the highest timeframe',
    weight: 0.35,
    methods: ['theory-dow', 'theory-msnr', 'theory-meanrev', 'theory-wyckoff', 'theory-elliott', 'theory-amt', 'ema', 'ichimoku', 'theory-mpt', 'theory-emh']
  },
  setup: {
    id: 'setup', icon: '🧱', label: 'Setup zones', short: 'Where to enter',
    hint: 'Liquidity, order blocks, FVG, Fibonacci and volume zones',
    weight: 0.25,
    methods: ['smc', 'ict', 'theory-smc', 'fibonacci', 'vpvr', 'theory-orderflow', 'theory-msnr']
  },
  trigger: {
    id: 'trigger', icon: '⚡', label: 'Trigger', short: 'Momentum confirms',
    hint: 'Momentum and structure on the timeframes just above the entry',
    weight: 0.15,
    methods: ['rsi', 'macd', 'bollinger', 'theory-orderflow', 'theory-reflexivity', 'ict', 'smc']
  },
  entry: {
    id: 'entry', icon: '🎯', label: 'Entry', short: 'All methods',
    hint: 'Every method together on the entry timeframe, then the Entry / SL / TP levels',
    weight: 0.25,
    methods: ALL_IDS
  }
};
const ROLE_ORDER = ['htf', 'setup', 'trigger', 'entry'];

export const methodLabel = (id) => {
  const m = MTF_METHODS.find(x => x.id === id);
  return m ? m.label : id;
};

const clamp = (v, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, v));
const dirOf = (s, thr = 0.2) => (s >= thr ? 'Bullish' : (s <= -thr ? 'Bearish' : 'Neutral'));

// Which role does each selected timeframe play? `entryTf` must be one of `tfs` (otherwise the shortest one is used).
export function assignRoles(tfsIn, entryTfIn) {
  const tfs = [...new Set(tfsIn)].sort((a, b) => tfMinutes(a) - tfMinutes(b));
  const entryTf = tfs.includes(entryTfIn) ? entryTfIn : tfs[0];
  const em = tfMinutes(entryTf);
  const above = tfs.filter(t => tfMinutes(t) > em).sort((a, b) => tfMinutes(b) - tfMinutes(a));   // highest first
  const below = tfs.filter(t => tfMinutes(t) < em);
  const roles = { htf: [], setup: [], trigger: [], entry: [entryTf] };
  above.forEach((tf, i) => {
    if (i === 0) roles.htf.push(tf);
    else if (i === 1) roles.setup.push(tf);
    else roles.trigger.push(tf);
  });
  below.forEach(tf => roles.trigger.push(tf));
  // Only one timeframe above the entry: it is the direction. When two exist the second is the setup. Without any above,
  // the entry timeframe judges direction itself (flagged later as lower confidence).
  return { entryTf, roles, tfs };
}

// One stage: average score of the role's methods on each of the role's timeframes (valid answers only).
function stageOf(roleId, roleTfs, matrix) {
  const def = STAGE_ROLES[roleId];
  const perTf = [];
  const votes = {};
  for (const tf of roleTfs) {
    const st = matrix.tfStatus[tf];
    if (!st || !st.usable) { perTf.push({ tf, usable: false, reason: st ? st.reason : 'No data' }); continue; }
    const cells = def.methods.map(id => ({ id, c: matrix.cells[id] && matrix.cells[id][tf] })).filter(x => x.c && x.c.valid);
    if (cells.length < Math.min(3, def.methods.length)) { perTf.push({ tf, usable: false, reason: `Only ${cells.length} methods could be computed` }); continue; }
    const score = cells.reduce((s, x) => s + x.c.score, 0) / cells.length;
    const bull = cells.filter(x => x.c.dir === 'Bullish').length;
    const bear = cells.filter(x => x.c.dir === 'Bearish').length;
    const neutral = cells.length - bull - bear;
    perTf.push({ tf, usable: true, score, dir: dirOf(score), bull, bear, neutral, valid: cells.length, total: def.methods.length, cells: cells.map(x => ({ id: x.id, label: methodLabel(x.id), dir: x.c.dir, score: x.c.score, note: x.c.note })) });
    votes[tf] = cells;
  }
  const ok = perTf.filter(p => p.usable);
  if (!ok.length) return { role: roleId, tfs: roleTfs, ok: false, score: 0, dir: 'Unavailable', perTf, bull: 0, bear: 0, neutral: 0, valid: 0, reason: perTf.map(p => `${p.tf}: ${p.reason}`).join('; ') || 'No timeframe' };
  let w = 0, s = 0;
  for (const p of ok) { const wt = weightOf(p.tf); w += wt; s += wt * p.score; }
  const score = s / w;
  return {
    role: roleId, tfs: roleTfs, ok: true, score, dir: dirOf(score), perTf,
    bull: ok.reduce((a, p) => a + p.bull, 0), bear: ok.reduce((a, p) => a + p.bear, 0), neutral: ok.reduce((a, p) => a + p.neutral, 0),
    valid: ok.reduce((a, p) => a + p.valid, 0), strength: Math.round((clamp(score) + 1) / 2 * 100)
  };
}

// Nearest support below and resistance above the live price, from swing pivots of the given candles.
export function nearestLevels(candles, price, left = 3, right = 3, look = 160) {
  if (!Array.isArray(candles) || candles.length < 20 || !(price > 0)) return { support: null, resistance: null };
  const recent = candles.slice(-look);
  const { highs, lows } = findPivots(recent, left, right);
  const above = [...highs.map(p => p.price), ...lows.map(p => p.price)].filter(v => v > price * 1.0005).sort((a, b) => a - b);
  const below = [...highs.map(p => p.price), ...lows.map(p => p.price)].filter(v => v < price * 0.9995).sort((a, b) => b - a);
  return { support: below.length ? below[0] : null, resistance: above.length ? above[0] : null };
}

// Per-theory Entry / SL / TP on the entry timeframe: how many of the 11 theory plans point the same way.
function theoryPlanVotes(candles, dir) {
  let same = 0, opposite = 0, wait = 0;
  const same_list = [];
  for (const id of MTF_THEORY_IDS) {
    try {
      const a = analyzeTheory(id, candles.slice(-300), GOOD_QUALITY);
      if (!a || !a.ok || !a.plan) continue;
      const sig = a.plan.signal;
      if (sig === 'WAIT' || !sig) wait++;
      else if (sig === dir) { same++; same_list.push(methodLabel(id)); }
      else opposite++;
    } catch (_) { /* skip */ }
  }
  return { same, opposite, wait, list: same_list };
}

function zoneOverlap(plans) {
  if (plans.length < 2) return null;
  const lo = Math.max(...plans.map(p => p.entryLow)), hi = Math.min(...plans.map(p => p.entryHigh));
  return hi >= lo ? { low: lo, high: hi, count: plans.length } : null;
}

// ---------------------------------------------------------------------------
// Main: tfData = { '15m': fetchCandles-result, ... }. Returns the full staged report.
//  opts.plans (default true)   : also build Entry / SL / TP plans (off for the fast coin scan)
//  opts.matrix                 : reuse an already built matrix
//  opts.fcPlan                 : the Forecast plan object of the entry timeframe (from buildForecastPlanSet)
//  opts.eventNear              : { near: true, label } when a high-impact event is close (blocks a call to enter)
// ---------------------------------------------------------------------------
export function buildStaged(tfData, tfs, entryTfIn, opts = {}) {
  const { entryTf, roles } = assignRoles(tfs, entryTfIn);
  const matrix = opts.matrix || buildMTFMatrix(tfData, Date.now(), tfs);
  const stages = {};
  for (const id of ROLE_ORDER) stages[id] = roles[id].length ? stageOf(id, roles[id], matrix) : null;
  const hasHtf = !!(stages.htf && stages.htf.ok);
  const entryEntry = tfData ? tfData[entryTf] : null;
  const entryUse = tfUsability(entryEntry);
  const price = entryUse.usable ? entryEntry.candles[entryEntry.candles.length - 1].close : null;

  // direction stage fallback: when nothing is above the entry timeframe, the entry timeframe judges direction (less reliable).
  const dirStage = hasHtf ? stages.htf : stages.entry;

  // Weighted combination of the stages that exist and are usable.
  let wSum = 0, sSum = 0;
  const used = [];
  for (const id of ROLE_ORDER) {
    const st = stages[id];
    if (!st || !st.ok) continue;
    const w = STAGE_ROLES[id].weight;
    wSum += w; sSum += w * st.score; used.push(id);
  }
  const total = wSum > 0 ? sSum / wSum : 0;
  const direction = total >= 0.18 ? 'LONG' : (total <= -0.18 ? 'SHORT' : null);
  const want = direction === 'LONG' ? 'Bullish' : (direction === 'SHORT' ? 'Bearish' : null);
  const opp = direction === 'LONG' ? 'Bearish' : 'Bullish';

  // support / resistance for the direction stage + the nearest from the entry timeframe
  const levelsSrc = hasHtf ? tfData[stages.htf.perTf.find(p => p.usable).tf] : entryEntry;
  const sr = price && levelsSrc && Array.isArray(levelsSrc.candles) ? nearestLevels(levelsSrc.candles, price) : { support: null, resistance: null };
  const srEntry = price && entryUse.usable ? nearestLevels(entryEntry.candles, price, 3, 3, 120) : { support: null, resistance: null };

  // entry-timeframe method votes (all 20, coloured chips in the UI)
  const votes = [];
  if (stages.entry && stages.entry.ok) {
    const p = stages.entry.perTf.find(x => x.usable);
    if (p) for (const c of p.cells) votes.push({ id: c.id, label: c.label, dir: c.dir, score: c.score, note: c.note });
  }
  const eBull = votes.filter(v => v.dir === 'Bullish').length, eBear = votes.filter(v => v.dir === 'Bearish').length;
  const eShareWant = votes.length && want ? votes.filter(v => v.dir === want).length / votes.length : 0;
  const eShareOpp = votes.length && want ? votes.filter(v => v.dir === opp).length / votes.length : 0;

  // ---- Entry / SL / TP plans on the entry timeframe, all pointing the staged direction ----
  let plan = null, planNote = '', agreeing = [], confluence = null, theories = null, allPlans = [], contested = null;
  if (opts.plans !== false && direction && entryUse.usable) {
    try {
      const pseudo = { tfs: [entryTf], reliable: true, conflict: false, direction: want };
      // context for SMC: give it every usable selected timeframe, like the main page does
      const sets = buildAllMethodPlans(tfData, { ...pseudo, tfs: [...tfs] });
      const cands = [];
      for (const m of ['smc', 'ict', 'fib']) {
        const p = sets[m] && sets[m].plans.find(x => x.tf === entryTf);
        if (p && p.ok) cands.push({ ...p, method: m });
      }
      if (opts.fcPlan && opts.fcPlan.ok && opts.fcPlan.tf === entryTf) cands.push({ ...opts.fcPlan, method: 'fc' });
      allPlans = cands;
      const mine = cands.filter(p => p.direction === direction && PLAN_TIER_RANK[p.tier] >= 1);
      agreeing = mine.map(p => p.method);
      const rank = (p) => PLAN_TIER_RANK[p.tier] * 100 + (p.checksOk || 0) * 10 + Math.min(p.rr2 || 0, 5);
      mine.sort((a, b) => rank(b) - rank(a));
      plan = mine[0] || null;
      confluence = zoneOverlap(mine.filter(p => PLAN_TIER_RANK[p.tier] >= 2));
      if (!plan) planNote = cands.some(p => p.direction !== direction) ? `Only ${direction === 'LONG' ? 'SHORT' : 'LONG'} levels exist on ${entryTf} right now. Wait.` : `No valid Entry / SL / TP on ${entryTf} right now (stop, target or 1:1 after fees failed).`;
      theories = theoryPlanVotes(entryEntry.candles, direction);
      // v2.34: how many of the method plans on the entry timeframe point the same way as the staged direction, and how many
      // point the other way. A plan from ONE method must never look like "the" plan when the others disagree.
      const agreeN = cands.filter(p => p.direction === direction).length;
      contested = { agree: agreeN, opposite: cands.length - agreeN, total: cands.length };
    } catch (_) { planNote = 'Levels could not be calculated.'; }
  }

  // ---- Gates ----
  const gates = [];
  const g = (label, ok, hard = true) => gates.push({ label, ok: !!ok, hard });
  const usableTfs = tfs.filter(t => matrix.tfStatus[t] && matrix.tfStatus[t].usable).length;
  g(`Live data on the entry timeframe (${entryTf}) and at least 2 timeframes`, entryUse.usable && usableTfs >= 2);
  g(hasHtf ? `Direction stage (${stages.htf.tfs.join('/')}) agrees` : `Direction (entry timeframe only, no higher timeframe selected) agrees`, !!dirStage && dirStage.ok && !!want && dirStage.dir === want);
  const setupSt = stages.setup && stages.setup.ok ? stages.setup : null;
  g(setupSt ? `Setup zones (${setupSt.tfs.join('/')}) do not point the other way` : 'Setup zones: no separate timeframe selected (neutral)', !setupSt || (!!want && setupSt.dir !== opp));
  const trigSt = stages.trigger && stages.trigger.ok ? stages.trigger : null;
  g(trigSt ? `Trigger (${trigSt.tfs.join('/')}) does not point the other way` : 'Trigger: no separate timeframe selected (neutral)', !trigSt || (!!want && trigSt.dir !== opp));
  g(`Entry timeframe: at least 50% of the ${votes.length} methods agree`, !!want && eShareWant >= 0.5);
  g('Entry timeframe: under 30% of the methods against', !!want && eShareOpp < 0.3);
  g('Entry / SL / TP exist and TP1 pays 1:1.5 after fees', !!plan && plan.rr1 >= 1.5);
  g('Price still fits the entry (not chasing, not past the stop)', !!plan && PLAN_TIER_RANK[plan.tier] >= 2);
  // v2.34: more of the entry-timeframe method plans must agree than disagree, and the theory plans must not lean the other way.
  g(`Entry plans on ${entryTf} (SMC / ICT / Fibonacci / Forecast): more agree than point the other way`, !!contested && contested.total > 0 && contested.agree > contested.opposite);
  if (theories) g('Theory plans: no more against than with the trade', theories.opposite <= theories.same);
  // v2.34: a Forecast that has NO lean (ranging / 50-50) also blocks ENTER. Before, only a Forecast pointing the other way did,
  // so Smart Entry could say ENTER while the Forecast card said WAIT.
  if (opts.forecastLean) { const fl = opts.forecastLean; g(`Forecast (${fl}) leans the same way as the ${direction || 'trade'}`, !!want && ((want === 'Bullish' && fl === 'Bullish lean') || (want === 'Bearish' && fl === 'Bearish lean'))); }
  g(opts.eventNear && opts.eventNear.name ? `No high-impact news close (${opts.eventNear.name} is near)` : 'No high-impact news (FOMC / CPI) close', !opts.eventNear);

  const passed = gates.filter(x => x.ok).length;
  const failedHard = gates.filter(x => !x.ok && x.hard).map(x => x.label);
  const dirGatesOk = gates[1].ok && gates[2].ok && gates[3].ok && gates[0].ok;
  let action, tone, headline, sub;
  if (!entryUse.usable || usableTfs < 2) { action = 'NO DATA'; tone = 'gray'; headline = 'Not enough reliable data'; sub = entryUse.usable ? 'At least 2 live timeframes are needed.' : `${entryTf}: ${entryUse.reason}`; }
  else if (!direction) { action = 'NO TRADE'; tone = 'gray'; headline = 'No clear direction'; sub = 'The stages do not agree. Waiting is also a position.'; }
  else if (failedHard.length === 0) {
    action = direction === 'LONG' ? 'ENTER LONG' : 'ENTER SHORT'; tone = direction === 'LONG' ? 'green' : 'red';
    headline = plan.tier === 'confirmed' ? 'All gates passed: entry confirmed' : 'All gates passed: use the limit entry below';
    sub = 'Still not a guarantee. Use the Stop Loss and keep risk small.';
  } else if (dirGatesOk) {
    action = direction === 'LONG' ? 'WAIT: LONG SETUP' : 'WAIT: SHORT SETUP'; tone = 'amber';
    headline = 'Direction is clear, the entry is not ready'; sub = failedHard.slice(0, 2).join(' · ');
  } else {
    action = 'NO TRADE'; tone = 'gray'; headline = 'Stages do not line up'; sub = failedHard.slice(0, 2).join(' · ');
  }
  // Grade: A needs a strong combined score, every gate and a confluence of at least 2 plan methods.
  let grade = null;
  if (action.startsWith('ENTER')) {
    grade = (hasHtf && Math.abs(total) >= 0.4 && agreeing.length >= 2 && eShareWant >= 0.6 && Math.abs(stages.htf.score) >= 0.3) ? 'A' : 'B';
  }
  const strength = Math.round((clamp(total) + 1) / 2 * 100);   // 0 bearish .. 100 bullish
  return {
    entryTf, tfs: [...tfs], roles, stages, matrix, direction, action, tone, headline, sub, grade,
    score: total, strength, confidence: Math.round(Math.min(100, Math.abs(total) * 100 / 0.7)),
    forecastLean: opts.forecastLean || null,
    gates, passed, total_gates: gates.length, price, sr, srEntry, votes, entryBull: eBull, entryBear: eBear,
    plan, planNote, agreeing, confluence, theories, allPlans, contested, hasHtf, used
  };
}

// ---------------------------------------------------------------------------
// Hot-coin scan: staged analysis (without plans) for each coin, best matches first.
// coins: [{ pair, base }]. A coin is a "match" when the direction + setup stages agree and the entry timeframe has at
// least 50% of its methods on that side. "near" = the direction stage agrees but something below is still missing.
// ---------------------------------------------------------------------------
export const SCAN_CANDLES = 300;
export function evaluateCoinStaged(tfData, tfs, entryTf) {
  const st = buildStaged(tfData, tfs, entryTf, { plans: false });
  if (!st.direction || st.action === 'NO DATA') return null;
  const want = st.direction === 'LONG' ? 'Bullish' : 'Bearish';
  const opp = want === 'Bullish' ? 'Bearish' : 'Bullish';
  const dirOk = st.hasHtf ? st.stages.htf.dir === want : true;
  const setupOk = !(st.stages.setup && st.stages.setup.ok) || st.stages.setup.dir !== opp;
  const trigOk = !(st.stages.trigger && st.stages.trigger.ok) || st.stages.trigger.dir !== opp;
  const share = st.votes.length ? st.votes.filter(v => v.dir === want).length / st.votes.length : 0;
  const against = st.votes.length ? st.votes.filter(v => v.dir === opp).length / st.votes.length : 0;
  const matches = dirOk && setupOk && trigOk && share >= 0.5 && against < 0.3;
  const near = !matches && dirOk && setupOk && !(share < 0.3);
  if (!matches && !near) return null;
  return {
    dir: st.direction, matches, near: !matches, score: st.score, confidence: st.confidence, share,
    dots: ROLE_ORDER.map(r => (st.stages[r] && st.stages[r].ok ? st.stages[r].dir : 'None')),
    roles: ROLE_ORDER.map(r => (st.stages[r] ? { role: r, dir: st.stages[r].ok ? st.stages[r].dir : 'None', tfs: st.stages[r].tfs } : null)).filter(Boolean),
    price: st.price
  };
}
export const rankPicks = (list) => [...list].sort((a, b) => (Number(b.matches) - Number(a.matches)) || (Math.abs(b.score) - Math.abs(a.score)) || (b.hot - a.hot));

export async function scanHotCoins({ coins, tfs, entryTf, fetchFn, concurrency = 3, onProgress = null, shouldStop = null }) {
  const found = [];
  let done = 0, failed = 0, idx = 0;
  const worker = async () => {
    while (idx < coins.length) {
      if (shouldStop && shouldStop()) return;
      const c = coins[idx++];
      try {
        const res = await Promise.all(tfs.map(tf => fetchFn(c.pair, tf, SCAN_CANDLES)));
        const tfData = {};
        tfs.forEach((tf, i) => { tfData[tf] = res[i]; });
        const ev = evaluateCoinStaged(tfData, tfs, entryTf);
        if (ev) found.push({ pair: c.pair, base: c.base, hot: c.hot || 0, change: c.change, vol: c.vol, ...ev });
      } catch (_) { failed++; }
      done++;
      if (onProgress) onProgress({ done, total: coins.length, found: rankPicks(found) });
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  return { rows: rankPicks(found), scanned: done, failed, total: coins.length };
}

// Forward-test log (pure logic, no DOM, no storage).
// Every forecast is written down at the moment it is made. Later, when the candles exist, we check what really happened.
// That gives the only honest number: how often did THIS tool's forecasts on THIS coin and timeframe turn out right, live.
import { formatPrice } from './coins.js';
import { wilsonInterval } from './reliability.js';

export const LOG_MAX = 600;              // entries kept (oldest dropped)
export const MUTE_MIN_RESOLVED = 20;     // resolved forecasts needed before the log may mute a signal
const MUTE_BELOW = 0.5;                  // muted when even the optimistic end (Wilson high) of the live hit rate is under 50 %

// One entry per pair + timeframe + candle: the same candle is never logged twice.
export function makeLogEntry({ pair, tf, row, tfMs }) {
  if (!row || !row.ok || !Number.isFinite(row.price) || !row.data) return null;
  const t = Number(row.data.lastClose);
  if (!Number.isFinite(t)) return null;
  const plan = row.plan && row.plan.ok ? row.plan : null;
  return {
    id: `${pair}|${tf}|${t}`,
    pair, tf, t, tfMs: Number(tfMs) || 0, price: row.price, horizon: row.horizon,
    bias: row.bias, upProb: row.upProb,
    plan: plan ? { dir: plan.direction, entry: plan.entryPrice, sl: plan.stopLoss, tp1: plan.tp1, hq: !!plan.highQuality } : null,
    sig: row.signalTf && plan ? plan.direction : null,     // set when this timeframe produced the BUY / SELL signal
    done: false
  };
}

// Adds new entries (skipping ones already there) and keeps the list short.
export function upsertLog(list, entries) {
  const have = new Set(list.map(e => e.id));
  const out = [...list];
  for (const e of entries) if (e && !have.has(e.id)) { out.push(e); have.add(e.id); }
  return out.slice(-LOG_MAX);
}

// Decide what happened to one entry, using only candles that closed AFTER the forecast.
// Direction: did the close `horizon` candles later end above / below the forecast price?
// Plan: was the LIMIT entry touched within `horizon` candles, and then which came first, stop or TP1, within 2 x horizon candles?
// Returns the entry with `done`, `dirHit` and `planResult` set, or the entry unchanged when not enough candles exist yet.
export function resolveEntry(entry, candles) {
  if (!entry || entry.done || !Array.isArray(candles)) return entry;
  const after = candles.filter(c => c.time > entry.t);
  const H = entry.horizon;
  if (after.length < H) return entry;                       // too early to judge
  // The loaded candles no longer reach back to the forecast: judging with later candles would be wrong.
  if (entry.tfMs && after[0].time - entry.t > entry.tfMs) return { ...entry, done: true, dirHit: null, planResult: null };
  const out = { ...entry };
  const endClose = after[H - 1].close;
  out.dirHit = entry.bias === 'Neutral' ? null : ((endClose > entry.price) === (entry.bias === 'Bullish'));
  if (entry.plan) {
    const p = entry.plan, long = p.dir === 'LONG';
    let fillAt = -1;
    for (let j = 0; j < Math.min(H, after.length); j++) {
      if (long ? after[j].low <= p.entry : after[j].high >= p.entry) { fillAt = j; break; }
    }
    if (fillAt < 0) out.planResult = 'nofill';
    else if (long ? after[fillAt].low <= p.sl : after[fillAt].high >= p.sl) out.planResult = 'sl';
    else {
      let res = null;
      const end = Math.min(after.length - 1, fillAt + 2 * H);
      for (let j = fillAt + 1; j <= end; j++) {
        if (long ? after[j].low <= p.sl : after[j].high >= p.sl) { res = 'sl'; break; }
        if (long ? after[j].high >= p.tp1 : after[j].low <= p.tp1) { res = 'tp1'; break; }
      }
      if (res == null && after.length - 1 < fillAt + 2 * H) return entry;   // still running: wait
      out.planResult = res || 'expired';
    }
  }
  out.done = true;
  return out;
}

// Resolve every open entry of one pair with that pair's candles (tfData: { '1H': { candles }, ... }).
export function resolveAll(list, pair, tfData) {
  return list.map(e => (e.pair === pair && !e.done && tfData && tfData[e.tf] ? resolveEntry(e, tfData[e.tf].candles) : e));
}

// Live record for one pair + timeframe (or all, when tf is omitted).
export function summarizeLog(list, pair, tf = null) {
  const rows = list.filter(e => e.done && e.pair === pair && (tf == null || e.tf === tf));
  const dir = rows.filter(e => e.dirHit === true || e.dirHit === false);
  const hits = dir.filter(e => e.dirHit).length;
  const wil = wilsonInterval(hits, dir.length);
  const plans = rows.filter(e => e.planResult === 'tp1' || e.planResult === 'sl');
  const planWins = plans.filter(e => e.planResult === 'tp1').length;
  const muted = dir.length >= MUTE_MIN_RESOLVED && wil.high < MUTE_BELOW;
  // BUY / SELL signals only: did TP1 come before the stop? (entries that never filled or expired are not counted)
  const sigRows = plans.filter(e => e.sig);
  const sigWins = sigRows.filter(e => e.planResult === 'tp1').length;
  const sigWil = wilsonInterval(sigWins, sigRows.length);
  return {
    sigResolved: sigRows.length, sigWins, sigWinRate: sigRows.length ? sigWins / sigRows.length : null, sigWilsonLow: sigWil.low, sigWilsonHigh: sigWil.high,
    resolved: dir.length, hits, hitRate: dir.length ? hits / dir.length : null,
    wilsonLow: wil.low, wilsonHigh: wil.high,
    planResolved: plans.length, planWins, planWinRate: plans.length ? planWins / plans.length : null,
    open: list.filter(e => !e.done && e.pair === pair && (tf == null || e.tf === tf)).length,
    muted
  };
}

// { '1H': summary, '4H': summary, ... } for the timeframes in use.
export function logStatsByTf(list, pair, tfs) {
  const out = {};
  for (const tf of tfs) out[tf] = summarizeLog(list, pair, tf);
  return out;
}

// Telegram text for a high-quality forecast plan (plain text; the caller escapes it for HTML).
export function formatForecastAlert(pair, row) {
  if (!row || !row.plan || !row.plan.ok || !row.plan.highQuality) return null;
  const p = row.plan;
  const f = (v) => (Number.isFinite(v) ? formatPrice(v) : '—');
  return [
    `${pair} · ${row.tf} · Forecast ${p.direction} (LIMIT)`,
    `Entry: ${f(p.entryLow)} - ${f(p.entryHigh)}`,
    `Stop Loss: ${f(p.stopLoss)}`,
    `TP1: ${f(p.tp1)}${Number.isFinite(p.tp2) ? ` | TP2: ${f(p.tp2)}` : ''}`,
    `Up ${Math.round(row.upProb * 100)}% / Down ${Math.round((1 - row.upProb) * 100)}% (next ${row.horizonLabel})`,
    'Probability estimate, not a guarantee. Use a Stop Loss.'
  ].join('\n');
}

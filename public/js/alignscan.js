// "Aligned coins" scanner (pure logic, no DOM): scan a list of coins on the SAME timeframes the person selected and keep the
// ones where EVERY usable timeframe agrees on the direction (all Bullish or all Bearish). Uses the forecast engine from forecast.js.
import { buildMTFForecast } from './forecast.js';
import { weightOf } from './mtf.js';

export const ALIGN_MIN_TFS = 3;          // at least this many usable timeframes before "all agree" means anything
export const ALIGN_CANDLES = 300;        // candles per timeframe for the scan (lighter than the full 500 of the main page)

// One coin's forecast -> alignment facts, or null when it is not fully aligned.
export function evaluateAlignment(forecast) {
  if (!forecast || !forecast.ok) return null;
  const rows = (forecast.perTf || []).filter(r => r.ok);
  if (rows.length < ALIGN_MIN_TFS) return null;
  const bull = rows.filter(r => r.bias === 'Bullish').length;
  const bear = rows.filter(r => r.bias === 'Bearish').length;
  if (bull !== rows.length && bear !== rows.length) return null;     // one Neutral or opposite timeframe = not aligned
  const dir = bull === rows.length ? 'LONG' : 'SHORT';
  let w = 0, sum = 0;
  for (const r of rows) { const wt = weightOf(r.tf); w += wt; sum += wt * r.upProb; }
  const upProb = sum / w;
  return {
    dir, total: rows.length, upProb,
    edge: Math.abs(upProb - 0.5),
    reliableCount: rows.filter(r => r.reliable).length,
    muted: rows.some(r => r.muted),
    tfs: rows.map(r => r.tf),
    hasPlan: rows.some(r => r.plan && r.plan.ok)
  };
}

// "Almost aligned": no timeframe points the other way, the highest timeframe agrees and at least 60 % of the timeframes agree
// (the rest are Neutral / ranging). Fully aligned coins are NOT returned here (see evaluateAlignment).
export function evaluateNearAlignment(forecast) {
  if (!forecast || !forecast.ok) return null;
  const rows = (forecast.perTf || []).filter(r => r.ok);
  if (rows.length < ALIGN_MIN_TFS) return null;
  const bull = rows.filter(r => r.bias === 'Bullish').length;
  const bear = rows.filter(r => r.bias === 'Bearish').length;
  if (bull && bear) return null;                                   // a timeframe pointing the other way = not close
  const agree = Math.max(bull, bear);
  if (!agree || agree === rows.length || agree < Math.ceil(rows.length * 0.6)) return null;
  const long = bull > 0;
  const htf = [...rows].sort((a, b) => weightOf(b.tf) - weightOf(a.tf))[0];
  if (htf.bias !== (long ? 'Bullish' : 'Bearish')) return null;
  let w = 0, sum = 0;
  for (const r of rows) { const wt = weightOf(r.tf); w += wt; sum += wt * r.upProb; }
  return { dir: long ? 'LONG' : 'SHORT', agree, total: rows.length, upProb: sum / w, neutral: rows.filter(r => r.bias === 'Neutral').map(r => r.tf) };
}
export const rankNear = (list) => [...list].sort((a, b) => (b.agree / b.total) - (a.agree / a.total) || Math.abs(b.upProb - 0.5) - Math.abs(a.upProb - 0.5));

// Best first: more reliable timeframes, then more timeframes, then the bigger edge.
export function rankAligned(list) {
  return [...list].sort((a, b) =>
    (b.reliableCount - a.reliableCount) || (b.total - a.total) || (b.edge - a.edge));
}

// coins: [{ pair, base }]. fetchFn(pair, tf, limit) -> candle result like api.fetchCandles. Runs `concurrency` coins at a time.
// Never throws: a coin whose data fails is simply skipped and counted in `failed`.
export async function scanAligned({ coins, tfs, fetchFn, concurrency = 3, onProgress = null, shouldStop = null }) {
  const found = [], near = [];
  let done = 0, failed = 0, idx = 0;
  const worker = async () => {
    while (idx < coins.length) {
      if (shouldStop && shouldStop()) return;
      const c = coins[idx++];
      try {
        const res = await Promise.all(tfs.map(tf => fetchFn(c.pair, tf, ALIGN_CANDLES)));
        const tfData = {};
        tfs.forEach((tf, i) => { tfData[tf] = res[i]; });
        const fc = buildMTFForecast(tfData, tfs, tfs[0]);
        const ev = evaluateAlignment(fc);
        if (ev) found.push({ pair: c.pair, base: c.base, ...ev });
        else { const nv = evaluateNearAlignment(fc); if (nv) near.push({ pair: c.pair, base: c.base, ...nv }); }
      } catch (_) { failed++; }
      done++;
      if (onProgress) onProgress({ done, total: coins.length, found: rankAligned(found), near: rankNear(near) });
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  return { rows: rankAligned(found), near: rankNear(near), scanned: done, failed, total: coins.length };
}

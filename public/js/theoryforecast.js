// Theory Forecast: a forecast + track record for each of the 11 market theories (Dow, Wyckoff, Elliott, AMT, SMC, Mean Reversion,
// Reflexivity, EMH, MPT, MSNR, Order Flow), and a "theory consensus" the main MTF forecast can use.
//
// Honest by design (same rules as forecast.js):
//  - every theory is replayed on this coin's own history with NO look-ahead (it only sees candles up to the point it is judged);
//  - the points are NON-overlapping (one per `horizon` candles), so the same price move is never counted twice;
//  - a theory only gets weight from a PROVEN edge: shrunk towards 50 %, pessimistic (Wilson lower bound), and zero when it
//    stopped working on the most recent data;
//  - a theory with no proven edge says 50 / 50, and the consensus nudge is small (THEORY_CAP) and scaled by how much edge
//    the theories have proven in total. It never replaces the main forecast, it only moves it a little.
import { THEORY_METHODS, analyzeTheory } from './theories.js';
import { wilsonInterval } from './reliability.js';

export const THEORY_CAP = 0.12;       // the consensus can move the forecast score by this much at most
const TH_WINDOW = 300;                // candles each theory sees at a point (same window live and in the replay)
const TH_HIST = 360;                  // how far back the replay looks
const TH_START = 60;                  // first candle a theory may be judged at
const TH_MIN_N = 12;                  // fewer directional past calls than this = no proven edge
const TH_SHRINK = 20;                 // pseudo-samples pulling a hit rate towards 50 %
const TH_FLOOR = 0.01;                // tiny weight so an unproven theory still counts a little in the vote
const TH_TRUST_FULL = 0.25;           // total proven edge needed for full trust in the consensus
const P_EDGE_MAX = 0.15;              // one theory alone never states more than 65 % / 35 %
const DQ = { isLive: true, isStale: false };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// +1 / -1 / 0 with a strength between 0.6 and 1 (the theory's own confidence), or null when the theory could not run.
function voteOf(res) {
  if (!res || !res.ok) return null;
  const dir = res.bias === 'Bullish' ? 1 : (res.bias === 'Bearish' ? -1 : 0);
  if (!dir) return { dir: 0, vote: 0, conf: Number(res.confidence) || 0 };
  const conf = Number(res.confidence) || 50;
  return { dir, vote: dir * (0.6 + 0.4 * clamp((conf - 50) / 40, 0, 1)), conf };
}

const windowAt = (candles, i) => candles.slice(Math.max(0, i - TH_WINDOW + 1), i + 1);

// Live votes: every theory on the latest closed candles.
export function theoryVotesNow(candles, ids = THEORY_METHODS.map(m => m.id)) {
  const out = {};
  if (!Array.isArray(candles) || candles.length < 40) return out;
  const w = windowAt(candles, candles.length - 1);
  for (const id of ids) {
    let res = null;
    try { res = analyzeTheory(id, w, DQ); } catch (_) { res = null; }
    out[id] = { res, v: voteOf(res) };
  }
  return out;
}

const cache = new Map();
const CACHE_MAX = 40;
const keyOf = (candles, horizon) => {
  const a = candles[0], z = candles[candles.length - 1];
  return `${candles.length}|${a.time}|${a.close}|${z.time}|${z.close}|${horizon}`;
};

// Walk-forward replay of every theory. Returns { id: { n, hits, acc, wilsonLow, wilsonHigh, recentN, recentAcc, decay, edge, reliable } }.
export function theoryHistory(candles, horizon = 6) {
  const out = {};
  const n = Array.isArray(candles) ? candles.length : 0;
  if (n < TH_START + horizon + 10) return out;
  const key = keyOf(candles, horizon);
  if (cache.has(key)) return cache.get(key);

  const first = Math.max(TH_START, n - 1 - horizon - TH_HIST);
  const last = n - 1 - horizon;
  const calls = {};   // id -> [{ i, dir, up }]
  for (const m of THEORY_METHODS) calls[m.id] = [];
  for (let i = first; i <= last; i += horizon) {
    const w = windowAt(candles, i);
    const up = candles[i + horizon].close > candles[i].close;
    for (const m of THEORY_METHODS) {
      let res = null;
      try { res = analyzeTheory(m.id, w, DQ); } catch (_) { res = null; }
      const v = voteOf(res);
      if (v && v.dir !== 0) calls[m.id].push({ i, dir: v.dir, up });
    }
  }
  for (const m of THEORY_METHODS) {
    const rows = calls[m.id];
    const N = rows.length;
    const hits = rows.filter(r => (r.dir > 0) === r.up).length;
    const wil = wilsonInterval(hits, N);
    const half = rows.slice(Math.floor(N / 2));
    const recentHits = half.filter(r => (r.dir > 0) === r.up).length;
    const recentAcc = half.length ? recentHits / half.length : null;
    const decay = half.length >= 8 && recentAcc != null && recentAcc < 0.5;
    const shrunk = (hits + 0.5 * TH_SHRINK) / (N + TH_SHRINK) - 0.5;
    const edge = N >= TH_MIN_N && !decay ? Math.max(0, (shrunk + Math.max(0, wil.low - 0.5)) / 2) : 0;
    out[m.id] = {
      n: N, hits, acc: N ? hits / N : null, wilsonLow: wil.low, wilsonHigh: wil.high,
      recentN: half.length, recentAcc, decay, edge,
      reliable: N >= TH_MIN_N * 2 && wil.low > 0.5 && !decay
    };
  }
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, out);
  return out;
}

// One theory's own forecast for the next `horizon` candles.
// Up probability = 50 % moved by the theory's PROVEN edge only (never more than +-15 points).
export function theoryForecast(id, candles, horizon = 6) {
  const meta = THEORY_METHODS.find(m => m.id === id);
  if (!meta) return { ok: false, reason: 'Unknown theory' };
  if (!Array.isArray(candles) || candles.length < TH_START + horizon + 10) return { ok: false, meta, reason: 'Needs more closed candles for a track record' };
  const now = theoryVotesNow(candles, [id])[id];
  const hist = theoryHistory(candles, horizon)[id];
  if (!now || !now.v || !hist) return { ok: false, meta, reason: 'Theory could not run on this data' };
  const dir = now.v.dir;
  const shift = clamp(hist.edge, 0, P_EDGE_MAX);
  const upProb = dir === 0 ? 0.5 : clamp(0.5 + dir * shift, 0.35, 0.65);
  return {
    ok: true, meta, bias: now.res.bias, dir, confidence: now.v.conf, upProb, downProb: 1 - upProb,
    samples: hist.n, accuracy: hist.acc, wilsonLow: hist.wilsonLow, wilsonHigh: hist.wilsonHigh,
    recentAccuracy: hist.recentAcc, recentSamples: hist.recentN, decay: hist.decay, edge: hist.edge, reliable: hist.reliable,
    horizon
  };
}

// Consensus of all 11 theories for one timeframe: weighted by each theory's proven edge on this coin.
export function theoryConsensus(candles, horizon = 6, cap = THEORY_CAP) {
  if (!Array.isArray(candles) || candles.length < TH_START + horizon + 10) return null;
  const now = theoryVotesNow(candles);
  const hist = theoryHistory(candles, horizon);
  const rows = [];
  let wsum = 0, vsum = 0, edgeSum = 0, bull = 0, bear = 0, neutral = 0, proven = 0;
  for (const m of THEORY_METHODS) {
    const cur = now[m.id], h = hist[m.id];
    if (!cur || !cur.v || !h) continue;
    const w = h.edge + TH_FLOOR;
    wsum += w; vsum += w * cur.v.vote; edgeSum += h.edge;
    if (cur.v.dir > 0) bull++; else if (cur.v.dir < 0) bear++; else neutral++;
    if (h.edge > 0) proven++;
    rows.push({
      id: m.id, title: m.title, short: m.short, bias: cur.res.bias, dir: cur.v.dir, confidence: cur.v.conf,
      samples: h.n, accuracy: h.acc, wilsonLow: h.wilsonLow, edge: h.edge, reliable: h.reliable, decay: h.decay
    });
  }
  if (!rows.length || wsum <= 0) return null;
  const score = clamp(vsum / wsum, -1, 1);
  const trust = clamp(edgeSum / TH_TRUST_FULL, 0.15, 1);
  const adj = clamp(cap * score * trust, -cap, cap);
  return { rows, score, trust, adj, bull, bear, neutral, proven, total: rows.length, cap };
}

// Plain-language lines for the forecast card.
export function theoryReasons(tc) {
  if (!tc) return [];
  const lines = [`Theories (11): ${tc.bull} bullish · ${tc.bear} bearish · ${tc.neutral} neutral; ${tc.proven} have a proven edge on this coin`];
  if (Math.abs(tc.adj) >= 0.005) lines.push(`Theory consensus ${tc.score > 0 ? 'bullish' : 'bearish'} (trust ${Math.round(tc.trust * 100)}%): score nudged ${tc.adj > 0 ? '+' : ''}${tc.adj.toFixed(3)}`);
  else lines.push('Theory consensus has no proven edge here, so it does not move the score');
  return lines;
}

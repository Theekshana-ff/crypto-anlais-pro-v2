import { formatPrice } from './coins.js';
// MSNR (Malaysian SNR) top-down: HTF fresh A / V / Gap levels (close prices) -> storyline -> LTF trigger.
// Closed candles only. TP1 = 1:2, TP2 = next opposite fresh HTF level, SL beyond the level / rejection wick.
export const MSNR_RR = 2;
const atrOf = (c, n = 14) => { const s = c.slice(-n); return s.reduce((t, x) => t + x.high - x.low, 0) / (s.length || 1) || 1e-9; };

// fractal swings on CLOSE prices (the "line chart")
function closeSwings(c, k = 3) {
  const H = [], L = [];
  for (let i = k; i < c.length - k; i++) {
    let hh = true, ll = true;
    for (let j = i - k; j <= i + k; j++) { if (j === i) continue; if (c[j].close >= c[i].close) hh = false; if (c[j].close <= c[i].close) ll = false; }
    if (hh) H.push({ i, p: c[i].close });
    if (ll) L.push({ i, p: c[i].close });
  }
  return { H, L };
}
function wickSwings(c, k = 2) {
  const H = [], L = [];
  for (let i = k; i < c.length - k; i++) {
    let hh = true, ll = true;
    for (let j = i - k; j <= i + k; j++) { if (j === i) continue; if (c[j].high >= c[i].high) hh = false; if (c[j].low <= c[i].low) ll = false; }
    if (hh) H.push({ i, p: c[i].high });
    if (ll) L.push({ i, p: c[i].low });
  }
  return { H, L };
}
// HH/HL = 1, LH/LL = -1, else 0
export function trendOf(c) {
  const { H, L } = wickSwings(c, 3), [h1, h2] = H.slice(-2), [l1, l2] = L.slice(-2);
  if (h2 && l2) { if (h2.p > h1.p && l2.p > l1.p) return 1; if (h2.p < h1.p && l2.p < l1.p) return -1; }
  return 0;
}

// fresh levels: A (peak close = resistance), V (valley close = support), Gap (candle gap close)
export function msnrLevels(c, atr, win = 300) {
  const n = c.length, s0 = Math.max(0, n - win), w = c.slice(s0), out = [];
  const { H, L } = closeSwings(w, 3);
  const tests = (i, p) => w.slice(i + 1).filter(y => y.high >= p - atr * .1 && y.low <= p + atr * .1).length;
  H.forEach(s => { if (!w.slice(s.i + 1).some(y => y.close > s.p)) out.push({ t: 'A', side: 'A', p: s.p, i: s.i + s0, tests: tests(s.i, s.p) }); });
  L.forEach(s => { if (!w.slice(s.i + 1).some(y => y.close < s.p)) out.push({ t: 'V', side: 'V', p: s.p, i: s.i + s0, tests: tests(s.i, s.p) }); });
  for (let i = 1; i < w.length; i++) {
    const a = w[i - 1], b = w[i];
    if (b.low - a.high > atr * .2) { const p = a.close; if (!w.slice(i).some(y => y.close < p)) out.push({ t: 'Gap', side: 'V', p, i: i - 1 + s0, tests: 0 }); }
    else if (a.low - b.high > atr * .2) { const p = a.close; if (!w.slice(i).some(y => y.close > p)) out.push({ t: 'Gap', side: 'A', p, i: i - 1 + s0, tests: 0 }); }
  }
  out.sort((x, y) => x.p - y.p || (x.t === 'Gap') - (y.t === 'Gap'));
  const keep = []; out.forEach(l => { const q = keep.at(-1); if (!q || Math.abs(l.p - q.p) > atr * .15) keep.push(l); });
  return keep;
}

const overlap = (a, b, c2, d2) => a <= d2 && b >= c2;

/** data: candle arrays in tfs order (highest first, entry timeframe last), closed candles only. */
export function msnrTD(data, tfs, live) {
  const N = data.length, H = data[0], M = data[N > 2 ? N - 2 : 0], L = data[N - 1];
  const price = live ?? L[L.length - 1].close, aH = atrOf(H), aM = atrOf(M), aL = atrOf(L);
  const steps = []; const step = (ok, t, why) => steps.push({ ok: !!ok, t, why: why || '' });
  const res = { ok: false, d: 0, steps, status: 'WAIT', reason: '', price, role: { htf: 0, mtf: N > 2 ? N - 2 : 0, ltf: N - 1 } };
  const f = formatPrice;

  // 1. fresh levels on the HTF
  const lv = msnrLevels(H, aH); res.levels = lv;
  step(lv.length, 'HTF fresh level (A / V / Gap)', lv.length ? `${lv.filter(l => l.t === 'A').length} A · ${lv.filter(l => l.t === 'V').length} V · ${lv.filter(l => l.t === 'Gap').length} Gap` : 'fresh level නැහැ');
  if (!lv.length) { res.reason = 'Fresh level නැහැ.'; return res; }

  // 2. storyline: trend + nearest fresh levels
  const tH = trendOf(H), tM = trendOf(M), trend = tH || tM;
  const above = lv.filter(l => l.side === 'A' && l.p > price).sort((a, b) => a.p - b.p), below = lv.filter(l => l.side === 'V' && l.p < price).sort((a, b) => b.p - a.p);
  res.trend = trend; res.near = { A: above[0] || null, V: below[0] || null };
  step(trend !== 0, 'Storyline / trend', `${tfs[0]} ${tH > 0 ? 'HH/HL' : tH < 0 ? 'LH/LL' : '—'} · ${tfs[N > 2 ? N - 2 : 0]} ${tM > 0 ? 'HH/HL' : tM < 0 ? 'LH/LL' : '—'} · A↑ ${above[0] ? f(above[0].p) : '-'} · V↓ ${below[0] ? f(below[0].p) : '-'}`);

  // 3. level to trade: nearest fresh level in trend direction (counter-trend only if nothing else)
  let sel = null;
  if (trend > 0) sel = below[0] || null; else if (trend < 0) sel = above[0] || null;
  let counter = false;
  if (!sel) { const c2 = [below[0], above[0]].filter(Boolean).sort((a, b) => Math.abs(a.p - price) - Math.abs(b.p - price))[0]; if (c2) { sel = c2; counter = trend !== 0; } }
  if (!sel) { step(false, 'Trade level', 'ළඟම fresh level නැහැ'); res.reason = 'Trade කරන්න level එකක් නැහැ.'; return res; }
  const d = sel.side === 'V' ? 1 : -1; counter = trend !== 0 && d !== trend; res.d = d; res.sel = sel; res.counter = counter;
  step(true, 'Trade level', `${sel.t === 'Gap' ? 'Gap' : sel.t + '-level'} ${f(sel.p)} · ${d > 0 ? 'Buy' : 'Sell'} · ${counter ? 'COUNTER trend (confirmation 2ක් ඕන)' : 'trend එක්ක'}`);

  // 4. price reaches the level (LTF), level still fresh
  const buf = Math.max(aM * .25, aL * .5), lo = sel.p - buf, hi = sel.p + buf, lw = Math.min(L.length, 160), base = L.length - lw;
  const inz = i => overlap(L[i].low, L[i].high, lo, hi);
  let lastIn = -1, enter = -1;
  for (let i = L.length - 1; i >= base; i--) if (inz(i)) { lastIn = i; break; }
  if (lastIn >= 0) { enter = lastIn; let gap = 0; for (let i = lastIn - 1; i >= base && gap <= 12; i--) { if (inz(i)) { enter = i; gap = 0; } else gap++; } }
  const broken = enter >= 0 && L.slice(enter).some(y => (y.close - sel.p) * d < -buf * .5);
  res.ltf = { enter, buf, lo, hi, triggers: [] };
  step(enter >= 0 && !broken, 'Price level එකට ආවා', enter < 0 ? 'තවම level එකට ආවේ නැහැ' : broken ? 'level එක close වෙලා කැඩුණා (fresh නැහැ)' : 'zone එක touch වුණා');
  if (enter < 0) { res.reason = `Price ${f(sel.p)} level එකට එනකම් බලා ඉන්න.`; return res; }
  if (broken) { res.reason = 'Level එක කැඩුණා. Setup අවලංගුයි.'; return res; }

  // 5. LTF trigger after the touch: rejection wick, engulfing, structure break (CHoCH/BOS) near the level
  const tr = [];
  for (let i = L.length - 1; i >= enter; i--) {
    const x = L[i], body = Math.abs(x.close - x.open) || 1e-12, wick = d > 0 ? Math.min(x.open, x.close) - x.low : x.high - Math.max(x.open, x.close);
    const near = inz(i), back = (x.close - sel.p) * d >= 0;
    if (near && back && wick >= body * 2 && wick >= aL * .4) { tr.push({ t: 'Rejection wick', i, p: d > 0 ? x.low : x.high }); break; }
  }
  for (let i = L.length - 1; i > enter; i--) {
    const x = L[i], pv = L[i - 1];
    if ((x.close - x.open) * d > 0 && (pv.close - pv.open) * d < 0 && (d > 0 ? x.close > pv.open && x.open <= pv.close : x.close < pv.open && x.open >= pv.close) && (inz(i) || inz(i - 1))) { tr.push({ t: 'Engulfing', i, p: d > 0 ? Math.min(x.low, pv.low) : Math.max(x.high, pv.high) }); break; }
  }
  let ext = enter; for (let i = enter; i < L.length; i++) if (d > 0 ? L[i].low <= L[ext].low : L[i].high >= L[ext].high) ext = i;
  const { H: wH, L: wL } = wickSwings(L, 2), opp = d > 0 ? wH : wL, pre = opp.filter(q => q.i < ext).pop();
  let struct = null;
  if (pre) for (let i = ext + 1; i < L.length; i++) if ((L[i].close - pre.p) * d > 0) { struct = { t: 'CHoCH/BOS', i, p: pre.p, from: pre.i }; break; }
  if (struct) tr.push(struct);
  res.ltf.triggers = tr; res.ltf.ext = ext;
  const need = counter ? 2 : 1, okT = tr.length >= need && (!counter || !!struct);
  step(okT, 'Entry trigger', tr.length ? tr.map(x => x.t).join(' + ') + (counter && !struct ? ' (CHoCH/BOS ඕන)' : tr.length < need ? ` (${need}ක් ඕන)` : '') : 'rejection / engulfing / CHoCH තවම නැහැ');
  if (!okT) { res.reason = counter ? 'Counter-trend: rejection/engulfing + CHoCH/BOS දෙකම එනකම් බලා ඉන්න.' : 'Confirmation candle එකක් එනකම් බලා ඉන්න.'; return res; }

  // 6. entry (confirmation close, or break & retest of the broken swing), SL beyond level / wick
  const conf = Math.max(...tr.map(x => x.i)), edge = struct ? struct.p : L[conf].close;
  const e = d > 0 ? Math.min(edge, price) : Math.max(edge, price), limit = (price - edge) * d > 0;
  const wickX = d > 0 ? Math.min(...L.slice(enter).map(x => x.low)) : Math.max(...L.slice(enter).map(x => x.high));
  const baseSl = d > 0 ? Math.min(sel.p, wickX) : Math.max(sel.p, wickX);
  let sl = baseSl - d * Math.max(aL * .25, e * .0004);
  const wrongSide = (e - sl) * d <= 0; // entry already beyond the level / wick: setup is dead
  if (wrongSide || Math.abs(e - sl) < aL * .6) sl = e - d * aL * .6;
  const risk = Math.abs(e - sl), tp1 = e + d * 2 * risk;

  // 7. TP2 = next opposite fresh HTF level, RR to it must be >= 1:2
  const oppL = lv.filter(l => l.side !== sel.side && (l.p - e) * d > 0).sort((a, b) => (a.p - b.p) * d), nx = oppL[0] || null;
  const tp2 = nx ? nx.p : e + d * 3 * risk, rr2 = Math.abs(tp2 - e) / risk, dead = wrongSide || (price - sl) * d <= 0 || (price - tp1) * d >= 0;
  const rrOk = rr2 >= MSNR_RR && !dead;
  step(rrOk, `R:R 1:${MSNR_RR} + TP2 level`, dead ? 'Price SL / TP1 පහු කළා' : nx ? `TP2 ${nx.t} ${f(nx.p)} = 1:${rr2.toFixed(1)}${rr2 < MSNR_RR ? ' (level එක ළඟයි)' : ''}` : 'opposite level නැහැ, TP2 = 1:3');
  res.plan = { d, e, sl, tp1, tp2, rr1: 2, rr2, limit, be: true, tp1t: '1:2 RR', tp2t: nx ? nx.t + '-level' : '3R', valid: rrOk };
  res.ok = rrOk; res.status = rrOk ? (limit ? 'LIMIT' : 'ENTER') : 'NO TRADE';
  res.reason = rrOk ? (struct && limit ? 'Break & retest: limit එක broken level එකට දාන්න.' : limit ? 'Limit order එක confirmation candle close එකට.' : 'Price දැනටමත් entry zone එකේ.') : dead ? 'Setup අවලංගුයි (price move වෙලා).' : 'Opposite fresh level එක ළඟයි, R:R 1:2 වඩා අඩුයි.';
  return res;
}

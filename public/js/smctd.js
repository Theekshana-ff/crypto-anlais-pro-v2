import { formatPrice } from './coins.js';
import { killZoneList } from './datetime.js';
// SMC Top-Down (HTF bias -> MTF POI -> LTF entry). Pure functions, closed candles only.
// Rules follow the written method: BOS/CHoCH bias, 50% dealing range (discount/premium),
// OB/FVG POI, liquidity sweep, LTF CHoCH, limit at OB/FVG, SL beyond the sweep, TP1 near liquidity,
// TP2 HTF liquidity, trade only when TP2 gives at least 1:3.
export const MIN_RR = 3;
const FAR_RR = 12, CAP_RR = 6, MAX_AGE = 60;
const DAY = 86400000;

const atrOf = (c, n = 14) => { const s = c.slice(-n); return s.reduce((t, x) => t + x.high - x.low, 0) / (s.length || 1) || 1e-9; };

// confirmed fractal swings (k candles each side)
export function swings(c, k = 3) {
  const H = [], L = [];
  for (let i = k; i < c.length - k; i++) {
    let hh = true, ll = true;
    for (let j = i - k; j <= i + k; j++) {
      if (j === i) continue;
      if (c[j].high >= c[i].high) hh = false;
      if (c[j].low <= c[i].low) ll = false;
    }
    if (hh) H.push({ i, p: c[i].high });
    if (ll) L.push({ i, p: c[i].low });
  }
  return { H, L };
}

// walk the candles: close through the last swing = BOS (same way) or CHoCH (against the trend)
export function structure(c, k = 3) {
  const { H, L } = swings(c, k), ev = [];
  let trend = 0, hi = null, lo = null, hiUsed = true, loUsed = true;
  for (let i = 0; i < c.length; i++) {
    const ch = H.find(s => s.i + k === i), cl = L.find(s => s.i + k === i);
    if (ch) { hi = ch; hiUsed = false; }
    if (cl) { lo = cl; loUsed = false; }
    if (hi && !hiUsed && c[i].close > hi.p) {
      ev.push({ i, p: hi.p, from: hi.i, d: 1, type: trend < 0 ? 'CHoCH' : 'BOS' }); trend = 1; hiUsed = true;
    } else if (lo && !loUsed && c[i].close < lo.p) {
      ev.push({ i, p: lo.p, from: lo.i, d: -1, type: trend > 0 ? 'CHoCH' : 'BOS' }); trend = -1; loUsed = true;
    }
  }
  return { trend, ev, H, L };
}

// dealing range = last impulse leg (swing low -> swing high for bull, swing high -> swing low for bear)
function dealingRange(c, d, win = 90) {
  const n = c.length, s0 = Math.max(0, n - win), w = c.slice(s0);
  if (d > 0) {
    let hi = -Infinity, hiI = 0; w.forEach((x, j) => { if (x.high >= hi) { hi = x.high; hiI = j; } });
    let lo = Infinity, loI = 0; w.slice(0, hiI + 1).forEach((x, j) => { if (x.low <= lo) { lo = x.low; loI = j; } });
    if (hiI === loI) return null;
    return { hi, lo, hiI: s0 + hiI, loI: s0 + loI, eq: (hi + lo) / 2 };
  }
  let lo = Infinity, loI = 0; w.forEach((x, j) => { if (x.low <= lo) { lo = x.low; loI = j; } });
  let hi = -Infinity, hiI = 0; w.slice(0, loI + 1).forEach((x, j) => { if (x.high >= hi) { hi = x.high; hiI = j; } });
  if (hiI === loI) return null;
  return { hi, lo, hiI: s0 + hiI, loI: s0 + loI, eq: (hi + lo) / 2 };
}

// Order blocks aligned with d (last opposite candle before a displacement), not yet mitigated
export function orderBlocks(c, d, atr) {
  const out = [], n = c.length;
  for (let i = n - 4; i > Math.max(0, n - 160); i--) {
    const x = c[i];
    if ((x.close - x.open) * d >= 0) continue;
    const disp = (c[i + 3] ? c[i + 3].close : c[n - 1].close) - (d > 0 ? x.high : x.low);
    if (disp * d < atr * 1.2) continue;
    if (c.slice(i + 1).some(y => d > 0 ? y.close < x.low : y.close > x.high)) continue;
    out.push({ kind: 'OB', i, lo: x.low, hi: x.high, d });
  }
  return out;
}

// unfilled FVGs aligned with d
export function fvgs(c, d, atr, win = 140) {
  const out = [], n = c.length;
  for (let i = Math.max(1, n - win); i < n - 1; i++) {
    const a = c[i - 1], b = c[i + 1];
    let z = null;
    if (d > 0 && b.low > a.high && b.low - a.high > atr * .15) z = { kind: 'FVG', i: i - 1, lo: a.high, hi: b.low, d };
    if (d < 0 && b.high < a.low && a.low - b.high > atr * .15) z = { kind: 'FVG', i: i - 1, lo: b.high, hi: a.low, d };
    if (!z) continue;
    if (c.slice(i + 2).some(y => d > 0 ? y.low <= z.lo : y.high >= z.hi)) continue; // filled
    out.push(z);
  }
  return out;
}

// liquidity pools: equal highs / lows + previous day high / low
export function liquidity(c, atr, tol = .25) {
  const { H, L } = swings(c, 2), n = c.length, out = [];
  const eq = (S, t) => { for (let a = 0; a < S.length; a++) for (let b = a + 1; b < S.length; b++) {
    if (Math.abs(S[a].p - S[b].p) <= atr * tol) { const p = Math.max(S[a].p, S[b].p) * (t === 'EQH' ? 1 : 0) + Math.min(S[a].p, S[b].p) * (t === 'EQL' ? 1 : 0);
      if (!c.slice(S[b].i + 1).some(y => t === 'EQH' ? y.high > p : y.low < p)) out.push({ p, t, i: S[a].i }); } } };
  eq(H.slice(-12), 'EQH'); eq(L.slice(-12), 'EQL');
  // candles carry their OPEN time, so "today" is taken from the last close (last + step); the previous day counts only when it is fully loaded
  const step = n > 1 ? c[n - 1].time - c[n - 2].time : 0, d0 = Math.floor((c[n - 1].time + step) / DAY) * DAY, prev = c.filter(x => x.time >= d0 - DAY && x.time < d0);
  if (prev.length && c[0].time <= d0 - DAY) {
    const ph = Math.max(...prev.map(x => x.high)), pl = Math.min(...prev.map(x => x.low));
    if (!c.filter(x => x.time >= d0).some(y => y.high > ph)) out.push({ p: ph, t: 'PDH', i: n - 1 });
    if (!c.filter(x => x.time >= d0).some(y => y.low < pl)) out.push({ p: pl, t: 'PDL', i: n - 1 });
  }
  H.forEach(s => { if (!c.slice(s.i + 1).some(y => y.high > s.p)) out.push({ p: s.p, t: 'SwH', i: s.i }); });
  L.forEach(s => { if (!c.slice(s.i + 1).some(y => y.low < s.p)) out.push({ p: s.p, t: 'SwL', i: s.i }); });
  return out;
}

const overlap = (a, b) => a.lo <= b.hi && a.hi >= b.lo;

/**
 * data: candle arrays in the order of tfs (highest first, entry timeframe last), closed candles only.
 * returns { ok, d, steps[], status, reason, htf, mtf, ltf, plan }
 */
export function smcTopDown(data, tfs, live) {
  const N = data.length, H = data[0], M = data[N > 2 ? N - 2 : 0], L = data[N - 1];
  const price = live ?? L[L.length - 1].close;
  const aH = atrOf(H), aM = atrOf(M), aL = atrOf(L);
  const steps = []; const step = (ok, t, why) => steps.push({ ok: !!ok, t, why: why || '' });
  const res = { ok: false, d: 0, steps, status: 'WAIT', reason: '', price, role: { htf: 0, mtf: N > 2 ? N - 2 : 0, ltf: N - 1 } };

  // 1. HTF bias
  const st = structure(H, 3), d = st.trend, last = st.ev.at(-1);
  res.d = d; res.htf = { trend: d, ev: st.ev.slice(-3), last, H: st.H, L: st.L };
  step(d !== 0, 'HTF bias (BOS/CHoCH)', d ? `${tfs[0]} ${d > 0 ? 'Bullish' : 'Bearish'} · ${last.type} ${formatPrice(last.p)}` : 'structure පැහැදිලි නැහැ');
  if (!d) { res.reason = 'HTF bias නැහැ. බලා ඉන්න.'; return res; }

  // 2. dealing range, premium / discount
  const rg = dealingRange(H, d); res.htf.range = rg;
  const zoneOk = !!rg && (d > 0 ? price < rg.eq : price > rg.eq);
  step(rg && zoneOk, d > 0 ? 'Price Discount (50% යට)' : 'Price Premium (50% උඩ)',
    rg ? `EQ ${formatPrice(rg.eq)} · price ${price < rg.eq ? 'Discount' : 'Premium'}` : 'range හොයාගන්න බැහැ');

  // 3. MTF POI (OB / FVG) in the right half of the range
  const obs = orderBlocks(M, d, aM), fv = fvgs(M, d, aM);
  const half = z => !rg || (d > 0 ? (z.lo + z.hi) / 2 < rg.eq : (z.lo + z.hi) / 2 > rg.eq);
  let pois = [...obs, ...fv].filter(half).map(z => ({ ...z, conf: [...obs, ...fv].some(o => o !== z && o.kind !== z.kind && overlap(o, z)) }));
  pois = pois.filter(z => d > 0 ? z.hi < price + aM * 2 : z.lo > price - aM * 2);
  pois.sort((a, b) => (b.conf - a.conf) || (Math.abs((a.lo + a.hi) / 2 - price) - Math.abs((b.lo + b.hi) / 2 - price)));
  const nearest = pois.slice().sort((a, b) => Math.abs((a.lo + a.hi) / 2 - price) - Math.abs((b.lo + b.hi) / 2 - price))[0];
  const poi = nearest && nearest.conf ? nearest : (pois[0] || nearest);
  res.mtf = { poi, liq: liquidity(M, aM) };
  step(poi, 'MTF POI (OB/FVG)', poi ? `${poi.kind}${poi.conf ? '+' : ''} ${formatPrice(poi.lo)} – ${formatPrice(poi.hi)}` : `${d > 0 ? 'Discount' : 'Premium'} එකේ OB/FVG නැහැ`);
  if (!poi) { res.reason = 'ගැළපෙන POI නැහැ.'; return res; }

  // 4. price reached the POI (on LTF)
  const lw = Math.min(L.length, 200), base = L.length - lw;
  const inz = i => L[i].low <= poi.hi && L[i].high >= poi.lo;
  let enter = -1, lastIn = -1;
  for (let i = L.length - 1; i >= base; i--) if (inz(i)) { lastIn = i; break; }
  if (lastIn >= 0) { // start of the most recent visit (gaps of up to 12 candles stay in the same visit)
    enter = lastIn; let gap = 0;
    for (let i = lastIn - 1; i >= base && gap <= 12; i--) { if (inz(i)) { enter = i; gap = 0; } else gap++; }
  }
  step(enter >= 0, 'Price POI එකට ආවා', enter >= 0 ? 'zone එක touch වුණා' : 'තවම POI එකට ආවේ නැහැ');
  res.ltf = { enter, poi };
  if (enter < 0) { res.reason = 'Price POI එකට එනකම් බලා ඉන්න.'; return res; }

  // 5. LTF liquidity sweep inside / at the POI
  const { H: lH, L: lL } = swings(L, 2), piv = d > 0 ? lL : lH;
  let sweep = null;
  for (let i = Math.max(enter - 3, base + 3); i < L.length; i++) {
    const p = piv.filter(q => q.i + 2 <= i - 1 && q.i < i).pop();
    if (!p || L.slice(p.i + 1, i).some(y => (y.close - p.p) * d < 0)) continue;   // already closed through: broken, not swept
    const hit = d > 0 ? L[i].low < p.p && L[i].close > p.p : L[i].high > p.p && L[i].close < p.p;
    if (hit) sweep = { i, level: p.p, p: d > 0 ? L[i].low : L[i].high, from: p.i };
  }
  step(sweep, 'Liquidity sweep', sweep ? `${formatPrice(sweep.level)} sweep වුණා` : 'sweep එකක් තවම නැහැ');
  res.ltf.sweep = sweep;
  if (!sweep) { res.reason = 'POI එකේ liquidity sweep එකක් එනකම් බලා ඉන්න.'; return res; }

  // 6. LTF CHoCH against the sweep move (in bias direction)
  const opp = d > 0 ? lH : lL, before = opp.filter(q => q.i < sweep.i).pop();
  let choch = null;
  if (before) for (let i = sweep.i + 1; i < L.length; i++) if ((L[i].close - before.p) * d > 0) { choch = { i, p: before.p, from: before.i }; break; }
  // SL anchor = true extreme of the sweep move up to the CHoCH (candles after the CHoCH must not take it out)
  const seg = L.slice(sweep.i, (choch ? choch.i : L.length - 1) + 1);
  sweep.p = d > 0 ? Math.min(...seg.map(x => x.low)) : Math.max(...seg.map(x => x.high));
  const swept = !!choch && L.slice(choch.i + 1).some(y => d > 0 ? y.low < sweep.p : y.high > sweep.p);
  step(choch && !swept, 'LTF CHoCH', choch ? (swept ? 'CHoCH එකෙන් පස්සේ sweep extreme එක කැඩුණා (structure invalid)' : `${formatPrice(choch.p)} break වුණා`) : `CHoCH ${before ? formatPrice(before.p) : ''} තවම නැහැ`);
  res.ltf.choch = choch;
  if (!choch) { res.reason = 'LTF CHoCH එකක් එනකම් බලා ඉන්න.'; return res; }
  if (swept) { res.status = 'NO TRADE'; res.reason = 'CHoCH එකෙන් පස්සේ sweep එකේ extreme එක කැඩුණා. Setup අවලංගුයි.'; return res; }

  // 6b. the CHoCH must be a real impulse (displacement): imbalance (FVG) or a strong body
  const leg = L.slice(sweep.i, choch.i + 1), bodyMax = Math.max(...leg.map(x => Math.abs(x.close - x.open)));
  let legFvg = false;
  for (let i = Math.max(sweep.i, 1); i < choch.i; i++) { const a = L[i - 1], b = L[i + 1]; if (d > 0 ? b.low > a.high : b.high < a.low) legFvg = true; }
  const disp = legFvg || bodyMax >= aL * 1.2;
  step(disp, 'Displacement (ශක්තිමත් impulse)', disp ? `${legFvg ? 'FVG' : ''}${legFvg && bodyMax >= aL * 1.2 ? ' + ' : ''}${bodyMax >= aL * 1.2 ? 'ලොකු body ' + (bodyMax / aL).toFixed(1) + ' ATR' : ''}` : 'CHoCH එක දුර්වලයි (FVG / ලොකු body නැහැ)');
  if (!disp) { res.reason = 'CHoCH එකේ displacement නැහැ, දුර්වල break එකක්.'; return res; }

  // 7. entry zone from the CHoCH leg: OB = ORIGIN opposite candle of the leg (most extreme), or FVG
  let ob = null, fz = null;
  for (let i = sweep.i; i < choch.i; i++) if ((L[i].close - L[i].open) * d < 0 && (!ob || (d > 0 ? L[i].low < ob.lo : L[i].high > ob.hi))) ob = { kind: 'OB', i, lo: L[i].low, hi: L[i].high };
  for (let i = Math.max(sweep.i, 1); i < choch.i; i++) { const a = L[i - 1], b = L[i + 1]; if (!b) continue;
    if (d > 0 && b.low > a.high) fz = { kind: 'FVG', i: i - 1, lo: a.high, hi: b.low };
    if (d < 0 && b.high < a.low) fz = { kind: 'FVG', i: i - 1, lo: b.high, hi: a.low }; }
  const cand = [ob, fz].filter(Boolean);
  step(cand.length, 'Entry OB / FVG', cand.length ? cand.map(z => `${z.kind} ${formatPrice(z.lo)} – ${formatPrice(z.hi)}`).join(' · ') : 'OB/FVG නැහැ');
  if (!cand.length) { res.reason = 'CHoCH leg එකේ OB/FVG නැහැ.'; return res; }
  const both = ob && fz && overlap(ob, fz) ? { kind: 'OB+FVG', lo: Math.max(ob.lo, fz.lo), hi: Math.min(ob.hi, fz.hi), i: Math.min(ob.i, fz.i) } : null;
  const zone = both || ob || fz, edge = d > 0 ? zone.hi : zone.lo;
  const e = d > 0 ? Math.min(edge, price) : Math.max(edge, price), limit = (price - edge) * d > 0;
  res.ltf.zone = zone; res.ltf.ob = ob; res.ltf.fvg = fz;

  // 7b. freshness: the zone must not have been tapped already (entry would be gone) and the setup must be recent
  const tapIdx = L.findIndex((y, i) => i > choch.i && (d > 0 ? y.low <= edge : y.high >= edge));
  const triggered = tapIdx >= 0 && limit, age = L.length - 1 - choch.i, stale = age > MAX_AGE, fresh = !triggered && !stale;
  step(fresh, 'Setup fresh (zone එක තවම touch වෙලා නැහැ)', triggered ? 'Zone එක දැනටමත් touch වෙලා, entry එක යන්න ඇති' : stale ? `CHoCH වෙලා candle ${age}ක් ගතවෙලා (පරණයි)` : `CHoCH වෙලා candle ${age}ක්`);

  // 8. SL beyond the sweep (+ buffer, not tighter than 0.6 ATR), TP1 near liquidity, TP2 HTF liquidity, RR >= 1:3
  let sl = sweep.p - d * Math.max(aL * .25, e * .0004);
  if (Math.abs(e - sl) < aL * .6) sl = e - d * aL * .6;
  const risk = Math.abs(e - sl);
  const pool = [...liquidity(L, aL), ...res.mtf.liq].filter(q => (q.p - e) * d > 0).sort((a, b) => (a.p - b.p) * d);
  const tp1p = pool.find(q => Math.abs(q.p - e) >= risk * 1.0);
  const tp1 = tp1p ? tp1p.p : e + d * 2 * risk;
  const major = [];
  if (rg) major.push({ p: d > 0 ? rg.hi : rg.lo, t: 'HTF range ' + (d > 0 ? 'High' : 'Low') });
  (d > 0 ? st.H : st.L).forEach(s => { if (!H.slice(s.i + 1).some(y => d > 0 ? y.high > s.p : y.low < s.p)) major.push({ p: s.p, t: 'HTF ' + (d > 0 ? 'High' : 'Low') }); });
  const tp2c = major.filter(q => (q.p - tp1) * d > 0).sort((a, b) => (a.p - b.p) * d);
  const tp2p = tp2c.find(q => Math.abs(q.p - e) / risk >= MIN_RR) || tp2c.at(-1); let tp2 = tp2p ? tp2p.p : null;
  const rr1 = Math.abs(tp1 - e) / risk; let rr2 = tp2 == null ? 0 : Math.abs(tp2 - e) / risk, far = null;
  // HTF target absurdly far (e.g. 1:50): price will hit the SL long before it. Use a reachable TP2 and keep the far level as info.
  if (tp2 != null && rr2 > FAR_RR) { far = { p: tp2, rr: rr2, t: tp2p.t }; const cr = Math.max(CAP_RR, rr1 + 1); tp2 = e + d * cr * risk; rr2 = cr; }
  const dead = (price - sl) * d <= 0 || (price - tp1) * d >= 0;
  const rrOk = tp2 != null && rr2 >= MIN_RR && !dead;
  step(rrOk, `R:R අවම 1:${MIN_RR}`, dead ? 'Price SL / TP1 පහු කළා (setup අවලංගුයි)' : tp2 == null ? 'HTF liquidity target නැහැ' : `TP2 = 1:${rr2.toFixed(1)}${rr2 < MIN_RR ? ' (මදි)' : ''}`);

  // 9. quality score (A / B / C). A trade needs grade B or better.
  const items = []; let score = 30;
  const add = (pts, ok, t) => { if (ok) { score += pts; items.push('✓ ' + t); } else items.push('✗ ' + t); };
  const cut = L[sweep.i].time, preL = liquidity(L.slice(0, sweep.i), aL), preM = liquidity(M.filter(x => x.time < cut), aM), tol = Math.max(aL * .35, aM * .2);
  const strongT = d > 0 ? ['EQL', 'PDL'] : ['EQH', 'PDH'];
  const near = q => Math.abs(q.p - sweep.level) <= tol;
  const strong = [...preL, ...preM].some(q => strongT.includes(q.t) && near(q)), swing = [...preL, ...preM].some(q => (q.t === 'SwL' || q.t === 'SwH') && near(q));
  if (strong) { score += 15; items.push('✓ Sweep එක EQH/EQL / PDH/PDL liquidity එකක්'); } else if (swing) { score += 8; items.push('✓ Sweep එක swing liquidity එකක්'); } else items.push('✗ Sweep එක දුර්වල liquidity එකක්');
  add(10, !!poi.conf, 'MTF POI: OB + FVG confluence');
  add(10, legFvg || bodyMax >= aL * 1.5, 'ශක්තිමත් displacement');
  add(5, !!both, 'Entry zone: OB + FVG overlap');
  const hr = new Date(L[L.length - 1].time).getUTCHours(), kz = killZoneList(new Date(L[L.length - 1].time)).slice(1).some(([, a, b]) => hr >= a && hr < b);
  add(10, kz, 'London / NY kill zone');
  add(10, structure(M, 3).trend === d, `${N > 2 ? 'MTF' : 'HTF'} structure bias එකට ගැළපෙනවා`);
  add(10, rr2 >= 5, 'TP2 R:R 1:5+');
  score = Math.min(100, score);
  const grade = score >= 75 ? 'A' : score >= 60 ? 'B' : 'C';
  res.quality = { score, grade, items };
  const valid = rrOk && fresh;
  res.plan = { d, e, sl, tp1, tp2, rr1, rr2, limit, tp1t: tp1p ? tp1p.t : '2R', tp2t: far ? `${far.rr.toFixed(0)}R ${far.t} ගොඩක් ඈතයි, TP2 = ${rr2.toFixed(1)}R` : tp2p ? tp2p.t : '', far, valid };
  res.ok = valid && grade !== 'C'; res.status = res.ok ? (limit ? 'LIMIT' : 'ENTER') : valid ? 'LOW QUALITY' : 'NO TRADE';
  res.reason = res.ok ? (limit ? 'Limit order එක OB/FVG edge එකට දාන්න.' : 'Price දැනටමත් zone එක ඇතුළේ.') : valid ? `Quality ${grade} (${score}/100), trade නොකරන්න. Confluence වැඩි setup එකක් බලන්න.` : dead ? 'Setup අවලංගුයි.' : !fresh ? 'Setup එක පරණයි / zone එක දැනටමත් touch වෙලා.' : `R:R 1:${MIN_RR} වඩා අඩුයි, trade එක නැහැ.`;
  return res;
}

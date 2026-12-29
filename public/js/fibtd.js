// Fibonacci multi-timeframe top-down (retracement) engine.
// 1) HTF trend -> 2) HTF swing leg + 38.2 / 50 / 61.8 (golden 50-61.8) / 78.6 -> 3) price in the zone
// 4) lower-TF swing Fib that overlaps the HTF golden zone = confluence -> 5) LTF trigger
// (engulfing / pin bar / minor structure break) -> SL beyond HTF 78.6% -> TP prior swing, 127.2%, 161.8%.
// Closed candles only. Entry comes only from a Fibonacci level.
import { formatPrice } from './coins.js';
import { trendOf } from './msnrtd.js';
export const FIB_RR = 2;
export const FIB_RET = [0.382, 0.5, 0.618, 0.786];
export const FIB_EXT = [1.272, 1.618];
const atrOf = (c, n = 14) => { const s = c.slice(-n); return s.reduce((t, x) => t + x.high - x.low, 0) / (s.length || 1) || 1e-9; };

function swings(c, k = 2) {
  const H = [], L = [];
  for (let i = k; i < c.length - k; i++) {
    let hh = true, ll = true;
    for (let j = i - k; j <= i + k; j++) { if (j === i) continue; if (c[j].high >= c[i].high) hh = false; if (c[j].low <= c[i].low) ll = false; }
    if (hh) H.push({ i, p: c[i].high });
    if (ll) L.push({ i, p: c[i].low });
  }
  return { H, L };
}

// d>0: swing low -> swing high (uptrend leg). d<0: swing high -> swing low. Largest unbroken leg in the window.
export function legOf(c, d, atr, win, minAtr, k) {
  const n = c.length, s0 = Math.max(0, n - win), { H, L } = swings(c, k); let best = null;
  const piv = d > 0 ? L : H;
  for (const p of piv) {
    if (p.i < s0) continue;
    const after = c.slice(p.i + 1);
    if (!after.length) continue;
    if (after.some(y => d > 0 ? y.close < p.p : y.close > p.p)) continue; // leg already broken
    let bi = 0, bp = d > 0 ? after[0].high : after[0].low;
    after.forEach((y, j) => { if (d > 0 ? y.high > bp : y.low < bp) { bp = d > 0 ? y.high : y.low; bi = j; } });
    const range = Math.abs(bp - p.p);
    if (!(range >= minAtr * atr)) continue;
    if (!best || range > best.range) best = { d, a: { i: p.i, p: p.p }, b: { i: p.i + 1 + bi, p: bp }, range };
  }
  if (best) { best.lo = d > 0 ? best.a.p : best.b.p; best.hi = d > 0 ? best.b.p : best.a.p; }
  return best;
}
export const retrP = (g, r) => g.b.p - g.d * r * g.range;      // retracement price
export const extP = (g, e) => g.a.p + g.d * e * g.range;       // extension / projection price
export const retrOf = (g, p) => (g.b.p - p) * g.d / g.range;   // 0 = swing extreme, 1 = swing start

function triggers(L, d, band, tol) {
  const n = L.length, out = [], { H, L: Lw } = swings(L, 2), piv = d > 0 ? H : Lw;
  for (let idx = Math.max(2, n - 3); idx < n; idx++) {
    const c = L[idx], pr = L[idx - 1];
    let touched = false;
    for (let j = Math.max(0, idx - 8); j <= idx; j++) if (L[j].low <= band.hi + tol && L[j].high >= band.lo - tol) touched = true;
    if (!touched) continue;
    const body = Math.abs(c.close - c.open), pb = Math.abs(pr.close - pr.open), rng = (c.high - c.low) || 1e-12;
    if ((c.close - c.open) * d > 0 && (pr.close - pr.open) * d < 0 && body > pb && (c.close - pr.open) * d > 0) out.push({ i: idx, p: c.close, t: 'Engulfing' });
    const wick = d > 0 ? Math.min(c.open, c.close) - c.low : c.high - Math.max(c.open, c.close);
    if (wick > body * 2 && wick >= rng * .5) out.push({ i: idx, p: d > 0 ? c.low : c.high, t: 'Pin bar' });
    const q = piv.filter(s => s.i < idx - 1 && s.i >= idx - 25).pop();
    if (q && (pr.close - q.p) * d <= 0 && (c.close - q.p) * d > 0) out.push({ i: idx, p: q.p, t: 'CHoCH/BOS', from: q.i });
  }
  return out;
}

/** data: candle arrays in tfs order (highest first, entry timeframe last), closed candles only. */
export function fibTD(data, tfs, live) {
  const N = data.length, H = data[0], mi = N > 2 ? N - 2 : N - 1, M = data[mi], L = data[N - 1];
  const lastC = L[L.length - 1].close, price = live ?? lastC, aH = atrOf(H), aM = atrOf(M), aL = atrOf(L);
  const steps = []; const step = (ok, t, why) => steps.push({ ok: !!ok, t, why: why || '' });
  const res = { ok: false, d: 0, steps, status: 'WAIT', reason: '', price, role: { htf: 0, mtf: mi, ltf: N - 1 } };
  const f = formatPrice;
  const pct = x => (x * 100).toFixed(1) + '%';

  // 1. HTF trend
  const tH = trendOf(H), tM = trendOf(M), d = tH || tM; res.d = d;
  step(d !== 0, 'HTF trend (swing structure)', `${tfs[0]} ${tH > 0 ? 'HH/HL ↑' : tH < 0 ? 'LH/LL ↓' : '—'}${tH === 0 && tM ? ` · ${tfs[mi]} ${tM > 0 ? 'HH/HL ↑' : 'LH/LL ↓'}` : ''}`);
  if (!d) { res.status = 'NO TRADE'; res.reason = 'Trend පැහැදිලි නැහැ, Fib ගන්න swing එකක් නැහැ.'; return res; }

  // 2. HTF swing leg + levels
  const leg = legOf(H, d, aH, 150, 3, 3);
  step(leg, 'HTF swing (Fib ගන්නේ ' + (d > 0 ? 'low → high' : 'high → low') + ')', leg ? `${f(leg.a.p)} → ${f(leg.b.p)}` : 'ගැළපෙන swing එකක් නැහැ');
  if (!leg) { res.status = 'NO TRADE'; res.reason = 'ගැළපෙන HTF swing එකක් නැහැ.'; return res; }
  const lv = {}; FIB_RET.forEach(r => lv[r] = retrP(leg, r));
  const ext = {}; FIB_EXT.forEach(e => ext[e] = extP(leg, e));
  const golden = { lo: Math.min(lv[.5], lv[.618]), hi: Math.max(lv[.5], lv[.618]) };
  const band = { lo: Math.min(lv[.382], lv[.786]), hi: Math.max(lv[.382], lv[.786]) };
  const retr = retrOf(leg, price);
  res.htf = { leg, levels: lv, ext, golden, band, retr };

  // 3. price in the Fib area
  const tol = aM * .3, tolR = .02;
  const touched = L.slice(-8).some(y => y.low <= band.hi + tol && y.high >= band.lo - tol);
  const inBand = retr >= .382 - tolR && retr <= .786 + tolR;
  step(inBand || touched, 'Price Fib 38.2–78.6% area එකේ', `retrace ${pct(Math.max(0, retr))}${retr > .5 && retr < .618 ? ' · golden zone' : ''}${retr < .382 - tolR ? ' · තව pullback වෙලා නැහැ' : retr > .786 + tolR ? ' · 78.6% පහු කරලා' : ''}`);
  if (retr > 1) { res.status = 'NO TRADE'; res.reason = 'Fib 100% level එක කැඩුණා, swing එක invalid.'; return res; }

  // 4. lower-TF Fib confluence
  const legM = legOf(M, d, aM, 100, 1.5, 2); let conf = null, pick = null;
  if (legM) {
    const lm = {}; [.5, .618, .786].forEach(r => lm[r] = retrP(legM, r));
    const hit = [.618, .5, .786].filter(r => lm[r] >= golden.lo - tol && lm[r] <= golden.hi + tol);
    res.mtf = { leg: legM, levels: lm };
    if (hit.length) {
      pick = { r: hit[0], p: lm[hit[0]] };
      conf = { lo: Math.min(...hit.map(r => lm[r])), hi: Math.max(...hit.map(r => lm[r])), hit, p: lm[hit[0]] };
    }
  }
  res.conf = conf;
  step(conf, `${tfs[mi]} Fib confluence (HTF golden zone එකත් එක්ක)`, conf ? `${tfs[mi]} ${conf.hit.map(r => pct(r)).join(' / ')} ≈ HTF ${f(golden.lo)}–${f(golden.hi)}` : legM ? `${tfs[mi]} Fib levels golden zone එකට overlap වෙන්නේ නැහැ` : `${tfs[mi]} swing එකක් නැහැ`);

  // entry level: confluence level, else HTF 61.8%
  const lvl = pick ? pick.p : lv[.618], limit = (lastC - lvl) * d > 0, e = limit ? lvl : lastC;
  res.entryLevel = lvl;

  // 5. LTF confirmation
  const trg = triggers(L, d, band, tol);
  res.ltf = { triggers: trg, touched };
  step(trg.length, `${tfs[N - 1]} confirmation (engulfing / pin bar / structure break)`, trg.length ? trg.map(t => t.t).filter((t, i, a) => a.indexOf(t) === i).join(' + ') : 'තවම නැහැ');

  // 6. SL / TP / RR
  const sl = lv[.786] - d * aM * .2, risk = (e - sl) * d;
  let plan = null;
  if (risk > 0 && Number.isFinite(risk)) {
    const r = risk, tp1 = leg.b.p, tp2 = ext[1.272], tp3 = ext[1.618];
    const rr1 = (tp1 - e) * d / r, rr2 = (tp2 - e) * d / r, rr3 = (tp3 - e) * d / r;
    const valid = rr2 >= FIB_RR && (tp1 - e) * d > 0 && (tp2 - tp1) * d > 0;
    plan = { d, limit, e, sl, tp1, tp2, tp3, rr1, rr2, rr3, valid, tp1t: 'පෙර swing ' + (d > 0 ? 'high' : 'low') + ' (0%)', tp2t: 'Fib extension 127.2%', tp3t: 'Fib extension 161.8%' };
  }
  res.plan = plan;
  step(plan && plan.valid, `R:R අවම 1:${FIB_RR} (TP 127.2% දක්වා)`, plan ? `SL ${f(plan.sl)} (78.6% ට පිටින්) · 1:${plan.rr2.toFixed(1)}` : 'entry එක SL එක පහු කරලා, plan නැහැ');

  const bad = steps.find(s => !s.ok);
  res.ok = !bad;
  res.status = res.ok ? 'ENTRY' : plan && plan.valid ? 'WAIT' : 'NO TRADE';
  res.reason = res.ok ? `${d > 0 ? 'Long ↑' : 'Short ↓'} Fib entry ready: ${limit ? 'limit' : 'zone'} ${f(e)}`
    : bad.t.startsWith('Price') && retr < .382 - tolR ? 'Price තවම Fib zone එකට ආවේ නැහැ, limit order එකෙන් බලා ඉන්න.' : `${bad.t}: ${bad.why || 'නැහැ'}`;
  return res;
}

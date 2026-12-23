// Order Flow concepts, auto-detected from the live Bybit tape. Pure functions + one stateful tracker.
// bar = S.fp.get(t) = { buy, sell, rows: Map(priceKey -> [sellVol, buyVol]) }

// 1. Stacked imbalance: 3+ neighbouring price rows where one side is >= 3x the other (diagonal-style, ask vs bid one tick below)
export function stackedImbalance(bar, ratio = 3, need = 3) {
  if (!bar || !bar.rows || bar.rows.size < need) return [];
  const rows = [...bar.rows].map(([p, [s, b]]) => ({ p: +p, s, b })).sort((a, b) => a.p - b.p), out = [];
  for (const side of [1, -1]) {
    let run = [];
    const flush = () => { if (run.length >= need) out.push({ d: side, lo: run[0].p, hi: run.at(-1).p, n: run.length }); run = []; };
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], prev = rows[i - 1];
      const big = side > 0 ? r.b >= ratio * Math.max(prev ? prev.s : r.s, 1e-9) && r.b > 0 : r.s >= ratio * Math.max(rows[i + 1] ? rows[i + 1].b : r.b, 1e-9) && r.s > 0;
      big ? run.push(r) : flush();
    }
    flush();
  }
  return out;
}

// 2. Delta divergence: new price extreme in the last bars but delta did not confirm
export function deltaDivergence(k, delta, look = 10) {
  if (k.length < look + 2) return null;
  const w = k.slice(-look - 1, -1), x = k.at(-2);                // last CLOSED bar vs the window before it
  const prev = k.slice(-look - 2, -2), hi = Math.max(...prev.map(c => c.h)), lo = Math.min(...prev.map(c => c.l));
  const dNow = delta(x).v, dPrev = prev.map(c => delta(c).v), maxUp = Math.max(...dPrev), maxDn = Math.min(...dPrev);
  if (x.h > hi && dNow < maxUp * 0.5) return { d: -1, p: x.h, i: k.length - 2, text: 'Delta div ▼' };
  if (x.l < lo && dNow > maxDn * 0.5) return { d: 1, p: x.l, i: k.length - 2, text: 'Delta div ▲' };
  return null;
}

// 3. CVD trend vs price trend
export function cvdState(k, delta, n = 30) {
  const w = k.slice(-n); if (w.length < 10) return null;
  let sum = 0; const cvd = w.map(x => sum += delta(x).v);
  const half = Math.floor(w.length / 2), pUp = w.at(-1).c - w[0].c, cUp = cvd.at(-1) - cvd[0];
  const early = cvd[half] - cvd[0], late = cvd.at(-1) - cvd[half];
  const agree = Math.sign(pUp) === Math.sign(cUp);
  return { agree, price: Math.sign(pUp), cvd: Math.sign(cUp), accel: Math.sign(late) === Math.sign(early) && Math.abs(late) > Math.abs(early), text: agree ? (cUp > 0 ? 'CVD ↑ confirms' : 'CVD ↓ confirms') : (pUp > 0 ? 'Price ↑ but CVD ↓ (weak)' : 'Price ↓ but CVD ↑ (hidden buying)') };
}

// 4. Absorption confirm: heavy aggressive volume, small price progress, then a hold or a failure
export function absorptionTrack(k, delta, avgV, atr) {
  const out = [];
  for (let i = Math.max(1, k.length - 40); i < k.length - 1; i++) {
    const x = k[i], d = delta(x).v, range = x.h - x.l || 1;
    if (x.v < avgV * 1.8 || Math.abs(x.c - x.o) > range * 0.35) continue;
    const dir = d < 0 ? 1 : -1;                                   // sellers hit and price held => buyers absorbed (support)
    const p = dir > 0 ? x.l : x.h, after = k.slice(i + 1);
    const failed = after.some(y => (y.c - p) * dir < -atr * 0.2), held = !failed && after.length >= 2 && (after.at(-1).c - p) * dir > atr * 0.3;
    out.push({ i, p, d: dir, state: failed ? 'failed' : held ? 'confirmed' : 'watching' });
  }
  return out.filter(a => a.state !== 'failed').slice(-4);
}

// 5. Unfinished auction: bar closed at its extreme with volume still printed at the last price on BOTH sides (or only one side) -> price tends to return
export function unfinishedAuctions(k, fp, atr) {
  const out = [];
  for (let i = Math.max(0, k.length - 60); i < k.length - 1; i++) {
    const x = k[i], f = fp.get(x.t); if (!f) continue;
    const topKey = x.h, botKey = x.l;
    const rows = [...f.rows].map(([p, v]) => [+p, v]);
    const near = (price) => rows.filter(([p]) => Math.abs(p - price) <= atr * 0.05);
    const th = near(topKey), bl = near(botKey);
    const tAsk = th.reduce((s, [, v]) => s + v[1], 0), tBid = th.reduce((s, [, v]) => s + v[0], 0);
    const bAsk = bl.reduce((s, [, v]) => s + v[1], 0), bBid = bl.reduce((s, [, v]) => s + v[0], 0);
    const retraded = k.slice(i + 1).some(y => y.h >= x.h && y.l <= x.h);
    if (tBid > 0 && tAsk > 0 && !k.slice(i + 1).some(y => y.h >= x.h)) out.push({ i, p: x.h, d: -1, text: 'Unfinished high' });
    if (bBid > 0 && bAsk > 0 && !k.slice(i + 1).some(y => y.l <= x.l)) out.push({ i, p: x.l, d: 1, text: 'Unfinished low' });
  }
  return out.slice(-4);
}

// 6. Naked POC: POC of a closed bar that later candles have not traded through
export function nakedPOCs(k, fp, atr) {
  const out = [];
  for (let i = Math.max(0, k.length - 120); i < k.length - 1; i++) {
    const f = fp.get(k[i].t); if (!f || !f.rows.size) continue;
    let best = null, bv = 0; for (const [p, [s, b]] of f.rows) if (s + b > bv) { bv = s + b; best = +p; }
    if (best === null) continue;
    if (!k.slice(i + 1).some(y => y.l <= best && y.h >= best)) out.push({ i, p: best, text: 'nPOC' });
  }
  return out.slice(-5);
}

// 7. Spoof filter: a book wall is "real" only if it stayed >= minMs and was not pulled when price came close
export function makeWallTracker() {
  const seen = new Map();
  return {
    update(book, now, price, atr) {
      const live = new Set(); let max = 0; for (const [, q] of book) max = Math.max(max, q);
      for (const [p, q] of book) {
        if (q < max * 0.35) continue;
        const key = +p; live.add(key);
        const w = seen.get(key) || { first: now, q, pulled: 0 }; w.q = q; w.last = now; seen.set(key, w);
      }
      for (const [key, w] of seen) if (!live.has(key)) {
        if (Math.abs(key - price) < atr * 0.6 && now - w.first > 1500) w.pulled++;
        if (now - w.last > 60e3) seen.delete(key);
      }
      return [...seen].map(([p, w]) => ({ p, q: w.q, age: now - w.first, real: now - w.first >= 8000 && w.pulled === 0, spoof: w.pulled > 0, live: live.has(p) })).filter(w => w.live);
    }
  };
}

// 8. Liquidation cascade: many liquidations on the same side in a short window
export function cascade(liqAll, now, usdMin, win = 30e3) {
  const recent = (liqAll || []).filter(l => now - l.T < win);
  const longs = recent.filter(l => l.S === 'Buy'), shorts = recent.filter(l => l.S === 'Sell');
  const usd = a => a.reduce((s, l) => s + l.v * l.p, 0);
  if (longs.length >= 3 && usd(longs) >= usdMin) return { side: 'long', n: longs.length, usd: usd(longs) };
  if (shorts.length >= 3 && usd(shorts) >= usdMin) return { side: 'short', n: shorts.length, usd: usd(shorts) };
  return null;
}

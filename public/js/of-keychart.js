// Key-level candlestick chart (top card of the Order Flow page), TradingView style.
// Candles + volume, stacked imbalance zones (3+ rows in a row), absorption support / resistance zones, volume profile with POC / VAH / VAL,
// delta circles, break & retest marker, locked Entry / SL / TP lines, last price tag, crosshair + OHLC readout, drag / pinch / wheel.
// Everything real comes from the live Bybit feed (store). Older candles (before the page was opened) have no bid / ask data, so for them
// the chart only shows volume based estimates (dashed zones) and a neutral coloured volume profile. Nothing is invented.
import { formatPrice } from './coins.js';
import { imbalanceOf } from './orderflow-engine.js';

const MAX_SERIES = 320;
const AXIS_W = 60, TIME_H = 22, PAD_T = 8;
const BW_MIN = 3, BW_MAX = 30;
const LS_LAYERS = 'ca_of_kc_layers';

const fmtVol = (v) => {
  const a = Math.abs(v);
  if (!(a > 0)) return '0';
  if (a >= 1e6) return (a / 1e6).toFixed(1) + 'M';
  if (a >= 1e4) return (a / 1e3).toFixed(0) + 'k';
  if (a >= 1e3) return (a / 1e3).toFixed(1) + 'k';
  if (a >= 100) return a.toFixed(0);
  if (a >= 10) return a.toFixed(1);
  if (a >= 1) return a.toFixed(2);
  return a.toFixed(3);
};
let LABEL_MS = 0;   // timeframe of the data being drawn: 4H+ labels carry the date, 1D shows the date only
const hhmm = (t, short = false) => {
  const d = new Date(t), p = (n) => String(n).padStart(2, '0');
  if (LABEL_MS >= 86400e3) return `${p(d.getDate())}/${p(d.getMonth() + 1)}`;
  if (LABEL_MS >= 14400e3 && !short) return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function niceStep(raw) {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const e = Math.floor(Math.log10(raw)), m = raw / 10 ** e;
  const n = m <= 1 ? 1 : (m <= 2 ? 2 : (m <= 2.5 ? 2.5 : (m <= 5 ? 5 : 10)));
  return Number((n * 10 ** e).toPrecision(12));
}

// ---------------------------------------------------------------- data (pure functions, tested in Node)
// One series: older closed candles (OHLC + volume only) followed by the live footprint bars (OHLC + bid / ask per price row).
export function buildSeries(store, candles = []) {
  const bars = [...store.bars.values()].filter((b) => !b.est).sort((a, b) => a.t - b.t);
  const firstT = bars.length ? bars[0].t : Infinity;
  const hist = (candles || []).filter((c) => c && c.time < firstT && c.high > 0 && c.low > 0 && c.open > 0 && c.close > 0).slice(-(MAX_SERIES - bars.length));
  const out = [];
  for (const c of hist) out.push({ t: c.time, o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume || 0, live: false, bar: null, delta: null });
  for (const b of bars) out.push({ t: b.t, o: b.open, h: b.high, l: b.low, c: b.close, v: b.buy + b.sell, live: true, bar: b, delta: b.buy - b.sell });
  const same = bars.length && (candles || []).find((c) => c && c.time === bars[0].t && c.open > 0 && c.low > 0);
  if (same) { const first = out[out.length - bars.length]; first.o = same.open; first.h = Math.max(first.h, same.high); first.l = Math.min(first.l, same.low); }
  return out.slice(-MAX_SERIES);
}

function rowImb(lv, minVol) {
  const bid = lv[0], ask = lv[1];
  if (bid + ask < minVol) return null;
  if (bid === 0) return ask >= minVol ? 'buy' : null;
  if (ask === 0) return bid >= minVol ? 'sell' : null;
  return imbalanceOf(lv, 3);
}

const overlap = (a, b) => a.lo < b.hi && a.hi > b.lo;

// Key level zones. dir 'buy' = support type (buyers defend), 'sell' = resistance type (sellers defend).
//   stack: 3+ neighbouring price rows with the same imbalance (ask >= 3x bid or bid >= 3x ask) inside one live bar
//   abs:   absorption events from the live tape (a lot of market orders hit one price and price did not go through it)
//   est:   older candles with heavy volume and a long rejection wick (estimate, no bid / ask data)
// A zone is "mitigated" (brokenAt) when a later candle closes through it.
export function findZones(series, store, { atr = 0 } = {}) {
  const tick = store.tick, n = series.length, zones = [];
  const half = Math.max(tick * 1.5, atr * 0.05);

  series.forEach((s, i) => {
    if (!s.bar || s.bar.levels.size < 3 || !(s.v > 0)) return;
    const idxs = [...s.bar.levels.keys()].sort((a, b) => a - b);
    const minVol = Math.max((s.v / idxs.length) * 0.6, 1e-12);
    let run = null;
    const flush = () => {
      if (run && run.n >= 3) zones.push({ kind: 'stack', dir: run.dir, n: run.n, vol: run.vol, lo: (run.i0 - 0.5) * tick, hi: (run.i1 + 0.5) * tick, bi: i, t: s.t, est: false });
      run = null;
    };
    for (const idx of idxs) {
      const lv = s.bar.levels.get(idx), d = rowImb(lv, minVol);
      if (d && run && run.dir === d && idx === run.i1 + 1) { run.i1 = idx; run.n++; run.vol += d === 'buy' ? lv[1] : lv[0]; }
      else { flush(); if (d) run = { dir: d, i0: idx, i1: idx, n: 1, vol: d === 'buy' ? lv[1] : lv[0] }; }
    }
    flush();
  });

  const events = (store.events || []).filter((e) => e.kind === 'absorption' && e.price > 0).sort((a, b) => a.price - b.price);
  const groups = [];
  for (const e of events) {
    const g = groups.find((x) => x.side === e.side && Math.abs(x.price - e.price) <= half * 2);
    if (g) { g.price = (g.price * g.n + e.price) / (g.n + 1); g.n++; g.vol += e.volume; g.ratio = Math.max(g.ratio, e.ratio); g.t0 = Math.min(g.t0, e.t); }
    else groups.push({ side: e.side, price: e.price, n: 1, vol: e.volume, ratio: e.ratio, t0: e.t });
  }
  for (const g of groups) {
    const barT = Math.floor((g.t0 - 1) / store.tfMs) * store.tfMs;
    let bi = series.findIndex((s) => s.t === barT);
    if (bi < 0) bi = n - 1;
    const lo = g.price - half, hi = g.price + half;
    let zv = 0, tot = 0;
    const bar = series[bi] && series[bi].bar;
    if (bar) for (const [idx, lv] of bar.levels) { const p = idx * tick, v = lv[0] + lv[1]; tot += v; if (p >= lo && p <= hi) zv += v; }
    const vol = zv > 0 ? zv : g.vol;
    zones.push({ kind: 'abs', dir: g.side === 'bid' ? 'buy' : 'sell', n: g.n, vol, pct: tot > 0 && zv > 0 ? Math.round((zv / tot) * 100) : null, ratio: g.ratio, lo, hi, bi, t: series[bi] ? series[bi].t : g.t0, est: false });
  }

  // Older candles (before the page was opened) have no bid / ask rows, so key levels are estimated from OHLC + volume.
  // Two kinds, both from the whole history that is loaded:
  //   absorption estimate: heavy volume + long rejection wick (price was pushed away from a level)
  //   imbalance estimate:  displacement candle (big body, heavy volume, close near the extreme) = one sided aggression, its origin is the level
  for (let i = 0; i < n; i++) {
    const s = series[i];
    if (s.live) continue;
    const lb = Math.min(20, i);
    if (lb < 8) continue;
    let sv = 0, sr = 0;
    for (let k = i - lb; k < i; k++) { sv += series[k].v; sr += series[k].h - series[k].l; }
    const avgV = sv / lb, avgR = sr / lb, range = s.h - s.l;
    if (!(range > 0) || !(avgV > 0) || !(avgR > 0)) continue;
    const body = Math.min(s.o, s.c), top = Math.max(s.o, s.c), bodySz = top - body;
    const lowW = (body - s.l) / range, upW = (s.h - top) / range;
    const cap = Math.max(half * 2, atr * 0.6);
    const heavy = s.v >= avgV * 1.5 && range >= avgR * 0.7;
    if (heavy && lowW >= 0.45 && (s.c - s.l) / range >= 0.55) zones.push({ kind: 'abs', dir: 'buy', n: 1, vol: s.v, pct: Math.round(lowW * 100), lo: s.l, hi: Math.min(body, s.l + cap), bi: i, t: s.t, est: true });
    else if (heavy && upW >= 0.45 && (s.h - s.c) / range >= 0.55) zones.push({ kind: 'abs', dir: 'sell', n: 1, vol: s.v, pct: Math.round(upW * 100), lo: Math.max(top, s.h - cap), hi: s.h, bi: i, t: s.t, est: true });
    else if (s.v >= avgV * 1.4 && range >= avgR * 1.2 && bodySz / range >= 0.65) {
      const cap2 = Math.max(half * 2, atr * 0.8), up = s.c > s.o;
      if (up) zones.push({ kind: 'stack', dir: 'buy', n: 1, vol: s.v, lo: s.l, hi: Math.min(s.o + bodySz * 0.35, s.l + cap2), bi: i, t: s.t, est: true });
      else zones.push({ kind: 'stack', dir: 'sell', n: 1, vol: s.v, lo: Math.max(s.o - bodySz * 0.35, s.h - cap2), hi: s.h, bi: i, t: s.t, est: true });
    }
  }
  for (let q = zones.length - 1; q >= 0; q--) if (!(zones[q].hi > zones[q].lo)) zones.splice(q, 1);

  for (const z of zones) {
    z.brokenAt = null;
    for (let j = z.bi + 1; j < n; j++) {
      if (z.dir === 'buy' ? series[j].c < z.lo : series[j].c > z.hi) { z.brokenAt = j; break; }
    }
  }
  return zones;
}

// Zones to draw: not broken yet, inside (or near) the visible price range, strongest first, no two zones of the same side on top of each other.
// Real (live bid / ask) zones come first, estimated ones from older candles fill the rest, so old key levels show up too.
export function pickZones(zones, vis = null) {
  const live = zones.filter((z) => z.brokenAt == null && (!vis || (z.hi >= vis.lo && z.lo <= vis.hi)));
  const keep = [];
  const take = (list, max) => {
    let cnt = 0;
    for (const z of list.sort((a, b) => b.vol * (b.est ? 0.4 : 1) - a.vol * (a.est ? 0.4 : 1) || b.t - a.t)) {
      if (cnt >= max) break;
      if (keep.some((k) => k.dir === z.dir && overlap(k, z))) continue;
      keep.push(z); cnt++;
    }
  };
  take(live.filter((z) => z.kind === 'stack' && !z.est && z.dir === 'buy'), 3);
  take(live.filter((z) => z.kind === 'stack' && !z.est && z.dir === 'sell'), 3);
  take(live.filter((z) => z.kind === 'abs' && !z.est), 4);
  take(live.filter((z) => z.est && z.dir === 'buy'), 4);
  take(live.filter((z) => z.est && z.dir === 'sell'), 4);
  return keep;
}

// Zone lost (a candle closed through it), then price came back into it and was rejected = break & retest.
export function findRetests(series, zones, maxAge = 40) {
  const out = [];
  for (const z of zones) {
    if (z.brokenAt == null) continue;
    const mid = (z.lo + z.hi) / 2;
    for (let k = z.brokenAt + 1; k < series.length; k++) {
      const s = series[k];
      if (z.dir === 'buy' ? (s.h >= z.lo && s.c < mid) : (s.l <= z.hi && s.c > mid)) {
        if (k >= series.length - maxAge) out.push({ z, k, price: z.dir === 'buy' ? s.h : s.l, dir: z.dir === 'buy' ? 'sell' : 'buy' });
        break;
      }
    }
  }
  return out.sort((a, b) => b.k - a.k);
}

// Volume profile of the visible candles. Live bars use their real bid / ask rows, older candles spread their volume evenly over the high-low range (neutral colour).
export function buildProfile(series, from, to, rowSize, tick) {
  if (!(rowSize > 0) || !(tick > 0) || to < from) return null;
  const map = new Map();
  const add = (k, b, s, nn) => { const c = map.get(k) || { b: 0, s: 0, n: 0 }; c.b += b; c.s += s; c.n += nn; map.set(k, c); };
  for (let i = from; i <= to; i++) {
    const s = series[i];
    if (!s) continue;
    if (s.bar) { for (const [idx, lv] of s.bar.levels) add(Math.floor((idx * tick) / rowSize + 1e-9), lv[1], lv[0], 0); }
    else if (s.v > 0) {
      const k0 = Math.floor(s.l / rowSize + 1e-9), k1 = Math.floor(s.h / rowSize + 1e-9), cnt = k1 - k0 + 1;
      for (let k = k0; k <= k1; k++) add(k, 0, 0, s.v / cnt);
    }
  }
  if (!map.size) return null;
  const keys = [...map.keys()].sort((a, b) => a - b);
  const rows = keys.map((k) => { const c = map.get(k); return { k, lo: k * rowSize, hi: (k + 1) * rowSize, p: (k + 0.5) * rowSize, b: c.b, s: c.s, n: c.n, tot: c.b + c.s + c.n }; });
  let pi = 0, max = -1, all = 0;
  rows.forEach((r, i) => { all += r.tot; if (r.tot > max) { max = r.tot; pi = i; } });
  let a = pi, b = pi, got = max;
  while (got < all * 0.7 && (a > 0 || b < rows.length - 1)) {
    const up = b < rows.length - 1 ? rows[b + 1].tot : -1, dn = a > 0 ? rows[a - 1].tot : -1;
    if (up >= dn) { b++; got += up; } else { a--; got += dn; }
  }
  return { rows, max, poc: rows[pi].p, pocRow: pi, vah: rows[b].hi, val: rows[a].lo, va: [a, b] };
}

// Delta circles: live bars whose delta is a big share of the candle volume.
export function deltaMarkers(series, from, to, max = 14) {
  const c = [];
  for (let i = Math.max(0, from); i <= Math.min(series.length - 1, to); i++) {
    const s = series[i];
    if (!s.bar || !(s.v > 0)) continue;
    const dp = s.delta / s.v;
    if (Math.abs(dp) >= 0.2) c.push({ i, dp });
  }
  return c.sort((a, b) => Math.abs(b.dp) - Math.abs(a.dp)).slice(0, max);
}

export const zoneName = (z) => (z.kind === 'abs'
  ? (z.dir === 'buy' ? 'Absorption Support Key Level' : 'Absorption Resistance Key Level')
  : (z.est ? (z.dir === 'buy' ? 'Buying Imbalance Key Level (est)' : 'Selling Imbalance Key Level (est)') : (z.dir === 'buy' ? 'Stacked Buying Imbalance Key Level' : 'Stacked Selling Imbalance Key Level')));
export const zoneLabel = (z) => (z.kind === 'stack' && !z.est ? `${z.n}x | ${fmtVol(z.vol)}` : `${fmtVol(z.vol)}${z.pct != null ? ' | ' + z.pct + '%' : ''}`);

function zoneInfo(z) {
  const rng = `${formatPrice(z.lo)} – ${formatPrice(z.hi)}`;
  const state = z.brokenAt == null ? 'තවම break වෙලා නෑ' : 'break වුණා';
  if (z.kind === 'stack' && z.est) {
    return `${zoneName(z)} · ${rng} · volume ${fmtVol(z.vol)} · ${hhmm(z.t)} · ${state}. පරණ candle එකක් (displacement) — volume + body එකෙන් estimate (bid/ask data නෑ). ${z.dir === 'buy' ? 'Buyers defend කරන්න පුළුවන්.' : 'Sellers defend කරන්න පුළුවන්.'}`;
  }
  if (z.kind === 'stack') {
    return `${zoneName(z)} · ${z.n} rows × imbalance 3x · volume ${fmtVol(z.vol)} · ${hhmm(z.t)} · ${rng} · ${state}. ${z.dir === 'buy' ? 'Price මෙතනට ආවොත් buyers defend කරන්න පුළුවන්.' : 'Price මෙතනට ආවොත් sellers defend කරන්න පුළුවන්.'}`;
  }
  return `${zoneName(z)} · ${rng} · volume ${fmtVol(z.vol)}${z.pct != null ? ' (' + z.pct + '%)' : ''} · ${hhmm(z.t)} · ${state}. ${z.est ? 'Live tape එකට කලින් candle එකක් — volume + wick එකෙන් estimate (bid/ask data නෑ).' : 'Live bid / ask tape එකෙන් confirm කළා.'}`;
}

// ---------------------------------------------------------------- state
export function createKcState() {
  const layers = { stack: true, abs: true, vp: true, delta: true, labels: true, plan: true };
  try {
    const j = JSON.parse(localStorage.getItem(LS_LAYERS) || 'null');
    if (j && typeof j === 'object') for (const k of Object.keys(layers)) if (typeof j[k] === 'boolean') layers[k] = j[k];
  } catch (_) { /* storage blocked or missing */ }
  return { barW: 0, off: 0, layers, hover: null, full: false, info: '', data: null };
}

function sizeCanvas(canvas, w, h) {
  if (!canvas) return null;
  let dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
  while (w * h * dpr * dpr > 14e6 && dpr > 1) dpr -= 0.25;
  if (canvas.__w !== w || canvas.__h !== h || canvas.__dpr !== dpr) {
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    canvas.__w = w; canvas.__h = h; canvas.__dpr = dpr;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return ctx;
}

const tw = (ctx, txt) => { const m = ctx.measureText ? ctx.measureText(txt) : null; return m && Number.isFinite(m.width) ? m.width : String(txt).length * 6.4; };
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
}
function pill(ctx, txt, x, y, { bg, fg, font, padX = 6, h = 16, align = 'left' }) {
  ctx.font = font;
  const w = tw(ctx, txt) + padX * 2, x0 = align === 'right' ? x - w : (align === 'center' ? x - w / 2 : x);
  rr(ctx, x0, y - h / 2, w, h, 4); ctx.fillStyle = bg; ctx.fill();
  ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x0 + padX, y + 0.5);
  return { x: x0, y: y - h / 2, w, h };
}

// ---------------------------------------------------------------- mount (toolbar + canvas + interaction)
export function mountKeyChart(host, st) {
  if (!host) return null;
  const LAYERS = [['stack', 'Imbalance'], ['abs', 'Absorption'], ['vp', 'Profile'], ['delta', 'Delta'], ['labels', 'Labels'], ['plan', 'Plan']];
  host.innerHTML = `
    <div class="card-title-row"><div class="card-title">Order Flow Key Levels</div><span class="stat-sub" id="kc-sub"></span></div>
    <div class="fp-bar kc-bar">
      ${LAYERS.map(([k, l]) => `<button type="button" class="fp-btn ${st.layers[k] ? 'on' : ''}" data-kc-layer="${k}">${l}</button>`).join('')}
      <button type="button" class="fp-btn" data-kc="zout" aria-label="Zoom out">−</button>
      <button type="button" class="fp-btn" data-kc="zin" aria-label="Zoom in">+</button>
      <button type="button" class="fp-btn" data-kc="live">⏩ Live</button>
      <button type="button" class="fp-btn" data-kc="full">${st.full ? '✕ Close' : '⛶'}</button>
    </div>
    <div class="kc-wrap"><canvas class="kc-canvas"></canvas><div class="kc-head"></div></div>
    <div class="kc-pos"></div>
    <div class="kc-info">වමට / දකුණට drag · pinch හෝ scroll = zoom · zone එකක් tap කරන්න</div>
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-line" style="background:#22c55e"></span> Stacked buying (support)</span>
      <span class="legend-item"><span class="legend-line" style="background:#ef4444"></span> Stacked selling (resistance)</span>
      <span class="legend-item"><span class="legend-line" style="background:#f59e0b"></span> Absorption (dashed = පරණ candle estimate)</span>
      <span class="legend-item"><span class="legend-line" style="background:#fbbf24"></span> POC</span>
      <span class="legend-item">● number = candle delta % (green buyers / red sellers)</span>
      <span class="legend-item">◆ Iceberg</span>
    </div>`;
  const q = (s) => (host.querySelector ? host.querySelector(s) : null);
  const el = { canvas: q('.kc-canvas'), wrap: q('.kc-wrap'), head: q('.kc-head'), pos: q('.kc-pos'), info: q('.kc-info'), sub: q('#kc-sub') };
  let geo = null, hits = [], raf = 0;
  const api = { el };
  const setHtml = (node, html) => { if (node && node.__h !== html) { node.__h = html; node.innerHTML = html; } };

  const refreshBar = () => {
    if (host.querySelectorAll) {
      host.querySelectorAll('[data-kc-layer]').forEach((b) => { if (b.classList) b.classList.toggle('on', !!st.layers[b.dataset.kcLayer]); });
    }
    const f = q('[data-kc="full"]'); if (f) f.textContent = st.full ? '✕ Close' : '⛶';
    const lv = q('[data-kc="live"]'); if (lv && lv.classList) lv.classList.toggle('on', st.off <= 0.01);
    if (host.classList) host.classList.toggle('fp-full', !!st.full);
  };

  api.draw = (d) => {
    if (!d || !el.canvas || !d.store) return null;
    st.data = d;
    const { store, price, dark } = d;
    LABEL_MS = store.tfMs;
    const W = Math.max(280, Math.floor((el.wrap && el.wrap.clientWidth) || (host.getBoundingClientRect ? host.getBoundingClientRect().width : 0) || 340));
    const winH = (typeof window !== 'undefined' && window.innerHeight) || 760;
    const H = st.full ? Math.max(320, winH - 210) : (W < 520 ? 330 : 400);
    const ctx = sizeCanvas(el.canvas, W, H);
    if (!ctx) return null;
    const mobile = W < 520;
    if (!st.barW) st.barW = mobile ? 8 : 10;
    st.barW = clamp(st.barW, BW_MIN, BW_MAX);
    const barW = st.barW;
    const L = st.layers;

    const P = dark
      ? { bg: '#0b1220', grid: 'rgba(148,163,184,0.12)', text: '#cbd5e1', muted: '#64748b', up: '#22c55e', dn: '#ef4444', pill: 'rgba(15,23,42,0.9)', pillTx: '#f8fafc', cross: 'rgba(148,163,184,0.65)', neutral: 'rgba(100,116,139,0.6)', axisBg: '#0b1220', line: '#1e293b' }
      : { bg: '#ffffff', grid: 'rgba(100,116,139,0.14)', text: '#334155', muted: '#94a3b8', up: '#16a34a', dn: '#dc2626', pill: 'rgba(15,23,42,0.88)', pillTx: '#f8fafc', cross: 'rgba(71,85,105,0.7)', neutral: 'rgba(148,163,184,0.7)', axisBg: '#ffffff', line: '#e2e8f0' };

    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
    const series = buildSeries(store, d.candles);
    const n = series.length;
    const plotW = W - AXIS_W, top = PAD_T, plotH = H - PAD_T - TIME_H, bottom = top + plotH;
    const PW = L.vp ? (mobile ? 54 : 88) : 0;
    const chartRight = plotW - PW - 10;
    if (n < 2) {
      ctx.fillStyle = P.muted; ctx.font = '500 12px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Candles / live trades එනකම් බලාපොරොත්තුවෙන්…', plotW / 2, H / 2);
      return null;
    }
    const lastT = series[n - 1].t, key = `${d.pair}|${d.tf}`;
    if (st.off > 0.01 && st.lastKey === key && lastT > st.lastT) st.off += Math.round((lastT - st.lastT) / store.tfMs);
    st.lastT = lastT; st.lastKey = key;
    st.off = clamp(st.off, 0, Math.max(0, n - 5));
    const base = chartRight - barW / 2 + st.off * barW;
    const xOf = (i) => base - (n - 1 - i) * barW;
    const iAt = (x) => Math.round(n - 1 - (base - x) / barW);
    const i0 = Math.max(0, Math.ceil(n - 1 - (base + barW) / barW)), i1 = Math.min(n - 1, Math.floor(n - 1 - (base - plotW - barW) / barW));
    if (i1 < i0) return null;

    // price range of what is visible (+ the last price and plan lines that are close)
    let lo = Infinity, hi = -Infinity, maxV = 0;
    for (let i = i0; i <= i1; i++) { lo = Math.min(lo, series[i].l); hi = Math.max(hi, series[i].h); maxV = Math.max(maxV, series[i].v); }
    const span0 = Math.max(hi - lo, store.tick * 6);
    const near = (v) => Number.isFinite(v) && v > lo - span0 * 0.6 && v < hi + span0 * 0.6;
    const plan = L.plan && d.plan ? d.plan : null;
    const extra = [price, ...(plan ? [plan.entry, plan.sl, plan.tp1, plan.tp2].filter(near) : [])].filter(Number.isFinite);
    for (const v of extra) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const pad = Math.max(hi - lo, store.tick * 6) * 0.09;
    lo -= pad; hi += pad;
    const yOf = (p) => top + ((hi - p) / (hi - lo)) * plotH;
    const volH = plotH * 0.12;

    // grid
    const step = niceStep((hi - lo) / (plotH < 330 ? 5 : 7));
    ctx.lineWidth = 1; ctx.strokeStyle = P.grid; ctx.setLineDash([2, 4]);
    ctx.font = '500 10px Inter, sans-serif'; ctx.textBaseline = 'middle';
    const axisLabels = [];
    for (let p = Math.ceil(lo / step) * step; p <= hi; p += step) {
      const y = Math.round(yOf(p)) + 0.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(plotW, y); ctx.stroke();
      axisLabels.push({ p, y });
    }
    const stepBars = [1, 2, 3, 4, 6, 12, 24, 48].find((s) => s * barW >= 62) || 96;
    const timeLabels = [];
    for (let i = i0; i <= i1; i++) {
      if (Math.round(series[i].t / store.tfMs) % stepBars) continue;
      const x = Math.round(xOf(i)) + 0.5;
      if (x < 0 || x > plotW) continue;
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
      timeLabels.push({ x, t: series[i].t });
    }
    ctx.setLineDash([]);

    ctx.save(); ctx.beginPath(); ctx.rect(0, top, plotW, plotH); ctx.clip();
    hits = [];

    // zones (behind the candles)
    const zonesAll = findZones(series, store, { atr: d.atr || 0 });
    const zones = pickZones(zonesAll.filter((z) => (z.kind === 'stack' ? L.stack : L.abs)), { lo, hi });
    const zRect = new Map();
    for (const z of zones) {
      const x1 = Math.max(0, xOf(z.bi) - barW / 2), x2 = plotW;
      let y1 = yOf(z.hi), y2 = yOf(z.lo);
      if (y2 - y1 < 7) { const m = (y1 + y2) / 2; y1 = m - 3.5; y2 = m + 3.5; }
      const col = z.kind === 'abs' ? '245,158,11' : (z.dir === 'buy' ? '34,197,94' : '239,68,68');
      ctx.fillStyle = `rgba(${col},${z.est ? 0.12 : 0.2})`; ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      ctx.strokeStyle = `rgba(${col},${z.est ? 0.6 : 0.9})`; ctx.lineWidth = 1.2; ctx.setLineDash(z.est ? [5, 4] : []);
      ctx.beginPath(); ctx.moveTo(x1, y1 + 0.5); ctx.lineTo(x2, y1 + 0.5); ctx.moveTo(x1, y2 - 0.5); ctx.lineTo(x2, y2 - 0.5); ctx.stroke(); ctx.setLineDash([]);
      zRect.set(z, { x1, x2, y1, y2 });
      hits.push({ x1, x2, y1, y2, text: zoneInfo(z) });
    }

    // volume profile (computed now, drawn on top later); POC line behind the candles
    let prof = null;
    if (L.vp) {
      const rowSize = Math.max(store.tick, Math.round(niceStep((hi - lo) / 46) / store.tick) * store.tick);
      prof = buildProfile(series, i0, i1, rowSize, store.tick);
      if (prof && prof.poc >= lo && prof.poc <= hi) {
        const y = Math.round(yOf(prof.poc)) + 0.5;
        ctx.save(); ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 8; ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(plotW, y); ctx.stroke(); ctx.restore();
        hits.push({ x1: 0, x2: plotW, y1: y - 4, y2: y + 4, text: `Volume Profile Key Level (POC) ${formatPrice(prof.poc)} · වැඩිම volume traded වුණු price එක · VAH ${formatPrice(prof.vah)} / VAL ${formatPrice(prof.val)} (volume 70%)` });
      }
      if (prof) {
        ctx.strokeStyle = 'rgba(251,191,36,0.45)'; ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
        for (const v of [prof.vah, prof.val]) { if (v < lo || v > hi) continue; const y = Math.round(yOf(v)) + 0.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(plotW, y); ctx.stroke(); }
        ctx.setLineDash([]);
      }
    }

    // volume bars + candles
    const bodyW = Math.max(1, Math.floor(barW * 0.68) | 1);
    for (let i = i0; i <= i1; i++) {
      const s = series[i], x = xOf(i), up = s.c >= s.o;
      if (maxV > 0 && s.v > 0) { ctx.fillStyle = up ? 'rgba(34,197,94,0.22)' : 'rgba(239,68,68,0.22)'; const vh = (s.v / maxV) * volH; ctx.fillRect(Math.round(x - bodyW / 2), bottom - vh, bodyW, vh); }
    }
    for (let i = i0; i <= i1; i++) {
      const s = series[i], x = Math.round(xOf(i)), up = s.c >= s.o, col = up ? P.up : P.dn;
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 0.5, yOf(s.h)); ctx.lineTo(x + 0.5, yOf(s.l)); ctx.stroke();
      const yo = yOf(s.o), yc = yOf(s.c);
      ctx.fillRect(x - Math.floor(bodyW / 2), Math.min(yo, yc), bodyW, Math.max(1, Math.abs(yo - yc)));
    }

    // iceberg diamonds
    if (L.abs) {
      for (const e of store.events || []) {
        if (e.kind !== 'iceberg') continue;
        const bi = series.findIndex((s) => s.t === Math.floor(e.t / store.tfMs) * store.tfMs);
        if (bi < i0 || bi > i1) continue;
        const x = xOf(bi) + barW / 2 + 5, y = yOf(e.price);
        ctx.strokeStyle = '#8b5cf6'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.stroke();
      }
    }

    // zone labels (on top of the candles so the numbers stay readable)
    for (const z of zones) {
      const r = zRect.get(z);
      const txt = zoneLabel(z);
      pill(ctx, txt, Math.max(r.x1, 0) + 5, (r.y1 + r.y2) / 2, { bg: P.pill, fg: P.pillTx, font: `700 ${mobile ? 10 : 11}px Inter, sans-serif`, h: 16 });
    }

    // delta circles
    if (L.delta) {
      const rad = mobile ? 9 : 11;
      for (const m of deltaMarkers(series, i0, i1)) {
        const s = series[m.i], x = xOf(m.i), pos = m.dp > 0, big = Math.abs(m.dp) >= 0.6;
        const cy = pos ? yOf(s.l) + rad + 4 : yOf(s.h) - rad - 4;
        if (cy < top + rad || cy > bottom - rad) continue;
        const r = big ? rad + 3 : rad, col = pos ? '34,197,94' : '239,68,68';
        ctx.save();
        if (big) { ctx.shadowColor = `rgba(${col},0.9)`; ctx.shadowBlur = 10; }
        ctx.beginPath(); ctx.arc(x, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = big ? `rgba(${col},0.95)` : `rgba(${col},0.2)`; ctx.fill();
        ctx.strokeStyle = `rgba(${col},0.95)`; ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore();
        ctx.font = `700 ${mobile ? 9 : 10}px Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = big ? '#ffffff' : (pos ? (dark ? '#86efac' : '#15803d') : (dark ? '#fca5a5' : '#b91c1c'));
        ctx.fillText(String(Math.round(Math.abs(m.dp) * 100)), x, cy + 0.5);
      }
    }

    // break & retest marker
    const retest = findRetests(series, zonesAll)[0] || null;
    let rtPos = null;
    if (retest && (retest.z.kind === 'stack' ? L.stack : L.abs) && retest.k >= i0 && retest.k <= i1 && retest.price >= lo && retest.price <= hi) {
      const x = xOf(retest.k), y = yOf(retest.price), col = retest.dir === 'sell' ? '239,68,68' : '34,197,94';
      ctx.save(); ctx.shadowColor = `rgba(${col},0.9)`; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.strokeStyle = `rgba(${col},1)`; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
      rtPos = { x, y, dir: retest.dir };
      hits.push({ x1: x - 14, x2: x + 14, y1: y - 14, y2: y + 14, text: `Key Level Break & Retest · ${zoneName(retest.z)} (${formatPrice(retest.z.lo)} – ${formatPrice(retest.z.hi)}) candle close එකකින් break වුණා, price ආපහු ඇවිත් reject වුණා. ${retest.dir === 'sell' ? 'Sellers පැත්තට signal එකක්.' : 'Buyers පැත්තට signal එකක්.'}` });
    }
    ctx.restore();

    // right side: volume profile histogram anchored on the price axis
    if (prof && PW) {
      const xr = plotW, maxLen = PW - 4;
      ctx.save(); ctx.beginPath(); ctx.rect(plotW - PW, top, PW, plotH); ctx.clip();
      const rowPx = Math.max(2, Math.abs(yOf(prof.rows[0].lo) - yOf(prof.rows[0].hi)));
      prof.rows.forEach((r, ri) => {
        if (r.hi < lo || r.lo > hi || r.tot <= 0) return;
        const len = Math.max(1, (r.tot / prof.max) * maxLen), yT = yOf(r.hi), inVA = ri >= prof.va[0] && ri <= prof.va[1];
        const h = Math.max(1, rowPx - 1);
        ctx.globalAlpha = inVA ? 1 : 0.55;
        const bl = (r.b / r.tot) * len, sl = (r.s / r.tot) * len, nl = len - bl - sl;
        ctx.fillStyle = 'rgba(34,197,94,0.85)'; ctx.fillRect(xr - bl, yT, bl, h);
        ctx.fillStyle = 'rgba(239,68,68,0.85)'; ctx.fillRect(xr - bl - sl, yT, sl, h);
        ctx.fillStyle = P.neutral; ctx.fillRect(xr - len, yT, nl, h);
        ctx.globalAlpha = 1;
        if (ri === prof.pocRow) { ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.6; ctx.strokeRect(xr - len + 0.5, yT + 0.5, len - 1, Math.max(1, h - 1)); }
      });
      ctx.restore();
    }

    // plan lines + last price line
    const tags = [];
    const lastUp = series[n - 1].c >= series[n - 1].o;
    if (plan) {
      const risk = Math.abs(plan.entry - plan.sl) || 1e-12;
      const R = (p) => Math.abs(p - plan.entry) / risk;
      const items = [
        { p: plan.tp2, c: '#22c55e', k: `TP2 +${R(plan.tp2).toFixed(1)}R` }, { p: plan.tp1, c: '#22c55e', k: `TP1 +${R(plan.tp1).toFixed(1)}R` },
        { p: plan.entry, c: '#3b82f6', k: `${plan.signal === 'SHORT' ? 'Short' : 'Long'} Entry` }, { p: plan.sl, c: '#ef4444', k: 'SL −1R' }
      ].filter((t) => Number.isFinite(t.p) && t.p >= lo && t.p <= hi);
      ctx.save(); ctx.beginPath(); ctx.rect(0, top, plotW, plotH);  ctx.clip();
      for (const t of items) {
        const y = Math.round(yOf(t.p)) + 0.5;
        ctx.strokeStyle = t.c; ctx.lineWidth = 1.2; ctx.setLineDash(t.k.startsWith('TP') || t.k === 'SL −1R' ? [6, 4] : [2, 2]);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(plotW, y); ctx.stroke(); ctx.setLineDash([]);
        pill(ctx, t.k, plotW - PW - 8, y, { bg: t.c, fg: '#fff', font: '700 10px Inter, sans-serif', h: 16, align: 'right' });
        tags.push({ y, c: t.c, txt: formatPrice(t.p) });
      }
      ctx.restore();
    }
    {
      const y = Math.round(yOf(price)) + 0.5, col = lastUp ? P.up : P.dn;
      if (price >= lo && price <= hi) {
        ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(plotW, y); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (prof && L.vp && prof.poc >= lo && prof.poc <= hi) tags.push({ y: Math.round(yOf(prof.poc)) + 0.5, c: '#d97706', txt: formatPrice(prof.poc) });

    // callouts (like the reference charts): nearest zone above / below the price, POC, break & retest
    if (L.labels) {
      const boxes = [], H_BOX = mobile ? 20 : 22;
      const callout = (txt, rgb, ax, ay, side) => {
        ctx.font = `600 ${mobile ? 10 : 11.5}px Inter, sans-serif`;
        const w = tw(ctx, txt) + 16;
        let bx = clamp(ax - w / 2, 6, plotW - w - 6), by = side === 'below' ? ay + 16 : ay - H_BOX - 16;
        for (let t = 0; t < 8; t++) {
          const hit = boxes.find((b) => bx < b.x + b.w + 4 && bx + w + 4 > b.x && by < b.y + b.h + 4 && by + H_BOX + 4 > b.y);
          if (!hit) break;
          by += side === 'below' ? H_BOX + 6 : -(H_BOX + 6);
        }
        by = clamp(by, top + 42, bottom - H_BOX - 4);
        boxes.push({ x: bx, y: by, w, h: H_BOX });
        ctx.strokeStyle = `rgba(${rgb},0.9)`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(clamp(ax, bx + 10, bx + w - 10), side === 'below' ? by : by + H_BOX); ctx.stroke();
        ctx.fillStyle = `rgba(${rgb},1)`; ctx.beginPath(); ctx.arc(ax, ay, 3, 0, Math.PI * 2); ctx.fill();
        rr(ctx, bx, by, w, H_BOX, 6); ctx.fillStyle = P.pill; ctx.fill(); ctx.strokeStyle = `rgba(${rgb},0.95)`; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = P.pillTx; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, bx + 8, by + H_BOX / 2 + 0.5);
      };
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, plotW, bottom); ctx.clip();
      const rgbOf = (z) => (z.kind === 'abs' ? '245,158,11' : (z.dir === 'buy' ? '34,197,94' : '239,68,68'));
      const mid = (z) => (z.lo + z.hi) / 2;
      const above = zones.filter((z) => mid(z) > price).sort((a, b) => mid(a) - mid(b))[0];
      const below = zones.filter((z) => mid(z) <= price).sort((a, b) => mid(b) - mid(a))[0];
      if (rtPos) callout('Key Level Break & Retest', '148,163,184', rtPos.x, rtPos.y + (rtPos.dir === 'sell' ? -12 : 12), rtPos.dir === 'sell' ? 'above' : 'below');
      for (const [z, side] of [[above, 'above'], [below, 'below']]) {
        if (!z) continue;
        const r = zRect.get(z);
        callout(zoneName(z), rgbOf(z), clamp((r.x1 + Math.min(r.x2, chartRight)) / 2 + 20, 30, chartRight - 20), side === 'below' ? r.y2 : r.y1, side);
      }
      if (prof && prof.poc >= lo && prof.poc <= hi) callout('Volume Profile Key Level', '251,191,36', clamp(chartRight * 0.3, 30, chartRight - 30), yOf(prof.poc), 'above');
      ctx.restore();
    }

    // axes
    ctx.fillStyle = P.axisBg; ctx.fillRect(plotW, 0, AXIS_W, H); ctx.fillRect(0, bottom, W, TIME_H);
    ctx.strokeStyle = P.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(plotW + 0.5, 0); ctx.lineTo(plotW + 0.5, bottom + 0.5); ctx.lineTo(0, bottom + 0.5); ctx.stroke();
    ctx.font = '500 10.5px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = P.text;
    for (const a of axisLabels) ctx.fillText(formatPrice(a.p), plotW + 6, a.y);
    ctx.textAlign = 'center'; ctx.fillStyle = P.muted;
    for (const t of timeLabels) {
      const dd = new Date(t.t), lbl = dd.getHours() === 0 && dd.getMinutes() === 0 ? `${String(dd.getDate()).padStart(2, '0')}/${String(dd.getMonth() + 1).padStart(2, '0')}` : hhmm(t.t, true);
      ctx.fillText(lbl, t.x, bottom + TIME_H / 2 + 1);
    }
    tags.sort((a, b) => a.y - b.y);
    for (let i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < 16) tags[i].y = tags[i - 1].y + 16;
    for (const t of tags) pill(ctx, t.txt, plotW + 2, clamp(t.y, top + 8, bottom - 8), { bg: t.c, fg: '#fff', font: '700 10px Inter, sans-serif', padX: 4, h: 15 });
    {
      const col = lastUp ? P.up : P.dn;
      pill(ctx, formatPrice(price), plotW + 2, clamp(yOf(price), top + 9, bottom - 9), { bg: col, fg: '#fff', font: '700 10.5px Inter, sans-serif', padX: 4, h: 17 });
    }

    // crosshair
    let hv = series[n - 1], hvI = n - 1;
    if (st.hover && st.hover.x >= 0 && st.hover.x <= plotW && st.hover.y >= top && st.hover.y <= bottom) {
      const ci = clamp(iAt(st.hover.x), 0, n - 1), cx = Math.round(xOf(ci)) + 0.5, cy = Math.round(st.hover.y) + 0.5;
      hv = series[ci]; hvI = ci;
      ctx.strokeStyle = P.cross; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx, bottom); ctx.moveTo(0, cy); ctx.lineTo(plotW, cy); ctx.stroke(); ctx.setLineDash([]);
      pill(ctx, formatPrice(hi - ((st.hover.y - top) / plotH) * (hi - lo)), plotW + 2, clamp(st.hover.y, top + 9, bottom - 9), { bg: dark ? '#334155' : '#0f172a', fg: '#fff', font: '700 10.5px Inter, sans-serif', padX: 4, h: 17 });
      pill(ctx, hhmm(series[ci].t), cx, bottom + TIME_H / 2, { bg: dark ? '#334155' : '#0f172a', fg: '#fff', font: '700 10px Inter, sans-serif', padX: 5, h: 16, align: 'center' });
    }
    geo = { n, i0, i1 };

    // HTML overlays (title + OHLC, position box)
    const cls = hv.c >= hv.o ? 'up' : 'down';
    const chg = hv.o > 0 ? ((hv.c - hv.o) / hv.o) * 100 : 0;
    const dtxt = hv.bar && hv.v > 0 ? ` · Δ ${hv.delta >= 0 ? '+' : '−'}${fmtVol(hv.delta)} (${Math.round((hv.delta / hv.v) * 100)}%)` : '';
    setHtml(el.head, `<div class="kc-title"><b>${esc(d.pair || '')}</b> · ${esc(d.tf || '')}</div><div class="kc-ohlc ${cls}">${hhmm(hv.t)} · O ${formatPrice(hv.o)} H ${formatPrice(hv.h)} L ${formatPrice(hv.l)} C ${formatPrice(hv.c)} (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%) · Vol ${fmtVol(hv.v)}${dtxt}${hv.live ? '' : ' · <i>bid/ask data නෑ</i>'}</div>`);
    const pn = d.pnl;
    if (L.plan && pn) {
      const rf = (v) => (v == null || !Number.isFinite(v) ? '–' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}R`);
      const rc = (v) => (v == null || !Number.isFinite(v) || v === 0 ? '' : (v > 0 ? 'up' : 'down'));
      setHtml(el.pos, `<table><tr><th>Instrument</th><th>Side</th><th>Open</th><th>Closed${pn.n ? ' (' + pn.n + ')' : ''}</th></tr><tr><td>${esc(pn.inst || '')}</td><td class="${pn.side === 'LONG' ? 'up' : (pn.side === 'SHORT' ? 'down' : '')}">${esc(pn.side || '—')}</td><td class="${rc(pn.openR)}">${rf(pn.openR)}</td><td class="${rc(pn.closedR)}">${rf(pn.closedR)}</td></tr></table>`);
    } else setHtml(el.pos, '');
    if (el.sub) el.sub.textContent = `${n} candles · live bars ${series.filter((s) => s.live).length} · zones ${zones.length}`;
    if (el.info && !el.info.__fixed) { /* info text is set on tap */ }
    refreshBar();
    return geo;
  };

  const redraw = () => { if (st.data) api.draw(st.data); };
  const sched = () => {
    if (raf) return;
    if (typeof requestAnimationFrame !== 'function') { redraw(); return; }
    raf = requestAnimationFrame(() => { raf = 0; redraw(); });
  };
  const zoom = (f) => { st.barW = clamp((st.barW || 8) * f, BW_MIN, BW_MAX); sched(); };

  const cv = el.canvas;
  if (cv && cv.addEventListener) {
    if (cv.style) cv.style.touchAction = 'pan-y';
    const ptr = new Map();
    let drag = null, pinch = null;
    const rel = (e) => { const r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { left: 0, top: 0 }; return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', (e) => {
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId); } catch (_) { /* not supported */ }
      if (ptr.size === 1) drag = { x: e.clientX, off: st.off, lastT: st.lastT, moved: false };
      else if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, w: st.barW }; drag = null; }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!ptr.has(e.pointerId)) { if (e.pointerType === 'mouse') { st.hover = rel(e); sched(); } return; }
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptr.size === 2 && pinch) {
        const [a, b] = [...ptr.values()];
        st.barW = clamp(pinch.w * ((Math.hypot(a.x - b.x, a.y - b.y) || 1) / pinch.d), BW_MIN, BW_MAX); sched();
      } else if (drag) {
        const dx = e.clientX - drag.x;
        if (Math.abs(dx) > 4) drag.moved = true;
        if (drag.moved) { st.off = drag.off + dx / (st.barW || 8) + Math.round(((st.lastT || 0) - (drag.lastT || st.lastT || 0)) / (st.data?.store?.tfMs || 1)); st.hover = null; sched(); }
      }
    });
    const up = (e, cancel) => {
      if (drag && !drag.moved && !cancel && ptr.size === 1) {
        const p = rel(e);
        const h = [...hits].reverse().find((z) => p.x >= z.x1 && p.x <= z.x2 && p.y >= z.y1 && p.y <= z.y2);
        st.info = h ? h.text : '';
        if (el.info) el.info.textContent = st.info || 'වමට / දකුණට drag · pinch හෝ scroll = zoom · zone එකක් tap කරන්න';
        st.hover = e.pointerType === 'mouse' ? p : (st.hover && Math.abs(st.hover.x - p.x) < 6 ? null : p);
        sched();
      }
      ptr.delete(e.pointerId);
      if (ptr.size < 2) pinch = null;
      if (ptr.size === 0) drag = null;
    };
    cv.addEventListener('pointerup', (e) => up(e, false));
    cv.addEventListener('pointercancel', (e) => up(e, true));
    cv.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { st.hover = null; sched(); } });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    cv.addEventListener('dblclick', () => { st.off = 0; st.barW = 0; sched(); });
  }
  if (host.addEventListener) {
    host.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      const lb = t.closest('[data-kc-layer]');
      if (lb) {
        const k = lb.dataset.kcLayer;
        st.layers[k] = !st.layers[k];
        try { localStorage.setItem(LS_LAYERS, JSON.stringify(st.layers)); } catch (_) { /* storage blocked */ }
        redraw(); return;
      }
      const b = t.closest('[data-kc]');
      if (!b) return;
      const k = b.dataset.kc;
      if (k === 'zin') st.barW = clamp((st.barW || 8) * 1.25, BW_MIN, BW_MAX);
      else if (k === 'zout') st.barW = clamp((st.barW || 8) / 1.25, BW_MIN, BW_MAX);
      else if (k === 'live') st.off = 0;
      else if (k === 'full') st.full = !st.full;
      redraw();
    });
  }
  refreshBar();
  return api;
}

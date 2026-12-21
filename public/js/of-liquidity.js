// "Price collects liquidity" chart (Order Flow page): a Bookmap style resting-liquidity heatmap built ONLY from the live Bybit order book
// (one snapshot per second kept in store.heat) + the live price line + big prints. When price walks into a big resting wall and the wall is
// eaten (its size collapses while price is at it) the chart tags the spot "PRICE COLLECTS LIQUIDITY". Nothing is invented: before the page
// has been open for a few seconds the chart simply says it is still collecting.
import { formatPrice } from './coins.js';

const WINDOWS = [[300e3, '5m'], [900e3, '15m'], [3600e3, '1H'], [14400e3, '4H'], [43200e3, '12H'], [86400e3, '1D']];
const ZMIN = 0.05, ZMAX = 8, MAXCOLS = 360;
const AXIS_W = 58, PAD_T = 8, PAD_B = 18, DOM_W = 34;
const fmtVol = (v) => {
  const a = Math.abs(v);
  if (!(a > 0)) return '0';
  if (a >= 1e6) return (a / 1e6).toFixed(1) + 'M';
  if (a >= 1e4) return (a / 1e3).toFixed(0) + 'k';
  if (a >= 1e3) return (a / 1e3).toFixed(1) + 'k';
  if (a >= 100) return a.toFixed(0);
  if (a >= 10) return a.toFixed(1);
  return a.toFixed(2);
};
const timeLbl = (t, win) => { const d = new Date(t), p = (n) => String(n).padStart(2, '0'); return win > 43200e3 ? `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}h` : `${p(d.getHours())}:${p(d.getMinutes())}`; };
const clock = (t) => { const d = new Date(t), p = (n) => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
const pctile = (arr, q) => { if (!arr.length) return 0; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };

const usdTxt = (v) => '$' + (v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(0));
export const liqsInWindow = (store, data) => ((store && store.liqs) || []).filter((l) => l.t >= data.t0 && l.t <= data.t1 + 5000).map((l) => ({ ...l, usd: l.v * l.p }));

export function createLqState() { return { win: 0, zoom: 1, data: null, hover: null }; }

// ---------------------------------------------------------------- pure data builder (tested in Node)
// Returns { ok, t0, t1, cols, nRows, lo, hi, step, grid (Float32Array cols*nRows, row 0 = lowest price), maxV, mids[], events[] } or { ok:false, reason }.
export function buildLiquidity(store, { windowMs = 600e3, nRows = 80, price = 0, zoom = 1, panY = 0, panMs = 0, candles = [], now = Date.now() } = {}) {
  // windows up to 20 min use the 1s snapshots, longer ones the 30s snapshots (both only cover the time this page has been open)
  const src = windowMs <= 1200e3 ? (store && store.heat) || [] : (store && store.heatSlow) || [];
  const t1 = (src.length ? src[src.length - 1].t : now) - panMs, t0 = t1 - windowMs;
  const snaps = src.filter((s) => s.t >= t0 && s.t <= t1 && s.bids.length && s.asks.length);
  if (snaps.length < 3) return { ok: false, reason: 'collecting', have: snaps.length };
  const have = snaps[snaps.length - 1].t - snaps[0].t;
  const mids = snaps.map((s) => (s.bids[0][0] + s.asks[0][0]) / 2);
  const p = Number.isFinite(price) && price > 0 ? price : mids[mids.length - 1];
  // visible price range: where price has been, padded (auto: at most +-0.5% of price); zoom narrows (+) or widens (-) it around the centre
  const seenC = candles.filter((k) => k.t + k.span > t0 && k.t <= t1);
  let lo = Math.min(...mids, ...seenC.map((k) => k.l)), hi = Math.max(...mids, ...seenC.map((k) => k.h));
  const pad = Math.max((hi - lo) * 0.6, p * 0.0012);
  lo -= seenC.length ? pad * 0.4 : pad; hi += seenC.length ? pad * 0.4 : pad;
  if (!(hi > lo)) { lo = p * 0.999; hi = p * 1.001; }
  const z = Math.min(ZMAX, Math.max(ZMIN, zoom || 1)), half = (hi - lo) / 2 / z, mid0 = (lo + hi) / 2 + panY * 2 * half;
  lo = mid0 - half; hi = mid0 + half;
  const step = (hi - lo) / nRows;
  const rowOf = (px) => Math.floor((px - lo) / step);
  // time axis = the whole window, so a young session shows its data on the right and an empty area on the left (nothing is stretched)
  const cols = Math.min(MAXCOLS, Math.max(30, Math.round(windowMs / (windowMs <= 1200e3 ? 1000 : 30000))));
  const colOf = (t) => Math.min(cols - 1, Math.max(0, Math.floor(((t - t0) / windowMs) * cols)));
  const grid = new Float32Array(cols * nRows);
  const sizes = [];
  const cw = snaps.map((s) => colOf(s.t));
  snaps.forEach((s, i) => {
    const c = cw[i], tmp = new Map();
    for (const side of [s.bids, s.asks]) for (const [px, sz] of side) { const r = rowOf(px); if (r >= 0 && r < nRows) tmp.set(r, (tmp.get(r) || 0) + sz); }
    for (const [r, v] of tmp) { const k = c * nRows + r; if (v > grid[k]) grid[k] = v; }       // several snapshots in one column: keep the biggest resting size
  });
  for (let i = 0; i < grid.length; i += 3) if (grid[i] > 0) sizes.push(grid[i]);
  const maxV = Math.max(1e-12, pctile(sizes, 0.985));
  // ---- walls + collection events (per snapshot, so they do not depend on the column binning)
  const med = pctile(sizes, 0.5), p90 = pctile(sizes, 0.9);
  const wallMin = Math.max(p90, med * 2.5);
  const holdMs = windowMs <= 1200e3 ? 4000 : 60000;
  const events = [];
  const walls = new Map();      // row -> { side, size, since }
  snaps.forEach((s, i) => {
    const mid = mids[i], pr = rowOf(mid), cur = new Map();
    for (const side of [s.bids, s.asks]) for (const [px, sz] of side) { const r = rowOf(px); if (r >= 0 && r < nRows) cur.set(r, (cur.get(r) || 0) + sz); }
    for (const [r, w] of [...walls]) {
      const v = cur.get(r) || 0;
      if (v < w.size * 0.4) {
        if (Math.abs(r - pr) <= 2 && s.t - w.since >= holdMs) events.push({ t: s.t, col: cw[i], row: r, price: lo + (r + 0.5) * step, side: w.side, size: w.size });
        walls.delete(r);
      } else if (v > w.size) w.size = v;
    }
    if (wallMin > 0) for (const [r, v] of cur) if (v >= wallMin && !walls.has(r)) walls.set(r, { side: (lo + (r + 0.5) * step) < mid ? 'bid' : 'ask', size: v, since: s.t });
  });
  const merged = [];
  for (const e of events) {
    const m = merged.find((q) => q.side === e.side && Math.abs(q.row - e.row) <= 2 && Math.abs(q.t - e.t) <= holdMs);
    if (m) { m.size = Math.max(m.size, e.size); } else merged.push({ ...e });
  }
  const bigs = (store.bigPrints || []).filter((b) => b.t >= t0 && b.p >= lo && b.p <= hi).map((b) => ({ ...b, col: colOf(b.t) }));
  return { ok: true, t0, t1, windowMs, cols, nRows, lo, hi, step, grid, maxV, mids, cw, times: snaps.map((s) => s.t), events: merged.slice(-12), bigs, wallMin, haveMs: have, zoom: z };
}

// ---------------------------------------------------------------- drawing
const heatRgb = (x) => {         // 0..1 -> dark blue -> blue -> cyan -> yellow -> orange
  if (x <= 0.02) return null;
  const k = Math.min(1, x);
  if (k < 0.25) return [10 + 30 * k * 4, 40 + 80 * k * 4, 90 + 90 * k * 4, 0.55 * k * 4];
  if (k < 0.5) { const q = (k - 0.25) * 4; return [40 - 10 * q, 120 + 100 * q, 180 + 20 * q, 0.8]; }
  if (k < 0.75) { const q = (k - 0.5) * 4; return [30 + 220 * q, 220 + 10 * q, 200 - 170 * q, 0.9]; }
  const q = (k - 0.75) * 4; return [250, 230 - 110 * q, 30, 1];
};

export function drawLiquidity(canvas, data, { price, dark, store, hover = null }) {
  if (!canvas) return null;
  const host = canvas.parentElement;
  const w = Math.max(260, Math.floor((host && host.clientWidth) || 340)), h = 300;
  let dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
  if (canvas.__w !== w || canvas.__h !== h || canvas.__dpr !== dpr) {
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    canvas.__w = w; canvas.__h = h; canvas.__dpr = dpr;
  }
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#060b16'; ctx.fillRect(0, 0, w, h);
  if (!data || !data.ok) {
    ctx.fillStyle = '#94a3b8'; ctx.font = '500 12px Inter, sans-serif'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillText('Order book liquidity එකතු කරමින්… (තත්පර කිහිපයක්)', 12, 26);
    return null;
  }
  const plotL = 0, plotR = w - AXIS_W - DOM_W, plotT = PAD_T, plotB = h - PAD_B, pw = plotR - plotL, ph = plotB - plotT;
  const yOf = (px) => plotB - ((px - data.lo) / (data.hi - data.lo)) * ph;
  const xOf = (c) => plotL + ((c + 0.5) / data.cols) * pw;
  // heat pixels via a small offscreen canvas (cols x rows), scaled up
  if (typeof document !== 'undefined') {
    const off = drawLiquidity.__off || (drawLiquidity.__off = document.createElement('canvas'));
    off.width = data.cols; off.height = data.nRows;
    const octx = off.getContext('2d'), img = octx.createImageData(data.cols, data.nRows);
    for (let c = 0; c < data.cols; c++) for (let r = 0; r < data.nRows; r++) {
      const col = heatRgb(data.grid[c * data.nRows + r] / data.maxV);
      if (!col) continue;
      const o = ((data.nRows - 1 - r) * data.cols + c) * 4;
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = Math.round(col[3] * 255);
    }
    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, plotL, plotT, pw, ph);
  }
  // price grid + axis
  ctx.font = '500 9.5px Inter, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const ticks = 6;
  for (let i = 0; i <= ticks; i++) {
    const px = data.lo + ((data.hi - data.lo) * i) / ticks, y = yOf(px);
    ctx.strokeStyle = 'rgba(148,163,184,0.12)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(plotL, y); ctx.lineTo(plotR, y); ctx.stroke();
    ctx.fillStyle = '#94a3b8'; ctx.fillText(formatPrice(px), plotR + DOM_W + 4, y);
  }
  // time labels
  ctx.textAlign = 'center'; ctx.fillStyle = '#64748b'; ctx.textBaseline = 'alphabetic';
  for (let i = 0; i <= 4; i++) { const t = data.t0 + ((data.t1 - data.t0) * i) / 4; ctx.fillText(timeLbl(t, data.windowMs), plotL + (pw * i) / 4 + (i === 0 ? 14 : (i === 4 ? -14 : 0)), h - 5); }
  // price line (mid price of each snapshot)
  ctx.strokeStyle = 'rgba(248,250,252,0.3)'; ctx.lineWidth = 1; ctx.beginPath();
  data.mids.forEach((m, i) => { const c = data.cw[i]; const x = xOf(c), y = Math.max(plotT, Math.min(plotB, yOf(m))); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.stroke();
  // big prints as bubbles (green = buyers hit the offer, red = sellers hit the bid)
  const maxBig = Math.max(1e-12, ...data.bigs.map((b) => b.v));
  for (const b of data.bigs) {
    const x = xOf(b.col), y = yOf(b.p), rad = 3 + 7 * Math.sqrt(b.v / maxBig);
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fillStyle = b.side === 'buy' ? 'rgba(34,197,94,0.55)' : 'rgba(239,68,68,0.55)'; ctx.fill();
    ctx.strokeStyle = b.side === 'buy' ? '#22c55e' : '#ef4444'; ctx.lineWidth = 1; ctx.stroke();
  }
  // "PRICE COLLECTS LIQUIDITY" markers
  data.events.forEach((e, i) => {
    const x = xOf(e.col), y = yOf(e.price);
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.8; ctx.setLineDash([3, 2]); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(250,204,21,0.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(Math.max(plotL, x - 70), y); ctx.lineTo(x - 9, y); ctx.stroke();
    if (i === data.events.length - 1) {
      const label = `PRICE COLLECTS LIQUIDITY · ${fmtVol(e.size)}`;
      ctx.font = '700 10px Inter, sans-serif'; const tw = ctx.measureText ? ctx.measureText(label).width + 12 : 170;
      const lx = Math.max(4, Math.min(plotR - tw - 4, x - tw / 2)), ly = Math.max(plotT + 4, Math.min(plotB - 20, y + (e.side === 'bid' ? 16 : -28)));
      ctx.fillStyle = '#ffffff'; ctx.fillRect(lx, ly, tw, 18); ctx.fillStyle = '#0f172a'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, lx + 6, ly + 9.5);
    }
  });
  // live DOM bars on the right + last price tag
  const book = store && store.book;
  if (book) {
    const maxS = Math.max(1e-12, ...[...book.bids, ...book.asks].filter((l) => l[0] >= data.lo && l[0] <= data.hi).map((l) => l[1]));
    for (const [side, col] of [[book.bids, 'rgba(34,197,94,0.75)'], [book.asks, 'rgba(239,68,68,0.75)']]) for (const [px, sz] of side) {
      if (px < data.lo || px > data.hi) continue;
      ctx.fillStyle = col; ctx.fillRect(plotR + 2, yOf(px) - 1, Math.max(1, (sz / maxS) * (DOM_W - 4)), Math.max(1.5, ph / data.nRows - 0.5));
    }
  }
  const yp = yOf(price);
  if (yp >= plotT && yp <= plotB) {
    ctx.strokeStyle = 'rgba(248,250,252,0.55)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(plotL, yp); ctx.lineTo(plotR, yp); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(plotR + DOM_W, yp - 7, AXIS_W, 14); ctx.fillStyle = '#0f172a'; ctx.font = '700 9.5px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(formatPrice(price), plotR + DOM_W + 3, yp + 0.5);
  }
  ctx.textBaseline = 'alphabetic';
  // REAL executed liquidations (Bybit feed): bubble + zone line. Green = long liquidated, red = short liquidated.
  const liqs = liqsInWindow(store, data).filter((l) => l.p >= data.lo && l.p <= data.hi);
  const biggest = liqs.reduce((m, l) => Math.max(m, l.usd), 0);
  ctx.save();
  ctx.font = '700 10px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 1.5;
  const labelled = new Set([...liqs].sort((a, b) => b.usd - a.usd).slice(0, 5));
  for (const l of liqs) {
    const x = plotL + Math.min(1, (l.t - data.t0) / data.windowMs) * pw, y = yOf(l.p), r = 4 + 12 * Math.sqrt(l.usd / biggest);
    const rgb = l.longLiquidated ? '34,197,94' : '239,68,68';
    ctx.strokeStyle = `rgba(${rgb},0.55)`; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(plotR, y); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = `rgba(${rgb},0.55)`; ctx.strokeStyle = `rgb(${rgb})`; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (labelled.has(l)) { ctx.fillStyle = '#fff'; ctx.fillText(usdTxt(l.usd), Math.max(22, Math.min(plotR - 22, x)), y - r - 7); }
  }
  ctx.restore();
  return { plotL, plotR, plotT, plotB };
}

// ---------------------------------------------------------------- mount
// Executed liquidations from the live feed: a zone line from the event to the right edge plus a diamond sized by USD value.
export function drawLiqs(canvas, data, box, liqs) {
  const shown = liqs.filter((l) => l.t >= data.t0 && l.t <= data.t1 && l.p >= data.lo && l.p <= data.hi);
  const g = canvas.getContext && canvas.getContext('2d');
  if (!g || !box || !shown.length) return liqs.filter((l) => l.t >= data.t0 && l.t <= data.t1);
  const max = Math.max(...shown.map((l) => l.v * l.p));
  g.save();
  for (const l of shown) {
    const x = box.plotL + (l.t - data.t0) / (data.t1 - data.t0) * (box.plotR - box.plotL);
    const y = box.plotB - (l.p - data.lo) / (data.hi - data.lo) * (box.plotB - box.plotT);
    const r = 4 + 9 * Math.sqrt(l.v * l.p / max);
    g.fillStyle = g.strokeStyle = l.longLiquidated ? '#22c55e' : '#ef4444';
    g.globalAlpha = 0.3; g.fillRect(x, y - 2, box.plotR - x, 4);
    g.globalAlpha = 0.9; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill();
  }
  g.restore();
  return liqs.filter((l) => l.t >= data.t0 && l.t <= data.t1);
}

export function midCandles(snaps, span) {
  const out = [];
  for (const s of snaps) {
    if (!s.bids.length || !s.asks.length) continue;
    const m = (s.bids[0][0] + s.asks[0][0]) / 2, t = Math.floor(s.t / span) * span, k = out[out.length - 1];
    if (k && k.t === t) { k.h = Math.max(k.h, m); k.l = Math.min(k.l, m); k.c = m; } else out.push({ t, o: m, h: m, l: m, c: m, span });
  }
  return out;
}

function drawCandles(canvas, data, box, candles) {
  const g = canvas.getContext && canvas.getContext('2d');
  if (!g || !box) return;
  const X = (t) => box.plotL + (t - data.t0) / (data.t1 - data.t0) * (box.plotR - box.plotL);
  const Y = (p) => box.plotB - (p - data.lo) / (data.hi - data.lo) * (box.plotB - box.plotT);
  g.save(); g.beginPath(); g.rect(box.plotL, box.plotT, box.plotR - box.plotL, box.plotB - box.plotT); g.clip();
  for (const k of candles) {
    if (k.t + k.span < data.t0 || k.t > data.t1) continue;
    const x = X(k.t), w = Math.max(2, X(k.t + k.span) - x), mid = x + w / 2;
    g.fillStyle = k.c >= k.o ? '#22c55e' : '#ef4444';
    g.fillRect(mid - 0.75, Y(k.h), 1.5, Math.max(1, Y(k.l) - Y(k.h)));
    g.fillRect(x + w * 0.15, Y(Math.max(k.o, k.c)), w * 0.7, Math.max(1.5, Math.abs(Y(k.o) - Y(k.c))));
  }
  g.restore();
}

export function mountLiquidity(host, st) {
  if (!host) return null;
  host.innerHTML = `
    <div class="card-title-row"><div class="card-title">Price Collects Liquidity · Heatmap</div><span class="stat-sub" id="of-lq-sub"></span></div>
    <div class="fp-bar fp-bar-inline">${WINDOWS.map(([, l], i) => `<button type="button" class="fp-btn ${st.win === i ? 'on' : ''}" data-lq="${i}" aria-pressed="${st.win === i ? 'true' : 'false'}">${l}</button>`).join('')}
      <button type="button" class="fp-btn" data-lqz="out" aria-label="Zoom out">−</button><button type="button" class="fp-btn" data-lqz="in" aria-label="Zoom in">+</button><button type="button" class="fp-btn" data-lqz="auto">Auto</button><button type="button" class="fp-btn" data-lqlock aria-pressed="true">✋ Chart</button><button type="button" class="fp-btn" data-lqfull aria-label="Full screen">⛶</button></div>
    <div class="of-canvas-wrap"><canvas class="of-canvas lq-canvas"></canvas></div>
    <div class="fp-info lq-info"></div>
    <div class="stat-sub lq-liqs"></div>
    <div class="stat-sub lq-walls"></div>
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-line" style="background:#f59e0b"></span> වැඩි resting liquidity (වෙළඳ order book)</span>
      <span class="legend-item"><span class="legend-line" style="background:#1d4ed8"></span> අඩු liquidity</span>
      <span class="legend-item">⚪ Price</span><span class="legend-item">Liquidation bubbles: කොළ = Long, රතු = Short</span><span class="legend-item">🟢/🔴 Big prints</span><span class="legend-item">◌ Price collects liquidity</span><span class="legend-item">◆ ඇත්ත liquidation (කොළ Long / රතු Short)</span>
    </div>
    <div class="stat-sub">Live Bybit order book (≤20m: 1s snapshots, 1H+: 30s snapshots) — page එක open වෙලා ඉඳන් එකතු කරපු දේ පමණයි (exchange එකෙන් පරණ order book ගන්න බෑ), ඒ නිසා 4H / 12H / 1D වල වම පැත්ත හිස්. Wall එකක් price ළඟදී කෑවම (size 60%+ අඩුවීම) තමයි “collects liquidity” කියලා tag කරන්නේ. Educational only.</div>`;
  const canvas = host.querySelector('.lq-canvas'), sub = host.querySelector('#of-lq-sub'), info = host.querySelector('.lq-info');
  const api = { el: { canvas, sub, info } };
  const walls = host.querySelector('.lq-walls');
  let kl = { key: '', at: 0, rows: [] };
  // 5m window: 10s candles from the live book mid. Longer windows: exchange klines, last candle ticked by the live price.
  const candlesFor = (d) => {
    const win = WINDOWS[st.win][0];
    if (win <= 300e3) return midCandles(d.store.heat || [], 10000);
    const [iv, span] = win <= 3600e3 ? ['1m', 60e3] : win <= 14400e3 ? ['5m', 300e3] : ['15m', 900e3];
    const key = `${d.pair}|${iv}`;
    if (d.pair && typeof fetch === 'function' && (kl.key !== key || Date.now() - kl.at > 15000)) {
      kl = { key, at: Date.now(), rows: kl.key === key ? kl.rows : [] };
      fetch(`/api/klines?symbol=${encodeURIComponent(d.pair)}&interval=${iv}&limit=300`).then((r) => (r.ok ? r.json() : null)).then((rows) => {
        if (Array.isArray(rows) && kl.key === key) { kl.rows = rows.map((r) => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], span })); redraw(); }
      }).catch(() => { /* retried after 15s */ });
    }
    let last = kl.rows[kl.rows.length - 1];
    if (last && d.price > 0 && Date.now() >= last.t + span) { last = { t: Math.floor(Date.now() / span) * span, o: d.price, h: d.price, l: d.price, c: d.price, span }; kl.rows.push(last); }
    if (last && d.price > 0) { last.c = d.price; last.h = Math.max(last.h, d.price); last.l = Math.min(last.l, d.price); }
    return kl.rows;
  };
  const liqOut = host.querySelector('.lq-liqs');
  const redraw = () => { if (st.lastD) api.draw(st.lastD); };
  // one finger: price (up/down) and time (sideways). two fingers: pinch zoom. "Page" mode gives vertical scrolling back.
  let locked = true;
  const pts = new Map();
  let resizeObserver = null;
  const redrawOnResize = () => { if (st.lastD) api.draw(st.lastD); };
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => redrawOnResize());
    resizeObserver.observe(host);
  } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', redrawOnResize);
  }
  if (canvas && canvas.addEventListener) {
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      if (!locked) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* browser may already own the pointer */ }
    });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => pts.delete(e.pointerId));
    canvas.addEventListener('pointermove', (e) => {
      if (!locked) return;
      const old = pts.get(e.pointerId); if (!old) return;
      const now = [e.clientX, e.clientY], otherEntry = [...pts].find(([id]) => id !== e.pointerId), other = otherEntry?.[1];
      pts.set(e.pointerId, now);
      if (other) {
        // Pinch distance controls price/time zoom; moving the midpoint pans the viewed region.
        const beforeDist = Math.max(24, Math.hypot(old[0] - other[0], old[1] - other[1]));
        const afterDist = Math.max(24, Math.hypot(now[0] - other[0], now[1] - other[1]));
        st.zoom = Math.min(ZMAX, Math.max(ZMIN, st.zoom * afterDist / beforeDist));
        const midDx = (now[0] - old[0]) * 0.5;
        const midDy = (now[1] - old[1]) * 0.5;
        st.panMs = Math.max(0, (st.panMs || 0) + midDx / Math.max(1, canvas.clientWidth) * WINDOWS[st.win][0]);
        st.panY = (st.panY || 0) + midDy / Math.max(1, canvas.clientHeight);
      } else {
        st.panY = (st.panY || 0) + (now[1] - old[1]) / Math.max(1, canvas.clientHeight);
        st.panMs = Math.max(0, (st.panMs || 0) + (now[0] - old[0]) / Math.max(1, canvas.clientWidth) * WINDOWS[st.win][0]);
      }
      const heat = (WINDOWS[st.win][0] <= 1200e3 ? st.lastD?.store.heat : st.lastD?.store.heatSlow) || [];
      st.panMs = Math.min(st.panMs, heat.length > 3 ? heat[heat.length - 1].t - heat[3].t : 0);
      redraw();
    });
  }
  api.draw = (d) => {
    if (!d || !d.store || !canvas) return null;
    const data = buildLiquidity(d.store, { windowMs: WINDOWS[st.win][0], price: d.price, zoom: st.zoom, panY: st.panY || 0, panMs: st.panMs || 0, candles: candlesFor(d) });
    const bk = d.store.book;
    if (walls && bk) {
      const top = (a, col, name) => `<div style="color:${col}"><b>${name}</b></div>` + [...a].sort((x, y) => y[1] - x[1]).slice(0, 4).sort((x, y) => y[0] - x[0])
        .map(([p, s]) => `<div style="display:flex;justify-content:space-between"><span>${formatPrice(p)}</span><span>${fmtVol(s)} · ${((p / d.price - 1) * 100).toFixed(3)}%</span></div>`).join('');
      const sum = (a) => a.reduce((t, l) => t + l[1], 0), b = sum(bk.bids), a = sum(bk.asks);
      const ql = data.ok ? liqsInWindow(d.store, data) : [];
      const tot = (long) => ql.filter((l) => l.longLiquidated === long).reduce((t, l) => t + l.usd, 0);
      const liqLine = '';
      const html = liqLine + top(bk.asks, '#ef4444', 'උඩ: ලොකු Ask walls') + top(bk.bids, '#22c55e', 'යට: ලොකු Bid walls') + `<div>Bids ${Math.round(b / (a + b || 1) * 100)}% · Asks ${Math.round(a / (a + b || 1) * 100)}%</div>`;
      if (walls.__h !== html) { walls.__h = html; walls.innerHTML = html; }
    }
    st.data = data;
    const box = drawLiquidity(canvas, data, { price: d.price, dark: d.dark, store: d.store });
    if (data.ok) drawCandles(canvas, data, box, candlesFor(d));
    const lq = data.ok ? drawLiqs(canvas, data, box, d.store.liqs || []) : [];
    if (liqOut) {
      const usd = (x) => '$' + Math.round(x).toLocaleString('en-US');
      const total = (long) => lq.filter((l) => !!l.longLiquidated === long).reduce((s, l) => s + l.v * l.p, 0);
      const html = `<div><b>ඇත්ත liquidations (Bybit, මේ chart කාලය · price = bankruptcy price)</b></div><div>Long ${usd(total(true))} · Short ${usd(total(false))}</div>`
        + (lq.length ? lq.slice(-5).reverse().map((l) => `<div style="color:${l.longLiquidated ? '#22c55e' : '#ef4444'}">${clock(l.t)} · ${l.longLiquidated ? 'Long' : 'Short'} · ${formatPrice(l.p)} · ${usd(l.v * l.p)}</div>`).join('') : '<div>තවම liquidation එකක් ආවේ නෑ.</div>');
      if (liqOut.__h !== html) { liqOut.__h = html; liqOut.innerHTML = html; }
    }
    if (sub) sub.textContent = data.ok ? `${WINDOWS[st.win][1]} · data ${Math.max(1, Math.round(data.haveMs / 60000))}m · zoom ×${st.zoom.toFixed(2)} · walls ≥ ${fmtVol(data.wallMin)} · collected ${data.events.length}` : 'collecting…';
    const last = data.ok && data.events.length ? data.events[data.events.length - 1] : null;
    const txt = last ? `${clock(last.t)} · ${last.side === 'bid' ? 'Bid' : 'Ask'} wall ${fmtVol(last.size)} @ ${formatPrice(last.price)} – price එක කෑවා (collected)` : 'තවම collected wall නෑ';
    if (info && info.__t !== txt) { info.__t = txt; info.textContent = txt; }
    return data;
  };
  const syncWindowButtons = () => {
    if (typeof host.querySelectorAll !== 'function') return;
    host.querySelectorAll('[data-lq]').forEach((x) => {
      const active = Number(x.dataset.lq) === st.win;
      x.classList.toggle('on', active);
      x.setAttribute('aria-pressed', String(active));
    });
  };
  // Capture timeframe clicks before page-level handlers. Explicit button types also
  // prevent accidental form submission/reload when this chart is embedded in a form.
  host.addEventListener('click', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!target || !host.contains(target)) return;
    const full = target.matches('[data-lqfull]');
    const lock = target.matches('[data-lqlock]');
    const z = target.matches('[data-lqz]') ? target : null;
    const b = target.matches('[data-lq]') ? target : null;
    if (!full && !lock && !z && !b) return;
    e.preventDefault();
    if (full) {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (host.requestFullscreen) host.requestFullscreen();
      host.style.overflow = 'auto';
      return;
    }
    if (lock) {
      locked = !locked; pts.clear();
      lock.textContent = locked ? '✋ Chart' : '↕ Page';
      canvas.style.touchAction = locked ? 'none' : 'pan-y';
      lock.setAttribute('aria-pressed', String(locked));
      return;
    }
    if (b) {
      const nextWin = Number.parseInt(b.dataset.lq, 10);
      if (Number.isInteger(nextWin) && nextWin >= 0 && nextWin < WINDOWS.length) {
        st.win = nextWin;
        st.panY = 0; st.panMs = 0; st.zoom = 1;
        syncWindowButtons();
      }
    }
    if (z) st.zoom = z.dataset.lqz === 'in'
      ? Math.min(ZMAX, +(st.zoom * 1.4).toFixed(3))
      : (z.dataset.lqz === 'out' ? Math.max(ZMIN, +(st.zoom / 1.4).toFixed(3)) : 1);
    if (!z || z.dataset.lqz === 'auto') { st.panY = 0; st.panMs = 0; }
    if (st.lastD) api.draw(st.lastD);
  }, true);
  syncWindowButtons();
  const drawOrig = api.draw; api.draw = (d) => { st.lastD = d; return drawOrig(d); };
  api.destroy = () => {
    pts.clear();
    if (resizeObserver) resizeObserver.disconnect();
    else if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') window.removeEventListener('resize', redrawOnResize);
  };
  return api;
}

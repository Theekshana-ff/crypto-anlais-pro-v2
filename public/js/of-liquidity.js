// "Price collects liquidity" chart (Order Flow page): a Bookmap style resting-liquidity heatmap built ONLY from the live Bybit order book
// (one snapshot per second kept in store.heat) + the live price line + big prints. When price walks into a big resting wall and the wall is
// eaten (its size collapses while price is at it) the chart tags the spot "PRICE COLLECTS LIQUIDITY". Nothing is invented: before the page
// has been open for a few seconds the chart simply says it is still collecting.
import { formatPrice } from './coins.js';

const WINDOWS = [[300e3, '5m'], [900e3, '15m'], [3600e3, '1H'], [14400e3, '4H'], [43200e3, '12H'], [86400e3, '1D']];
const ZMIN = 0.25, ZMAX = 8, MAXCOLS = 360;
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

export function createLqState() { return { win: 0, zoom: 1, data: null, hover: null }; }

// ---------------------------------------------------------------- pure data builder (tested in Node)
// Returns { ok, t0, t1, cols, nRows, lo, hi, step, grid (Float32Array cols*nRows, row 0 = lowest price), maxV, mids[], events[] } or { ok:false, reason }.
export function buildLiquidity(store, { windowMs = 600e3, nRows = 80, price = 0, zoom = 1, now = Date.now() } = {}) {
  // windows up to 20 min use the 1s snapshots, longer ones the 30s snapshots (both only cover the time this page has been open)
  const src = windowMs <= 1200e3 ? (store && store.heat) || [] : (store && store.heatSlow) || [];
  const t1 = src.length ? src[src.length - 1].t : now, t0 = t1 - windowMs;
  const snaps = src.filter((s) => s.t >= t0 && s.bids.length && s.asks.length);
  if (snaps.length < 3) return { ok: false, reason: 'collecting', have: snaps.length };
  const have = snaps[snaps.length - 1].t - snaps[0].t;
  const mids = snaps.map((s) => (s.bids[0][0] + s.asks[0][0]) / 2);
  const p = Number.isFinite(price) && price > 0 ? price : mids[mids.length - 1];
  // visible price range: where price has been, padded (auto: at most +-0.5% of price); zoom narrows (+) or widens (-) it around the centre
  let lo = Math.min(...mids), hi = Math.max(...mids);
  const pad = Math.max((hi - lo) * 0.6, p * 0.0012);
  lo = Math.max(lo - pad, p * 0.995); hi = Math.min(hi + pad, p * 1.005);
  if (!(hi > lo)) { lo = p * 0.999; hi = p * 1.001; }
  const z = Math.min(ZMAX, Math.max(ZMIN, zoom || 1)), mid0 = (lo + hi) / 2, half = (hi - lo) / 2 / z;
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
  ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.6; ctx.beginPath();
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
  return { plotL, plotR, plotT, plotB };
}

// ---------------------------------------------------------------- mount
export function mountLiquidity(host, st) {
  if (!host) return null;
  host.innerHTML = `
    <div class="card-title-row"><div class="card-title">Price Collects Liquidity · Heatmap</div><span class="stat-sub" id="of-lq-sub"></span></div>
    <div class="fp-bar fp-bar-inline">${WINDOWS.map(([, l], i) => `<button class="fp-btn ${st.win === i ? 'on' : ''}" data-lq="${i}">${l}</button>`).join('')}
      <button class="fp-btn" data-lqz="out" aria-label="Zoom out">−</button><button class="fp-btn" data-lqz="in" aria-label="Zoom in">+</button><button class="fp-btn" data-lqz="auto">Auto</button></div>
    <div class="of-canvas-wrap"><canvas class="of-canvas lq-canvas"></canvas></div>
    <div class="fp-info lq-info"></div>
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-line" style="background:#f59e0b"></span> වැඩි resting liquidity (වෙළඳ order book)</span>
      <span class="legend-item"><span class="legend-line" style="background:#1d4ed8"></span> අඩු liquidity</span>
      <span class="legend-item">⚪ Price</span><span class="legend-item">🟢/🔴 Big prints</span><span class="legend-item">◌ Price collects liquidity</span>
    </div>
    <div class="stat-sub">Live Bybit order book (≤20m: 1s snapshots, 1H+: 30s snapshots) — page එක open වෙලා ඉඳන් එකතු කරපු දේ පමණයි (exchange එකෙන් පරණ order book ගන්න බෑ), ඒ නිසා 4H / 12H / 1D වල වම පැත්ත හිස්. Wall එකක් price ළඟදී කෑවම (size 60%+ අඩුවීම) තමයි “collects liquidity” කියලා tag කරන්නේ. Educational only.</div>`;
  const canvas = host.querySelector('.lq-canvas'), sub = host.querySelector('#of-lq-sub'), info = host.querySelector('.lq-info');
  const api = { el: { canvas, sub, info } };
  api.draw = (d) => {
    if (!d || !d.store || !canvas) return null;
    const data = buildLiquidity(d.store, { windowMs: WINDOWS[st.win][0], price: d.price, zoom: st.zoom });
    st.data = data;
    drawLiquidity(canvas, data, { price: d.price, dark: d.dark, store: d.store });
    if (sub) sub.textContent = data.ok ? `${WINDOWS[st.win][1]} · data ${Math.max(1, Math.round(data.haveMs / 60000))}m · zoom ×${st.zoom.toFixed(2)} · walls ≥ ${fmtVol(data.wallMin)} · collected ${data.events.length}` : 'collecting…';
    const last = data.ok && data.events.length ? data.events[data.events.length - 1] : null;
    const txt = last ? `${clock(last.t)} · ${last.side === 'bid' ? 'Bid' : 'Ask'} wall ${fmtVol(last.size)} @ ${formatPrice(last.price)} – price එක කෑවා (collected)` : 'තවම collected wall නෑ';
    if (info && info.__t !== txt) { info.__t = txt; info.textContent = txt; }
    return data;
  };
  host.addEventListener('click', (e) => {
    const z = e.target && e.target.closest ? e.target.closest('[data-lqz]') : null;
    const b = e.target && e.target.closest ? e.target.closest('[data-lq]') : null;
    if (!b && !z) return;
    if (z) st.zoom = z.dataset.lqz === 'in' ? Math.min(ZMAX, +(st.zoom * 1.4).toFixed(3)) : (z.dataset.lqz === 'out' ? Math.max(ZMIN, +(st.zoom / 1.4).toFixed(3)) : 1);
    else st.win = Number(b.dataset.lq) || 0;
    host.querySelectorAll('[data-lq]').forEach((x) => x.classList.toggle('on', Number(x.dataset.lq) === st.win));
    if (st.lastD) api.draw(st.lastD);
  });
  const drawOrig = api.draw; api.draw = (d) => { st.lastD = d; return drawOrig(d); };
  return api;
}

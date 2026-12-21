// "Price collects liquidity" chart (Order Flow page): a Bookmap style resting-liquidity heatmap built ONLY from the live Bybit order book
// (1s snapshots for 20 min + 30s snapshots for 24h, kept in store.heat / store.heatSlow) + the live price line + big prints.
// When price walks into a big resting wall and the wall is eaten (its size collapses while price is at it) the spot is tagged "PRICE COLLECTS LIQUIDITY".
// v2.56.2: the time axis fits the data that really exists (a young session is not squashed into the right edge), time and price zoom separately,
// drag = pan (time + price), two-finger pinch / wheel = zoom, nice round price ticks, the price line is clipped instead of clamped.
import { formatPrice } from './coins.js';

const WINDOWS = [[300e3, '5m'], [900e3, '15m'], [3600e3, '1H'], [14400e3, '4H'], [43200e3, '12H'], [86400e3, '1D']];
const ZMIN = 0.25, ZMAX = 16, MAXCOLS = 400;
const AXIS_W = 60, PAD_T = 8, PAD_B = 18, DOM_W = 34;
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
const p2 = (n) => String(n).padStart(2, '0');
const clock = (t) => { const d = new Date(t); return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; };
const timeLbl = (t, view) => { const d = new Date(t); return view > 43200e3 ? `${p2(d.getDate())}/${p2(d.getMonth() + 1)} ${p2(d.getHours())}h` : (view <= 600e3 ? clock(t) : `${p2(d.getHours())}:${p2(d.getMinutes())}`); };
const pctile = (arr, q) => { if (!arr.length) return 0; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };
const niceStep = (raw) => { if (!(raw > 0)) return 1; const e = Math.floor(Math.log10(raw)), m = raw / 10 ** e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * 10 ** e; };

export function createLqState() { return { win: 0, zt: 1, zp: 1, panT: 0, panP: 0, data: null, geo: null }; }

// ---------------------------------------------------------------- pure data builder (tested in Node)
// opts: windowMs (the timeframe button), zt / zp (time / price zoom), panT (ms scrolled back from "now"), panP (price units scrolled), price.
export function buildLiquidity(store, { windowMs = 300e3, nRows = 90, price = 0, zt = 1, zp = 1, panT = 0, panP = 0, zoom = null, now = Date.now() } = {}) {
  if (zoom != null) { zt = zoom; zp = zoom; }
  const fineAll = (store && store.heat) || [], slowAll = (store && store.heatSlow) || [];
  const lastT = fineAll.length ? fineAll[fineAll.length - 1].t : (slowAll.length ? slowAll[slowAll.length - 1].t : now);
  const firstT = slowAll.length ? Math.min(slowAll[0].t, fineAll.length ? fineAll[0].t : Infinity) : (fineAll.length ? fineAll[0].t : lastT);
  const haveTotal = Math.max(0, lastT - firstT);
  if (fineAll.length < 3) return { ok: false, reason: 'collecting', have: fineAll.length };
  // visible span: the chosen timeframe, but never longer than the data that exists (+10%), at least 30s; zoom divides it
  const zT = Math.min(ZMAX, Math.max(ZMIN, zt)), zP = Math.min(ZMAX, Math.max(ZMIN, zp));
  const span = Math.max(30e3, Math.min(windowMs, haveTotal * 1.1 + 5e3));
  const viewMs = Math.max(10e3, span / zT);
  const maxBack = Math.max(0, haveTotal - viewMs * 0.25);
  const back = Math.min(Math.max(0, panT), maxBack);
  const tEnd = lastT - back, t0 = tEnd - viewMs;
  const fine = fineAll[0].t <= t0 + Math.max(5000, viewMs * 0.15);      // the 1s snapshots (last 20 min) cover this view
  const src = fine ? fineAll : (slowAll.length > 2 ? slowAll : fineAll);
  const snaps = src.filter((s) => s.t >= t0 && s.t <= tEnd && s.bids.length && s.asks.length);
  if (snaps.length < 3) return { ok: false, reason: 'collecting', have: snaps.length };
  const mids = snaps.map((s) => (s.bids[0][0] + s.asks[0][0]) / 2);
  const p = Number.isFinite(price) && price > 0 ? price : mids[mids.length - 1];
  // visible price range: where price was inside the view (+ padding), at most +-0.5% of price; zoom narrows / widens it around its centre; panP scrolls it
  let lo = Math.min(...mids), hi = Math.max(...mids);
  const pad = Math.max((hi - lo) * 0.5, p * 0.0008);
  lo -= pad; hi += pad;
  const c0 = (lo + hi) / 2, half0 = Math.max((hi - lo) / 2, p * 0.0006);
  const half = Math.min(half0, p * 0.005) / zP, centre = c0 + panP;
  lo = centre - half; hi = centre + half;
  const step = (hi - lo) / nRows;
  const rowOf = (px) => Math.floor((px - lo) / step);
  const colMs = fine ? 1000 : 30000;
  const cols = Math.min(MAXCOLS, Math.max(30, Math.round(viewMs / colMs)));
  const colOf = (t) => Math.min(cols - 1, Math.max(0, Math.floor(((t - t0) / viewMs) * cols)));
  const grid = new Float32Array(cols * nRows), sizes = [], cw = snaps.map((s) => colOf(s.t));
  const rowsOf = snaps.map((s) => { const m = new Map(); for (const side of [s.bids, s.asks]) for (const [px, sz] of side) { const r = rowOf(px); if (r >= 0 && r < nRows) m.set(r, (m.get(r) || 0) + sz); } return m; });
  rowsOf.forEach((m, i) => { for (const [r, v] of m) { const k = cw[i] * nRows + r; if (v > grid[k]) grid[k] = v; } });
  for (let i = 0; i < grid.length; i += 3) if (grid[i] > 0) sizes.push(grid[i]);
  const maxV = Math.max(1e-12, pctile(sizes, 0.985));
  // ---- walls + collection events
  const med = pctile(sizes, 0.5), p90 = pctile(sizes, 0.9), wallMin = Math.max(p90, med * 2.5), holdMs = fine ? 4000 : 60000;
  const events = [], walls = new Map();
  snaps.forEach((s, i) => {
    const pr = rowOf(mids[i]), cur = rowsOf[i];
    for (const [r, w] of [...walls]) {
      const v = cur.get(r) || 0;
      if (v < w.size * 0.4) { if (Math.abs(r - pr) <= 2 && s.t - w.since >= holdMs) events.push({ t: s.t, col: cw[i], row: r, price: lo + (r + 0.5) * step, side: w.side, size: w.size }); walls.delete(r); }
      else if (v > w.size) w.size = v;
    }
    if (wallMin > 0) for (const [r, v] of cur) if (v >= wallMin && !walls.has(r)) walls.set(r, { side: (lo + (r + 0.5) * step) < mids[i] ? 'bid' : 'ask', size: v, since: s.t });
  });
  const merged = [];
  for (const e of events) { const m = merged.find((q) => q.side === e.side && Math.abs(q.row - e.row) <= 2 && Math.abs(q.t - e.t) <= holdMs); if (m) m.size = Math.max(m.size, e.size); else merged.push({ ...e }); }
  const bigs = (store.bigPrints || []).filter((b) => b.t >= t0 && b.t <= tEnd && b.p >= lo && b.p <= hi).map((b) => ({ ...b, col: colOf(b.t) }));
  return { ok: true, t0, t1: tEnd, windowMs, viewMs, cols, nRows, lo, hi, step, grid, maxV, mids, cw, times: snaps.map((s) => s.t), events: merged.slice(-12), bigs, wallMin, haveMs: haveTotal, zt: zT, zp: zP, back, maxBack, atLive: back <= 0, fine };
}

// ---------------------------------------------------------------- drawing
const heatRgb = (x) => {         // 0..1 -> dark blue -> blue -> cyan -> yellow -> orange
  if (x <= 0.02) return null;
  const k = Math.min(1, x);
  if (k < 0.25) return [10 + 120 * k, 40 + 320 * k, 90 + 360 * k, 0.55 * k * 4];
  if (k < 0.5) { const q = (k - 0.25) * 4; return [40 - 10 * q, 120 + 100 * q, 180 + 20 * q, 0.8]; }
  if (k < 0.75) { const q = (k - 0.5) * 4; return [30 + 220 * q, 220 + 10 * q, 200 - 170 * q, 0.9]; }
  const q = (k - 0.75) * 4; return [250, 230 - 110 * q, 30, 1];
};

export function drawLiquidity(canvas, data, { price, store }) {
  if (!canvas) return null;
  const host = canvas.parentElement;
  const w = Math.max(260, Math.floor((host && host.clientWidth) || 340)), h = 320;
  const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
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
  const xOfT = (t) => plotL + ((t - data.t0) / data.viewMs) * pw;
  const xOf = (c) => plotL + ((c + 0.5) / data.cols) * pw;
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
  // round price ticks
  ctx.font = '500 9.5px Inter, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const ps = niceStep((data.hi - data.lo) / 6);
  for (let px = Math.ceil(data.lo / ps) * ps; px <= data.hi; px += ps) {
    const y = yOf(px);
    ctx.strokeStyle = 'rgba(148,163,184,0.14)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(plotL, y); ctx.lineTo(plotR, y); ctx.stroke();
    ctx.fillStyle = '#94a3b8'; ctx.fillText(formatPrice(px), plotR + DOM_W + 4, y);
  }
  // time ticks
  ctx.textAlign = 'center'; ctx.fillStyle = '#64748b'; ctx.textBaseline = 'alphabetic';
  for (let i = 0; i <= 4; i++) {
    const t = data.t0 + (data.viewMs * i) / 4, x = plotL + (pw * i) / 4;
    ctx.strokeStyle = 'rgba(148,163,184,0.08)'; ctx.beginPath(); ctx.moveTo(x, plotT); ctx.lineTo(x, plotB); ctx.stroke();
    ctx.fillText(timeLbl(t, data.viewMs), Math.min(plotR - 22, Math.max(24, x)), h - 5);
  }
  ctx.save(); ctx.beginPath(); ctx.rect(plotL, plotT, pw, ph); ctx.clip();
  // price line (clipped to the plot, never clamped)
  ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.3; ctx.lineJoin = 'round'; ctx.beginPath();
  data.mids.forEach((m, i) => { const x = xOfT(data.times[i]), y = yOf(m); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.stroke();
  const maxBig = Math.max(1e-12, ...data.bigs.map((b) => b.v));
  for (const b of data.bigs) {
    const x = xOf(b.col), y = yOf(b.p), rad = 3 + 6 * Math.sqrt(b.v / maxBig);
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fillStyle = b.side === 'buy' ? 'rgba(34,197,94,0.5)' : 'rgba(239,68,68,0.5)'; ctx.fill();
    ctx.strokeStyle = b.side === 'buy' ? '#22c55e' : '#ef4444'; ctx.lineWidth = 1; ctx.stroke();
  }
  data.events.forEach((e) => {
    const x = xOf(e.col), y = yOf(e.price);
    ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.6; ctx.setLineDash([3, 2]); ctx.stroke(); ctx.setLineDash([]);
  });
  ctx.restore();
  const last = data.events[data.events.length - 1];
  if (last) {                       // one label, for the newest event, kept inside the plot
    const x = xOf(last.col), y = yOf(last.price);
    if (y > plotT && y < plotB && x > plotL && x < plotR) {
      const label = `PRICE COLLECTS LIQUIDITY · ${fmtVol(last.size)}`;
      ctx.font = '700 10px Inter, sans-serif'; const tw = ctx.measureText ? ctx.measureText(label).width + 12 : 170;
      const lx = Math.max(4, Math.min(plotR - tw - 4, x - tw / 2)), ly = Math.max(plotT + 4, Math.min(plotB - 22, y + (last.side === 'bid' ? 14 : -30)));
      ctx.fillStyle = '#ffffff'; ctx.fillRect(lx, ly, tw, 18); ctx.fillStyle = '#0f172a'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, lx + 6, ly + 9.5);
    }
  }
  // live DOM bars (only while looking at the live edge) + last price tag
  const book = store && store.book;
  if (book && data.atLive) {
    const inView = [...book.bids, ...book.asks].filter((l) => l[0] >= data.lo && l[0] <= data.hi);
    const maxS = Math.max(1e-12, ...inView.map((l) => l[1]));
    for (const [side, col] of [[book.bids, 'rgba(34,197,94,0.75)'], [book.asks, 'rgba(239,68,68,0.75)']]) for (const [px, sz] of side) {
      if (px < data.lo || px > data.hi) continue;
      ctx.fillStyle = col; ctx.fillRect(plotR + 2, yOf(px) - 1, Math.max(1, (sz / maxS) * (DOM_W - 4)), Math.max(1.5, ph / data.nRows - 0.5));
    }
  }
  const yp = yOf(price);
  if (yp >= plotT && yp <= plotB) {
    ctx.strokeStyle = 'rgba(248,250,252,0.5)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(plotL, yp); ctx.lineTo(plotR, yp); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(plotR + DOM_W, yp - 7, AXIS_W, 14); ctx.fillStyle = '#0f172a'; ctx.font = '700 9.5px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(formatPrice(price), plotR + DOM_W + 3, yp + 0.5);
  }
  if (!data.atLive) { ctx.fillStyle = 'rgba(250,204,21,0.95)'; ctx.font = '700 9.5px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('⏪ past — Live ඔබන්න', 6, plotT + 10); }
  ctx.textBaseline = 'alphabetic';
  return { plotL, plotR, plotT, plotB, pw, ph };
}

// ---------------------------------------------------------------- mount (toolbar, drag = pan, pinch / wheel = zoom)
export function mountLiquidity(host, st) {
  if (!host) return null;
  host.innerHTML = `
    <div class="card-title-row"><div class="card-title">Price Collects Liquidity · Heatmap</div><span class="stat-sub" id="of-lq-sub"></span></div>
    <div class="fp-bar fp-bar-inline">${WINDOWS.map(([, l], i) => `<button class="fp-btn ${st.win === i ? 'on' : ''}" data-lq="${i}">${l}</button>`).join('')}</div>
    <div class="fp-bar fp-bar-inline" style="margin-top:6px">
      <button class="fp-btn" data-lqz="tout" aria-label="Time zoom out">⟷ −</button><button class="fp-btn" data-lqz="tin" aria-label="Time zoom in">⟷ +</button>
      <button class="fp-btn" data-lqz="pout" aria-label="Price zoom out">↕ −</button><button class="fp-btn" data-lqz="pin" aria-label="Price zoom in">↕ +</button>
      <button class="fp-btn" data-lqz="auto">Auto</button><button class="fp-btn on" data-lqz="live">⏩ Live</button>
    </div>
    <div class="of-canvas-wrap lq-wrap" style="touch-action:none"><canvas class="of-canvas lq-canvas" style="touch-action:none"></canvas></div>
    <div class="fp-info lq-info"></div>
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-line" style="background:#f59e0b"></span> වැඩි resting liquidity</span>
      <span class="legend-item"><span class="legend-line" style="background:#1d4ed8"></span> අඩු liquidity</span>
      <span class="legend-item">⚪ Price</span><span class="legend-item">🟢/🔴 Big prints</span><span class="legend-item">◌ Price collects liquidity</span>
    </div>
    <div class="stat-sub">Drag = වමට/දකුණට, උඩ/පහළ pan · ඇඟිලි දෙකෙන් pinch හෝ ⟷ ↕ බොත්තම් = zoom. Live Bybit order book (≤20m: 1s, ඊට වැඩි: 30s snapshots) — page එක open වෙලා ඉඳන් එකතු කරපු දේ පමණයි (exchange එකෙන් පරණ order book ගන්න බෑ). Wall එකක් price ළඟදී 60%+ අඩු වුණාම “collects liquidity” tag කරයි. Educational only.</div>`;
  const canvas = host.querySelector('.lq-canvas'), sub = host.querySelector('#of-lq-sub'), info = host.querySelector('.lq-info');
  const api = { el: { canvas, sub, info } };
  const clampZ = (z) => Math.min(ZMAX, Math.max(ZMIN, +z.toFixed(3)));
  const redraw = () => { if (st.lastD) api.draw(st.lastD); };
  api.draw = (d) => {
    if (!d || !d.store || !canvas) return null;
    st.lastD = d;
    const data = buildLiquidity(d.store, { windowMs: WINDOWS[st.win][0], price: d.price, zt: st.zt, zp: st.zp, panT: st.panT, panP: st.panP });
    st.data = data;
    st.geo = drawLiquidity(canvas, data, { price: d.price, store: d.store });
    if (sub) sub.textContent = data.ok ? `${WINDOWS[st.win][1]} · view ${data.viewMs >= 3600e3 ? (data.viewMs / 3600e3).toFixed(1) + 'h' : Math.max(1, Math.round(data.viewMs / 60e3)) + 'm'} · data ${data.haveMs >= 3600e3 ? (data.haveMs / 3600e3).toFixed(1) + 'h' : Math.max(1, Math.round(data.haveMs / 60e3)) + 'm'} · ⟷×${data.zt.toFixed(2)} ↕×${data.zp.toFixed(2)} · collected ${data.events.length}` : 'collecting…';
    const last = data.ok && data.events.length ? data.events[data.events.length - 1] : null;
    const txt = last ? `${clock(last.t)} · ${last.side === 'bid' ? 'Bid' : 'Ask'} wall ${fmtVol(last.size)} @ ${formatPrice(last.price)} – price එක කෑවා (collected)` : 'තවම collected wall නෑ';
    if (info && info.__t !== txt) { info.__t = txt; info.textContent = txt; }
    const lv = host.querySelector('[data-lqz="live"]'); if (lv && lv.classList) lv.classList.toggle('on', st.panT <= 0 && st.panP === 0);
    return data;
  };
  host.addEventListener('click', (e) => {
    const z = e.target && e.target.closest ? e.target.closest('[data-lqz]') : null;
    const b = e.target && e.target.closest ? e.target.closest('[data-lq]') : null;
    if (!b && !z) return;
    if (z) {
      const k = z.dataset.lqz;
      if (k === 'tin') st.zt = clampZ(st.zt * 1.5); else if (k === 'tout') st.zt = clampZ(st.zt / 1.5);
      else if (k === 'pin') st.zp = clampZ(st.zp * 1.5); else if (k === 'pout') st.zp = clampZ(st.zp / 1.5);
      else if (k === 'auto') { st.zt = 1; st.zp = 1; st.panT = 0; st.panP = 0; } else if (k === 'live') { st.panT = 0; st.panP = 0; }
    } else { st.win = Number(b.dataset.lq) || 0; st.panT = 0; st.panP = 0; st.zt = 1; st.zp = 1; }
    host.querySelectorAll('[data-lq]').forEach((x) => x.classList.toggle('on', Number(x.dataset.lq) === st.win));
    redraw();
  });
  // drag = pan, two fingers = pinch zoom (horizontal spread -> time, vertical spread -> price), wheel = zoom both
  if (canvas && canvas.addEventListener) {
    const pts = new Map(); let pinch = null;
    canvas.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { dx: Math.max(10, Math.abs(a.x - b.x)), dy: Math.max(10, Math.abs(a.y - b.y)), zt: st.zt, zp: st.zp }; } });
    canvas.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId); if (!prev) return;
      const cur = { x: e.clientX, y: e.clientY }; pts.set(e.pointerId, cur);
      const dat = st.data, geo = st.geo;
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        st.zt = clampZ(pinch.zt * (Math.max(10, Math.abs(a.x - b.x)) / pinch.dx)); st.zp = clampZ(pinch.zp * (Math.max(10, Math.abs(a.y - b.y)) / pinch.dy));
        redraw(); return;
      }
      if (pts.size === 1 && dat && dat.ok && geo) {
        st.panT = Math.min(dat.maxBack, Math.max(0, (st.panT || 0) + ((cur.x - prev.x) / geo.pw) * dat.viewMs));
        st.panP = (st.panP || 0) + ((cur.y - prev.y) / geo.ph) * (dat.hi - dat.lo);
        redraw();
      }
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const f = e.deltaY < 0 ? 1.2 : 1 / 1.2; st.zt = clampZ(st.zt * f); st.zp = clampZ(st.zp * f); redraw(); }, { passive: false });
  }
  return api;
}

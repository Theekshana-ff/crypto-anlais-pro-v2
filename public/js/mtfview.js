// v2.35.0: Multi-Timeframe chart + entry-card helpers.
// Pure helpers (tested in tests/mtf-chart-test.mjs) + drag / pinch / crosshair gestures for the MTF chart canvas.
import { formatPrice } from './coins.js';

// ---- layer presets (one tap = a clean set of chart layers) ----
export const LAYER_PRESETS = {
  clean: { label: 'Clean', on: ['bos', 'fplan', 'plan'] },
  smc: { label: 'SMC', on: ['bos', 'choch', 'ob', 'fvg', 'liq', 'plan'] },
  ict: { label: 'ICT', on: ['bos', 'ote', 'ob', 'fvg', 'liq', 'plan'] },
  fib: { label: 'Fib', on: ['fib', 'gp', 'plan'] },
  all: { label: 'All', on: ['bos', 'choch', 'ob', 'fvg', 'ote', 'gp', 'fib', 'liq', 'forecast', 'fplan', 'plan'] }
};
const KEEP_AS_IS = ['vol', 'ema'];   // Volume and EMA are display aids: presets never switch them

export function applyLayerPreset(id, current) {
  const p = LAYER_PRESETS[id];
  if (!p) return null;
  const next = {};
  for (const k of Object.keys(current || {})) next[k] = KEEP_AS_IS.includes(k) ? !!current[k] : p.on.includes(k);
  return next;
}

// ---- numbers shown on the chart / plan cards ----
// % move from the entry price to `v`, signed in the TRADE direction: TP = +, SL = -.
export function pctMove(entry, v, direction) {
  if (!Number.isFinite(entry) || !Number.isFinite(v) || entry <= 0) return null;
  const raw = (v - entry) / entry * 100;
  return direction === 'SHORT' ? -raw : raw;
}
export function fmtPctSigned(p) {
  if (!Number.isFinite(p)) return '';
  const a = Math.abs(p);
  return `${p >= 0 ? '+' : '−'}${a.toFixed(a < 10 ? 2 : 1)}%`;
}

// ---- candle close countdown ----
export function candleCountdown(lastOpenMs, tfMs, nowMs) {
  if (!Number.isFinite(lastOpenMs) || !Number.isFinite(tfMs) || tfMs <= 0 || !Number.isFinite(nowMs)) return null;
  const left = lastOpenMs + tfMs - nowMs;
  if (left <= 0 || left > tfMs + 1000) return null;       // candle already closed, or the data is not the live candle
  const s = Math.floor(left / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p2 = (n) => String(n).padStart(2, '0');
  if (d > 0) return `${d}d ${p2(h)}h ${p2(m)}m`;
  if (h > 0) return `${h}:${p2(m)}:${p2(sec)}`;
  return `${p2(m)}:${p2(sec)}`;
}

// ---- EMA (seeded with the simple average of the first n closes) ----
export function emaSeries(closes, n) {
  const out = new Array(closes.length).fill(null);
  if (!Array.isArray(closes) || n < 2 || closes.length < n) return out;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += closes[i];
  let e = sum / n;
  out[n - 1] = e;
  const k = 2 / (n + 1);
  for (let i = n; i < closes.length; i++) { e = closes[i] * k + e * (1 - k); out[i] = e; }
  return out;
}

// ---- zoom / pan limits (same limits as the Zoom and Pan buttons) ----
export function clampView(total, zoom, pan) {
  const maxZoom = Math.max(18, Math.min(180, total));
  const z = Math.max(18, Math.min(maxZoom, Math.round(Number(zoom) || 64)));
  const p = Math.max(0, Math.min(Math.max(0, total - z), Math.round(Number(pan) || 0)));
  return { zoom: z, pan: p };
}

// ---- plan text for the Copy button ----
export function planCopyText(pair, p, fmt = formatPrice) {
  if (!p || !p.ok) return '';
  const f = (n) => (Number.isFinite(n) ? fmt(n) : '-');
  const entry = Number.isFinite(p.entryPrice) ? p.entryPrice : (p.entryLow + p.entryHigh) / 2;
  const pc = (v) => { const m = pctMove(entry, v, p.direction); return m == null ? '' : ` (${fmtPctSigned(m)})`; };
  const lines = [`${pair} ${String(p.tf).toUpperCase()} ${p.direction}${p.method ? ` · ${String(p.method).toUpperCase()}` : ''}`];
  lines.push(p.entryType === 'MARKET' ? `Entry (market): ${f(p.entryPrice)}` : `Entry (${p.entryType || 'LIMIT'}): ${f(p.entryLow)} - ${f(p.entryHigh)}`);
  lines.push(`Stop Loss: ${f(p.stopLoss)}${pc(p.stopLoss)}`);
  for (const [k, v, rr] of [['TP1', p.tp1, p.rr1], ['TP2', p.tp2, p.rr2], ['TP3', p.tp3, p.rr3]]) {
    if (Number.isFinite(v)) lines.push(`${k}: ${f(v)}${pc(v)}${Number.isFinite(rr) ? ` · RR 1:${rr}` : ''}`);
  }
  lines.push('Educational analysis, not financial advice.');
  return lines.join('\n');
}

// ---- gestures ----
// ctl = { getGeo(), getView(), setView(zoom, pan), redraw(), ohlcEl }
// getGeo() returns what renderMTFChart returned: { pad, plotW, plotH, slotsTotal, count, baseAbs, lo, hi, vis }.
export function attachMtfGestures(canvas, ctl) {
  if (!canvas || !canvas.parentElement || !ctl || typeof ctl.getGeo !== 'function') return;
  const wrap = canvas.parentElement;
  canvas.style.touchAction = 'pan-y';            // up / down still scrolls the page, left / right drags the chart
  let ov = wrap.querySelector('canvas.mtf-cross');
  if (!ov) {
    ov = document.createElement('canvas');
    ov.className = 'mtf-cross';
    ov.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;';
    wrap.appendChild(ov);
  }
  const fmtBar = (c) => {
    if (!c) return '';
    const dt = new Date(c.time);
    const dStr = `${String(dt.getDate()).padStart(2, '0')} ${dt.toLocaleString('en-US', { month: 'short' })} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    const chg = c.open > 0 ? (c.close - c.open) / c.open * 100 : null;
    const cls = c.close >= c.open ? 'up' : 'down';
    const vol = Number(c.volume) > 0 ? ` · Vol <b>${Number(c.volume) >= 1e6 ? (c.volume / 1e6).toFixed(2) + 'M' : (Number(c.volume) >= 1e3 ? (c.volume / 1e3).toFixed(1) + 'K' : Number(c.volume).toFixed(0))}</b>` : '';
    return `<span>${dStr}</span><span>O <b>${formatPrice(c.open)}</b> · H <b>${formatPrice(c.high)}</b> · L <b>${formatPrice(c.low)}</b> · C <b class="${cls}">${formatPrice(c.close)}</b>${chg != null ? ` · <b class="${cls}">${fmtPctSigned(chg)}</b>` : ''}${vol}</span>`;
  };
  const lastBar = () => { const g = ctl.getGeo(); if (ctl.ohlcEl && g && g.vis && g.vis.length) ctl.ohlcEl.innerHTML = fmtBar(g.vis[g.vis.length - 1]); };
  lastBar();

  const idxAt = (x) => { const g = ctl.getGeo(); if (!g) return 0; const i = Math.round((x - g.pad.left) / g.plotW * g.slotsTotal - 0.5); return Math.max(0, Math.min(g.count - 1, i)); };
  const clearCross = () => { const c = ov.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, ov.width, ov.height); cross = null; lastBar(); };
  let cross = null;
  const drawCross = (x, y) => {
    const g = ctl.getGeo(); if (!g) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ov.style.width = canvas.style.width; ov.style.height = canvas.style.height;
    if (ov.width !== canvas.width) ov.width = canvas.width;
    if (ov.height !== canvas.height) ov.height = canvas.height;
    const c = ov.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, g.w, g.h);
    const i = idxAt(x);
    const cx = g.pad.left + ((i + 0.5) / g.slotsTotal) * g.plotW;
    const cy = Math.max(g.pad.top, Math.min(g.pad.top + g.plotH, y));
    const dark = document.body.classList.contains('dark');
    c.strokeStyle = dark ? 'rgba(226,232,240,0.55)' : 'rgba(30,41,59,0.55)'; c.lineWidth = 1; c.setLineDash([4, 3]);
    c.beginPath(); c.moveTo(cx, g.pad.top); c.lineTo(cx, g.pad.top + g.plotH); c.moveTo(g.pad.left, cy); c.lineTo(g.pad.left + g.plotW, cy); c.stroke(); c.setLineDash([]);
    const price = g.hi - (cy - g.pad.top) / g.plotH * (g.hi - g.lo);
    c.font = '700 10.5px Inter, sans-serif'; c.textBaseline = 'middle';
    const tag = (txt, tx, ty, w0) => { const tw = c.measureText(txt).width + 10; const bx = w0 ? Math.min(tx, g.w - tw - 2) : tx; c.fillStyle = '#1e293b'; c.fillRect(bx, ty - 9, tw, 18); c.fillStyle = '#fff'; c.fillText(txt, bx + 5, ty + 0.5); };
    tag(formatPrice(price), g.pad.left + g.plotW + 2, cy, false);
    const cd = g.vis[i];
    if (cd) { const dt = new Date(cd.time); tag(`${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`, Math.max(2, cx - 36), g.pad.top + g.plotH - 9, true); if (ctl.ohlcEl) ctl.ohlcEl.innerHTML = fmtBar(cd); }
    cross = { x: cx, y: cy };
  };

  let raf = 0;
  const schedule = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; ctl.redraw(); }); };
  const posOf = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pts = new Map();
  let dragAcc = 0, lastX = 0, moved = false, startPt = null, pinch0 = null;

  canvas.addEventListener('pointerdown', (e) => {
    const p = posOf(e); pts.set(e.pointerId, p);
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* some browsers refuse; dragging still works inside the canvas */ }
    if (pts.size === 1) { startPt = p; lastX = p.x; dragAcc = 0; moved = false; }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: ctl.getView().zoom }; moved = true; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = posOf(e);
    if (!pts.has(e.pointerId)) {                      // mouse hover: crosshair
      if (e.pointerType === 'mouse') drawCross(p.x, p.y);
      return;
    }
    pts.set(e.pointerId, p);
    const g = ctl.getGeo(); if (!g) return;
    if (pts.size >= 2 && pinch0) {
      const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const v = ctl.getView(); const next = ctl.setView(Math.round(pinch0.zoom * pinch0.d / d), v.pan);
      if (next.zoom !== v.zoom) { clearCross(); schedule(); }
      return;
    }
    if (!startPt) return;
    if (!moved && Math.abs(p.x - startPt.x) < 6) return;
    if (!moved && Math.abs(p.y - startPt.y) > Math.abs(p.x - startPt.x)) return;   // mostly vertical: the page scrolls
    moved = true;
    const slotW = g.plotW / g.slotsTotal;
    dragAcc += (p.x - lastX) / Math.max(slotW, 1); lastX = p.x;
    const whole = Math.trunc(dragAcc);
    if (whole !== 0) {
      dragAcc -= whole;
      const v = ctl.getView(); const next = ctl.setView(v.zoom, v.pan + whole);   // finger right = older candles
      if (next.pan !== v.pan) { clearCross(); schedule(); }
    }
  });
  const end = (e) => {
    const had = pts.has(e.pointerId);
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch0 = null;
    if (had && pts.size === 0 && !moved && startPt && e.type === 'pointerup') {      // a tap: show / hide the crosshair
      const p = posOf(e);
      if (cross && Math.abs(cross.x - p.x) < 14 && Math.abs(cross.y - p.y) < 14) clearCross();
      else if (e.pointerType !== 'mouse') drawCross(p.x, p.y);
    }
    if (pts.size === 0) startPt = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pts.size) clearCross(); });
  canvas.addEventListener('wheel', (e) => {
    const v = ctl.getView();
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); const next = ctl.setView(v.zoom + (e.deltaY > 0 ? 8 : -8), v.pan); if (next.zoom !== v.zoom) { clearCross(); schedule(); } }
    else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) { e.preventDefault(); const next = ctl.setView(v.zoom, v.pan + (e.deltaX > 0 ? -4 : 4)); if (next.pan !== v.pan) { clearCross(); schedule(); } }
  }, { passive: false });
}

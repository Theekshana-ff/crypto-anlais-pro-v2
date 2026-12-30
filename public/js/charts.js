import { fullHeight } from './fullscreen.js';
import { drawLook, endsFor, roomFor } from './ideaview.js';
import { axisPrice, formatPrice } from './coins.js';
import { CLOUD_AHEAD } from './indicators.js';
import { emaSeries, pctMove, fmtPctSigned } from './mtfview.js';

function setupCanvas(canvas, heightPx = 220) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(280, Math.floor(rect.width)); heightPx = fullHeight(canvas, heightPx);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${heightPx}px`;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(heightPx * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, heightPx);
  return { ctx, w, h: heightPx };
}

// label colours that stay readable on the dark page
const INK = { '#b91c1c': '#ff8b94', '#15803d': '#4ade80', '#dc2626': '#ff8b94', '#4b5563': '#c3cbd7', '#2563eb': '#8fb4ff', '#b45309': '#fbbf24', '#92400e': '#fbbf24', '#111827': '#e5e7eb', '#1e293b': '#e5e7eb', '#e5e7eb': '#263348' };
const ink = (c) => (document.body.classList.contains('dark') && INK[c]) || c;

// price range of a chart with a little air above and below, in proportion to the range: a fixed percent squeezed the candles of small timeframes
export const framed = (min, max) => { const air = (max - min) * 0.06 || max * 0.004; return [min - air, max + air]; };

function drawGrid(ctx, pad, plotW, plotH, rows = 4) {
  ctx.strokeStyle = document.body.classList.contains('dark') ? '#263348' : '#f1f5f9';
  ctx.lineWidth = 1;
  for (let i = 0; i <= rows; i++) {
    const y = pad.top + (plotH / rows) * i;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();
  }
}

function drawRoundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawPriceTag(ctx, x, y, text, bg = '#2563eb', fg = '#ffffff') {
  ctx.font = '700 10.5px Inter, sans-serif';
  const tw = ctx.measureText(text).width;
  const bw = tw + 10;
  const bh = 18;
  const rx = x;
  const ry = y - bh / 2;
  ctx.fillStyle = bg;
  drawRoundRectPath(ctx, rx, ry, bw, bh, 4);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, rx + 5, y + 0.5);
}

// The 💡 reading (ideaview.js): room on the right and the road, only while the newest candle is on screen
let idea = null;
export const setIdea = r => { idea = r; };
function look(vis, pan) {
  // levels stay while the chart is moved back; the road needs the newest candle
  const l = idea && pan && idea.lv ? { ...idea, idea: null } : pan ? null : idea, last = l && vis.length > 1 ? vis.length - 1 + Math.round((l.t - vis.at(-1).time) / (vis[1].time - vis[0].time)) : -1;
  if (last < 0 || (!pan && last >= vis.length)) return { n: 0, p: [], draw: () => {} };
  return { n: roomFor(l), p: endsFor(l), draw: (ctx, g) => drawLook(ctx, l, { ...g, X: i => g.X(last + i), dark: document.body.classList.contains('dark') }) };
}

export function chartWindow(total, defCount, view) {
  const v = view || {};
  const want = Math.round(defCount + (Number(v.delta) || 0));
  const count = Math.max(Math.min(12, total), Math.min(total, want));
  const maxPan = Math.max(0, total - count);
  const pan = Math.max(0, Math.min(maxPan, Math.round(Number(v.pan) || 0)));
  const end = total - pan;
  const start = Math.max(0, end - count);
  return { start, end, pan, count: end - start };
}

export function getVisibleSlice(candles, visCount = 48, panOffset = 0) {
  const total = candles.length;
  const count = Math.max(15, Math.min(total, visCount));
  const maxPan = Math.max(0, total - count);
  const pan = Math.max(0, Math.min(maxPan, panOffset));
  const end = total - pan;
  const start = Math.max(0, end - count);
  return candles.slice(start, end);
}

export function attachChartInspector(canvas, candles, visCount, ohlcEl, panOffset = 0, futureSlots = 0) {
  if (!canvas || !ohlcEl || !candles || !candles.length) return;
  const vis = getVisibleSlice(candles, visCount, panOffset);
  const fmtBar = (c) => {
    const dt = new Date(c.time);
    const dStr = `${String(dt.getDate()).padStart(2, '0')} ${dt.toLocaleString('en-US', { month: 'short' })} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    const cls = c.close >= c.open ? 'up' : 'down';
    return `<span>${dStr}</span><span>O <b>${formatPrice(c.open)}</b> · H <b>${formatPrice(c.high)}</b> · L <b>${formatPrice(c.low)}</b> · C <b class="${cls}">${formatPrice(c.close)}</b></span>`;
  };
  ohlcEl.innerHTML = fmtBar(vis[vis.length - 1]);

  const handlePos = (clientX) => {
    const rect = canvas.getBoundingClientRect();
    const rel = Math.max(0, Math.min(0.999, (clientX - rect.left - 8) / Math.max(rect.width - 72, 100)));
    const idx = Math.min(vis.length - 1, Math.max(0, Math.floor(rel * (vis.length + Math.max(futureSlots, look(vis, panOffset).n)))));
    ohlcEl.innerHTML = fmtBar(vis[idx]);
  };

  canvas.onmousemove = (e) => handlePos(e.clientX);
  canvas.ontouchmove = (e) => { if (e.touches[0]) handlePos(e.touches[0].clientX); };
  canvas.ontouchstart = (e) => { if (e.touches[0]) handlePos(e.touches[0].clientX); };
  canvas.onmouseleave = () => { ohlcEl.innerHTML = fmtBar(vis[vis.length - 1]); };
}

function drawCandles(ctx, candles, xFor, yFor, candleW) {
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const x = xFor(i);
    const up = c.close >= c.open;
    const col = up ? '#16a34a' : '#dc2626';
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 1.4;

    ctx.beginPath();
    ctx.moveTo(x, yFor(c.high));
    ctx.lineTo(x, yFor(c.low));
    ctx.stroke();

    const yOpen = yFor(c.open);
    const yClose = yFor(c.close);
    const top = Math.min(yOpen, yClose);
    const h = Math.max(2, Math.abs(yClose - yOpen));
    ctx.fillRect(x - candleW / 2, top, candleW, h);
  }
}

function drawDashedLine(ctx, x1, y1, x2, y2, color = '#94a3b8', dash = [4, 4], width = 1) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawLineSeries(ctx, series, startOffset, xFor, yFor, color, width = 1.8, dash = []) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (dash.length) ctx.setLineDash(dash);
  ctx.beginPath();
  let started = false;
  for (let i = 0; i < series.length; i++) {
    const v = series[i];
    if (v == null || !Number.isFinite(v)) continue;
    const x = xFor(i - startOffset);
    const y = yFor(v);
    if (!started) { ctx.moveTo(x, y); started = true; }
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

export function renderHomeChart(canvas, candles, visCount = 48, panOffset = 0) {
  const { ctx, w, h } = setupCanvas(canvas, 245);
  const vis = getVisibleSlice(candles, visCount, panOffset);
  const ahead = look(vis, panOffset);
  const pad = { top: 14, right: 64, bottom: 22, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const minP = Math.min(...vis.map(c => c.low), ...ahead.p);
  const maxP = Math.max(...vis.map(c => c.high), ...ahead.p);
  const padP = (maxP - minP) * 0.08 || maxP * 0.01;
  const lo = minP - padP, hi = maxP + padP;
  const maxV = Math.max(...vis.map(c => c.volume)) || 1;

  const xFor = i => pad.left + ((i + 0.5) / (vis.length + ahead.n)) * plotW;
  const yFor = p => pad.top + ((hi - p) / (hi - lo)) * plotH;
  const cw = Math.max(3, Math.min(10, (plotW / (vis.length + ahead.n)) * 0.62));

  drawGrid(ctx, pad, plotW, plotH, 4);

  for (let i = 0; i < vis.length; i++) {
    const c = vis[i];
    const vh = (c.volume / maxV) * (plotH * 0.22);
    ctx.fillStyle = c.close >= c.open ? 'rgba(22,163,74,0.16)' : 'rgba(220,38,38,0.15)';
    ctx.fillRect(xFor(i) - cw / 2, pad.top + plotH - vh, cw, vh);
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  ctx.fillStyle = '#6b7280';
  ctx.font = '500 10px Inter, sans-serif';
  ctx.textAlign = 'left';
  for (let i = 0; i <= 4; i++) {
    const val = hi - ((hi - lo) / 4) * i;
    const y = pad.top + (plotH / 4) * i;
    ctx.fillText(axisPrice(val), pad.left + plotW + 6, y + 3);
  }

  const last = vis[vis.length - 1];
  const ly = yFor(last.close);
  drawDashedLine(ctx, pad.left, ly, pad.left + plotW, ly, '#2563eb', [3, 3], 1);
  drawPriceTag(ctx, pad.left + plotW + 2, ly, axisPrice(last.close), '#2563eb');
  ahead.draw(ctx, { X: xFor, Y: yFor, left: pad.left, right: pad.left + plotW, top: pad.top, bottom: pad.top + plotH, axis: pad.right, keep: [ly] });
}

export function renderZonesChart(canvas, candles, data, layers, view) {
  const { ctx, w, h } = setupCanvas(canvas, 225);
  const win = chartWindow(candles.length, 34, view);
  const vis = candles.slice(win.start, win.end);
  const ahead = look(vis, win.pan);
  const pad = { top: 14, right: 64, bottom: 16, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const [lo, hi] = framed(Math.min(...vis.map(c => c.low), ...ahead.p, data.demand.low), Math.max(...vis.map(c => c.high), ...ahead.p, data.supply.high));
  const xFor = i => pad.left + ((i + 0.5) / (vis.length + ahead.n)) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(4, Math.min(11, (plotW / (vis.length + ahead.n)) * 0.6));

  drawGrid(ctx, pad, plotW, plotH, 4);

  // a zone starts at the candle that made it
  const zoneX = z => Math.max(pad.left, Math.min(pad.left + plotW - 20, xFor(data.recentStart + z.index - win.start) - cw / 2));
  if (layers.supply) {
    const yTop = yFor(data.supply.high);
    const yBot = Math.max(yTop + 14, yFor(data.supply.low));
    ctx.fillStyle = 'rgba(220, 38, 38, 0.13)';
    const zx = zoneX(data.supply);
    ctx.fillRect(zx, yTop, pad.left + plotW - zx, yBot - yTop);
    drawDashedLine(ctx, zx, yTop, pad.left + plotW, yTop, '#ef4444', [4, 3], 1);
    ctx.fillStyle = ink('#b91c1c');
    ctx.font = '600 10.5px Inter, sans-serif';
    ctx.fillText(`Supply · ${data.supply.status}`, Math.min(zx + 6, pad.left + plotW - 92), yTop + 11);
    ctx.fillStyle = '#6b7280';
    ctx.fillText(axisPrice(data.supply.high), pad.left + plotW + 5, yTop + 4);
  }

  if (layers.demand) {
    const yTop = yFor(data.demand.high);
    const yBot = Math.max(yTop + 14, yFor(data.demand.low));
    ctx.fillStyle = 'rgba(22, 163, 74, 0.14)';
    const zx = zoneX(data.demand);
    ctx.fillRect(zx, yTop, pad.left + plotW - zx, yBot - yTop);
    drawDashedLine(ctx, zx, yBot, pad.left + plotW, yBot, '#16a34a', [4, 3], 1);
    ctx.fillStyle = ink('#15803d');
    ctx.font = '600 10.5px Inter, sans-serif';
    ctx.fillText(`Demand · ${data.demand.status}`, Math.min(zx + 6, pad.left + plotW - 92), yTop + 11);
    ctx.fillStyle = '#6b7280';
    ctx.fillText(axisPrice(data.demand.low), pad.left + plotW + 5, yBot + 4);
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  if (layers.pivots) {
    let hiI = 0, loI = 0;
    for (let i = 1; i < vis.length; i++) {
      if (vis[i].high > vis[hiI].high) hiI = i;
      if (vis[i].low < vis[loI].low) loI = i;
    }
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#dc2626';
    ctx.beginPath(); ctx.arc(xFor(hiI), yFor(vis[hiI].high), 8, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#16a34a';
    ctx.beginPath(); ctx.arc(xFor(loI), yFor(vis[loI].low), 8, 0, Math.PI * 2); ctx.stroke();
  }

  const ly = yFor(data.price);
  drawDashedLine(ctx, pad.left, ly, pad.left + plotW, ly, '#94a3b8', [3, 3], 1);
  drawPriceTag(ctx, pad.left + plotW + 2, ly, axisPrice(data.price), '#2563eb');
  ahead.draw(ctx, { X: xFor, Y: yFor, left: pad.left, right: pad.left + plotW, top: pad.top, bottom: pad.top + plotH, axis: pad.right, keep: [ly] });
}

export function renderSMCChart(canvas, candles, data, layers, view) {
  const { ctx, w, h } = setupCanvas(canvas, 230);
  const win = chartWindow(candles.length, 34, view);
  const vis = candles.slice(win.start, win.end);
  const ahead = look(vis, win.pan);
  const closed = candles.length - (data.live ? 1 : 0), recentLen = Math.min(80, closed);
  const offset = win.start - (closed - recentLen);
  const pad = { top: 14, right: 64, bottom: 20, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const minP = Math.min(...vis.map(c => c.low), ...ahead.p, data.swingLow), maxP = Math.max(...vis.map(c => c.high), ...ahead.p, data.swingHigh);
  const room = (maxP - minP) * 0.09 || maxP * 0.004;
  const lo = minP - room, hi = maxP + room;
  const xFor = i => pad.left + ((i + 0.5) / (vis.length + ahead.n)) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(4, Math.min(11, (plotW / (vis.length + ahead.n)) * 0.6));

  drawGrid(ctx, pad, plotW, plotH, 4);

  const eqY = yFor(data.eq);
  drawDashedLine(ctx, pad.left, eqY, pad.left + plotW, eqY, '#cbd5e1', [3, 3], 1);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 10px Inter, sans-serif';
  ctx.fillText('EQ 50%', pad.left + 2, eqY - 4);

  // Every zone starts at the candle that made it, every break line runs from the broken swing to the candle that broke it.
  const right = pad.left + plotW;
  const xAt = idx => Math.max(pad.left, Math.min(right, xFor(idx - offset)));
  const zoneBox = (z, minH, fill, col, label) => {
    const x = Math.min(xAt(z.index) - (z.index >= offset ? cw / 2 : 0), right - 6);
    const y = yFor(z.high), y2 = Math.max(y + minH, yFor(z.low));
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, right - x, y2 - y);
    ctx.fillStyle = col;
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText(label, Math.max(pad.left + 2, Math.min(x + 4, right - ctx.measureText(label).width - 3)), y + 10);
  };
  const inView = z => z && z.index - offset < vis.length;
  if (layers.ob) {
    if (inView(data.bearishOB) && data.bearishOB.valid) zoneBox(data.bearishOB, 12, 'rgba(220, 38, 38, 0.14)', ink('#b91c1c'), `Bearish OB · ${data.bearishOB.status}`);
    if (inView(data.bullishOB) && data.bullishOB.valid) zoneBox(data.bullishOB, 12, 'rgba(22, 163, 74, 0.15)', ink('#15803d'), `Bullish OB · ${data.bullishOB.status}`);
  }
  if (layers.fvg && inView(data.fvg) && data.fvg.valid) zoneBox(data.fvg, 10, 'rgba(59, 130, 246, 0.22)', ink('#2563eb'), data.fvg.type);

  for (const ev of [data.lastCHoCH, data.lastBOS]) {
    if (!ev || ev.index < offset || ev.from - offset >= vis.length) continue;
    const y = yFor(ev.level), x1 = xAt(ev.from), x2 = xAt(ev.index), up = ev.dir === 'Bullish';
    drawDashedLine(ctx, x1, y, x2, y, up ? '#16a34a' : '#ef4444', [4, 3], 1.4);
    ctx.fillStyle = ink(up ? '#15803d' : '#b91c1c');
    ctx.font = '700 10px Inter, sans-serif';
    const txt = `${ev.type} ${up ? '↑' : '↓'}`;
    ctx.fillText(txt, Math.max(pad.left, Math.min((x1 + x2) / 2 - ctx.measureText(txt).width / 2, right - ctx.measureText(txt).width)), up ? y - 4 : y + 11);
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  if (layers.sweep) {
    if (data.sslSweep && data.sslSweep.index >= offset && data.sslSweep.index - offset < vis.length) {
      const si = data.sslSweep.index - offset;
      const sx = xFor(si), sy = yFor(data.sslSweep.sweepLow);
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = ink('#4b5563');
      ctx.font = '600 10px Inter, sans-serif';
      ctx.fillText('SSL sweep', Math.max(pad.left, sx - 24), Math.min(h - 4, sy + 16));
    }
    if (data.bslSweep && data.bslSweep.index >= offset && data.bslSweep.index - offset < vis.length) {
      const si = data.bslSweep.index - offset;
      const sx = xFor(si), sy = yFor(data.bslSweep.sweepHigh);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = ink('#4b5563');
      ctx.font = '600 10px Inter, sans-serif';
      ctx.fillText('BSL sweep', Math.max(pad.left, sx - 24), Math.max(12, sy - 12));
    }
  }

  const ly = yFor(data.price);
  ctx.fillStyle = '#7b8494';
  ctx.font = '500 10px Inter, sans-serif';
  ctx.textAlign = 'left';
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + (plotH / 4) * i;
    if (Math.abs(y - ly) > 14) ctx.fillText(axisPrice(hi - ((hi - lo) / 4) * i), pad.left + plotW + 6, y + 3);
  }
  drawPriceTag(ctx, pad.left + plotW + 2, ly, axisPrice(data.price), '#2563eb');
  ahead.draw(ctx, { X: xFor, Y: yFor, left: pad.left, right: pad.left + plotW, top: pad.top, bottom: pad.top + plotH, axis: pad.right, keep: [ly] });
}

export function renderPatternsChart(canvas, candles, data, layers, view) {
  const { ctx, w, h } = setupCanvas(canvas, 225);
  const win = chartWindow(candles.length, 34, view);
  const vis = candles.slice(win.start, win.end);
  const ahead = look(vis, win.pan);
  const pad = { top: 22, right: 64, bottom: 20, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const cp = data.chartPattern;
  const live = cp.status === 'Forming' || cp.status === 'Confirmed';   // no neckline / target for a pattern that is not there
  const top = cp.dir === -1;
  const lvls = live ? [cp.baseLevel, cp.neckline, cp.target] : [];
  const [lo, hi] = framed(Math.min(...vis.map(c => c.low), ...ahead.p, ...lvls), Math.max(...vis.map(c => c.high), ...ahead.p, ...lvls));
  const xFor = i => pad.left + ((i + 0.5) / (vis.length + ahead.n)) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(4, Math.min(11, (plotW / (vis.length + ahead.n)) * 0.6));

  drawGrid(ctx, pad, plotW, plotH, 4);

  const yTgt = yFor(cp.target);
  const yNeck = yFor(cp.neckline);
  const yBase = yFor(cp.baseLevel);

  if (live) {
  drawDashedLine(ctx, pad.left + plotW * 0.45, yTgt, pad.left + plotW, yTgt, '#60a5fa', [3, 3], 1.2);
  ctx.fillStyle = ink('#2563eb');
  ctx.font = '700 10.5px Inter, sans-serif';
  ctx.fillText(`Target ${axisPrice(cp.target)}`, pad.left + plotW * 0.45, yTgt - 5);

  const ax = pad.left + plotW * 0.88;
  ctx.strokeStyle = ink('#2563eb');
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(ax, yNeck); ctx.lineTo(ax, yTgt + (top ? -4 : 4)); ctx.stroke();
  ctx.fillStyle = ink('#2563eb');
  ctx.beginPath(); ctx.moveTo(ax, yTgt); ctx.lineTo(ax - 4, yTgt + (top ? -7 : 7)); ctx.lineTo(ax + 4, yTgt + (top ? -7 : 7)); ctx.closePath(); ctx.fill();

  }

  if (live && layers.neckline) {
    drawDashedLine(ctx, pad.left + plotW * 0.2, yNeck, pad.left + plotW, yNeck, '#f59e0b', [5, 3], 1.5);
    ctx.fillStyle = ink('#b45309');
    ctx.font = '600 10.5px Inter, sans-serif';
    ctx.fillText(`Neckline ${axisPrice(cp.neckline)}`, pad.left + plotW * 0.36, yNeck - 5);
  }

  if (live && layers.bottoms) {
    drawDashedLine(ctx, pad.left + plotW * 0.15, yBase, pad.left + plotW, yBase, top ? '#dc2626' : '#16a34a', [4, 3], 1.2);
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  if (live && layers.bottoms) {
    ctx.strokeStyle = top ? '#dc2626' : '#16a34a';
    ctx.lineWidth = 1.8;
    for (const p of [cp.p1Idx, cp.p2Idx]) {
      const i = data.recentStart + p - win.start;
      if (i < 0 || i >= vis.length) continue;
      ctx.beginPath(); ctx.arc(xFor(i), top ? yFor(vis[i].high) - 4 : yFor(vis[i].low) + 4, 6, 0, Math.PI * 2); ctx.stroke();
    }
  }

  const idx = data.recentStart + data.primaryCandle.index - win.start;   // the candle that really made the pattern
  if (layers.candlePat && idx >= 0 && idx < vis.length && data.primaryCandle.status !== 'None') {
    const c = vis[idx];
    const bx = xFor(idx) - cw * 1.4;
    const by = yFor(c.high) - 6;
    const bw = cw * 2.8;
    const bh = Math.max(22, yFor(c.low) - yFor(c.high) + 12);
    ctx.save();
    ctx.strokeStyle = ink('#2563eb');
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.restore();
    ctx.fillStyle = ink('#2563eb');
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText(data.primaryCandle.name, Math.max(pad.left, bx - 16), Math.min(h - 4, by + bh + 12));
  }

  const ly = yFor(data.price);
  drawPriceTag(ctx, pad.left + plotW + 2, ly, axisPrice(data.price), '#2563eb');
  ahead.draw(ctx, { X: xFor, Y: yFor, left: pad.left, right: pad.left + plotW, top: pad.top, bottom: pad.top + plotH, axis: pad.right, keep: [ly] });
}

export function renderMAChart(canvas, candles, data, layers, view) {
  const { ctx, w, h } = setupCanvas(canvas, 220);
  const win = chartWindow(candles.length, 40, view);
  const start = win.start;
  const vis = candles.slice(win.start, win.end);
  const ahead = look(vis, win.pan);
  const pad = { top: 14, right: 64, bottom: 16, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const vals = [...vis.map(c => c.low), ...vis.map(c => c.high), ...ahead.p];
  if (layers.ema20) vals.push(...data.ema20.slice(start, win.end).filter(v => v != null));
  if (layers.ema50) vals.push(...data.ema50.slice(start, win.end).filter(v => v != null));
  if (layers.ema200) vals.push(...data.ema200.slice(start, win.end).filter(v => v != null));
  const [lo, hi] = framed(Math.min(...vals), Math.max(...vals));

  const xFor = i => pad.left + ((i + 0.5) / (vis.length + ahead.n)) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(3.5, Math.min(10, (plotW / (vis.length + ahead.n)) * 0.58));

  drawGrid(ctx, pad, plotW, plotH, 4);
  drawCandles(ctx, vis, xFor, yFor, cw);

  if (layers.ema200) drawLineSeries(ctx, data.ema200.slice(start, win.end), 0, xFor, yFor, '#7c3aed', 2);
  if (layers.ema50) drawLineSeries(ctx, data.ema50.slice(start, win.end), 0, xFor, yFor, '#2563eb', 2);
  if (layers.ema20) drawLineSeries(ctx, data.ema20.slice(start, win.end), 0, xFor, yFor, '#ca8a04', 2);

  if (data.lastCross) {
    const ci = data.lastCross.index - start;
    if (ci >= 1 && ci < vis.length && data.ema20[data.lastCross.index] != null) {
      ctx.strokeStyle = ink('#111827');
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(xFor(ci), yFor(data.ema20[data.lastCross.index]), 7.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const ly = yFor(data.price);
  drawDashedLine(ctx, pad.left, ly, pad.left + plotW, ly, '#94a3b8', [3, 3], 1);
  drawPriceTag(ctx, pad.left + plotW + 2, ly, axisPrice(data.price), '#2563eb');
  ahead.draw(ctx, { X: xFor, Y: yFor, left: pad.left, right: pad.left + plotW, top: pad.top, bottom: pad.top + plotH, axis: pad.right, keep: [ly] });
}

export function renderIchimokuChart(canvas, candles, data, layers, view) {
  const { ctx, w, h } = setupCanvas(canvas, 220);
  const win = chartWindow(candles.length, 40, view);
  const start = win.start;
  const vis = candles.slice(win.start, win.end);
  const ahead = look(vis, win.pan), slots = vis.length + Math.max(ahead.n, CLOUD_AHEAD - win.pan);      // room for the cloud ahead
  const pad = { top: 14, right: 64, bottom: 18, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const sA = data.senkouA.slice(start, start + slots);
  const sB = data.senkouB.slice(start, start + slots);
  const tk = data.tenkan.slice(start, win.end);
  const kj = data.kijun.slice(start, win.end);
  const vals = [...vis.map(c => c.low), ...vis.map(c => c.high), ...ahead.p, ...sA.filter(v => v != null), ...sB.filter(v => v != null)];
  const [lo, hi] = framed(Math.min(...vals), Math.max(...vals));

  const xFor = i => pad.left + ((i + 0.5) / slots) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(2.5, Math.min(10, (plotW / slots) * 0.58));

  drawGrid(ctx, pad, plotW, plotH, 4);

  if (layers.cloud) {
    ctx.save();
    for (let i = 1; i < sA.length; i++) {
      if (sA[i] == null || sB[i] == null || sA[i - 1] == null || sB[i - 1] == null) continue;
      ctx.fillStyle = sA[i] >= sB[i] ? 'rgba(22, 163, 74, 0.16)' : 'rgba(220, 38, 38, 0.14)';
      ctx.beginPath();
      ctx.moveTo(xFor(i - 1), yFor(sA[i - 1]));
      ctx.lineTo(xFor(i), yFor(sA[i]));
      ctx.lineTo(xFor(i), yFor(sB[i]));
      ctx.lineTo(xFor(i - 1), yFor(sB[i - 1]));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    drawLineSeries(ctx, sA, 0, xFor, yFor, '#16a34a', 1.2);
    drawLineSeries(ctx, sB, 0, xFor, yFor, '#94a3b8', 1.1, [3, 3]);
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  if (layers.tenkan) drawLineSeries(ctx, tk, 0, xFor, yFor, '#2563eb', 1.8);
  if (layers.kijun) drawLineSeries(ctx, kj, 0, xFor, yFor, '#d97706', 1.8);
  if (layers.chikou) drawLineSeries(ctx, data.chikou.slice(start, win.end), 0, xFor, yFor, '#7c3aed', 1.4, [3, 2]);

  const ly = yFor(data.price);
  drawDashedLine(ctx, pad.left, ly, pad.left + plotW, ly, '#94a3b8', [3, 3], 1);
  drawPriceTag(ctx, pad.left + plotW + 2, ly, axisPrice(data.price), '#2563eb');
  ahead.draw(ctx, { X: xFor, Y: yFor, left: pad.left, right: pad.left + plotW, top: pad.top, bottom: pad.top + plotH, axis: pad.right, keep: [ly] });
}

export function renderRSIChart(canvas, candles, data, layers, view) {
  const { ctx, w, h } = setupCanvas(canvas, 250);
  const win = chartWindow(candles.length, 36, view);
  const start = win.start;
  const vis = candles.slice(win.start, win.end);
  const ahead = look(vis, win.pan);
  const rsiVis = data.rsi.slice(start, win.end);

  const pad = { top: 10, right: 56, bottom: 12, left: 8 };
  const plotW = w - pad.left - pad.right;
  const topH = h > 250 ? Math.round(h * 0.62) : 110;      // full screen: the candles get most of it
  const gap = 16;
  const botTop = pad.top + topH + gap;
  const botH = h - botTop - pad.bottom;

  const [lo, hi] = framed(Math.min(...vis.map(c => c.low), ...ahead.p), Math.max(...vis.map(c => c.high), ...ahead.p));
  const xFor = i => pad.left + ((i + 0.5) / (vis.length + ahead.n)) * plotW;
  const yPrice = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * topH;
  const yRsi = v => botTop + ((100 - v) / 100) * botH;
  const cw = Math.max(4, Math.min(10, (plotW / (vis.length + ahead.n)) * 0.58));

  drawCandles(ctx, vis, xFor, yPrice, cw);

  ctx.strokeStyle = ink('#e5e7eb');
  ctx.beginPath(); ctx.moveTo(pad.left, botTop - 8); ctx.lineTo(w - pad.left, botTop - 8); ctx.stroke();

  if (layers.levels) {
    const y70 = yRsi(70), y30 = yRsi(30);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.08)';
    ctx.fillRect(pad.left, botTop, plotW, y70 - botTop);
    ctx.fillStyle = 'rgba(22, 163, 74, 0.09)';
    ctx.fillRect(pad.left, y30, plotW, botTop + botH - y30);
    drawDashedLine(ctx, pad.left, y70, pad.left + plotW, y70, '#ef4444', [4, 3], 1);
    drawDashedLine(ctx, pad.left, y30, pad.left + plotW, y30, '#16a34a', [4, 3], 1);
    ctx.fillStyle = ink('#b91c1c');
    ctx.font = '600 9.5px Inter, sans-serif';
    ctx.fillText('70 · Overbought', pad.left + 4, y70 - 4);
    ctx.fillStyle = ink('#15803d');
    ctx.fillText('30 · Oversold', pad.left + 4, y30 + 11);
  }

  if (layers.rsi) {
    drawLineSeries(ctx, rsiVis, 0, xFor, yRsi, '#7c3aed', 2);
  }

  if (layers.divergence && data.divergence) {
    const { type } = data.divergence, from = Math.max(0, data.rsi.length - 36) - start;      // divergence indexes count from the last 36 closed candles
    const idx1 = data.divergence.idx1 + from, idx2 = data.divergence.idx2 + from;
    if (rsiVis[idx1] != null && rsiVis[idx2] != null && vis[idx1] && vis[idx2]) {
      const p1 = type === 'Bullish' ? vis[idx1].low : vis[idx1].high;
      const p2 = type === 'Bullish' ? vis[idx2].low : vis[idx2].high;
      const col = type === 'Bullish' ? '#16a34a' : '#dc2626';
      drawDashedLine(ctx, xFor(idx1), yPrice(p1), xFor(idx2), yPrice(p2), col, [3, 3], 1.4);
      drawDashedLine(ctx, xFor(idx1), yRsi(rsiVis[idx1]), xFor(idx2), yRsi(rsiVis[idx2]), col, [3, 3], 1.4);
      ctx.strokeStyle = ink('#1e293b');
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(xFor(idx1), yRsi(rsiVis[idx1]), 5.5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(xFor(idx2), yRsi(rsiVis[idx2]), 5.5, 0, Math.PI * 2); ctx.stroke();
    }
  }

  drawPriceTag(ctx, pad.left + plotW + 2, yRsi(data.current), `RSI ${Math.round(data.current)}`, '#6d28d9');
  ahead.draw(ctx, { X: xFor, Y: yPrice, left: pad.left, right: pad.left + plotW, top: pad.top, bottom: pad.top + topH, axis: pad.right });
}

export function renderMACDChart(canvas, candles, data, layers, view) {
  const { ctx, w, h } = setupCanvas(canvas, 245);
  const win = chartWindow(candles.length, 36, view);
  const start = win.start;
  const vis = candles.slice(win.start, win.end);
  const ahead = look(vis, win.pan);
  const mVis = data.macdLine.slice(start, win.end);
  const sVis = data.signalLine.slice(start, win.end);
  const hVis = data.hist.slice(start, win.end);

  const pad = { top: 10, right: 16, bottom: 12, left: 8 };
  const plotW = w - pad.left - pad.right;
  const topH = h > 245 ? Math.round(h * 0.62) : 108;
  const botTop = pad.top + topH + 18;
  const botH = h - botTop - pad.bottom;

  const [lo, hi] = framed(Math.min(...vis.map(c => c.low), ...ahead.p), Math.max(...vis.map(c => c.high), ...ahead.p));
  const xFor = i => pad.left + ((i + 0.5) / (vis.length + ahead.n)) * plotW;
  const yPrice = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * topH;
  const cw = Math.max(4, Math.min(10, (plotW / (vis.length + ahead.n)) * 0.58));

  drawCandles(ctx, vis, xFor, yPrice, cw);

  ctx.strokeStyle = ink('#e5e7eb');
  ctx.beginPath(); ctx.moveTo(pad.left, botTop - 9); ctx.lineTo(w - pad.left, botTop - 9); ctx.stroke();

  const nums = [...mVis, ...sVis, ...hVis].filter(v => v != null && Number.isFinite(v)).map(Math.abs);
  const maxAbs = Math.max(...nums, 1e-9) * 1.15;
  const yM = v => botTop + ((maxAbs - v) / (2 * maxAbs)) * botH;
  const y0 = yM(0);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(pad.left, y0); ctx.lineTo(pad.left + plotW, y0); ctx.stroke();
  ctx.fillStyle = '#6b7280';
  ctx.font = '600 9.5px Inter, sans-serif';
  ctx.fillText('0', pad.left + 2, y0 - 4);

  if (layers.hist) {
    for (let i = 0; i < hVis.length; i++) {
      if (hVis[i] == null) continue;
      const hv = hVis[i];
      const y = yM(hv);
      ctx.fillStyle = hv >= 0 ? 'rgba(22, 163, 74, 0.45)' : 'rgba(220, 38, 38, 0.42)';
      ctx.fillRect(xFor(i) - cw * 0.45, Math.min(y, y0), cw * 0.9, Math.max(1.5, Math.abs(y - y0)));
    }
  }

  if (layers.signal) drawLineSeries(ctx, sVis, 0, xFor, yM, '#d97706', 1.8);
  if (layers.macd) drawLineSeries(ctx, mVis, 0, xFor, yM, '#2563eb', 2);

  if (data.lastCross) {
    const ci = data.lastCross.index - start;
    if (ci >= 1 && ci < vis.length && mVis[ci] != null) {
      ctx.strokeStyle = ink('#111827');
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(xFor(ci), yM(mVis[ci]), 7, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ahead.draw(ctx, { X: xFor, Y: yPrice, left: pad.left, right: pad.left + plotW, top: pad.top, bottom: pad.top + topH, axis: pad.right });
}

export function renderBollingerChart(canvas, candles, data, layers, view) {
  const { ctx, w, h } = setupCanvas(canvas, 220);
  const win = chartWindow(candles.length, 38, view);
  const start = win.start;
  const vis = candles.slice(win.start, win.end);
  const ahead = look(vis, win.pan);
  const uVis = data.upper.slice(start, win.end);
  const mVis = data.mid.slice(start, win.end);
  const lVis = data.lower.slice(start, win.end);

  const pad = { top: 14, right: 64, bottom: 20, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const vals = [...vis.map(c => c.low), ...vis.map(c => c.high), ...ahead.p, ...uVis.filter(v => v != null), ...lVis.filter(v => v != null)];
  const [lo, hi] = framed(Math.min(...vals), Math.max(...vals));
  const xFor = i => pad.left + ((i + 0.5) / (vis.length + ahead.n)) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(3.5, Math.min(10, (plotW / (vis.length + ahead.n)) * 0.58));

  drawGrid(ctx, pad, plotW, plotH, 4);

  if (layers.bands) {
    ctx.save();
    ctx.fillStyle = 'rgba(59, 130, 246, 0.11)';
    ctx.beginPath();
    let first = -1;
    for (let i = 0; i < vis.length; i++) {
      if (uVis[i] == null) continue;
      if (first === -1) { first = i; ctx.moveTo(xFor(i), yFor(uVis[i])); }
      else ctx.lineTo(xFor(i), yFor(uVis[i]));
    }
    for (let i = vis.length - 1; i >= first && first !== -1; i--) {
      if (lVis[i] != null) ctx.lineTo(xFor(i), yFor(lVis[i]));
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawLineSeries(ctx, uVis, 0, xFor, yFor, '#3b82f6', 1.6);
    drawLineSeries(ctx, lVis, 0, xFor, yFor, '#3b82f6', 1.6);
  }

  if (layers.mid) {
    drawLineSeries(ctx, mVis, 0, xFor, yFor, '#ca8a04', 1.6, [4, 3]);
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  const si = data.squeezeIdx - start;
  if (layers.squeeze && si >= 0 && si < vis.length) {
    const sx1 = xFor(Math.max(0, si - 3));
    const sx2 = xFor(Math.min(vis.length - 1, si + 3));
    const sy1 = yFor(uVis[si] || vis[si].high) - 4;
    const sy2 = yFor(lVis[si] || vis[si].low) + 4;
    ctx.save();
    ctx.strokeStyle = '#7c3aed';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(sx1, sy1, Math.max(24, sx2 - sx1), Math.max(24, sy2 - sy1));
    ctx.restore();
    ctx.fillStyle = '#6b7280';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText('Squeeze', sx1 + 4, Math.min(h - 4, sy2 + 12));
  }

  const ly = yFor(data.price);
  drawPriceTag(ctx, pad.left + plotW + 2, ly, axisPrice(data.price), '#2563eb');
  ahead.draw(ctx, { X: xFor, Y: yFor, left: pad.left, right: pad.left + plotW, top: pad.top, bottom: pad.top + plotH, axis: pad.right, keep: [ly] });
}

export function renderVPVRChart(canvas, candles, data, layers, view) {
  const { ctx, w, h } = setupCanvas(canvas, 225);
  const win = chartWindow(data.recent.length, 34, view);
  const vis = data.recent.slice(win.start, win.end);
  const ahead = look(vis, win.pan);
  const vOff = Math.max(0, data.vwap.length - data.recent.length);
  const vwapVis = data.vwap.slice(win.start + vOff, win.end + vOff);

  const pad = { top: 14, right: 12, bottom: 14, left: 8 };
  const totalW = w - pad.left - pad.right;
  const candleWArea = totalW * 0.72;
  const histMaxW = totalW * 0.25;
  const plotH = h - pad.top - pad.bottom;

  const [lo, hi] = framed(Math.min(...vis.map(c => c.low), ...ahead.p, data.val), Math.max(...vis.map(c => c.high), ...ahead.p, data.vah));
  const xFor = i => pad.left + ((i + 0.5) / (vis.length + ahead.n)) * candleWArea;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(4, Math.min(10, (candleWArea / (vis.length + ahead.n)) * 0.58));

  drawGrid(ctx, pad, totalW, plotH, 4);

  if (layers.vpvr) {
    const maxBinVol = Math.max(...data.bins.map(b => b.vol)) || 1;
    for (let i = 0; i < data.bins.length; i++) {
      const b = data.bins[i];
      const yTop = yFor(b.high);
      const yBot = yFor(b.low);
      const barH = Math.max(2, yBot - yTop - 1.5);
      const barW = (b.vol / maxBinVol) * histMaxW;
      const inVA = i >= data.loIdx && i <= data.hiIdx;
      const isPOC = i === data.pocIdx;
      ctx.fillStyle = isPOC ? '#f59e0b' : (inVA ? '#93c5fd' : '#d1d5db');
      ctx.fillRect(pad.left + totalW - barW, yTop, barW, barH);
    }
  }

  if (layers.poc) {
    const yVah = yFor(data.vah), yPoc = yFor(data.poc), yVal = yFor(data.val);
    drawDashedLine(ctx, pad.left, yVah, pad.left + totalW, yVah, '#93c5fd', [4, 3], 1);
    drawDashedLine(ctx, pad.left, yPoc, pad.left + totalW, yPoc, '#f59e0b', [4, 3], 1.5);
    drawDashedLine(ctx, pad.left, yVal, pad.left + totalW, yVal, '#93c5fd', [4, 3], 1);
    ctx.font = '600 9.5px Inter, sans-serif';
    ctx.fillStyle = '#6b7280';
    ctx.fillText('VAH', pad.left + 3, yVah - 3);
    ctx.fillStyle = ink('#b45309');
    ctx.fillText('POC', pad.left + 3, yPoc - 3);
    ctx.fillStyle = '#6b7280';
    ctx.fillText('VAL', pad.left + 3, yVal - 3);
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  if (layers.vwap) {
    drawLineSeries(ctx, vwapVis, 0, xFor, yFor, '#7c3aed', 2);
  }

  const ly = yFor(data.price);
  drawPriceTag(ctx, pad.left + candleWArea - 46, ly, axisPrice(data.price), '#2563eb');
  ahead.draw(ctx, { nameX: 34, X: xFor, Y: yFor, left: pad.left, right: pad.left + candleWArea, top: pad.top, bottom: pad.top + plotH, axis: 0 });
}

export function renderFibChart(canvas, candles, data, view) {
  const { ctx, w, h } = setupCanvas(canvas, 255);
  const win = chartWindow(data.recent.length, 34, view);
  const vis = data.recent.slice(win.start, win.end);
  const ahead = look(vis, win.pan);
  const pad = { top: 20, right: 48, bottom: 16, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const allPrices = [
    ...vis.map(c => c.low), ...vis.map(c => c.high), ...ahead.p,
    data.swingLow, data.swingHigh,
    ...data.extensions.map(e => e.price)
  ].filter(v => v > 0);
  const [lo, hi] = framed(Math.min(...allPrices), Math.max(...allPrices));
  const xFor = i => pad.left + ((i + 0.5) / (vis.length + ahead.n)) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(4, Math.min(10, (plotW / (vis.length + ahead.n)) * 0.58));

  const r50 = data.retracements[1].price;
  const r618 = data.retracements[2].price;
  const yTop = Math.min(yFor(r50), yFor(r618));
  const yBot = Math.max(yFor(r50), yFor(r618));
  ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
  ctx.fillRect(pad.left, yTop, plotW, Math.max(6, yBot - yTop));
  ctx.fillStyle = ink('#92400e');
  ctx.font = '700 10.5px Inter, sans-serif';
  ctx.fillText('Golden Pocket', pad.left + 4, yTop + 11);

  const retLevels = [
    { label: '1', price: data.bullishImpulse ? data.swingLow : data.swingHigh, col: '#94a3b8' },
    ...data.retracements.map(r => ({ label: r.ratio, price: r.price, col: r.golden ? '#b45309' : '#94a3b8' }))
  ];
  for (const lv of retLevels) {
    const y = yFor(lv.price);
    drawDashedLine(ctx, pad.left, y, pad.left + plotW, y, lv.col, [4, 3], 1);
    ctx.fillStyle = lv.col === '#b45309' ? ink('#92400e') : '#6b7280';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText(lv.label, pad.left + plotW + 6, y + 3);
  }

  const extNames = ['TP2', 'TP3', 'TP4'];
  data.extensions.forEach((ext, i) => {
    const y = yFor(ext.price);
    drawDashedLine(ctx, pad.left, y, pad.left + plotW, y, '#15803d', [5, 3], 1.4);
    ctx.fillStyle = ink('#15803d');
    ctx.font = '700 10.5px Inter, sans-serif';
    ctx.fillText(`${extNames[i]} · ${axisPrice(ext.price)}`, pad.left + 4, y - 5);
    ctx.fillStyle = ink('#4b5563');
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText(i ? ext.ratio : '0', pad.left + plotW + 6, y + 3);
  });

  drawCandles(ctx, vis, xFor, yFor, cw);

  const ly = yFor(data.price);
  ctx.strokeStyle = ink('#2563eb');
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(pad.left, ly); ctx.lineTo(pad.left + plotW, ly); ctx.stroke();
  ahead.draw(ctx, { nameX: 116, X: xFor, Y: yFor, left: pad.left, right: pad.left + plotW, top: pad.top, bottom: pad.top + plotH, axis: pad.right, keep: [ly] });
}

// ---------------------------------------------------------------------------
// v2.9: Multi-timeframe chart with automatic SMC / ICT / Fibonacci overlays + the selected method's Entry / SL / TP.
// `ov` comes from buildChartOverlay() (absolute candle indexes). `layers` toggles each overlay. `plan` is optional.
// ---------------------------------------------------------------------------
export const MTF_CHART_LAYERS = [
  { id: 'bos', label: 'BOS' },
  { id: 'choch', label: 'CHoCH' },
  { id: 'ob', label: 'Order Block' },
  { id: 'fvg', label: 'FVG' },
  { id: 'ote', label: 'ICT OTE' },
  { id: 'gp', label: 'Golden Pocket' },
  { id: 'fib', label: 'Fib levels' },
  { id: 'liq', label: 'Liquidity' },
  { id: 'forecast', label: '🔮 Forecast' },
  { id: 'fplan', label: '🔮 F·Entry · SL · F1-F3' },
  { id: 'plan', label: 'Entry · SL · TP' },
  // v2.35: display aids
  { id: 'vol', label: 'Volume' },
  { id: 'ema', label: 'EMA 20/50' },
  // v2.31: the 11 market theories, each draws its own Entry / SL / TP and key levels on the chart
  { id: 'th-dow', label: 'Dow', group: 'theory', code: 'DOW', color: '#2563eb' },
  { id: 'th-wyckoff', label: 'Wyckoff', group: 'theory', code: 'WYCK', color: '#9333ea' },
  { id: 'th-elliott', label: 'Elliott', group: 'theory', code: 'ELL', color: '#db2777' },
  { id: 'th-amt', label: 'AMT', group: 'theory', code: 'AMT', color: '#0d9488' },
  { id: 'th-smc', label: 'SMC·Liq', group: 'theory', code: 'SMC', color: '#16a34a' },
  { id: 'th-meanrev', label: 'Mean Rev', group: 'theory', code: 'MR', color: '#ea580c' },
  { id: 'th-reflexivity', label: 'Reflexivity', group: 'theory', code: 'REFL', color: '#ca8a04' },
  { id: 'th-emh', label: 'EMH', group: 'theory', code: 'EMH', color: '#0891b2' },
  { id: 'th-mpt', label: 'MPT', group: 'theory', code: 'MPT', color: '#7c3aed' },
  { id: 'th-msnr', label: 'MSNR', group: 'theory', code: 'MSNR', color: '#e11d48' },
  { id: 'th-orderflow', label: 'Order Flow', group: 'theory', code: 'OF', color: '#475569' }
];

export function renderMTFChart(canvas, candles, ov, layers, plan, visCount = 64, panOffset = 0, fcRow = null, fcPlan = null, fcSignal = null, thList = null, opts = {}) {
  const { ctx, w, h } = setupCanvas(canvas, Math.max(260, Math.min(900, Number(opts && opts.height) || 330)));
  const vis = getVisibleSlice(candles, visCount, panOffset);
  if (!vis.length || !ov) return null;
  const total = candles.length;
  const count = Math.max(15, Math.min(total, visCount));
  const maxPan = Math.max(0, total - count);
  const pan = Math.max(0, Math.min(maxPan, panOffset));
  const baseAbs = Math.max(0, total - pan - count);          // absolute index of vis[0]
  const toX = (abs) => abs - baseAbs;                        // absolute candle index -> visible index
  const pad = { top: 24, right: 60, bottom: 16, left: 6 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;
  const L = layers || {};
  // Forecast cone lives in empty space to the right of the newest candle (only when the newest candle is in view).
  const showFc = !!(L.forecast && fcRow && fcRow.ok && pan === 0 && fcRow.range2);
  const futureSlots = showFc ? Math.max(10, Math.round(vis.length * 0.3)) : 0;
  const slotsTotal = vis.length + futureSlots;

  let lo = Math.min(...vis.map(c => c.low)), hi = Math.max(...vis.map(c => c.high));
  const span = Math.max(hi - lo, 1e-12);
  const room = (v) => Number.isFinite(v) && v > lo - span * 0.7 && v < hi + span * 0.7;
  const planVals = L.plan && plan && plan.ok ? [plan.stopLoss, plan.entryLow, plan.entryHigh, plan.tp1, plan.tp2, plan.tp3].filter(room) : [];
  if (showFc) { for (const v of [fcRow.range2.lo, fcRow.range2.hi]) if (room(v)) planVals.push(v); }
  // the forecast's own Entry / SL / TP are drawn on the chart automatically (unless the Forecast method is already the selected plan)
  const showFcPlan = !!(L.fplan && fcPlan && fcPlan.ok && !(L.plan && plan && plan.ok && plan.method === 'fc'));
  const thOn = Array.isArray(thList) ? thList.filter(t => t && t.ok && L['th-' + String(t.id).replace('theory-', '')]) : [];
  for (const t of thOn) { const pl = t.plan; if (pl && pl.signal && pl.signal !== 'WAIT') for (const v of [pl.sl, pl.entry, pl.tp1, pl.tp2]) if (room(v)) planVals.push(v); }
  if (showFcPlan) { for (const v of [fcPlan.stopLoss, fcPlan.entryLow, fcPlan.entryHigh, fcPlan.tp1, fcPlan.tp2, fcPlan.tp3]) if (room(v)) planVals.push(v); }
  if (L.fib && ov.fib) { for (const v of [...ov.fib.levels.map(x => x.price), ov.fib.swingHigh, ov.fib.swingLow]) if (room(v)) planVals.push(v); }
  if (L.gp && ov.fib && room(ov.fib.gp.low) && room(ov.fib.gp.high)) planVals.push(ov.fib.gp.low, ov.fib.gp.high);
  if (planVals.length) { lo = Math.min(lo, ...planVals); hi = Math.max(hi, ...planVals); }
  lo *= 0.997; hi *= 1.003;
  const xFor = (i) => pad.left + ((i + 0.5) / slotsTotal) * plotW;
  const yFor = (p) => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const clampY = (y) => Math.max(pad.top, Math.min(pad.top + plotH, y));
  const cw = Math.max(3, Math.min(9, (plotW / slotsTotal) * 0.62));
  const right = pad.left + plotW;
  const font = (px, wt = 600) => { ctx.font = `${wt} ${px}px Inter, sans-serif`; };
  // halo in the card's own background colour keeps labels readable over candles and lines (light and dark theme)
  let halo = '#ffffff';
  try { for (let el = canvas.parentElement; el; el = el.parentElement) { const bg = getComputedStyle(el).backgroundColor; if (bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg)) { halo = bg; break; } } } catch (_) {}
  const text = (s, x, y, col, px = 9.5, wt = 700, align = 'left') => {
    font(px, wt); ctx.textAlign = align;
    ctx.lineWidth = 3; ctx.strokeStyle = halo; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y);
    ctx.fillStyle = col; ctx.fillText(s, x, y); ctx.textAlign = 'left';
  };
  const band = (i0, a, b, fill, stroke) => {
    const x0 = i0 == null ? pad.left : Math.max(pad.left, xFor(Math.max(0, i0)) - cw / 2);
    const y1 = clampY(yFor(Math.max(a, b))), y2 = clampY(yFor(Math.min(a, b)));
    const hh = Math.max(3, y2 - y1);
    ctx.fillStyle = fill; ctx.fillRect(x0, y1, right - x0, hh);
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, y1 + 0.5, right - x0 - 1, hh - 1); }
    return { x0, y1, hh };
  };
  const hline = (a, b, p, col, dash = [4, 3], width = 1) => { const y = yFor(p); if (y < pad.top - 1 || y > pad.top + plotH + 1) return null; drawDashedLine(ctx, a, y, b, y, col, dash, width); return y; };

  drawGrid(ctx, pad, plotW, plotH, 4);
  // v2.35: price scale on the grid so levels can be read without guessing
  for (let gi = 0; gi <= 4; gi++) text(axisPrice(hi - ((hi - lo) / 4) * gi), pad.left + 3, pad.top + (plotH / 4) * gi + (gi === 0 ? 10 : -3), '#94a3b8', 8.5, 600);

  // Right-edge tags (TP / SL / ENTRY / live price) never sit on top of each other: the live price owns its row, every other
  // tag is pushed up or down to the nearest free row. The dashed line itself always stays at the true price.
  const TAG_H = 17;
  const priceTagY = Math.max(pad.top, Math.min(pad.top + plotH, yFor(ov.price)));
  const usedTagY = [priceTagY];
  const tagSlot = (y) => {
    let best = y;
    for (let k = 0; k < 14; k++) {
      const cand = [y + k * TAG_H, y - k * TAG_H];
      let hit = null;
      for (const c of cand) { if (c >= pad.top + 6 && c <= pad.top + plotH - 6 && usedTagY.every(u => Math.abs(u - c) >= TAG_H)) { hit = c; break; } }
      if (hit != null) { best = hit; break; }
    }
    usedTagY.push(best);
    return best;
  };

  // equilibrium (premium / discount)
  if (Number.isFinite(ov.eq)) { const y = hline(pad.left, right, ov.eq, '#cbd5e1', [3, 3], 1); if (y != null) text('EQ', pad.left + 3, y - 3, '#94a3b8', 9, 600); }

  // ICT OTE (0.62 - 0.786) shaded band
  if (L.ote && ov.ote) {
    const isShort = (plan && plan.ok)
      ? plan.direction === 'SHORT'
      : ((ov.bos && ov.bos.dir === 'Bearish') || (ov.choch && ov.choch.dir === 'Bearish'));
    const pair = isShort ? ov.ote.short : ov.ote.long;
    if (Array.isArray(pair) && Number.isFinite(pair[0]) && Number.isFinite(pair[1])) {
      const b = band(null, pair[0], pair[1], 'rgba(124,58,237,0.14)', 'rgba(124,58,237,0.48)');
      text(`ICT OTE ${isShort ? 'Short' : 'Long'} (0.62–0.786)`, right - 4, b.y1 + 10, '#6d28d9', 9.5, 700, 'right');
    }
  }

  // Fibonacci: golden pocket band, levels, anchor leg, extensions
  if (ov.fib) {
    const f = ov.fib;
    if (L.gp) {
      const b = band(null, f.gp.low, f.gp.high, 'rgba(245,158,11,0.24)', 'rgba(217,119,6,0.55)');
      text('Golden Pocket 0.618–0.65', pad.left + 4, b.y1 + 10, '#92400e', 9.5, 700);
    }
    if (L.fib) {
      for (const lv of f.levels) { const y = hline(pad.left, right, lv.price, '#a8a29e', [2, 4], 1); if (y != null) text(lv.ratio, right + 4, y + 3, '#78716c', 9.5, 600); }
      const yH = yFor(f.swingHigh), yL = yFor(f.swingLow);
      if (toX(f.hiIdx) >= 0 && toX(f.loIdx) >= 0) drawDashedLine(ctx, xFor(toX(f.loIdx)), yL, xFor(toX(f.hiIdx)), yH, '#a8a29e', [6, 4], 1);
      for (const e of f.ext) { const y = hline(pad.left, right, e.price, '#86efac', [5, 4], 1); if (y != null) text(e.ratio, right + 4, y + 3, '#15803d', 9.5, 600); }
    }
  }

  // Order blocks and FVG (boxes start at the candle that made them and run to the right edge)
  if (L.ob) {
    for (const ob of ov.obs) {
      if (!ob.valid) continue;
      const bull = ob.kind.startsWith('Bullish');
      const b = band(toX(ob.index), ob.low, ob.high, bull ? 'rgba(22,163,74,0.16)' : 'rgba(220,38,38,0.15)', bull ? 'rgba(22,163,74,0.5)' : 'rgba(220,38,38,0.5)');
      text(`${bull ? 'Bull' : 'Bear'} OB`, b.x0 + 3, b.y1 + 9, bull ? '#15803d' : '#b91c1c', 9.5, 700);
    }
  }
  if (L.fvg && ov.fvg && ov.fvg.valid) {
    const bull = ov.fvg.kind.startsWith('Bullish');
    const b = band(toX(ov.fvg.index), ov.fvg.low, ov.fvg.high, 'rgba(59,130,246,0.22)', 'rgba(37,99,235,0.5)');
    text(`${bull ? 'Bull' : 'Bear'} FVG`, right - 4, b.y1 + 9, '#1d4ed8', 9.5, 700, 'right');
  }

  // liquidity: equal highs / lows, previous day / week levels
  if (L.liq) {
    const lines = [
      ov.eqh && { p: ov.eqh.level, t: 'EQH', c: '#dc2626', i: ov.eqh.index },
      ov.eql && { p: ov.eql.level, t: 'EQL', c: '#16a34a', i: ov.eql.index },
      Number.isFinite(ov.keyLevels.pdh) && { p: ov.keyLevels.pdh, t: 'PDH', c: '#7c3aed' },
      Number.isFinite(ov.keyLevels.pdl) && { p: ov.keyLevels.pdl, t: 'PDL', c: '#7c3aed' },
      Number.isFinite(ov.keyLevels.pwh) && { p: ov.keyLevels.pwh, t: 'PWH', c: '#9333ea' },
      Number.isFinite(ov.keyLevels.pwl) && { p: ov.keyLevels.pwl, t: 'PWL', c: '#9333ea' }
    ].filter(Boolean);
    for (const ln of lines) {
      const y = hline(ln.i != null ? xFor(Math.max(0, toX(ln.i))) : pad.left, right, ln.p, ln.c, [2, 3], 1);
      if (y != null) text(ln.t, right + 4, y + 3, ln.c, 9.5, 700);
    }
  }

  // structure: BOS / CHoCH (line from the broken swing to the break candle)
  const struct = (ev, label, on) => {
    if (!on || !ev) return;
    const bull = ev.dir === 'Bullish';
    const col = label === 'CHoCH' ? (bull ? '#0d9488' : '#e11d48') : (bull ? '#16a34a' : '#dc2626');
    const xo = Math.max(pad.left, xFor(Math.max(0, toX(ev.origin != null ? ev.origin : ev.index - 8))));
    const xb = xFor(toX(ev.index));
    if (toX(ev.index) < 0) return;
    const y = yFor(ev.level);
    if (y < pad.top || y > pad.top + plotH) return;
    drawDashedLine(ctx, xo, y, xb, y, col, label === 'CHoCH' ? [2, 3] : [6, 3], 1.4);
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(xb, y, 2.6, 0, Math.PI * 2); ctx.fill();
    text(`${label} ${bull ? '▲' : '▼'}`, (xo + xb) / 2, bull ? y - 4 : y + 11, col, 9.5, 800, 'center');
  };
  struct(ov.bos, 'BOS', L.bos);
  struct(ov.choch, 'CHoCH', L.choch);

  // v2.35: volume bars (bottom 16% of the chart)
  if (L.vol) {
    const vols = vis.map(c => Number(c.volume) || 0);
    const vmax = Math.max(0, ...vols);
    if (vmax > 0) {
      const vh = plotH * 0.16;
      vis.forEach((c, i) => { const bh = Math.max(1, (vols[i] / vmax) * vh); ctx.fillStyle = c.close >= c.open ? 'rgba(22,163,74,0.28)' : 'rgba(220,38,38,0.28)'; ctx.fillRect(xFor(i) - cw / 2, pad.top + plotH - bh, cw, bh); });
    }
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  // v2.35: EMA 20 / 50 (computed on all loaded candles, drawn on the visible part)
  if (L.ema) {
    const closes = candles.map(c => c.close);
    for (const [n, col] of [[20, '#f59e0b'], [50, '#6366f1']]) {
      const series = emaSeries(closes, n);
      ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.setLineDash([]); ctx.beginPath();
      let started = false;
      for (let i = 0; i < vis.length; i++) {
        const v = series[baseAbs + i];
        if (!Number.isFinite(v)) { started = false; continue; }
        const x = xFor(i), y = yFor(v);
        if (y < pad.top - 40 || y > pad.top + plotH + 40) { started = false; continue; }
        if (started) ctx.lineTo(x, y); else { ctx.moveTo(x, y); started = true; }
      }
      ctx.stroke();
    }
    text('EMA20', pad.left + 4, pad.top + plotH - 16, '#d97706', 9, 800);
    text('EMA50', pad.left + 42, pad.top + plotH - 16, '#4f46e5', 9, 800);
  }

  // sweeps
  if (L.liq) {
    for (const [sw, col, lab, up] of [[ov.ssl, '#16a34a', 'SSL sweep', false], [ov.bsl, '#dc2626', 'BSL sweep', true]]) {
      if (!sw || toX(sw.index) < 0) continue;
      const sx = xFor(toX(sw.index)), sy = yFor(sw.level);
      ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.stroke();
      text(lab, Math.max(pad.left + 2, Math.min(right - 40, sx - 20)), up ? Math.max(11, sy - 10) : Math.min(h - 4, sy + 17), '#4b5563', 9, 600);
    }
  }

  // Forecast cone: where price may go over the next candles (dark = about 68%, light = about 95%), plus the levels that matter.
  if (showFc) {
    const x0 = xFor(vis.length - 1), x1 = right - 2;
    const p0 = fcRow.price;
    const sig = Math.log(1 + fcRow.sigmaPct / 100);
    const tilt = (fcRow.upProb - 0.5) * 2 * sig * 0.35;          // gentle visual lean only, not a target
    const at = (k, m) => p0 * Math.exp(tilt * k + m * sig * Math.sqrt(k));
    const steps = 14;
    const tone = fcRow.bias === 'Bullish' ? '22,163,74' : (fcRow.bias === 'Bearish' ? '220,38,38' : '100,116,139');
    const poly = (m, fill, stroke) => {
      ctx.beginPath();
      for (let st = 0; st <= steps; st++) { const k = st / steps; const x = x0 + (x1 - x0) * k, y = clampY(yFor(at(k, m))); if (st) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      for (let st = steps; st >= 0; st--) { const k = st / steps; ctx.lineTo(x0 + (x1 - x0) * k, clampY(yFor(at(k, -m)))); }
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke();
    };
    drawDashedLine(ctx, x0, pad.top, x0, pad.top + plotH, '#94a3b8', [2, 3], 1);
    poly(2, `rgba(${tone},0.09)`, `rgba(${tone},0.30)`);
    poly(1, `rgba(${tone},0.20)`, `rgba(${tone},0.55)`);
    ctx.beginPath();
    for (let st = 0; st <= steps; st++) { const k = st / steps; const x = x0 + (x1 - x0) * k, y = clampY(yFor(at(k, 0))); if (st) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.strokeStyle = `rgba(${tone},0.9)`; ctx.lineWidth = 1.6; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
    const lvls = [[fcRow.resistance, 'R', '#b91c1c'], [fcRow.support, 'S', '#15803d'], [fcRow.invalidation, 'Invalid ✕', '#7c3aed']];
    for (const [pv, t, c] of lvls) {
      if (!Number.isFinite(pv)) continue;
      if (t !== 'Invalid ✕' && pv === fcRow.invalidation) continue;
      const y = hline(x0, right, pv, c, [2, 3], 1);
      if (y != null) text(`${t} ${axisPrice(pv)}`, x0 + 3, y - 3, c, 9, 700);
    }
    const yHi = yFor(at(1, 1)), yLo = yFor(at(1, -1));
    if (yHi > pad.top + 8 && yHi < pad.top + plotH) text(axisPrice(at(1, 1)), x1 - 2, yHi - 3, `rgb(${tone})`, 9, 700, 'right');
    if (yLo > pad.top && yLo < pad.top + plotH - 4) text(axisPrice(at(1, -1)), x1 - 2, yLo + 11, `rgb(${tone})`, 9, 700, 'right');
    const arrow = fcRow.bias === 'Bullish' ? '▲' : (fcRow.bias === 'Bearish' ? '▼' : '↔');
    text(`🔮 ${arrow} Up ${Math.round(fcRow.upProb * 100)}% · Down ${Math.round(fcRow.downProb * 100)}%`, right - 4, pad.top + 24, `rgb(${tone})`, 10, 800, 'right');
    text(`next ${fcRow.horizonLabel}`, right - 4, pad.top + 36, '#64748b', 9, 600, 'right');
  }

  // Forecast Entry / SL / TP: compact ladder in the forecast zone (right of the newest candle)
  if (showFcPlan) {
    const xs = showFc ? xFor(vis.length - 1) + 2 : pad.left + plotW * 0.45;
    const long = fcPlan.direction === 'LONG';
    const yE1 = clampY(yFor(fcPlan.entryHigh)), yE2 = clampY(yFor(fcPlan.entryLow));
    ctx.fillStyle = 'rgba(37,99,235,0.20)'; ctx.fillRect(xs, yE1, right - xs, Math.max(3, yE2 - yE1));
    const lad = [
      { p: fcPlan.stopLoss, t: 'F·SL', c: '#dc2626' },
      { p: fcPlan.entryPrice, t: 'F·ENTRY', c: '#2563eb' },
      { p: fcPlan.tp1, t: 'F1', c: '#15803d' },
      { p: fcPlan.tp2, t: 'F2', c: '#15803d' },
      { p: fcPlan.tp3, t: 'F3', c: '#15803d' }
    ].filter(x => Number.isFinite(x.p));
    const fEntry = Number.isFinite(fcPlan.entryPrice) ? fcPlan.entryPrice : (fcPlan.entryLow + fcPlan.entryHigh) / 2;
    for (const ln of lad) {
      const yRaw = yFor(ln.p);
      if (yRaw < pad.top || yRaw > pad.top + plotH) continue;
      drawDashedLine(ctx, xs, yRaw, right, yRaw, ln.c, ln.t === 'F·ENTRY' ? [] : [5, 3], 1.3);
      drawPriceTag(ctx, right + 2, tagSlot(yRaw), ln.t, ln.c);
      const fm = ln.t === 'F·ENTRY' ? null : pctMove(fEntry, ln.p, fcPlan.direction);
      text(`${axisPrice(ln.p)}${fm != null ? ` · ${fmtPctSigned(fm)}` : ''}`, xs + 3, yRaw - 3, ln.c, 9, 700);
    }
    text(`Forecast plan ${long ? '▲ LONG' : '▼ SHORT'} · LIMIT`, right - 4, pad.top + plotH - 6, long ? '#15803d' : '#b91c1c', 9.5, 800, 'right');
  }

  // Entry / SL / TP of the selected method (with Risk/Reward shaded boxes)
  if (L.plan && plan && plan.ok) {
    const isLong = plan.direction === 'LONG';
    // the ENTRY line is the real entry price (market = live price, limit = zone price), not always the zone middle
    const entryMid = Number.isFinite(plan.entryPrice) ? plan.entryPrice : (plan.entryLow + plan.entryHigh) / 2;
    const yEntryMid = clampY(yFor(entryMid));
    const ySL = Number.isFinite(plan.stopLoss) ? clampY(yFor(plan.stopLoss)) : null;
    const farTp = [plan.tp3, plan.tp2, plan.tp1].find(Number.isFinite);
    const yFarTp = farTp != null ? clampY(yFor(farTp)) : null;
    const boxX = pad.left + plotW * 0.55;
    const boxW = right - boxX;
    if (ySL != null) {
      ctx.fillStyle = 'rgba(220,38,38,0.12)';
      ctx.fillRect(boxX, Math.min(yEntryMid, ySL), boxW, Math.max(2, Math.abs(ySL - yEntryMid)));
    }
    if (yFarTp != null) {
      ctx.fillStyle = 'rgba(22,163,74,0.12)';
      ctx.fillRect(boxX, Math.min(yEntryMid, yFarTp), boxW, Math.max(2, Math.abs(yFarTp - yEntryMid)));
    }
    const yE1 = clampY(yFor(plan.entryHigh)), yE2 = clampY(yFor(plan.entryLow));
    ctx.fillStyle = 'rgba(37,99,235,0.18)'; ctx.fillRect(pad.left, yE1, plotW, Math.max(3, yE2 - yE1));
    // v2.35: every level shows its % move from the entry (SL = loss, TP = gain) and the TP's Risk : Reward
    const pt = (v) => { const m = pctMove(entryMid, v, plan.direction); return m == null ? '' : fmtPctSigned(m); };
    const rrOf = (r) => (Number.isFinite(r) ? ` · 1:${r}` : '');
    const lines = [
      { p: plan.stopLoss, t: 'SL', c: '#dc2626', x: pt(plan.stopLoss) },
      { p: entryMid, t: 'ENTRY', c: '#2563eb', x: '' },
      { p: plan.tp1, t: 'TP1', c: '#15803d', x: `${pt(plan.tp1)}${rrOf(plan.rr1)}` },
      { p: plan.tp2, t: 'TP2', c: '#15803d', x: `${pt(plan.tp2)}${rrOf(plan.rr2)}` },
      { p: plan.tp3, t: 'TP3', c: '#15803d', x: `${pt(plan.tp3)}${rrOf(plan.rr3)}` }
    ].filter(x => Number.isFinite(x.p));
    const off = [];
    for (const ln of lines) {
      const yRaw = yFor(ln.p);
      if (yRaw < pad.top || yRaw > pad.top + plotH) { off.push({ ...ln, up: yRaw < pad.top }); continue; }
      drawDashedLine(ctx, pad.left, yRaw, right, yRaw, ln.c, ln.t === 'ENTRY' ? [] : [6, 3], 1.4);
      drawPriceTag(ctx, right + 2, tagSlot(yRaw), ln.t, ln.c);
      text(`${axisPrice(ln.p)}${ln.x ? ` · ${ln.x}` : ''}`, pad.left + 4, yRaw - 3, ln.c, 9.5, 700);
    }
    // targets / stop outside the visible price range: listed in the corner instead of stacked on the edge
    const offUp = off.filter(x => x.up), offDn = off.filter(x => !x.up);
    if (offUp.length) text(offUp.map(x => `${x.t} ${axisPrice(x.p)}${x.x ? ` ${x.x}` : ''} ▲`).join('  '), pad.left + 4, pad.top + 11, '#475569', 9.5, 700);
    if (offDn.length) text(offDn.map(x => `${x.t} ${axisPrice(x.p)}${x.x ? ` ${x.x}` : ''} ▼`).join('  '), pad.left + 4, pad.top + plotH - 4, '#475569', 9.5, 700);
    text(`${plan.method ? String(plan.method).toUpperCase() : ''} ${isLong ? '▲ LONG' : '▼ SHORT'} · ${plan.entryType}`, right, 12, isLong ? '#15803d' : '#b91c1c', 10.5, 800, 'right');
  }

  // v2.31: the 11 theories. Each one draws its own key levels and its Entry / SL / TP1 / TP2 (labelled with the theory code).
  if (thOn.length) {
    const absOf = (idx) => total - Math.min(80, total) + idx;      // theory overlays use indexes inside their last-80-candle window
    const bandT = (a, b, fill, stroke) => { const y1 = clampY(yFor(Math.max(a, b))), y2 = clampY(yFor(Math.min(a, b))); ctx.fillStyle = fill; ctx.fillRect(pad.left, y1, plotW, Math.max(3, y2 - y1)); ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.strokeRect(pad.left + 0.5, y1 + 0.5, plotW - 1, Math.max(3, y2 - y1) - 1); return y1; };
    let slot = 0;
    for (const t of thOn) {
      const meta = MTF_CHART_LAYERS.find(l => l.id === 'th-' + String(t.id).replace('theory-', '')) || {};
      const col = meta.color || '#475569', code = meta.code || 'TH';
      const ov2 = t.overlay || {};
      const px = (abs) => xFor(toX(abs));
      if (ov2.kind === 'amt') {
        for (const [v, tag] of [[ov2.vah, 'VAH'], [ov2.val, 'VAL'], [ov2.poc, 'POC']]) { const y = hline(pad.left, right, v, col, tag === 'POC' ? [] : [4, 3], 1.1); if (y != null) text(`${code} ${tag}`, right - 4, y - 3, col, 9, 700, 'right'); }
      } else if (ov2.kind === 'wyckoff') {
        for (const [v, tag] of [[ov2.creek, 'Creek'], [ov2.ice, 'Ice']]) { const y = hline(pad.left, right, v, col, [6, 3], 1.2); if (y != null) text(`${code} ${tag}`, right - 4, y - 3, col, 9, 700, 'right'); }
        const evs = ov2.events || [];
        for (const e of evs) { const x = px(absOf(e.idx)); if (toX(absOf(e.idx)) < 0 || !Number.isFinite(e.price)) continue; text(e.label, x, yFor(e.price) + (/Spring|SOW/.test(e.label) ? 12 : -5), col, 9, 800, 'center'); }
      } else if (ov2.kind === 'msnr') {
        for (const z of [ov2.sup, ov2.res]) { if (!z || !Number.isFinite(z.low) || !Number.isFinite(z.high)) continue; const sup = z.kind === 'SUP'; const y1 = bandT(z.low, z.high, sup ? 'rgba(22,163,74,0.14)' : 'rgba(220,38,38,0.14)', col); text(`${code} ${sup ? 'SNR support' : 'SNR resistance'}${z.fresh ? ' · fresh' : ''}`, pad.left + 4, y1 + 10, col, 9, 700); }
      } else if (ov2.kind === 'dow') {
        const pvs = ov2.pivots || [];
        for (const pv of pvs) { const a = absOf(pv.index); if (toX(a) < 0 || !Number.isFinite(pv.price)) continue; text(pv.tag, px(a), yFor(pv.price) + (pv.kind === 'H' ? -5 : 12), col, 9, 800, 'center'); }
      } else if (ov2.kind === 'elliott') {
        const pts = (ov2.waves || []).filter(w => Number.isFinite(w.index) && Number.isFinite(w.price) && toX(absOf(w.index)) >= 0);
        ctx.strokeStyle = col; ctx.lineWidth = 1.3; ctx.setLineDash([]); ctx.beginPath();
        pts.forEach((w, i) => { const x = px(absOf(w.index)), y = yFor(w.price); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
        ctx.stroke();
        for (const w of pts) text(String(w.label), px(absOf(w.index)), yFor(w.price) + (w.t === 'H' ? -5 : 12), col, 9.5, 800, 'center');
      }
      const pl = t.plan;
      const dirTxt = t.bias === 'Bullish' ? '▲' : (t.bias === 'Bearish' ? '▼' : '◆');
      if (pl && pl.signal && pl.signal !== 'WAIT') {
        const lines = [[pl.sl, 'SL', '#dc2626', [5, 3]], [pl.entry, 'ENTRY', col, []], [pl.tp1, 'TP1', '#15803d', [5, 3]], [pl.tp2, 'TP2', '#15803d', [5, 3]]];
        for (const [v, tag, c, dash] of lines) {
          if (!Number.isFinite(v)) continue;
          const y = hline(pad.left, right, v, c, dash, tag === 'ENTRY' ? 1.4 : 1);
          if (y != null) text(`${code} ${tag} ${axisPrice(v)}`, pad.left + 4 + slot * 0, y - 3, c, 9, 700);
        }
      }
      text(`${code} ${dirTxt} ${pl && pl.signal ? pl.signal : 'WAIT'}`, right - 4, pad.top + 12 + slot * 11, col, 9.5, 800, 'right');
      slot++;
    }
  }

  // v2.35: live price line (green when the newest candle is up, red when down) + matching tag
  const lastC = vis[vis.length - 1];
  const pcol = lastC && lastC.close >= lastC.open ? '#16a34a' : '#dc2626';
  const yLive = yFor(ov.price);
  if (yLive >= pad.top && yLive <= pad.top + plotH) drawDashedLine(ctx, pad.left, yLive, right, yLive, pcol, [2, 2], 1);
  drawPriceTag(ctx, right + 2, priceTagY, axisPrice(ov.price), pcol);
  return { w, h, pad, plotW, plotH, slotsTotal, count: vis.length, baseAbs, lo, hi, vis };
}

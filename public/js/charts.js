import { formatPrice } from './coins.js';

function setupCanvas(canvas, heightPx = 220) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(280, Math.floor(rect.width));
  canvas.style.width = `${w}px`;
  canvas.style.height = `${heightPx}px`;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(heightPx * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, heightPx);
  return { ctx, w, h: heightPx };
}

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

// Interactive tap/hover OHLCV inspector helper for any candle chart
export function attachChartInspector(canvas, candles, visCount, ohlcEl) {
  if (!canvas || !ohlcEl || !candles || !candles.length) return;
  const vis = candles.slice(-visCount);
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
    const idx = Math.min(vis.length - 1, Math.max(0, Math.floor(rel * vis.length)));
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

    // Wick
    ctx.beginPath();
    ctx.moveTo(x, yFor(c.high));
    ctx.lineTo(x, yFor(c.low));
    ctx.stroke();

    // Body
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
    if (v == null || !isFinite(v)) continue;
    const x = xFor(i - startOffset);
    const y = yFor(v);
    if (!started) { ctx.moveTo(x, y); started = true; }
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

// =========================================================================
// HOME CHART (Candlesticks + subtle Volume bars)
// =========================================================================
export function renderHomeChart(canvas, candles) {
  const { ctx, w, h } = setupCanvas(canvas, 245);
  const vis = candles.slice(-48);
  const pad = { top: 14, right: 64, bottom: 22, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const minP = Math.min(...vis.map(c => c.low));
  const maxP = Math.max(...vis.map(c => c.high));
  const padP = (maxP - minP) * 0.08 || maxP * 0.01;
  const lo = minP - padP, hi = maxP + padP;
  const maxV = Math.max(...vis.map(c => c.volume)) || 1;

  const xFor = i => pad.left + ((i + 0.5) / vis.length) * plotW;
  const yFor = p => pad.top + ((hi - p) / (hi - lo)) * plotH;
  const cw = Math.max(3, Math.min(10, (plotW / vis.length) * 0.62));

  drawGrid(ctx, pad, plotW, plotH, 4);

  // Subtle volume bars at bottom 22%
  for (let i = 0; i < vis.length; i++) {
    const c = vis[i];
    const vh = (c.volume / maxV) * (plotH * 0.22);
    ctx.fillStyle = c.close >= c.open ? 'rgba(22,163,74,0.16)' : 'rgba(220,38,38,0.15)';
    ctx.fillRect(xFor(i) - cw / 2, pad.top + plotH - vh, cw, vh);
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  // Right price ticks
  ctx.fillStyle = '#6b7280';
  ctx.font = '500 10px Inter, sans-serif';
  ctx.textAlign = 'left';
  for (let i = 0; i <= 4; i++) {
    const val = hi - ((hi - lo) / 4) * i;
    const y = pad.top + (plotH / 4) * i;
    ctx.fillText(formatPrice(val), pad.left + plotW + 6, y + 3);
  }

  const last = vis[vis.length - 1];
  const ly = yFor(last.close);
  drawDashedLine(ctx, pad.left, ly, pad.left + plotW, ly, '#2563eb', [3, 3], 1);
  drawPriceTag(ctx, pad.left + plotW + 2, ly, formatPrice(last.close), '#2563eb');
}

// =========================================================================
// 1. ZONES CHART (Supply + Demand + Pivot Circles)
// =========================================================================
export function renderZonesChart(canvas, candles, data, layers) {
  const { ctx, w, h } = setupCanvas(canvas, 225);
  const vis = candles.slice(-34);
  const offset = Math.max(0, candles.slice(-90).length - vis.length);
  const pad = { top: 14, right: 64, bottom: 16, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const lo = Math.min(...vis.map(c => c.low), data.demand.low) * 0.996;
  const hi = Math.max(...vis.map(c => c.high), data.supply.high) * 1.004;
  const xFor = i => pad.left + ((i + 0.5) / vis.length) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(4, Math.min(11, (plotW / vis.length) * 0.6));

  drawGrid(ctx, pad, plotW, plotH, 4);

  // Supply zone
  if (layers.supply) {
    const yTop = yFor(data.supply.high);
    const yBot = Math.max(yTop + 14, yFor(data.supply.low));
    ctx.fillStyle = 'rgba(220, 38, 38, 0.13)';
    ctx.fillRect(pad.left, yTop, plotW, yBot - yTop);
    drawDashedLine(ctx, pad.left, yTop, pad.left + plotW, yTop, '#ef4444', [4, 3], 1);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '600 10.5px Inter, sans-serif';
    ctx.fillText(`Supply · ${data.supply.status}`, pad.left + 6, yTop + 11);
    ctx.fillStyle = '#6b7280';
    ctx.fillText(formatPrice(data.supply.high), pad.left + plotW + 5, yTop + 4);
  }

  // Demand zone
  if (layers.demand) {
    const yTop = yFor(data.demand.high);
    const yBot = Math.max(yTop + 14, yFor(data.demand.low));
    ctx.fillStyle = 'rgba(22, 163, 74, 0.14)';
    ctx.fillRect(pad.left, yTop, plotW, yBot - yTop);
    drawDashedLine(ctx, pad.left, yBot, pad.left + plotW, yBot, '#16a34a', [4, 3], 1);
    ctx.fillStyle = '#15803d';
    ctx.font = '600 10.5px Inter, sans-serif';
    ctx.fillText(`Demand · ${data.demand.status}`, pad.left + 6, yTop + 11);
    ctx.fillStyle = '#6b7280';
    ctx.fillText(formatPrice(data.demand.low), pad.left + plotW + 5, yBot + 4);
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  // Pivot turn circles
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
  drawPriceTag(ctx, pad.left + plotW + 2, ly, formatPrice(data.price), '#2563eb');
}

// =========================================================================
// 2. SMC / ICT CHART (Bearish OB, Bullish OB, FVG, EQ 50%, CHoCH, Sweep)
// =========================================================================
export function renderSMCChart(canvas, candles, data, layers) {
  const { ctx, w, h } = setupCanvas(canvas, 230);
  const vis = candles.slice(-34);
  const pad = { top: 14, right: 64, bottom: 20, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const lo = Math.min(...vis.map(c => c.low), data.swingLow) * 0.996;
  const hi = Math.max(...vis.map(c => c.high), data.swingHigh) * 1.004;
  const xFor = i => pad.left + ((i + 0.5) / vis.length) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(4, Math.min(11, (plotW / vis.length) * 0.6));

  drawGrid(ctx, pad, plotW, plotH, 4);

  // EQ 50% line
  const eqY = yFor(data.eq);
  drawDashedLine(ctx, pad.left, eqY, pad.left + plotW, eqY, '#cbd5e1', [3, 3], 1);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 10px Inter, sans-serif';
  ctx.fillText('EQ 50%', pad.left + 4, eqY - 4);

  if (layers.ob) {
    // Bearish OB
    const bTop = yFor(data.bearishOB.high);
    const bBot = Math.max(bTop + 14, yFor(data.bearishOB.low));
    ctx.fillStyle = 'rgba(220, 38, 38, 0.14)';
    ctx.fillRect(pad.left, bTop, plotW, bBot - bTop);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText(`Bearish OB · ${data.bearishOB.status}`, pad.left + 5, bTop + 11);
    ctx.fillStyle = '#6b7280';
    ctx.fillText(formatPrice(data.swingHigh), pad.left + plotW + 5, bTop + 4);

    // Bullish OB
    const gTop = yFor(data.bullishOB.high);
    const gBot = Math.max(gTop + 14, yFor(data.bullishOB.low));
    ctx.fillStyle = 'rgba(22, 163, 74, 0.15)';
    ctx.fillRect(pad.left, gTop, plotW, gBot - gTop);
    ctx.fillStyle = '#15803d';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText(`Bullish OB · ${data.bullishOB.status}`, pad.left + plotW * 0.25, gTop + 11);
    ctx.fillStyle = '#6b7280';
    ctx.fillText(formatPrice(data.swingLow), pad.left + plotW + 5, gBot + 3);
  }

  // FVG Blue Box
  if (layers.fvg && data.fvg) {
    const fTop = yFor(data.fvg.high);
    const fBot = Math.max(fTop + 12, yFor(data.fvg.low));
    const fX = pad.left + plotW * 0.56;
    ctx.fillStyle = 'rgba(59, 130, 246, 0.22)';
    ctx.fillRect(fX, fTop, plotW * 0.28, fBot - fTop);
    ctx.fillStyle = '#2563eb';
    ctx.font = '700 10px Inter, sans-serif';
    ctx.fillText('FVG', fX + plotW * 0.28 + 4, fTop + 10);
  }

  // CHoCH dashed line
  const chY = yFor(data.lastCHoCH.level);
  drawDashedLine(ctx, pad.left + plotW * 0.22, chY, pad.left + plotW * 0.62, chY, '#ef4444', [4, 3], 1.2);
  ctx.fillStyle = '#dc2626';
  ctx.font = '700 10px Inter, sans-serif';
  ctx.fillText('CHoCH', pad.left + plotW * 0.34, chY - 4);

  drawCandles(ctx, vis, xFor, yFor, cw);

  // Sweep highlight circle
  if (layers.sweep) {
    let loI = 0;
    for (let i = 1; i < vis.length; i++) if (vis[i].low < vis[loI].low) loI = i;
    const sx = xFor(loI), sy = yFor(vis[loI].low);
    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#4b5563';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText('SSL sweep', Math.max(pad.left, sx - 24), Math.min(h - 4, sy + 16));
  }

  const ly = yFor(data.price);
  drawPriceTag(ctx, pad.left + plotW + 2, ly, formatPrice(data.price), '#2563eb');
}

// =========================================================================
// 3. PATTERNS CHART (Neckline, Bottoms, Engulfing box, Target Arrow)
// =========================================================================
export function renderPatternsChart(canvas, candles, data, layers) {
  const { ctx, w, h } = setupCanvas(canvas, 225);
  const vis = candles.slice(-34);
  const pad = { top: 22, right: 64, bottom: 20, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const cp = data.chartPattern;
  const lo = Math.min(...vis.map(c => c.low), cp.baseLevel) * 0.994;
  const hi = Math.max(...vis.map(c => c.high), cp.target) * 1.005;
  const xFor = i => pad.left + ((i + 0.5) / vis.length) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(4, Math.min(11, (plotW / vis.length) * 0.6));

  drawGrid(ctx, pad, plotW, plotH, 4);

  // Target line & blue arrow
  const yTgt = yFor(cp.target);
  const yNeck = yFor(cp.neckline);
  const yBase = yFor(cp.baseLevel);

  drawDashedLine(ctx, pad.left + plotW * 0.45, yTgt, pad.left + plotW, yTgt, '#60a5fa', [3, 3], 1.2);
  ctx.fillStyle = '#2563eb';
  ctx.font = '700 10.5px Inter, sans-serif';
  ctx.fillText(`Target ${formatPrice(cp.target)}`, pad.left + plotW * 0.45, yTgt - 5);
  ctx.fillStyle = '#6b7280';
  ctx.fillText(formatPrice(cp.target), pad.left + plotW + 5, yTgt + 3);

  // Arrow from neckline to target
  const ax = pad.left + plotW * 0.88;
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(ax, yNeck); ctx.lineTo(ax, yTgt + 4); ctx.stroke();
  ctx.fillStyle = '#2563eb';
  ctx.beginPath(); ctx.moveTo(ax, yTgt); ctx.lineTo(ax - 4, yTgt + 7); ctx.lineTo(ax + 4, yTgt + 7); ctx.closePath(); ctx.fill();

  if (layers.neckline) {
    drawDashedLine(ctx, pad.left + plotW * 0.2, yNeck, pad.left + plotW, yNeck, '#f59e0b', [5, 3], 1.5);
    ctx.fillStyle = '#b45309';
    ctx.font = '600 10.5px Inter, sans-serif';
    ctx.fillText(`Neckline ${formatPrice(cp.neckline)}`, pad.left + plotW * 0.36, yNeck - 5);
  }

  if (layers.bottoms) {
    drawDashedLine(ctx, pad.left + plotW * 0.15, yBase, pad.left + plotW, yBase, '#16a34a', [4, 3], 1.2);
    ctx.fillStyle = '#6b7280';
    ctx.font = '500 10px Inter, sans-serif';
    ctx.fillText(formatPrice(cp.baseLevel), pad.left + plotW + 5, yBase + 3);
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  // Highlight candle pattern box
  if (layers.candlePat) {
    const idx = Math.max(2, vis.length - 6);
    const c = vis[idx];
    const bx = xFor(idx) - cw * 1.4;
    const by = yFor(c.high) - 6;
    const bw = cw * 2.8;
    const bh = Math.max(22, yFor(c.low) - yFor(c.high) + 12);
    ctx.save();
    ctx.strokeStyle = '#2563eb';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.restore();
    ctx.fillStyle = '#2563eb';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText(data.primaryCandle.name, Math.max(pad.left, bx - 16), Math.min(h - 4, by + bh + 12));
  }

  const ly = yFor(data.price);
  drawPriceTag(ctx, pad.left + plotW + 2, ly, formatPrice(data.price), '#2563eb');
}

// =========================================================================
// 4. MOVING AVERAGES CHART (EMA 20, 50, 200 + Cross Circle)
// =========================================================================
export function renderMAChart(canvas, candles, data, layers) {
  const { ctx, w, h } = setupCanvas(canvas, 220);
  const visCount = 40;
  const start = Math.max(0, candles.length - visCount);
  const vis = candles.slice(start);
  const pad = { top: 14, right: 64, bottom: 16, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const vals = [...vis.map(c => c.low), ...vis.map(c => c.high)];
  if (layers.ema20) vals.push(...data.ema20.slice(start).filter(Boolean));
  if (layers.ema50) vals.push(...data.ema50.slice(start).filter(Boolean));
  if (layers.ema200) vals.push(...data.ema200.slice(start).filter(Boolean));
  const lo = Math.min(...vals) * 0.996;
  const hi = Math.max(...vals) * 1.004;

  const xFor = i => pad.left + ((i + 0.5) / vis.length) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(3.5, Math.min(10, (plotW / vis.length) * 0.58));

  drawGrid(ctx, pad, plotW, plotH, 4);
  drawCandles(ctx, vis, xFor, yFor, cw);

  if (layers.ema200) drawLineSeries(ctx, data.ema200.slice(start), 0, xFor, yFor, '#7c3aed', 2);
  if (layers.ema50) drawLineSeries(ctx, data.ema50.slice(start), 0, xFor, yFor, '#2563eb', 2);
  if (layers.ema20) drawLineSeries(ctx, data.ema20.slice(start), 0, xFor, yFor, '#ca8a04', 2);

  // Cross circle if within view
  const ci = data.lastCross.index - start;
  if (ci >= 1 && ci < vis.length && data.ema20[data.lastCross.index]) {
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(xFor(ci), yFor(data.ema20[data.lastCross.index]), 7.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  const ly = yFor(data.price);
  drawDashedLine(ctx, pad.left, ly, pad.left + plotW, ly, '#94a3b8', [3, 3], 1);
  drawPriceTag(ctx, pad.left + plotW + 2, ly, formatPrice(data.price), '#2563eb');
}

// =========================================================================
// 5. ICHIMOKU CLOUD CHART
// =========================================================================
export function renderIchimokuChart(canvas, candles, data, layers) {
  const { ctx, w, h } = setupCanvas(canvas, 220);
  const visCount = 40;
  const start = Math.max(0, candles.length - visCount);
  const vis = candles.slice(start);
  const pad = { top: 14, right: 64, bottom: 18, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const sA = data.senkouA.slice(start);
  const sB = data.senkouB.slice(start);
  const tk = data.tenkan.slice(start);
  const kj = data.kijun.slice(start);
  const vals = [...vis.map(c => c.low), ...vis.map(c => c.high), ...sA.filter(Boolean), ...sB.filter(Boolean)];
  const lo = Math.min(...vals) * 0.996;
  const hi = Math.max(...vals) * 1.004;

  const xFor = i => pad.left + ((i + 0.5) / vis.length) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(3.5, Math.min(10, (plotW / vis.length) * 0.58));

  drawGrid(ctx, pad, plotW, plotH, 4);

  // Kumo Cloud Fill
  if (layers.cloud) {
    ctx.save();
    for (let i = 1; i < vis.length; i++) {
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
  if (layers.chikou) drawLineSeries(ctx, data.chikou.slice(start), 0, xFor, yFor, '#7c3aed', 1.4, [3, 2]);

  const ly = yFor(data.price);
  drawDashedLine(ctx, pad.left, ly, pad.left + plotW, ly, '#94a3b8', [3, 3], 1);
  drawPriceTag(ctx, pad.left + plotW + 2, ly, formatPrice(data.price), '#2563eb');
}

// =========================================================================
// 6. RSI (14) DUAL-PANEL CHART (Candles top + RSI 70/30 + Divergence bottom)
// =========================================================================
export function renderRSIChart(canvas, candles, data, layers) {
  const { ctx, w, h } = setupCanvas(canvas, 250);
  const visCount = 36;
  const start = Math.max(0, candles.length - visCount);
  const vis = candles.slice(start);
  const rsiVis = data.rsi.slice(start);

  const pad = { top: 10, right: 56, bottom: 12, left: 8 };
  const plotW = w - pad.left - pad.right;
  const topH = 110;
  const gap = 16;
  const botTop = pad.top + topH + gap;
  const botH = h - botTop - pad.bottom;

  const lo = Math.min(...vis.map(c => c.low)) * 0.996;
  const hi = Math.max(...vis.map(c => c.high)) * 1.004;
  const xFor = i => pad.left + ((i + 0.5) / vis.length) * plotW;
  const yPrice = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * topH;
  const yRsi = v => botTop + ((100 - v) / 100) * botH;
  const cw = Math.max(4, Math.min(10, (plotW / vis.length) * 0.58));

  drawCandles(ctx, vis, xFor, yPrice, cw);

  // Separator
  ctx.strokeStyle = '#e5e7eb';
  ctx.beginPath(); ctx.moveTo(pad.left, botTop - 8); ctx.lineTo(w - pad.left, botTop - 8); ctx.stroke();

  // 70 / 30 Bands
  if (layers.levels) {
    const y70 = yRsi(70), y30 = yRsi(30);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.08)';
    ctx.fillRect(pad.left, botTop, plotW, y70 - botTop);
    ctx.fillStyle = 'rgba(22, 163, 74, 0.09)';
    ctx.fillRect(pad.left, y30, plotW, botTop + botH - y30);
    drawDashedLine(ctx, pad.left, y70, pad.left + plotW, y70, '#ef4444', [4, 3], 1);
    drawDashedLine(ctx, pad.left, y30, pad.left + plotW, y30, '#16a34a', [4, 3], 1);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '600 9.5px Inter, sans-serif';
    ctx.fillText('70 · Overbought', pad.left + 4, y70 - 4);
    ctx.fillStyle = '#15803d';
    ctx.fillText('30 · Oversold', pad.left + 4, y30 + 11);
  }

  if (layers.rsi) {
    drawLineSeries(ctx, rsiVis, 0, xFor, yRsi, '#7c3aed', 2);
  }

  // Divergence markers
  if (layers.divergence && data.divergence) {
    const { idx1, idx2 } = data.divergence;
    if (rsiVis[idx1] != null && rsiVis[idx2] != null) {
      drawDashedLine(ctx, xFor(idx1), yPrice(vis[idx1].low), xFor(idx2), yPrice(vis[idx2].low), '#dc2626', [3, 3], 1.4);
      drawDashedLine(ctx, xFor(idx1), yRsi(rsiVis[idx1]), xFor(idx2), yRsi(rsiVis[idx2]), '#16a34a', [3, 3], 1.4);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(xFor(idx1), yRsi(rsiVis[idx1]), 5.5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(xFor(idx2), yRsi(rsiVis[idx2]), 5.5, 0, Math.PI * 2); ctx.stroke();
    }
  }

  drawPriceTag(ctx, pad.left + plotW + 2, yRsi(data.current), `RSI ${Math.round(data.current)}`, '#6d28d9');
}

// =========================================================================
// 7. MACD (12, 26, 9) DUAL-PANEL CHART
// =========================================================================
export function renderMACDChart(canvas, candles, data, layers) {
  const { ctx, w, h } = setupCanvas(canvas, 245);
  const visCount = 36;
  const start = Math.max(0, candles.length - visCount);
  const vis = candles.slice(start);
  const mVis = data.macdLine.slice(start);
  const sVis = data.signalLine.slice(start);
  const hVis = data.hist.slice(start);

  const pad = { top: 10, right: 16, bottom: 12, left: 8 };
  const plotW = w - pad.left - pad.right;
  const topH = 108;
  const botTop = pad.top + topH + 18;
  const botH = h - botTop - pad.bottom;

  const lo = Math.min(...vis.map(c => c.low)) * 0.996;
  const hi = Math.max(...vis.map(c => c.high)) * 1.004;
  const xFor = i => pad.left + ((i + 0.5) / vis.length) * plotW;
  const yPrice = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * topH;
  const cw = Math.max(4, Math.min(10, (plotW / vis.length) * 0.58));

  drawCandles(ctx, vis, xFor, yPrice, cw);

  ctx.strokeStyle = '#e5e7eb';
  ctx.beginPath(); ctx.moveTo(pad.left, botTop - 9); ctx.lineTo(w - pad.left, botTop - 9); ctx.stroke();

  const maxAbs = Math.max(...mVis.map(Math.abs), ...sVis.map(Math.abs), ...hVis.map(Math.abs), 1e-9) * 1.15;
  const yM = v => botTop + ((maxAbs - v) / (2 * maxAbs)) * botH;
  const y0 = yM(0);

  // Zero line
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(pad.left, y0); ctx.lineTo(pad.left + plotW, y0); ctx.stroke();
  ctx.fillStyle = '#6b7280';
  ctx.font = '600 9.5px Inter, sans-serif';
  ctx.fillText('0', pad.left + 2, y0 - 4);

  // Histogram
  if (layers.hist) {
    for (let i = 0; i < hVis.length; i++) {
      const hv = hVis[i] || 0;
      const y = yM(hv);
      ctx.fillStyle = hv >= 0 ? 'rgba(22, 163, 74, 0.45)' : 'rgba(220, 38, 38, 0.42)';
      ctx.fillRect(xFor(i) - cw * 0.45, Math.min(y, y0), cw * 0.9, Math.max(1.5, Math.abs(y - y0)));
    }
  }

  if (layers.signal) drawLineSeries(ctx, sVis, 0, xFor, yM, '#d97706', 1.8);
  if (layers.macd) drawLineSeries(ctx, mVis, 0, xFor, yM, '#2563eb', 2);

  // Last crossover circle
  const ci = data.lastCross.index - start;
  if (ci >= 1 && ci < vis.length) {
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(xFor(ci), yM(mVis[ci]), 7, 0, Math.PI * 2); ctx.stroke();
  }
}

// =========================================================================
// 8. BOLLINGER BANDS (20, 2) + SQUEEZE BOX CHART
// =========================================================================
export function renderBollingerChart(canvas, candles, data, layers) {
  const { ctx, w, h } = setupCanvas(canvas, 220);
  const visCount = 38;
  const start = Math.max(0, candles.length - visCount);
  const vis = candles.slice(start);
  const uVis = data.upper.slice(start);
  const mVis = data.mid.slice(start);
  const lVis = data.lower.slice(start);

  const pad = { top: 14, right: 64, bottom: 20, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const vals = [...vis.map(c => c.low), ...vis.map(c => c.high), ...uVis.filter(Boolean), ...lVis.filter(Boolean)];
  const lo = Math.min(...vals) * 0.996;
  const hi = Math.max(...vals) * 1.004;
  const xFor = i => pad.left + ((i + 0.5) / vis.length) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(3.5, Math.min(10, (plotW / vis.length) * 0.58));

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

  // Squeeze highlight rectangle
  if (layers.squeeze) {
    const si = Math.max(2, Math.min(vis.length - 6, data.squeezeIdx - start));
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
  drawPriceTag(ctx, pad.left + plotW + 2, ly, formatPrice(data.price), '#2563eb');
}

// =========================================================================
// 9. VOLUME PROFILE (VPVR) & VWAP CHART
// =========================================================================
export function renderVPVRChart(canvas, candles, data, layers) {
  const { ctx, w, h } = setupCanvas(canvas, 225);
  const vis = data.recent.slice(-34);
  const vwapVis = data.vwap.slice(-34);

  const pad = { top: 14, right: 12, bottom: 14, left: 8 };
  const totalW = w - pad.left - pad.right;
  const candleWArea = totalW * 0.72;
  const histMaxW = totalW * 0.25;
  const plotH = h - pad.top - pad.bottom;

  const lo = Math.min(...vis.map(c => c.low), data.val) * 0.996;
  const hi = Math.max(...vis.map(c => c.high), data.vah) * 1.004;
  const xFor = i => pad.left + ((i + 0.5) / vis.length) * candleWArea;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(4, Math.min(10, (candleWArea / vis.length) * 0.58));

  drawGrid(ctx, pad, totalW, plotH, 4);

  // Horizontal VPVR bars on right side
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

  // VAH / POC / VAL horizontal reference lines
  if (layers.poc) {
    const yVah = yFor(data.vah), yPoc = yFor(data.poc), yVal = yFor(data.val);
    drawDashedLine(ctx, pad.left, yVah, pad.left + totalW, yVah, '#93c5fd', [4, 3], 1);
    drawDashedLine(ctx, pad.left, yPoc, pad.left + totalW, yPoc, '#f59e0b', [4, 3], 1.5);
    drawDashedLine(ctx, pad.left, yVal, pad.left + totalW, yVal, '#93c5fd', [4, 3], 1);
    ctx.font = '600 9.5px Inter, sans-serif';
    ctx.fillStyle = '#6b7280';
    ctx.fillText('VAH', pad.left + 3, yVah - 3);
    ctx.fillStyle = '#b45309';
    ctx.fillText('POC', pad.left + 3, yPoc - 3);
    ctx.fillStyle = '#6b7280';
    ctx.fillText('VAL', pad.left + 3, yVal - 3);
  }

  drawCandles(ctx, vis, xFor, yFor, cw);

  if (layers.vwap) {
    drawLineSeries(ctx, vwapVis, 0, xFor, yFor, '#7c3aed', 2);
  }

  const ly = yFor(data.price);
  drawPriceTag(ctx, pad.left + candleWArea - 46, ly, formatPrice(data.price), '#2563eb');
}

// =========================================================================
// 10. FIBONACCI RETRACEMENT & EXTENSION CHART
// =========================================================================
export function renderFibChart(canvas, candles, data) {
  const { ctx, w, h } = setupCanvas(canvas, 255);
  const vis = data.recent.slice(-34);
  const pad = { top: 20, right: 48, bottom: 16, left: 8 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const tp4 = data.extensions[2].price;
  const lo = data.swingLow * 0.996;
  const hi = tp4 * 1.008;
  const xFor = i => pad.left + ((i + 0.5) / vis.length) * plotW;
  const yFor = p => pad.top + ((hi - p) / Math.max(hi - lo, 1e-12)) * plotH;
  const cw = Math.max(4, Math.min(10, (plotW / vis.length) * 0.58));

  // Shaded Golden Pocket (0.5 to 0.618)
  const r50 = data.retracements[1].price;
  const r618 = data.retracements[2].price;
  const y50 = yFor(r50), y618 = yFor(r618);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
  ctx.fillRect(pad.left, y50, plotW, Math.max(6, y618 - y50));
  ctx.fillStyle = '#92400e';
  ctx.font = '700 10.5px Inter, sans-serif';
  ctx.fillText('Golden Pocket', pad.left + 4, y50 + 11);

  // Retracement dashed lines (0, 0.786, 0.618, 0.5, 0.382)
  const retLevels = [
    { label: '0', price: data.swingLow, col: '#94a3b8' },
    ...data.retracements.map(r => ({ label: r.ratio, price: r.price, col: r.golden ? '#b45309' : '#94a3b8' }))
  ];
  for (const lv of retLevels) {
    const y = yFor(lv.price);
    drawDashedLine(ctx, pad.left, y, pad.left + plotW, y, lv.col, [4, 3], 1);
    ctx.fillStyle = lv.col === '#b45309' ? '#92400e' : '#6b7280';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText(lv.label, pad.left + plotW + 6, y + 3);
  }

  // Extension green dashed target lines (1.0, 1.272, 1.618)
  const extNames = ['TP2', 'TP3', 'TP4'];
  data.extensions.forEach((ext, i) => {
    const y = yFor(ext.price);
    drawDashedLine(ctx, pad.left, y, pad.left + plotW, y, '#15803d', [5, 3], 1.4);
    ctx.fillStyle = '#15803d';
    ctx.font = '700 10.5px Inter, sans-serif';
    ctx.fillText(`${extNames[i]} · ${formatPrice(ext.price)}`, pad.left + 4, y - 5);
    ctx.fillStyle = '#4b5563';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText(ext.ratio, pad.left + plotW + 6, y + 3);
  });

  drawCandles(ctx, vis, xFor, yFor, cw);

  // Current price blue solid line
  const ly = yFor(data.price);
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(pad.left, ly); ctx.lineTo(pad.left + plotW, ly); ctx.stroke();
}

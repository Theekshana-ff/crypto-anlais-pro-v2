// Extra live Order Flow charts (ideas from the open-source order-flow-screener): Volume Profile (Total / Buy / Sell / Delta tabs),
// Depth of Market (cumulative bid / ask curve), Order Book Imbalance history and rolling Z-score of trade volume.
import { formatPrice } from './coins.js';

const fmtVol = (v) => {
  const a = Math.abs(v);
  if (!(a > 0)) return '0';
  if (a >= 1e6) return (a / 1e6).toFixed(1) + 'M';
  if (a >= 1e3) return (a / 1e3).toFixed(1) + 'k';
  if (a >= 100) return a.toFixed(0);
  if (a >= 10) return a.toFixed(1);
  if (a >= 1) return a.toFixed(2);
  return a.toFixed(3);
};

export function prep(canvas, h) {
  if (!canvas || !canvas.parentElement) return null;
  const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
  const w = Math.max(280, Math.floor(canvas.parentElement.getBoundingClientRect().width || 320));
  if (canvas.__w !== w || canvas.__h !== h || canvas.__dpr !== dpr) {
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    canvas.__w = w; canvas.__h = h; canvas.__dpr = dpr;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

// ---------------------------------------------------------------- Volume Profile (session, all bars in the store)
export const VP_MODES = [['total', 'Total'], ['buy', 'Buy'], ['sell', 'Sell'], ['delta', 'Delta']];

export function profileRows(store, mode = 'total', maxRows = 38) {
  const map = new Map();
  for (const bar of store.bars.values()) if (!bar.est) for (const [idx, lv] of bar.levels) { const c = map.get(idx) || [0, 0]; c[0] += lv[0]; c[1] += lv[1]; map.set(idx, c); }
  if (!map.size) return null;
  const idxs = [...map.keys()];
  const lo = Math.min(...idxs), hi = Math.max(...idxs);
  const m = Math.max(1, Math.ceil((hi - lo + 1) / maxRows));
  const n = Math.ceil((hi - lo + 1) / m);
  const rows = Array.from({ length: n }, (_, i) => ({ idx: lo + i * m, bid: 0, ask: 0 }));
  for (const [idx, lv] of map) { const r = rows[Math.min(n - 1, Math.floor((idx - lo) / m))]; r.bid += lv[0]; r.ask += lv[1]; }
  let pocI = 0, pocV = -1;
  rows.forEach((r, i) => { r.total = r.bid + r.ask; r.delta = r.ask - r.bid; if (r.total > pocV) { pocV = r.total; pocI = i; } r.val = mode === 'buy' ? r.ask : (mode === 'sell' ? r.bid : (mode === 'delta' ? r.delta : r.total)); });
  return { rows, m, tick: store.tick, pocI };
}

export function drawProfile(canvas, { store, mode = 'total', price, dark }) {
  const g = prep(canvas, 260);
  if (!g) return null;
  const { ctx, w, h } = g;
  const pr = profileRows(store, mode);
  const fg = dark ? '#e2e8f0' : '#0f172a', muted = '#6b7280', grid = dark ? '#243044' : '#eceff3';
  if (!pr) { ctx.fillStyle = muted; ctx.font = '500 12px Inter, sans-serif'; ctx.fillText('Live trades එකතු කරමින්…', 12, 24); return null; }
  const padL = 56, padR = 56, padT = 6, padB = 6;
  const n = pr.rows.length, rowH = (h - padT - padB) / n, plotW = w - padL - padR;
  const maxV = Math.max(1e-12, ...pr.rows.map((r) => Math.abs(r.val)));
  const zero = mode === 'delta' ? padL + plotW / 2 : padL;
  ctx.font = '500 9.5px Inter, sans-serif'; ctx.textBaseline = 'middle';
  const every = Math.max(1, Math.round(15 / rowH));
  pr.rows.forEach((r, i) => {
    const y = padT + (n - 1 - i) * rowH;
    const len = (Math.abs(r.val) / maxV) * (mode === 'delta' ? plotW / 2 : plotW);
    if (mode === 'total') {
      const bl = r.total > 0 ? len * (r.ask / r.total) : 0;
      ctx.fillStyle = 'rgba(22,163,74,0.75)'; ctx.fillRect(zero, y + 1, bl, rowH - 2);
      ctx.fillStyle = 'rgba(220,38,38,0.75)'; ctx.fillRect(zero + bl, y + 1, len - bl, rowH - 2);
    } else {
      ctx.fillStyle = mode === 'sell' ? 'rgba(220,38,38,0.75)' : (mode === 'buy' ? 'rgba(22,163,74,0.75)' : (r.val >= 0 ? 'rgba(22,163,74,0.75)' : 'rgba(220,38,38,0.75)'));
      ctx.fillRect(r.val >= 0 ? zero : zero - len, y + 1, Math.max(1, len), rowH - 2);
    }
    if (i === pr.pocI) { ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.5; ctx.strokeRect(padL, y + 0.5, plotW, rowH - 1); }
    if (i % every === 0) { ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.fillText(formatPrice(r.idx * pr.tick), padL - 4, y + rowH / 2); }
    if (rowH >= 11 && r.val !== 0) { ctx.fillStyle = muted; ctx.textAlign = 'left'; ctx.fillText((mode === 'delta' && r.val > 0 ? '+' : (mode === 'delta' ? '-' : '')) + fmtVol(r.val), w - padR + 4, y + rowH / 2); }
  });
  if (mode === 'delta') { ctx.strokeStyle = grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(zero, padT); ctx.lineTo(zero, h - padB); ctx.stroke(); }
  if (price > 0) {
    const pi = (price / pr.tick - pr.rows[0].idx) / pr.m;
    if (pi >= -1 && pi <= n + 1) {
      const y = padT + (n - pi) * rowH;
      ctx.strokeStyle = fg; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  ctx.textBaseline = 'alphabetic';
  return pr;
}

// ---------------------------------------------------------------- Depth of Market (cumulative)
export function depthSeries(book, price, bandPct = 0.004) {
  if (!book || !book.bids || !book.asks || !book.bids.length || !book.asks.length || !(price > 0)) return null;
  const lo = price * (1 - bandPct), hi = price * (1 + bandPct);
  const bids = book.bids.filter((l) => l[0] >= lo).sort((a, b) => b[0] - a[0]);
  const asks = book.asks.filter((l) => l[0] <= hi).sort((a, b) => a[0] - b[0]);
  let c = 0; const b = bids.map(([p, s]) => { c += s; return [p, c]; });
  c = 0; const a = asks.map(([p, s]) => { c += s; return [p, c]; });
  if (!b.length || !a.length) return null;
  return { bids: b, asks: a, lo: b[b.length - 1][0], hi: a[a.length - 1][0], bidTot: b[b.length - 1][1], askTot: a[a.length - 1][1] };
}

export function drawDepth(canvas, { store, price, dark }) {
  const g = prep(canvas, 190);
  if (!g) return null;
  const { ctx, w, h } = g;
  const muted = '#6b7280';
  const ds = depthSeries(store.book, price);
  if (!ds) { ctx.fillStyle = muted; ctx.font = '500 12px Inter, sans-serif'; ctx.fillText('Order book එකතු කරමින්…', 12, 24); return null; }
  const padL = 8, padR = 8, padT = 14, padB = 18;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const maxC = Math.max(ds.bidTot, ds.askTot, 1e-12);
  const xOf = (p) => padL + ((p - ds.lo) / Math.max(ds.hi - ds.lo, 1e-12)) * plotW;
  const yOf = (c) => padT + plotH - (c / maxC) * plotH;
  const area = (pts, col, stroke) => {
    ctx.beginPath(); ctx.moveTo(xOf(pts[0][0]), padT + plotH);
    pts.forEach(([p, c], i) => { if (i > 0) ctx.lineTo(xOf(p), yOf(pts[i - 1][1])); ctx.lineTo(xOf(p), yOf(c)); });
    ctx.lineTo(xOf(pts[pts.length - 1][0]), padT + plotH); ctx.closePath();
    ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = 1.4; ctx.stroke();
  };
  area(ds.bids, 'rgba(22,163,74,0.25)', '#16a34a');
  area(ds.asks, 'rgba(220,38,38,0.25)', '#dc2626');
  const mx = xOf(price);
  ctx.strokeStyle = dark ? '#e2e8f0' : '#0f172a'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(mx, padT); ctx.lineTo(mx, padT + plotH); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = '600 10px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#16a34a'; ctx.fillText(`Bids ${fmtVol(ds.bidTot)}`, padL + 2, 10);
  ctx.textAlign = 'right'; ctx.fillStyle = '#dc2626'; ctx.fillText(`Asks ${fmtVol(ds.askTot)}`, w - padR - 2, 10);
  ctx.fillStyle = muted; ctx.font = '500 9.5px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(formatPrice(ds.lo), padL, h - 4);
  ctx.textAlign = 'center'; ctx.fillText(formatPrice(price), mx, h - 4);
  ctx.textAlign = 'right'; ctx.fillText(formatPrice(ds.hi), w - padR, h - 4);
  return ds;
}

// ---------------------------------------------------------------- OBI history (-1 ask heavy ... +1 bid heavy)
export function drawObi(canvas, { hist, dark }) {
  const g = prep(canvas, 120);
  if (!g) return null;
  const { ctx, w, h } = g;
  const muted = '#6b7280', grid = dark ? '#243044' : '#eceff3';
  const padL = 8, padR = 46, padT = 10, padB = 8;
  const plotW = w - padL - padR, plotH = h - padT - padB, midY = padT + plotH / 2;
  ctx.strokeStyle = grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(padL, midY); ctx.lineTo(padL + plotW, midY); ctx.stroke();
  ctx.font = '500 9px Inter, sans-serif'; ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.fillText('+1', w - 6, padT + 4); ctx.fillText('0', w - 6, midY + 3); ctx.fillText('-1', w - 6, padT + plotH);
  if (!hist || hist.length < 2) { ctx.textAlign = 'left'; ctx.font = '500 12px Inter, sans-serif'; ctx.fillText('OBI එකතු කරමින්…', padL + 4, padT + 16); return null; }
  const n = hist.length, step = plotW / Math.max(1, n - 1);
  const yOf = (v) => midY - Math.max(-1, Math.min(1, v)) * (plotH / 2);
  ctx.beginPath(); ctx.moveTo(padL, midY);
  hist.forEach((p, i) => ctx.lineTo(padL + i * step, yOf(p.obi)));
  ctx.lineTo(padL + (n - 1) * step, midY); ctx.closePath();
  const last = hist[n - 1].obi;
  ctx.fillStyle = last >= 0 ? 'rgba(22,163,74,0.22)' : 'rgba(220,38,38,0.22)'; ctx.fill();
  ctx.beginPath(); hist.forEach((p, i) => { const x = padL + i * step, y = yOf(p.obi); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.strokeStyle = last >= 0 ? '#16a34a' : '#dc2626'; ctx.lineWidth = 1.8; ctx.stroke();
  return last;
}

// ---------------------------------------------------------------- rolling Z-score of trade volume (5 s buckets)
export function volumeZ(store, bucketMs = 5000, n = 60, win = 20) {
  const end = Math.floor((store.lastTradeAt || Date.now()) / bucketMs) * bucketMs;
  const t0 = end - (n + win - 1) * bucketMs;
  const vol = new Array(n + win).fill(0);
  for (let i = store.trades.length - 1; i >= 0; i--) {
    const x = store.trades[i];
    if (x.t < t0) break;
    vol[Math.min(n + win - 1, Math.floor((x.t - t0) / bucketMs))] += x.v;
  }
  const out = [];
  for (let i = win; i < n + win; i++) {
    const seg = vol.slice(i - win, i);
    const mean = seg.reduce((a, b) => a + b, 0) / win;
    const sd = Math.sqrt(seg.reduce((a, b) => a + (b - mean) * (b - mean), 0) / win);
    out.push({ v: vol[i], z: sd > 1e-12 ? (vol[i] - mean) / sd : 0 });
  }
  return out;
}

export function drawZ(canvas, { store, dark }) {
  const g = prep(canvas, 110);
  if (!g) return null;
  const { ctx, w, h } = g;
  const muted = '#6b7280', grid = dark ? '#243044' : '#eceff3';
  const padL = 8, padR = 46, padT = 8, padB = 8;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const ser = volumeZ(store);
  const zMax = 4, yOf = (z) => padT + plotH - (Math.max(0, Math.min(zMax, z)) / zMax) * plotH;
  ctx.font = '500 9px Inter, sans-serif'; ctx.textAlign = 'right';
  for (const [z, col] of [[1, '#eab308'], [2, '#f97316'], [3, '#dc2626']]) {
    ctx.strokeStyle = grid; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(padL, yOf(z)); ctx.lineTo(padL + plotW, yOf(z)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = col; ctx.fillText(`z ${z}`, w - 6, yOf(z) + 3);
  }
  const step = plotW / ser.length;
  ser.forEach((b, i) => {
    if (b.z <= 0) return;
    ctx.fillStyle = b.z >= 3 ? '#dc2626' : (b.z >= 2 ? '#f97316' : (b.z >= 1 ? '#eab308' : (dark ? '#64748b' : '#94a3b8')));
    const y = yOf(b.z);
    ctx.fillRect(padL + i * step + 0.5, y, Math.max(1.5, step - 1), padT + plotH - y);
  });
  return ser;
}

// v2.55: transparent profile statistics from executed trades only.
export function profileStats(store, bars = null, valueAreaPct = 0.70) {
  const selected = (bars || [...store.bars.values()]).filter((b) => !b.est);
  const map = new Map();
  for (const bar of selected) for (const [idx, lv] of bar.levels) map.set(idx, (map.get(idx) || 0) + lv[0] + lv[1]);
  if (!map.size) return { ok:false, source:'none', reason:'No executed-trade volume available.' };
  const rows = [...map].map(([idx, volume]) => ({ idx, volume })).sort((a,b)=>a.idx-b.idx);
  const total = rows.reduce((s,r)=>s+r.volume,0);
  const poc = rows.reduce((a,b)=>b.volume>a.volume?b:a, rows[0]);
  let lo = rows.findIndex(r=>r.idx===poc.idx), hi=lo, covered=poc.volume;
  while (covered < total * valueAreaPct && (lo>0 || hi<rows.length-1)) {
    const below=lo>0?rows[lo-1].volume:-1, above=hi<rows.length-1?rows[hi+1].volume:-1;
    if (above>=below) { hi++; covered+=rows[hi].volume; } else { lo--; covered+=rows[lo].volume; }
  }
  const sorted=rows.map(r=>r.volume).sort((a,b)=>a-b), threshold=sorted[Math.floor(sorted.length*0.75)] || 0;
  return { ok:true, poc:poc.idx*store.tick, vah:rows[hi].idx*store.tick, val:rows[lo].idx*store.tick, total,
    hvn:rows.filter(r=>r.volume>=threshold && r.volume>0).map(r=>r.idx*store.tick),
    lvn:rows.filter(r=>r.volume<= (sorted[Math.floor(sorted.length*0.25)]||0)).map(r=>r.idx*store.tick),
    source:store.historicalTradeMeta?.source || 'live-bybit-executed-trades', bars:selected.length, valueAreaPct };
}

export function fixedRangeProfile(store, startMs, endMs) {
  const bars=[...store.bars.values()].filter(b=>!b.est && b.t>=startMs && b.t<=endMs);
  if (!bars.length) return { ok:false, reason:'No executed trades in selected range.' };
  return profileStats(store,bars);
}

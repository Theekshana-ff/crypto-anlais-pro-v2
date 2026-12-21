// Interactive live footprint chart (Order Flow page). Everything on it comes from the live Bybit trade + order book feed.
// Layout (like a pro footprint): one column per candle, every price row shows "bid × ask" volume, a header with Σ volume and Δ delta,
// imbalance numbers in bold, POC box, stacked imbalance bar, session volume profile + live DOM on the right, level tags on the right
// (no overlapping), scroll left/right, pinch or +/- to zoom, tick grouping, 3 display modes, full-screen, tap a cell for details.
import { formatPrice } from './coins.js';
import { imbalanceOf, ofTfLabel } from './orderflow-engine.js';

const MODES = [['ba', 'Bid×Ask'], ['delta', 'Delta'], ['vol', 'Volume']];
const MULTS = [0, 1, 2, 5, 10, 20];
const AXIS_W = 46, TAGS_W = 68, PROFILE_W = 58, HDR = 30, FTR = 16, PAD_T = 4, CANDLE_ONLY_W = 12, MAX_BARS = 120, MAX_BODY_PX = 560;
const ZMIN = 0.8, ZMAX = 2;

const fmtVol = (v) => {
  if (!(v > 0)) return '0';
  if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e4) return (v / 1e3).toFixed(0) + 'k';
  if (v >= 1e3) return (v / 1e3).toFixed(1) + 'k';
  if (v >= 100) return v.toFixed(0);
  if (v >= 10) return v.toFixed(1);
  if (v >= 1) return v.toFixed(2);
  return v.toFixed(3);
};
const sgnTxt = (v) => (v >= 0 ? '+' : '-') + fmtVol(Math.abs(v));
let LABEL_MS = 0;   // timeframe of the data being drawn: 4H+ labels carry the date, 1D shows the date only
const hhmm = (t, short = false) => {
  const d = new Date(t), p = (n) => String(n).padStart(2, '0');
  if (LABEL_MS >= 86400e3) return `${p(d.getDate())}/${p(d.getMonth() + 1)}`;
  if (LABEL_MS >= 14400e3 && !short) return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
};
const escapeTxt = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function createFpState() {
  return { zoom: 1, mode: 'ba', mult: 0, follow: true, full: false, sel: null, data: null, hvn: true, abs: true };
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

// ---------------------------------------------------------------- layout (pure: data in -> geometry out, no drawing)
export function buildLayout(st, d, availW) {
  const { store, candles = [], price, plan, res } = d;
  LABEL_MS = store.tfMs;
  const tick = store.tick;
  const baseCol = availW < 420 ? 84 : 96;
  const colW = Math.round(baseCol * st.zoom);
  const rowH = Math.round(16 * Math.min(1.7, Math.max(0.8, st.zoom)));
  const bars = [...store.bars.values()].sort((a, b) => a.t - b.t).slice(-MAX_BARS);
  const firstT = bars.length ? bars[0].t : Infinity;
  const ctxC = candles.filter((c) => c && c.time < firstT).slice(bars.length ? -6 : -14);
  const slots = [];
  let x = 6;
  for (const c of ctxC) { slots.push({ t: c.time, bar: null, candle: c, x, w: CANDLE_ONLY_W }); x += CANDLE_ONLY_W; }
  for (const b of bars) { slots.push({ t: b.t, bar: b, candle: null, x, w: colW }); x += colW; }
  const profX = x + 4;
  const plotW = profX + PROFILE_W + 6;

  let lo = Infinity, hi = -Infinity;
  const rangeSrc = bars.length ? slots.filter((q) => q.bar) : slots;
  for (const s of rangeSrc) { const b = s.bar || s.candle; lo = Math.min(lo, b.low); hi = Math.max(hi, b.high); }
  if (!Number.isFinite(lo)) { lo = price * 0.998; hi = price * 1.002; }
  const span0 = Math.max(hi - lo, tick * 6);
  const room = (v) => Number.isFinite(v) && v > lo - span0 * 0.8 && v < hi + span0 * 0.8;
  const pr = res && res.profile;
  const lvls = plan ? [plan.entry, plan.sl, plan.tp1, plan.tp2].filter(room) : [];
  for (const v of [...lvls, price, ...(pr && room(pr.poc) ? [pr.poc] : [])]) { if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
  lo -= tick * 2; hi += tick * 2;
  let loI = Math.floor(lo / tick), hiI = Math.ceil(hi / tick);
  const nTicks = hiI - loI + 1;
  let m = st.mult > 0 ? st.mult : Math.max(1, Math.ceil(nTicks / Math.max(8, Math.floor(MAX_BODY_PX / rowH))));
  if (Math.ceil(nTicks / m) > 160) m = Math.ceil(nTicks / 160);
  loI = Math.floor(loI / m) * m;
  const nRows = Math.max(1, Math.ceil((hiI - loI + 1) / m));
  const top = PAD_T + HDR;
  const H = top + nRows * rowH + FTR;
  const yOfPrice = (p) => top + (nRows - ((p / tick - loI) / m)) * rowH;
  const yOfRow = (r) => top + (nRows - 1 - r) * rowH;
  const rowOfIdx = (idx) => Math.floor((idx - loI) / m);
  return { slots, colW, rowH, nRows, m, loI, top, H, plotW, profX, tick, yOfPrice, yOfRow, rowOfIdx, availW, hasBars: bars.length > 0 };
}

function groupBar(L, bar) {
  const rows = new Map();
  for (const [idx, lv] of bar.levels) {
    const r = L.rowOfIdx(idx);
    if (r < 0 || r >= L.nRows) continue;
    const cur = rows.get(r) || [0, 0];
    cur[0] += lv[0]; cur[1] += lv[1]; rows.set(r, cur);
  }
  return rows;
}

function levelTags(d) {
  const { price, plan, res } = d;
  const out = [];
  const pr = res && res.profile;
  if (plan) {
    out.push({ p: plan.tp2, k: 'TP2', c: '#16a34a' }, { p: plan.tp1, k: 'TP1', c: '#16a34a' }, { p: plan.entry, k: 'Entry', c: '#2563eb' }, { p: plan.sl, k: 'SL', c: '#dc2626' });
  }
  if (pr) out.push({ p: pr.poc, k: 'POC', c: '#d97706' }, { p: pr.vah, k: 'VAH', c: '#b45309' }, { p: pr.val, k: 'VAL', c: '#b45309' });
  if (res && res.vwap) out.push({ p: res.vwap, k: 'VWAP', c: '#0ea5e9' });
  out.push({ p: price, k: 'Last', c: d.dark ? '#e2e8f0' : '#0f172a', last: true });
  return out.filter((t) => Number.isFinite(t.p));
}

// High Volume Nodes of the visible footprint (all bars, history + live): local peaks of the row volume. pct = share of the dominant side at that row.
export function hvnZones(store, L, max = 3) {
  const n = L.nRows, tot = new Array(n).fill(0), buy = new Array(n).fill(0);
  for (const bar of store.bars.values()) if (!bar.est) for (const [idx, lv] of bar.levels) { const r = L.rowOfIdx(idx); if (r >= 0 && r < n) { tot[r] += lv[0] + lv[1]; buy[r] += lv[1]; } }
  const pos = tot.filter((v) => v > 0).sort((a, b) => a - b);
  if (pos.length < 5) return [];
  const thr = pos[Math.floor(pos.length * 0.8)];
  const peaks = [];
  for (let r = 0; r < n; r++) {
    if (tot[r] < thr || tot[r] <= 0) continue;
    let isPeak = true;
    for (let k = Math.max(0, r - 2); k <= Math.min(n - 1, r + 2); k++) if (k !== r && (tot[k] > tot[r] || (tot[k] === tot[r] && k < r))) { isPeak = false; break; }
    if (isPeak) peaks.push(r);
  }
  return peaks.sort((a, b) => tot[b] - tot[a]).slice(0, max).map((r) => {
    const b = buy[r], sl = tot[r] - b;
    return { r, vol: tot[r], pct: Math.round((Math.max(b, sl) / tot[r]) * 100), side: b >= sl ? 'buy' : 'sell', price: (L.loI + r * L.m) * L.tick };
  });
}

// ---------------------------------------------------------------- drawing
function drawMain(ctx, L, d, st, ox) {
  const { store, price, res, dark } = d;
  const fg = dark ? '#e2e8f0' : '#0f172a', muted = '#6b7280', grid = dark ? '#243044' : '#eceff3';
  const buyTx = dark ? '#4ade80' : '#15803d', sellTx = dark ? '#f87171' : '#b91c1c';
  const { rowH, nRows, top } = L;
  ctx.save(); ctx.translate(ox, 0);
  ctx.textBaseline = 'middle';
  // row grid
  ctx.strokeStyle = grid; ctx.lineWidth = 1;
  for (let r = 0; r <= nRows; r++) { const y = Math.round(top + r * rowH) + 0.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(L.plotW, y); ctx.stroke(); }
  // value area band
  const pr = res && res.profile;
  if (pr && Number.isFinite(pr.vah) && Number.isFinite(pr.val)) {
    const y1 = Math.max(top, L.yOfPrice(pr.vah + L.tick / 2)), y2 = Math.min(top + nRows * rowH, L.yOfPrice(pr.val - L.tick / 2));
    if (y2 > y1) { ctx.fillStyle = dark ? 'rgba(245,158,11,0.07)' : 'rgba(245,158,11,0.08)'; ctx.fillRect(0, y1, L.plotW, y2 - y1); }
  }
  // HVN (high volume node) bands + "volume | %" tag, like the ATAS / NinjaTrader HVN profile view
  const hvn = st.hvn !== false ? hvnZones(store, L) : [];
  const hvnRows = new Set(hvn.map((z) => z.r));
  for (const z of hvn) {
    const y = L.yOfRow(z.r);
    ctx.fillStyle = z.side === 'buy' ? 'rgba(34,197,94,0.13)' : 'rgba(239,68,68,0.13)'; ctx.fillRect(0, y, L.plotW, rowH);
    ctx.strokeStyle = z.side === 'buy' ? 'rgba(22,163,74,0.55)' : 'rgba(220,38,38,0.55)'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(L.plotW, y + 0.5); ctx.moveTo(0, y + rowH - 0.5); ctx.lineTo(L.plotW, y + rowH - 0.5); ctx.stroke(); ctx.setLineDash([]);
  }
  // cell statistics (for colour scale + z-score emphasis)
  const grouped = L.slots.map((s) => (s.bar ? groupBar(L, s.bar) : null));
  const totals = [];
  for (const g of grouped) if (g) for (const lv of g.values()) totals.push(lv[0] + lv[1]);
  totals.sort((a, b) => a - b);
  const maxCell = Math.max(1e-12, totals.length ? totals[Math.min(totals.length - 1, Math.floor(totals.length * 0.95))] * 1.15 : 1);
  const mean = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;
  const sd = totals.length ? Math.sqrt(totals.reduce((a, b) => a + (b - mean) * (b - mean), 0) / totals.length) : 0;
  const showText = L.colW >= 62 && rowH >= 12;
  const fs = rowH >= 15 ? 10 : 9;
  const hit = [];

  ctx.save(); ctx.beginPath(); ctx.rect(0, top, L.plotW, nRows * rowH); ctx.clip();
  L.slots.forEach((s, ci) => {
    const b = s.bar || s.candle;
    const up = b.close >= b.open;
    const col = up ? '#16a34a' : '#dc2626';
    const wx = s.x + 5;
    ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(wx + 0.5, L.yOfPrice(b.high)); ctx.lineTo(wx + 0.5, L.yOfPrice(b.low)); ctx.stroke();
    const yo = L.yOfPrice(b.open), yc = L.yOfPrice(b.close);
    ctx.fillStyle = col; ctx.fillRect(wx - 2, Math.min(yo, yc), 5, Math.max(1.5, Math.abs(yo - yc)));
    const rows = grouped[ci];
    if (!rows) return;
    const cx0 = s.x + 12, cw = s.w - 14, mid = cx0 + cw / 2;
    let pocR = -1, pocV = -1;
    const imb = new Array(nRows).fill(null);
    for (const [r, lv] of rows) {
      const tot = lv[0] + lv[1];
      if (tot > pocV) { pocV = tot; pocR = r; }
      imb[r] = !s.bar.est && Math.max(lv[0], lv[1]) >= maxCell * 0.04 ? imbalanceOf(lv, 3) : null;
    }
    for (const [r, lv] of rows) {
      const y = L.yOfRow(r), tot = lv[0] + lv[1], dl = lv[1] - lv[0];
      const a = (0.1 + 0.5 * Math.min(1, tot / maxCell)) * (s.bar.est ? 0.55 : 1);
      ctx.fillStyle = dl >= 0 ? `rgba(22,163,74,${a.toFixed(2)})` : `rgba(220,38,38,${a.toFixed(2)})`;
      if (st.mode === 'vol') { ctx.fillStyle = `rgba(37,99,235,${(0.08 + 0.55 * Math.min(1, tot / maxCell)).toFixed(2)})`; }
      ctx.fillRect(cx0, y + 0.5, cw, rowH - 1);
      if (sd > 0 && (tot - mean) / sd >= 2) { ctx.strokeStyle = dark ? 'rgba(226,232,240,0.55)' : 'rgba(71,85,105,0.7)'; ctx.lineWidth = 1; ctx.strokeRect(cx0 + 0.5, y + 1, cw - 1, rowH - 2); }
      if (showText) {
        ctx.font = `500 ${fs}px Inter, sans-serif`; ctx.fillStyle = fg;
        if (st.mode === 'ba') {
          const bidBold = imb[r] === 'sell', askBold = imb[r] === 'buy';
          ctx.textAlign = 'right'; ctx.font = `${bidBold ? 800 : 500} ${fs}px Inter, sans-serif`; ctx.fillStyle = bidBold ? sellTx : fg; ctx.fillText(fmtVol(lv[0]), mid - 5, y + rowH / 2 + 0.5);
          ctx.textAlign = 'center'; ctx.font = `500 ${fs - 1}px Inter, sans-serif`; ctx.fillStyle = muted; ctx.fillText('×', mid, y + rowH / 2 + 0.5);
          ctx.textAlign = 'left'; ctx.font = `${askBold ? 800 : 500} ${fs}px Inter, sans-serif`; ctx.fillStyle = askBold ? buyTx : fg; ctx.fillText(fmtVol(lv[1]), mid + 5, y + rowH / 2 + 0.5);
        } else if (st.mode === 'delta') {
          ctx.textAlign = 'center'; ctx.fillStyle = dl >= 0 ? buyTx : sellTx; ctx.font = `700 ${fs}px Inter, sans-serif`; ctx.fillText(sgnTxt(dl), mid, y + rowH / 2 + 0.5);
        } else {
          ctx.textAlign = 'center'; ctx.fillText(fmtVol(tot), mid, y + rowH / 2 + 0.5);
        }
      } else if (imb[r]) {
        ctx.fillStyle = imb[r] === 'buy' ? '#16a34a' : '#dc2626'; ctx.fillRect(imb[r] === 'buy' ? cx0 + cw - 4 : cx0, y + 1, 4, rowH - 2);
      }
    }
    // stacked imbalances (3+ in a row): bar on the right edge
    let run = 0, dir = null;
    for (let r = 0; r <= nRows; r++) {
      const dd = r < nRows ? imb[r] : null;
      if (dd && dd === dir) run++; else {
        if (dir && run >= 3) { ctx.fillStyle = dir === 'buy' ? '#16a34a' : '#dc2626'; ctx.fillRect(cx0 + cw + 1, L.yOfRow(r - 1), 3, run * rowH); }
        dir = dd; run = dd ? 1 : 0;
      }
    }
    if (s.bar.est && rows.size) { ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(100,116,139,0.7)'; ctx.lineWidth = 1; ctx.strokeRect(cx0 + 0.5, L.yOfRow(Math.max(...rows.keys())) + 0.5, cw - 1, (Math.max(...rows.keys()) - Math.min(...rows.keys()) + 1) * rowH - 1); ctx.setLineDash([]); }
    if (pocR >= 0) { ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.8; ctx.strokeRect(cx0 + 0.5, L.yOfRow(pocR) + 1, cw - 1, rowH - 2); }
    if (st.sel && st.sel.t === s.t) { ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2; ctx.strokeRect(cx0 + 1, L.yOfRow(st.sel.r) + 1, cw - 2, rowH - 2); }
    hit.push(s);
  });
  ctx.restore();

  // header (Σ volume, Δ delta) + footer (time) per footprint column
  L.slots.forEach((s) => {
    if (!s.bar) return;
    const dl = s.bar.buy - s.bar.sell, cx = s.x + 12 + (s.w - 14) / 2;
    ctx.textAlign = 'center'; ctx.font = '600 9.5px Inter, sans-serif';
    ctx.fillStyle = muted; ctx.fillText((s.bar.est ? '~Σ ' : 'Σ ') + fmtVol(s.bar.buy + s.bar.sell), cx, PAD_T + 8);
    ctx.fillStyle = dl >= 0 ? buyTx : sellTx; ctx.fillText((s.bar.est ? '~Δ ' : 'Δ ') + sgnTxt(dl), cx, PAD_T + 21);
    ctx.fillStyle = muted; ctx.font = '500 9px Inter, sans-serif'; ctx.fillText(hhmm(s.t) + (s.bar.est ? '·e' : (s.bar.hist ? '·h' : '')), cx, L.top + nRows * rowH + 9);
  });
  if (!L.hasBars) { ctx.fillStyle = muted; ctx.textAlign = 'left'; ctx.font = '500 11px Inter, sans-serif'; ctx.fillText('Live / history trades එනකම් footprint cells පේන්නේ නෑ…', 24, top + 18); }

  // absorption / iceberg markers (heavy absorption: bigger ring + volume; on an HVN row it is tagged "ABS @ HVN")
  const evMax = Math.max(1e-12, ...store.events.map((e) => e.volume || 0));
  let hvnTagged = 0;
  for (const e of store.events) {
    if (e.kind === 'absorption' && st.abs === false) continue;
    const s = L.slots.find((q) => q.bar && q.t === Math.floor(e.t / store.tfMs) * store.tfMs);
    if (!s) continue;
    const y = L.yOfPrice(e.price) - rowH / 2, x = s.x + s.w - 7;
    if (y < top || y > top + nRows * rowH) continue;
    const heavy = e.kind === 'absorption' && (e.ratio >= 2 || (e.volume || 0) >= evMax * 0.6);
    ctx.lineWidth = heavy ? 2.2 : 1.6; ctx.strokeStyle = e.kind === 'absorption' ? (heavy ? '#ef4444' : '#f59e0b') : '#8b5cf6'; ctx.beginPath();
    if (e.kind === 'absorption') ctx.arc(x, y, heavy ? 8 : 4.5, 0, Math.PI * 2); else { ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath(); }
    if (heavy) { ctx.fillStyle = 'rgba(239,68,68,0.22)'; ctx.fill(); }
    ctx.stroke();
    if (heavy) {
      ctx.font = '700 8.5px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = fg; ctx.fillText(fmtVol(e.volume), x, y + 0.5);
      const rr0 = L.rowOfIdx(Math.round(e.price / L.tick));
      if (hvnRows.has(rr0) && hvnTagged < 2) {
        hvnTagged++;
        const label = 'ABSORPTION @ HVN', tw = (ctx.measureText ? ctx.measureText(label).width : 90) + 10;
        const lx = Math.max(2, Math.min(L.plotW - tw - 2, x - tw - 12)), ly = Math.max(top + 2, Math.min(top + nRows * rowH - 16, y - 8));
        ctx.fillStyle = dark ? '#f8fafc' : '#0f172a'; ctx.fillRect(lx, ly, tw, 14); ctx.fillStyle = dark ? '#0f172a' : '#f8fafc'; ctx.textAlign = 'left'; ctx.fillText(label, lx + 5, ly + 7.5);
      }
    }
  }
  // HVN tags (right edge of the plot, before the profile): "volume | dominant side %"
  for (const z of hvn) {
    const label = `${fmtVol(z.vol)} | ${z.pct}%`;
    ctx.font = '700 8.5px Inter, sans-serif';
    const tw = (ctx.measureText ? ctx.measureText(label).width : 40) + 8, y = L.yOfRow(z.r);
    ctx.fillStyle = z.side === 'buy' ? 'rgba(22,163,74,0.9)' : 'rgba(220,38,38,0.9)'; ctx.fillRect(L.profX - tw - 2, y + 1, tw, rowH - 2);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(label, L.profX - tw + 2, y + rowH / 2 + 0.5);
  }

  // session volume profile + live DOM (resting liquidity) on the right
  const tot = new Array(nRows).fill(0), buy = new Array(nRows).fill(0);
  for (const bar of store.bars.values()) if (!bar.est) for (const [idx, lv] of bar.levels) { const r = L.rowOfIdx(idx); if (r >= 0 && r < nRows) { tot[r] += lv[0] + lv[1]; buy[r] += lv[1]; } }
  const maxP = Math.max(1e-12, ...tot);
  const px = L.profX, pw = 32;
  ctx.fillStyle = muted; ctx.font = '600 8.5px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('VP', px, PAD_T + 8); ctx.fillText('DOM', px + pw + 2, PAD_T + 8);
  let pocRow = -1, pocMax = 0;
  for (let r = 0; r < nRows; r++) {
    if (tot[r] > pocMax) { pocMax = tot[r]; pocRow = r; }
    if (tot[r] <= 0) continue;
    const len = Math.max(1, (tot[r] / maxP) * pw), bl = len * (buy[r] / tot[r]), y = L.yOfRow(r);
    ctx.fillStyle = 'rgba(22,163,74,0.7)'; ctx.fillRect(px, y + 1, bl, rowH - 2);
    ctx.fillStyle = 'rgba(220,38,38,0.7)'; ctx.fillRect(px + bl, y + 1, len - bl, rowH - 2);
  }
  if (pocRow >= 0) { ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.5; ctx.strokeRect(px, L.yOfRow(pocRow) + 1, pw, rowH - 2); }
  const book = store.book;
  if (book && book.bids && book.asks) {
    const dom = new Array(nRows).fill(0), side = new Array(nRows).fill(0);
    for (const [p, s] of book.bids) { const r = L.rowOfIdx(Math.round(p / L.tick)); if (r >= 0 && r < nRows) { dom[r] += s; side[r] = 1; } }
    for (const [p, s] of book.asks) { const r = L.rowOfIdx(Math.round(p / L.tick)); if (r >= 0 && r < nRows) { dom[r] += s; side[r] = -1; } }
    const mx = Math.max(1e-12, ...dom);
    for (let r = 0; r < nRows; r++) {
      if (dom[r] <= 0) continue;
      const len = Math.max(1, (dom[r] / mx) * 22);
      ctx.fillStyle = side[r] > 0 ? 'rgba(14,165,233,0.65)' : 'rgba(249,115,22,0.65)';
      ctx.fillRect(px + pw + 2, L.yOfRow(r) + 1, len, rowH - 2);
    }
  }

  // level lines
  const tags = levelTags(d);
  ctx.save(); ctx.beginPath(); ctx.rect(0, top, L.plotW, nRows * rowH); ctx.clip();
  for (const t of tags) {
    const y = L.yOfPrice(t.p);
    ctx.strokeStyle = t.c; ctx.lineWidth = t.k === 'Entry' || t.k === 'SL' ? 1.4 : 1;
    ctx.setLineDash(t.k === 'Last' ? [3, 3] : (t.k === 'VAH' || t.k === 'VAL' ? [2, 3] : (t.k === 'VWAP' ? [1, 3] : (t.k === 'TP1' || t.k === 'TP2' || t.k === 'SL' ? [5, 3] : []))));
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(L.plotW, y); ctx.stroke();
  }
  ctx.setLineDash([]); ctx.restore();
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
  return hit;
}

function drawAxis(ctx, L, d) {
  const muted = '#6b7280';
  ctx.font = '500 9.5px Inter, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = muted;
  const every = Math.max(1, Math.round(15 / L.rowH));
  for (let r = 0; r < L.nRows; r += 1) {
    if (r % every) continue;
    ctx.fillText(formatPrice((L.loI + r * L.m) * L.tick), AXIS_W - 4, L.yOfRow(r) + L.rowH / 2);
  }
  ctx.textBaseline = 'alphabetic';
}

function drawTags(ctx, L, d) {
  const tags = levelTags(d).map((t) => ({ ...t, y: L.yOfPrice(t.p) })).filter((t) => t.y >= L.top - 6 && t.y <= L.top + L.nRows * L.rowH + 6);
  tags.sort((a, b) => a.y - b.y);
  const GAP = 12;
  for (let i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < GAP) tags[i].y = tags[i - 1].y + GAP;   // push overlapping tags apart
  const over = tags.length ? tags[tags.length - 1].y - (L.top + L.nRows * L.rowH + 4) : 0;
  if (over > 0) for (let i = tags.length - 1; i >= 0; i--) { tags[i].y -= over; if (i > 0 && tags[i].y - tags[i - 1].y >= GAP) break; }
  ctx.font = '700 9px Inter, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  for (const t of tags) {
    const label = `${t.k} ${formatPrice(t.p)}`;
    const tm = ctx.measureText ? ctx.measureText(label) : null;
    const w = Math.min(TAGS_W - 2, tm && Number.isFinite(tm.width) ? tm.width + 8 : 60);
    ctx.fillStyle = t.last ? (d.dark ? '#334155' : '#0f172a') : t.c;
    ctx.fillRect(2, t.y - 6, w, 12);
    ctx.fillStyle = '#fff'; ctx.fillText(label, 6, t.y + 0.5, TAGS_W - 8);
  }
  ctx.textBaseline = 'alphabetic';
}

// ---------------------------------------------------------------- mount (toolbar + canvases + interaction)
export function mountFootprint(host, st) {
  if (!host) return null;
  const modeLabel = () => MODES.find((m) => m[0] === st.mode)[1];
  const tickLabel = () => (st.mult ? `Tick ×${st.mult}` : 'Tick auto');
  host.innerHTML = `
    <div class="card-title-row"><div class="card-title">Footprint (Bid × Ask)</div><span class="stat-sub" id="of-fp-sub"></span></div>
    <div class="fp-bar">
      <button class="fp-btn" data-fp="zout" aria-label="Zoom out">−</button>
      <button class="fp-btn" data-fp="zin" aria-label="Zoom in">+</button>
      <button class="fp-btn" data-fp="mode">${modeLabel()}</button>
      <button class="fp-btn" data-fp="tick">${tickLabel()}</button>
      <button class="fp-btn ${st.hvn !== false ? 'on' : ''}" data-fp="hvn">HVN</button>
      <button class="fp-btn ${st.abs !== false ? 'on' : ''}" data-fp="abs">ABS</button>
      <button class="fp-btn ${st.follow ? 'on' : ''}" data-fp="live">⏩ Live</button>
      <button class="fp-btn" data-fp="full">${st.full ? '✕ Close' : '⛶'}</button>
    </div>
    <div class="fp-area">
      <canvas class="fp-axis"></canvas>
      <div class="fp-scroll"><canvas class="fp-main"></canvas></div>
      <canvas class="fp-tags"></canvas>
    </div>
    <div class="fp-info">Cell එකක් tap කරන්න · වමට/දකුණට swipe · දෙඇඟිල්ලෙන් zoom (හෝ + −)</div>
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-line" style="background:#2563eb"></span> Entry</span>
      <span class="legend-item"><span class="legend-line" style="background:#dc2626"></span> SL</span>
      <span class="legend-item"><span class="legend-line" style="background:#16a34a"></span> TP1 / TP2</span>
      <span class="legend-item"><span class="legend-line" style="background:#f59e0b"></span> POC (කොටුව) / VAH / VAL</span>
      <span class="legend-item"><b>bold</b> = imbalance 3×</span><span class="legend-item">▮ stacked imbalance</span>
      <span class="legend-item">VP = volume profile</span><span class="legend-item">DOM = order book</span>
      <span class="legend-item">◯ Absorption (රතු = heavy)</span><span class="legend-item">◆ Iceberg</span>
      <span class="legend-item">HVN band = high volume node (volume | %)</span><span class="legend-item">·h = history candle (Binance real trades)</span><span class="legend-item">·e / ~ / dashed = ESTIMATE (volume spread over the candle range, taker buy/sell split)</span>
    </div>`;
  const q = (s) => (host.querySelector ? host.querySelector(s) : null);
  const el = { axis: q('.fp-axis'), main: q('.fp-main'), tags: q('.fp-tags'), scroll: q('.fp-scroll'), info: q('.fp-info'), sub: q('#of-fp-sub') };
  let last = null;       // { L, ox, hit }
  const api = { el };

  const refreshBar = () => {
    const set = (k, txt, on) => { const b = host.querySelector(`[data-fp="${k}"]`); if (b) { b.textContent = txt; if (b.classList) b.classList.toggle('on', !!on); } };
    set('mode', modeLabel()); set('tick', tickLabel(), st.mult > 0); set('live', '⏩ Live', st.follow); set('hvn', 'HVN', st.hvn !== false); set('abs', 'ABS', st.abs !== false); set('full', st.full ? '✕ Close' : '⛶');
    if (host.classList) host.classList.toggle('fp-full', !!st.full);
  };

  api.draw = (d) => {
    if (!d || !el.main || !el.axis || !el.tags) return null;
    st.data = d;
    const scrollW = (el.scroll && el.scroll.clientWidth) || Math.max(180, ((host.getBoundingClientRect && host.getBoundingClientRect().width) || 340) - AXIS_W - TAGS_W - 28);
    const L = buildLayout(st, d, scrollW + AXIS_W + TAGS_W);
    const ox = Math.max(0, scrollW - L.plotW);
    const mw = Math.max(scrollW, L.plotW);
    const mctx = sizeCanvas(el.main, mw, L.H);
    const actx = sizeCanvas(el.axis, AXIS_W, L.H);
    const tctx = sizeCanvas(el.tags, TAGS_W, L.H);
    if (!mctx || !actx || !tctx) return null;
    const hit = drawMain(mctx, L, d, st, ox);
    drawAxis(actx, L, d);
    drawTags(tctx, L, d);
    last = { L, ox, hit };
    if (el.sub) el.sub.textContent = `tick ${formatPrice(L.tick * L.m)} · ${ofTfLabel(d.store.tfMs)} · bars ${L.slots.filter((s) => s.bar).length}${L.slots.some((s) => s.bar && s.bar.est) ? ` (est ${L.slots.filter((s) => s.bar && s.bar.est).length})` : ''}${d.subExtra || ''}`;
    if (st.follow && el.scroll) {
      const target = Math.max(0, el.scroll.scrollWidth - (el.scroll.clientWidth || 0));
      if (Math.abs((el.scroll.scrollLeft || 0) - target) > 1) { st.programmatic = true; el.scroll.scrollLeft = el.scroll.scrollWidth; }
    }
    return L;
  };

  const redraw = () => { refreshBar(); if (st.data) api.draw(st.data); };

  const infoFor = (cx, cy) => {
    if (!last) return null;
    const { L, ox } = last, x = cx - ox;
    const s = L.slots.find((k) => x >= k.x && x < k.x + k.w);
    if (!s) return null;
    const b = s.bar || s.candle;
    if (cy < L.top || cy > L.top + L.nRows * L.rowH) {
      if (!s.bar) return `${hhmm(s.t)} · O ${formatPrice(b.open)} H ${formatPrice(b.high)} L ${formatPrice(b.low)} C ${formatPrice(b.close)}`;
      const dl = s.bar.buy - s.bar.sell, tot = s.bar.buy + s.bar.sell;
      st.sel = null;
      return `${hhmm(s.t)} · O ${formatPrice(b.open)} H ${formatPrice(b.high)} L ${formatPrice(b.low)} C ${formatPrice(b.close)} · Σ ${fmtVol(tot)} · Δ ${sgnTxt(dl)} (${tot > 0 ? Math.round((dl / tot) * 100) : 0}%)`;
    }
    if (!s.bar) return null;
    const r = Math.max(0, Math.min(L.nRows - 1, L.nRows - 1 - Math.floor((cy - L.top) / L.rowH)));
    const rows = groupBar(L, s.bar), lv = rows.get(r) || [0, 0];
    st.sel = { t: s.t, r };
    const im = s.bar.est ? null : imbalanceOf(lv, 3);
    const estTxt = s.bar.est ? ' · ESTIMATE (real bid/ask නෙවෙයි)' : '';
    const p0 = (L.loI + r * L.m) * L.tick;
    return `${formatPrice(p0)}${L.m > 1 ? ' – ' + formatPrice(p0 + (L.m - 1) * L.tick) : ''} · Bid ${fmtVol(lv[0])} × Ask ${fmtVol(lv[1])} · Δ ${sgnTxt(lv[1] - lv[0])} · Σ ${fmtVol(lv[0] + lv[1])}${estTxt}${im ? ' · ' + (im === 'buy' ? 'Buy imbalance (ask ≥ 3× bid)' : 'Sell imbalance (bid ≥ 3× ask)') : ''}`;
  };

  if (el.main && el.main.addEventListener) {
    el.main.addEventListener('click', (e) => {
      const rect = el.main.getBoundingClientRect();
      const t = infoFor(e.clientX - rect.left, e.clientY - rect.top);
      if (el.info) el.info.innerHTML = t ? escapeTxt(t) : 'Cell එකක් tap කරන්න';
      if (st.data) api.draw(st.data);
    });
  }
  if (el.scroll && el.scroll.addEventListener) {
    el.scroll.addEventListener('scroll', () => {
      const atEnd = el.scroll.scrollLeft + el.scroll.clientWidth >= el.scroll.scrollWidth - 24;
      if (st.programmatic) { st.programmatic = false; return; }
      if (st.follow !== atEnd) { st.follow = atEnd; refreshBar(); }
    }, { passive: true });
    // pinch zoom (two fingers)
    let d0 = 0, z0 = 1;
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    el.scroll.addEventListener('touchstart', (e) => { if (e.touches && e.touches.length === 2) { d0 = dist(e.touches); z0 = st.zoom; } }, { passive: true });
    el.scroll.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length === 2 && d0 > 0) {
        e.preventDefault();
        st.zoom = Math.min(ZMAX, Math.max(ZMIN, z0 * (dist(e.touches) / d0)));
        if (st.data) api.draw(st.data);
      }
    }, { passive: false });
    el.scroll.addEventListener('touchend', () => { d0 = 0; }, { passive: true });
  }
  if (host.addEventListener) {
    host.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-fp]') : null;
      if (!b) return;
      const k = b.dataset.fp;
      if (k === 'zin') st.zoom = Math.min(ZMAX, +(st.zoom * 1.2).toFixed(3));
      else if (k === 'zout') st.zoom = Math.max(ZMIN, +(st.zoom / 1.2).toFixed(3));
      else if (k === 'mode') st.mode = MODES[(MODES.findIndex((m) => m[0] === st.mode) + 1) % MODES.length][0];
      else if (k === 'tick') st.mult = MULTS[(MULTS.indexOf(st.mult) + 1) % MULTS.length];
      else if (k === 'live') { st.follow = true; }
      else if (k === 'hvn') { st.hvn = st.hvn === false; }
      else if (k === 'abs') { st.abs = st.abs === false; }
      else if (k === 'full') { st.full = !st.full; }
      redraw();
    });
  }
  refreshBar();
  return api;
}

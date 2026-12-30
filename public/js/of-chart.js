// Canvas chart: drag to scroll, pinch / wheel to zoom
import { axisPrice } from './coins.js';
import { drawLook, endsFor, pricesFor, roomFor } from './ideaview.js';
// decimals of a price as text: every step an exchange quotes
export const dp = p => p >= 10000 ? 1 : p >= 100 ? 2 : p >= 1 ? 4 : p >= 0.1 ? 5 : p >= 0.01 ? 6 : p >= 0.0001 ? 8 : p >= 1e-6 ? 10 : 12;
const scale = p => p > 0 && p < 0.001 ? axisPrice(p) : p.toFixed(dp(p));
// footprint row of a price: wider than the text, the order-flow rules count these rows
export const rowOf = p => p.toFixed(p >= 1000 ? 1 : p >= 1 ? 3 : p >= 0.01 ? 5 : 8);
export const short = v => Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : Math.abs(v) >= 1e3 ? (v / 1e3).toFixed(1) + 'k' : v.toFixed(Math.abs(v) < 10 ? 2 : 0);
const G = '#12a67c', R = '#e0245e';
const DARK = { bg: '#0f141b', grid: '#1c2430', dim: '#9aa7bd', hi: '#fff' }, LIGHT = { bg: '#ffffff', grid: '#eef0f3', dim: '#5b6472', hi: '#111827' };
export const chartTheme = () => (typeof document !== 'undefined' && document.body?.classList?.contains('dark') === false ? LIGHT : DARK);

// move label centres so neighbours are at least gap apart, inside [lo, hi], keeping their order
export function spread(ys, gap, lo, hi) {
  const o = ys.map((y, i) => ({ y: Math.max(lo, Math.min(hi, y)), i })).sort((a, b) => a.y - b.y || a.i - b.i);
  for (let n = 0; n < 30; n++) for (let j = 1; j < o.length; j++) { const d = gap - (o[j].y - o[j - 1].y); if (d > 0.01) { o[j - 1].y -= d / 2; o[j].y += d / 2; } }
  for (let j = 0; j < o.length; j++) o[j].y = Math.max(o[j].y, j ? o[j - 1].y + gap : lo);
  for (let j = o.length - 1; j >= 0; j--) o[j].y = Math.min(o[j].y, j < o.length - 1 ? o[j + 1].y - gap : hi);
  const out = []; for (const v of o) out[v.i] = v.y; return out;
}

export function createChart(cv, S) {
  const view = { n: cv.clientWidth < 600 ? 40 : 90, off: 0, ps: 1, po: 0 }, pts = new Map();     // ps = price scale, po = price offset (fraction of range)
  let lastX = 0, lastY = 0, lastGap = 0, downX = 0, downY = 0, cross = null, seenT = 0, mode = null, moved = false;
  const clampOff = () => { view.off = Math.max(0, Math.min(Math.max(0, S.k.length - 20), view.off)); };
  const zoom = f => { view.n = Math.max(S.minBars || 20, Math.min(200, view.n * f)); draw(); };
  const AXIS = 64;
  cv.onpointerdown = e => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastX = downX = e.clientX; lastY = downY = e.clientY; lastGap = 0; moved = false;
    mode = pts.size === 2 ? 'pinch' : x > r.width - AXIS ? 'scale' : 'pan';
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  };
  const up = e => { pts.delete(e.pointerId); lastGap = 0; if (pts.size === 1) { const p = [...pts.values()][0]; lastX = p.x; lastY = p.y; mode = 'pan'; } };
  cv.onpointercancel = up;
  cv.onpointerup = e => {
    const wasTap = pts.size === 1 && !moved && Math.hypot(e.clientX - downX, e.clientY - downY) <= 8 && mode !== 'scale';
    up(e);
    if (!wasTap) return;
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (y > r.height - 90 || x > r.width - AXIS) return;
    if (cross && Math.hypot(cross.x - x, cross.y - y) < 14) { cross = null; S.tap(); return draw(); }
    cross = { x, y };
    S.tap(S.hits.findLast(h => Math.hypot(h.x - x, h.y - y) <= h.r + 4), S.priceAt?.(y));
    draw();
  };
  cv.onpointermove = e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size >= 2) {
      const [a, b] = [...pts.values()], g = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      if (lastGap) zoom(lastGap / g);
      lastGap = g; moved = true; return;
    }
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) moved = true;
    if (mode === 'scale') { view.ps = Math.max(0.3, Math.min(5, view.ps * (1 + dy / 200))); lastY = e.clientY; draw(); return; }
    const bw = (cv.clientWidth - AXIS) / view.n, move = Math.trunc(dx / bw);
    let dirty = false;
    if (move) { view.off += move; clampOff(); lastX = e.clientX; dirty = true; }
    if (Math.abs(dy) >= 1 && Math.abs(dy) > Math.abs(dx) * 0.6) { view.po += dy / (cv.clientHeight - 90); lastY = e.clientY; dirty = true; }  // drag up/down moves the price window
    if (dirty) draw();
  };
  cv.ondblclick = () => { view.ps = 1; view.po = 0; draw(); };
  cv.onwheel = e => { e.preventDefault(); if (e.shiftKey) { view.po += e.deltaY / 800; draw(); } else zoom(e.deltaY > 0 ? 1.1 : 0.9); };

  function draw() {
    const W = cv.clientWidth, Ht = cv.clientHeight, r = devicePixelRatio || 1;
    if (!W || !S.k.length) return;
    cv.width = W * r; cv.height = Ht * r;
    const T = chartTheme(), BG = T.bg;
    const c = cv.getContext('2d'); c.scale(r, r); c.font = '10px Inter, sans-serif';
    c.fillStyle = BG; c.fillRect(0, 0, W, Ht);
    const newT = S.k[S.k.length - 1].t;
    if (view.off && seenT && newT > seenT) view.off++;
    seenT = newT; S.hits = [];
    const pw = W - 64, ph = Ht - 90, n = Math.round(view.n), end = S.k.length - view.off, start = Math.max(0, end - n);
    const k = S.k.slice(start, end), all = S.idea?.() || null, idea = !view.off ? all : all?.lv ? { ...all, idea: null } : null, at = idea ? S.k.findLastIndex(x => x.t === idea.t) : -1, bw = pw / (n + (at >= 0 ? roomFor(idea) : 0)), a = S.a, on = S.on;
    let min = Math.min(...k.map(x => x.l)), max = Math.max(...k.map(x => x.h));
    if (S.plan && on.plan) { min = Math.min(min, S.plan.sl, S.plan.tp); max = Math.max(max, S.plan.sl, S.plan.tp); }      // keep entry / SL / TP in view
    if (at >= 0) { min = Math.min(min, ...endsFor(idea)); max = Math.max(max, ...endsFor(idea)); }
    const pad = (max - min) * 0.08 || max * 0.001; min -= pad; max += pad;
    { const mid = (min + max) / 2 + view.po * (max - min), half = (max - min) / 2 * view.ps; min = mid - half; max = mid + half; }
    const X = i => (i - start + 0.5) * bw;
    const Y = p => (max - p) / (max - min) * ph;
    S.priceAt = y => max - y / ph * (max - min);
    const line = (x1, y1, x2, y2, col, dash = []) => { c.strokeStyle = col; c.setLineDash(dash); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.setLineDash([]); };
    const text = (s, x, y, col = T.dim) => { c.fillStyle = col; c.fillText(s, x, y); };
    const tags = [];
    const tag = (p, col, name) => { const y = Y(p); if (y >= 0 && y <= ph) tags.push({ y, at: y, col, name, label: scale(p) }); };
    const drawTags = () => {       // price-axis labels, drawn last and pushed apart so none hides another
      for (const [i, y] of spread(tags.map(t => t.y), 17, 8, ph - 8).entries()) tags[i].at = y;
      for (const t of tags) { c.fillStyle = BG; c.fillRect(pw, t.at - 8, AXIS, 16); c.fillStyle = t.col; c.fillRect(pw + 1, t.at - 8, AXIS - 1, 16); line(pw - 5, t.y, pw + 1, t.at, t.col); c.fillStyle = '#fff'; c.fillText(t.label, pw + 3, t.at + 3.5, AXIS - 5); if (t.name) { c.fillStyle = t.col; c.fillRect(pw - 48, t.at - 8, 43, 16); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(t.name, pw - 26.5, t.at + 3.5); c.textAlign = 'start'; } }
    };

    const raw = (max - min) / 6, mag = 10 ** Math.floor(Math.log10(raw)), tick = [1, 2, 2.5, 5, 10].find(m => m * mag >= raw) * mag;
    const gap = Math.ceil(70 / bw);
    for (let i = start; i < end; i++) if (i % gap === 0) line(X(i), 0, X(i), ph, T.grid);
    for (let p = Math.ceil(min / tick) * tick; p < max; p += tick) { line(0, Y(p), pw, Y(p), T.grid); text(scale(p), pw + 4, Y(p) + 3); }
    c.save(); c.beginPath(); c.rect(0, 0, pw, ph); c.clip();
    if (a) {
      if (on.profile) {
        const m = Math.max(...a.profile.bins);
        a.profile.bins.forEach((v, j) => { const p = a.profile.min + j * a.profile.step; c.fillStyle = '#5b7bd533'; c.fillRect(0, Y(p + a.profile.step), v / m * pw * 0.28, Math.abs(Y(p) - Y(p + a.profile.step)) - 1); });
        for (const [key, col] of [['poc', '#f5b642'], ['vah', '#7f93c9'], ['val', '#7f93c9']]) { const y = Y(a.profile[key]); line(0, y, pw, y, col, [2, 3]); text(key.toUpperCase(), 3, y - 3, col); }
      }
      if (on.zones) for (const z of a.z) {
        const x = Math.max(0, X(z.i)), col = z.d > 0 ? G : R, y = Y(z.top);
        if (z.type === 'liq') line(x, y, pw, y, '#c58bff', [6, 4]);
        else { c.fillStyle = col + (z.tested ? '12' : z.type === 'ob' ? '30' : '1c'); c.fillRect(x, y, pw - x, Y(z.bot) - y); }
        text(z.text, pw - c.measureText(z.text).width - 4, y - 2, z.type === 'liq' ? '#c58bff' : col);
      }
      if (on.sr) for (const [list, col, name] of [[a.sup, G, 'Support'], [a.res, R, 'Resistance']]) for (const v of list) {
        line(0, Y(v.p), pw, Y(v.p), col + '99'); text(`${name} ×${v.n}`, 4, Y(v.p) - 3, col);
      }
    }
    k.forEach((x, j) => {
      const i = start + j, col = x.c >= x.o ? G : R;
      line(X(i), Y(x.h), X(i), Y(x.l), col);
      c.fillStyle = col; c.fillRect(X(i) - bw * 0.35, Y(Math.max(x.o, x.c)), bw * 0.7, Math.max(1, Math.abs(Y(x.o) - Y(x.c))));
    });
    if (a && on.structure) for (const m of a.marks) {
      const col = m.d > 0 ? G : R;
      if (m.text === 'ABS') { c.strokeStyle = '#f5b642'; c.beginPath(); c.arc(X(m.i), Y(m.p), 6, 0, 7); c.stroke(); text('ABS', X(m.i) - 9, Y(m.p) + (m.d > 0 ? 18 : -10), '#f5b642'); }
      else { line(X(m.from), Y(m.p), X(m.i), Y(m.p), col, [4, 3]); text(m.text, (X(m.from) + X(m.i)) / 2 - 10, Y(m.p) - 3, col); }
    }
    if (on.bubbles && bw >= 5) for (let i = start; i < end; i++) for (const b of S.big.get(S.k[i].t) || []) {
      const rad = Math.min(9, 3 + Math.sqrt(b.q * b.p / S.bigMin)), col = b.d > 0 ? G : R;
      c.fillStyle = col + '55'; c.strokeStyle = col; c.beginPath(); c.arc(X(i), Y(b.p), rad, 0, 7); c.fill(); c.stroke();
      if (rad >= 6) { c.textAlign = 'center'; text(short(b.q), X(i), Y(b.p) - rad - 2, T.hi); c.textAlign = 'start'; }
      S.hits.push({ x: X(i), y: Y(b.p), r: rad, html: `<b>${b.d > 0 ? 'ලොකු Buy' : 'ලොකු Sell'}</b> @ ${b.p.toFixed(dp(b.p))}<br>Size ${short(b.q)} ($${short(b.q * b.p)})` });
    }
    if (on.imb && bw >= 10) for (let i = start; i < end; i++) for (const [p, [s, b]] of S.fp.get(S.k[i].t)?.rows || []) {
      if ((s + b) * p < S.bigMin / 4 || Math.max(s, b) < (S.ratio || 3) * Math.min(s, b)) continue;
      c.fillStyle = b > s ? G : R; c.fillRect(X(i) + (b > s ? bw * 0.38 : -bw * 0.38 - 3), Y(+p) - 1, 3, 3);
    }
    {      // VWAP is always computed (the score uses it); drawn only when the layer is on
      let pv = 0, vv = 0, day = -1; c.strokeStyle = '#ff9f43'; c.beginPath();
      S.k.slice(0, end).forEach((x, i) => { const d = S.ms < 86400e3 ? Math.floor(x.t / 86400e3) : 0, fresh = d !== day; if (fresh) { pv = vv = 0; day = d; } pv += (x.h + x.l + x.c) / 3 * x.v; vv += x.v; if (i >= start && vv) c[fresh || i === start ? 'moveTo' : 'lineTo'](X(i), Y(pv / vv)); if (!view.off) S.vwap = pv / vv; });
      if (on.vwap) c.stroke();
    }
    if (on.pd && S.pd) for (const [name, p] of [['PDH', S.pd.h], ['PDL', S.pd.l]]) { line(0, Y(p), pw, Y(p), '#7f93c9', [6, 4]); text(name, pw * 0.7, Y(p) - 3); }
    if (a && on.labels) {
      const call = (label, p, x, dy) => {
        const y = Y(p); if (y < 0 || y > ph) return;
        const w = c.measureText(label).width + 14, bx = Math.max(2, Math.min(pw - w - 2, x - w / 2)), by = Math.max(2, Math.min(ph - 20, y + dy));
        line(x, y, x, by + 9, '#f5b642'); c.fillStyle = '#f5b642'; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill();
        c.fillStyle = '#222c44'; c.fillRect(bx, by, w, 18); c.strokeStyle = '#f5b642'; c.strokeRect(bx, by, w, 18); text(label, bx + 7, by + 12, '#fff');
      };
      call('Volume Profile Key Level', a.profile.poc, pw * 0.22, -34);
      const br = a.marks.filter(m => m.text !== 'ABS').at(-1), ab = a.marks.filter(m => m.text === 'ABS').at(-1);
      if (br) call(Math.abs(a.price - br.p) < a.atr * 0.4 ? 'Break & Retest' : br.text + ' Level', br.p, pw * 0.72, br.d > 0 ? 22 : -40);
      if (ab) call(`Absorption ${ab.d > 0 ? 'Support' : 'Resistance'}`, ab.p, pw * 0.5, ab.d > 0 ? 42 : -58);
    }
    if (S.alert) { line(0, Y(S.alert), pw, Y(S.alert), T.hi, [2, 4]); tag(S.alert, '#6b5bd6'); }
    if (on.dom) {                  // depth ladder on the right, amber bands on the biggest resting orders
      const rows = new Map();
      for (const [book, side] of [[S.bids, 1], [S.asks, -1]]) for (const [p, q] of book) {
        const y = Math.floor(Y(+p) / 3) * 3; if (y < 0 || y > ph) continue;
        const key = side + ':' + y, v = rows.get(key) || { y, side, q: 0 }; v.q += q; rows.set(key, v);
      }
      const all = [...rows.values()], m = Math.max(1e-9, ...all.map(v => v.q));
      const walls = []; for (const v of [...all].sort((a, b) => b.q - a.q)) { if (walls.length === 3) break; if (walls.every(w => Math.abs(w.y - v.y) >= 14)) walls.push(v); }
      for (const v of walls) { c.fillStyle = '#e8a33d40'; c.fillRect(0, v.y - 1, pw, 4); c.textAlign = 'right'; text(short(v.q), pw - 78, v.y - 2, '#e8a33d'); c.textAlign = 'start'; }
      for (const v of all) { const w = v.q / m * 70; c.fillStyle = (v.side > 0 ? G : R) + 'bb'; c.fillRect(pw - w, v.y, w, 2); }
    }
    S.overlay?.(c, { X, Y, pw, ph, start, end, bw });
    S.overlayAdv?.(c, { X, Y, pw, ph, start, end, bw });
    S.overlayX?.(c, { X, Y, pw, ph, start, end, bw });
    if (at >= 0) { drawLook(c, idea, { X: i => X(at + i), Y, right: pw, bottom: ph, top: 16, dark: T === DARK, tags: false }); c.font = '10px Inter, sans-serif'; for (const q of pricesFor(idea)) tag(q.p, { up: '#15803d', dn: '#c81e1e', am: '#b07800' }[q.c]); }
    c.restore();
    if (a && S.plan && on.plan) for (const [key, col] of [['entry', '#4d8dff'], ['sl', R], ['tp', G]]) { const p = S.plan[key]; if (Y(p) < 0 || Y(p) > ph) continue; line(0, Y(p), pw, Y(p), col, [8, 4]); tag(p, col, key.toUpperCase()); }
    const last = S.k[S.k.length - 1], col = last.c >= last.o ? G : R;
    line(0, Y(last.c), pw, Y(last.c), col, [2, 2]); tag(last.c, col); drawTags();
    const left = Math.max(0, Math.floor((last.t + S.ms - Date.now()) / 1000));
    text('⏱ ' + [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60].map(v => String(v).padStart(2, '0')).join(':'), 4, ph - 4, T.hi);
    const hx = cross && k[Math.floor(cross.x / bw)] || S.k[S.k.length - 1], hd = S.delta(hx);
    if (cross) { line(cross.x, 0, cross.x, ph, T.dim, [3, 3]); line(0, cross.y, pw, cross.y, T.dim, [3, 3]); }
    c.fillStyle = BG + 'dd'; c.fillRect(0, 0, pw, 16);
    text(`O ${hx.o} H ${hx.h} L ${hx.l} C ${hx.c} Δ ${short(hd.v)}${hd.real ? '' : '~'}`, 4, 11, T.hi);
    // delta bars + CVD line (faded bars are estimates from candle shape)
    const ds = k.map(S.delta), dm = Math.max(1e-9, ...ds.map(d => Math.abs(d.v))), mid = ph + 38;
    let sum = 0; const cvd = ds.map(d => sum += d.v), lo = Math.min(...cvd), span = Math.max(...cvd) - lo || 1;
    ds.forEach((d, j) => { const h = Math.abs(d.v) / dm * 30; c.fillStyle = (d.v >= 0 ? G : R) + (d.real ? 'dd' : '55'); c.fillRect(j * bw + bw * 0.15, d.v >= 0 ? mid - h : mid, bw * 0.7, h); });
    c.strokeStyle = '#4d8dff'; c.lineWidth = 2; c.lineJoin = 'round'; c.beginPath();
    cvd.forEach((v, j) => c[j ? 'lineTo' : 'moveTo']((j + 0.5) * bw, mid + 30 - (v - lo) / span * 60)); c.stroke(); c.lineWidth = 1;
    text('Delta / CVD', 3, ph + 10);
    const every = Math.ceil(70 / bw);
    k.forEach((x, j) => { if ((start + j) % every) return; const d = new Date(x.t);
      const two = v => String(v).padStart(2, "0"); text(S.ms >= 86400e3 ? `${d.getMonth() + 1}/${d.getDate()}` : `${S.ms >= 3600e3 ? d.getDate() + '/' + (d.getMonth() + 1) + ' ' : ''}${two(d.getHours())}:${two(d.getMinutes())}`, j * bw, Ht - 4); });
  }
  return { draw, zoom, seek: off => { view.off = off; seenT = 0; draw(); }, live: () => { view.off = 0; view.po = 0; view.ps = 1; cross = null; draw(); } };
}

// Liquidation heatmap - ESTIMATE from candles (volume + common leverage), not exchange liquidation orders.
const RANGES = { '1H': ['1m', 60], '4H': ['1m', 240], '12H': ['5m', 144], '24H': ['5m', 288], '3D': ['15m', 288], '7D': ['1h', 168] };
const LEVS = [[10, 0.3], [25, 0.35], [50, 0.25], [100, 0.1]];

export function buildLiq(rows) {
  const k = rows.map((r) => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5], buy: r[9] === undefined ? +r[5] / 2 : +r[9] })).filter((c) => c.c > 0 && c.h >= c.l && c.v >= 0);
  if (!k.length) return { k, bands: [] };
  const step = k[k.length - 1].c * 0.0008;
  const open = new Map(), bands = [];
  k.forEach((c, i) => {
    for (const [key, b] of open) if ((b.short && c.h >= b.p) || (!b.short && c.l <= b.p)) { b.end = i; open.delete(key); } // swept
    const entry = (c.h + c.l + c.c) / 3, buyShare = c.v ? Math.min(1, Math.max(0, c.buy / c.v)) : 0.5;
    for (const [lev, w] of LEVS) {
      for (const short of [false, true]) {
        const p = entry * (1 + (short ? 1 : -1) / lev);
        if (short ? c.c >= p : c.c <= p) continue;
        const key = `${short}:${Math.round(p / step)}`;
        let b = open.get(key);
        if (!b) { b = { p: Math.round(p / step) * step, short, start: i, end: null, size: 0 }; open.set(key, b); bands.push(b); }
        b.size += c.v * entry * w * (short ? 1 - buyShare : buyShare);
      }
    }
  });
  return { k, bands, step };
}

const money = (x) => (x >= 1e9 ? `${(x / 1e9).toFixed(1)}B` : x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : `${(x / 1e3).toFixed(0)}K`);
const px = (x) => x.toLocaleString('en-US', { maximumSignificantDigits: 6 });
const color = (x) => `hsl(${Math.round(60 + 220 * x)},75%,${Math.round(62 - 34 * x)}%)`;

export function mountLiqHeat(el, pair, st) {
  st.range = st.range || '24H';
  st.lock = st.lock !== false;
  el.innerHTML = `<div class="card-title">Liquidation Heatmap (ඇස්තමේන්තු)</div>
    <div class="fp-bar">${Object.keys(RANGES).map((r) => `<button class="fp-btn" data-r="${r}">${r}</button>`).join('')}<button class="fp-btn" data-z="1.4">+</button><button class="fp-btn" data-z="0.7">−</button><button class="fp-btn" data-fit>Fit</button><button class="fp-btn" data-lock></button><button class="fp-btn" data-full>⛶</button></div>
    <canvas style="width:100%;height:440px;display:block;background:#0b1020;border-radius:8px"></canvas>
    <div data-levels></div><div class="stat-sub">Candle volume සහ 10x–100x leverage වලින් ගණන් කළ ඇස්තමේන්තුවක්. Coinglass අගයන්ට සමාන නොවේ; සැබෑ positions නොවේ.</div>`;
  const cv = el.querySelector('canvas'), g = cv.getContext('2d'), out = el.querySelector('[data-levels]');
  let data = null, msg = 'Loading…';
  const fit = () => {
    if (!data) return;
    const n = data.k.length, lo = Math.min(...data.k.map((c) => c.l)), hi = Math.max(...data.k.map((c) => c.h)), pad = (hi - lo) * 0.6 || lo * 0.02;
    st.v = { x0: 0, x1: n + 2, y0: lo - pad, y1: hi + pad };
  };
  const zoom = (fx, fy) => {
    const v = st.v; if (!v) return;
    const xm = (v.x0 + v.x1) / 2, ym = (v.y0 + v.y1) / 2;
    const xs = Math.min(1000, Math.max(20, (v.x1 - v.x0) / fx)) / 2, ys = Math.max(data.step * 8, (v.y1 - v.y0) / fy) / 2;
    Object.assign(v, { x0: xm - xs, x1: xm + xs, y0: ym - ys, y1: ym + ys });
  };
  const draw = () => {
    const W = cv.clientWidth, H = cv.clientHeight, d = window.devicePixelRatio || 1;
    if (!W) return;
    cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); g.font = '11px sans-serif';
    if (!data || !st.v) { g.fillStyle = '#ccc'; g.fillText(msg, 12, 24); return; }
    const v = st.v, R = W - 62, B = H - 18;
    const X = (i) => (i - v.x0) / (v.x1 - v.x0) * R, Y = (p) => B - (p - v.y0) / (v.y1 - v.y0) * B;
    g.save(); g.beginPath(); g.rect(0, 0, R, B); g.clip();
    const max = Math.max(1, ...data.bands.map((b) => b.size));
    const th = Math.max(2, data.step / (v.y1 - v.y0) * B);
    for (const b of data.bands) {
      const s = Math.sqrt(b.size / max); if (s < 0.08) continue;
      g.fillStyle = color(s); g.globalAlpha = 0.35 + 0.65 * s;
      g.fillRect(X(b.start), Y(b.p) - th / 2, X(b.end ?? data.k.length) - X(b.start), th);
    }
    g.globalAlpha = 1;
    const bw = Math.max(1, R / (v.x1 - v.x0) * 0.6);
    data.k.forEach((c, i) => {
      g.fillStyle = g.strokeStyle = c.c >= c.o ? '#22c55e' : '#ef4444';
      g.beginPath(); g.moveTo(X(i + 0.5), Y(c.h)); g.lineTo(X(i + 0.5), Y(c.l)); g.stroke();
      g.fillRect(X(i + 0.5) - bw / 2, Math.min(Y(c.o), Y(c.c)), bw, Math.max(1, Math.abs(Y(c.o) - Y(c.c))));
    });
    g.restore();
    g.fillStyle = '#9ca3af';
    for (let j = 1; j < 7; j++) { const p = v.y0 + (v.y1 - v.y0) * j / 7; g.fillText(px(p), R + 4, Y(p)); }
    for (let j = 0; j < 4; j++) { const i = Math.round(v.x0 + (v.x1 - v.x0) * j / 4), c = data.k[i]; if (c) g.fillText(new Date(c.t).toLocaleString('en-GB', { day: '2-digit', hour: '2-digit', minute: '2-digit' }), X(i), H - 5); }
    const last = data.k[data.k.length - 1].c;
    g.fillStyle = '#fff'; g.fillRect(R, Y(last) - 8, 62, 16); g.fillStyle = '#000'; g.fillText(px(last), R + 4, Y(last) + 4);
  };
  const levels = () => {
    const last = data.k[data.k.length - 1].c, live = data.bands.filter((b) => b.end === null);
    const sum = (a) => a.reduce((s, b) => s + b.size, 0);
    const above = live.filter((b) => b.short && b.p > last), below = live.filter((b) => !b.short && b.p < last);
    const total = sum(above) + sum(below) || 1;
    const list = (a, t, col) => `<div style="margin-top:8px;color:${col}"><b>${t} · ${money(sum(a))} (${Math.round(sum(a) / total * 100)}%)</b></div>` + [...a].sort((x, y) => y.size - x.size).slice(0, 4).sort((x, y) => y.p - x.p)
      .map((b) => `<div style="display:flex;justify-content:space-between"><span>${px(b.p)}</span><span>${money(b.size)} · ${((b.p / last - 1) * 100).toFixed(2)}%</span></div>`).join('');
    out.innerHTML = list(above, 'උඩ: Short liquidations', '#ef4444') + list(below, 'යට: Long liquidations', '#22c55e');
  };
  const sync = () => {
    el.querySelectorAll('[data-r]').forEach((b) => b.classList.toggle('on', b.dataset.r === st.range));
    el.querySelector('[data-lock]').textContent = st.lock ? '✋ Chart' : '↕ Page';
    cv.style.touchAction = st.lock ? 'none' : 'pan-y';
  };
  const load = async () => {
    const range = st.range, [iv, n] = RANGES[range];
    try {
      const r = await fetch(`/api/klines?symbol=${encodeURIComponent(pair)}&interval=${iv}&limit=${n}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const rows = await r.json();
      if (range !== st.range || !cv.isConnected) return;
      const next = buildLiq(rows.slice(-n));
      if (!next.k.length) throw new Error('data නැත');
      data = next; if (!st.v) fit(); levels();
    } catch (e) { msg = `Data ගන්න බැරි වුණා (${e.message}). ආයේ උත්සාහ කරනවා.`; if (data) out.insertAdjacentHTML('afterbegin', ''); }
    draw();
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.r) { st.range = b.dataset.r; st.v = null; data = null; out.innerHTML = ''; msg = 'Loading…'; load(); }
    else if (b.dataset.z) zoom(+b.dataset.z, +b.dataset.z);
    else if (b.hasAttribute('data-fit')) fit();
    else if (b.hasAttribute('data-lock')) st.lock = !st.lock;
    else if (b.hasAttribute('data-full')) { if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen?.(); el.style.overflow = 'auto'; el.style.background = 'var(--card-bg, Canvas)'; }
    sync(); draw();
  });
  // one finger: move in any direction. two fingers: horizontal spread = time zoom, vertical = price zoom.
  const pts = new Map();
  cv.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId), v = st.v; if (!p || !v) return;
    const before = [...pts.values()].map((a) => ({ ...a }));
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1) {
      const mx = dx / (cv.clientWidth - 62) * (v.x1 - v.x0), my = dy / (cv.clientHeight - 18) * (v.y1 - v.y0);
      v.x0 -= mx; v.x1 -= mx; v.y0 += my; v.y1 += my;
    } else {
      const now = [...pts.values()], f = (a, k) => Math.max(30, Math.abs(a[0][k] - a[1][k]));
      zoom(f(now, 'x') / f(before, 'x'), f(now, 'y') / f(before, 'y'));
    }
    draw();
  });
  for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, (e) => pts.delete(e.pointerId));
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const f = e.deltaY < 0 ? 1.15 : 0.87; zoom(f, f); draw(); }, { passive: false });
  const onFs = () => { if (cv.isConnected) draw(); };
  document.addEventListener('fullscreenchange', onFs);
  sync(); load();
  const timer = setInterval(() => { if (!cv.isConnected) clearInterval(timer); else if (!document.hidden) load(); }, 15000);
  // tick the forming candle with the live trade price every second
  let seen = 0;
  const tick = setInterval(() => {
    if (!cv.isConnected) { clearInterval(tick); return; }
    const p = st.live;
    if (!data || !(p > 0) || p === seen || document.hidden) return;
    seen = p;
    let c = data.k[data.k.length - 1];
    const span = c.t - (data.k[data.k.length - 2]?.t ?? c.t);
    if (span > 0 && Date.now() >= c.t + span) { c = { t: c.t + span, o: p, h: p, l: p, c: p, v: 0, buy: 0 }; data.k.push(c); }
    c.c = p; c.h = Math.max(c.h, p); c.l = Math.min(c.l, p);
    for (const b of data.bands) if (b.end === null && (b.short ? p >= b.p : p <= b.p)) b.end = data.k.length;
    levels(); draw();
  }, 1000);
  return () => { clearInterval(timer); clearInterval(tick); document.removeEventListener('fullscreenchange', onFs); };
}

// Order Flow extras: 25 indicators, menu tools, indicator panes
import { chartTheme, dp, short } from './of-chart.js';

// key, name, group, help
// Help for the base layers (the ones defined in orderflow.js)
export const BASE_HELP = {
  labels: 'candle එක ඇතුළේ price මට්ටමකට buy/sell volume අංක', imb: 'එක පැත්තක් අනිකට වඩා කීප ගුණයක් වැඩි price මට්ටම්', vwap: 'දවසේ volume අනුව සාමාන්‍ය price එක',
  pd: 'ඊයේ උපරිම (PDH) සහ අවම (PDL) price', sr: 'price එක කීප වතාවක් හැරුණු මට්ටම්', structure: 'BOS = trend එක දිගට, CHoCH = trend එක මාරු වීමේ ලකුණක්',
  zones: 'Order Block, Fair Value Gap සහ liquidity තියෙන තැන්', profile: 'price මට්ටමකට volume. POC = වැඩිම volume තියෙන price එක', bubbles: 'සාමාන්‍යයට වඩා ලොකු trades',
  signals: 'chart එකේ හම්බවුණු order flow ලකුණු', dom: 'දැන් book එකේ තියෙන ලොකු buy/sell orders', plan: 'Entry, Stop Loss සහ Take Profit රේඛා'
};
const helpOf = k => EXTRA.find(x => x[0] === k)?.[3] || BASE_HELP[k] || '';

export const EXTRA = [
  ['dpct','Delta %','Delta','▇▂ buy−sell, මුළු volume එකෙන් %'],
  ['scvd','Session CVD','Delta','╱│╱ session එක පටන් ගද්දී 0 වන CVD'],
  ['maxmin','Max/Min delta','Delta','┬┴ candle එක ඇතුළේ delta උපරිම/අවම'],
  ['zs','Delta spike','Delta','▁▁▇ අසාමාන්‍ය ලොකු delta'],
  ['whale','Whale vs Retail','Delta','╱╲ ලොකු (කහ) සහ පොඩි (නිල්) trades CVD'],
  ['flip','Delta flip','Delta','▼→▲ ශක්තිමත් delta පැත්ත මාරු වීම'],
  ['sprof','Session profile','Profile','▤▤ session එකකට volume profile'],
  ['vrp','Visible range','Profile','▤ screen එකේ පේන candles වල profile'],
  ['cpoc','Candle POC','Profile','┃• candle එකේ වැඩිම volume price'],
  ['hvn','HVN/LVN','Profile','▇ ▁ volume වැඩි / හිස් price'],
  ['dpoc','Developing POC','Profile','﹏ දවස තුළ POC/VAH/VAL ගමන'],
  ['d80','80% rule','Profile','↩ ඊයේ value area එකට ආපහු ඒම'],
  ['vwapb','VWAP bands','VWAP','≋ VWAP ±1,2,3 deviation'],
  ['avwap','Anchored VWAP','VWAP','⚓ තෝරපු candle එකේ ඉඳන් VWAP'],
  ['speed','Tape speed','Tape','▁▅ තත්පරේට trades'],
  ['pressure','Buy/Sell pressure','Tape','▀▄ aggressive buy %'],
  ['avgsz','Avg trade size','Tape','▂▆ සාමාන්‍ය trade එකක size ($)'],
  ['sweep','Sweep detector','Tape','⇈ එක පාරට price levels 5+ කැඩීම'],
  ['tfilter','Size filter','Tape','● Settings අගයට වැඩි trades'],
  ['depth','Depth imbalance','Book','╱╲ book එකේ bid %'],
  ['pull','Pulling/Stacking','Book','▲▼ orders එකතු/අයින් වීම'],
  ['spread','Spread warning','Book','↔ spread ලොකු හෝ book තුනී'],
  ['curve','Depth curve','Book','╲╱ cumulative bid/ask'],
  ['oid','OI delta','Futures','▲▼ open interest වෙනස'],
  ['rvol','Relative volume','Futures','▂▇ volume ÷ සාමාන්‍ය (20)'],
];
const G = '#12a67c', R = '#e0245e', Y_ = '#f5b642', B = '#4d8dff';
const PANES = ['dpct','scvd','maxmin','whale','speed','pressure','avgsz','depth','pull','curve','oid','rvol'];
const PRESETS = { Scalp: ['dpct','speed','sweep','depth','dom','plan'], Intraday: ['scvd','vwapb','dpoc','oid','plan'], Clean: ['vwap','plan'] };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
const $ = id => document.getElementById(id);
const ses = t => { const h = new Date(t).getUTCHours(); return Math.floor(t / 86400e3) * 3 + (h < 7 ? 0 : h < 13 ? 1 : 2); };

export function profile(bars, n = 30) {
  const min = Math.min(...bars.map(x => x.l)), max = Math.max(...bars.map(x => x.h)), step = (max - min) / n || 1, bins = Array(n).fill(0);
  for (const x of bars) { const a = Math.min(n - 1, Math.floor((x.l - min) / step)), b = Math.min(n - 1, Math.floor((x.h - min) / step)); for (let j = a; j <= b; j++) bins[j] += x.v / (b - a + 1); }
  const top = bins.indexOf(Math.max(...bins)), total = bins.reduce((s, v) => s + v, 0);
  let a = top, b = top, s = bins[top];
  while (s < total * 0.7 && (a > 0 || b < n - 1)) s += b >= n - 1 || (a > 0 && bins[a - 1] >= bins[b + 1]) ? bins[--a] : bins[++b];
  return { bins, min, step, poc: min + (top + .5) * step, val: min + a * step, vah: min + (b + 1) * step };
}

export function mountExtra(S, { api, sym, pair, tf, notify, chart, apply }) {
  const cfg = load('of_cfg', { big: 0, ratio: 3, z: 2, size: 50000, pane: 46 });
  const alerts = load('of_alerts', {}), last = {}, seen = {}, book = new Map();
  let oi = new Map(), oiAt = 0, anchor = null, arm = false, geo = null, memo = {};
  S.ex = new Map(); S.ratio = cfg.ratio;
  S.onTrade = (t, bar) => {
    const e = S.ex.get(bar) || { n: 0, usd: 0, cum: 0, max: 0, min: 0, whale: 0, retail: 0, prints: [], sweeps: [], run: null };
    const d = t.side === 'Buy' ? 1 : -1, q = +t.qty, p = +t.price, usd = q * p;
    e.n++; e.usd += usd; e.cum += d * q; e.max = Math.max(e.max, e.cum); e.min = Math.min(e.min, e.cum);
    e[usd >= S.bigMin ? 'whale' : 'retail'] += d * q;
    if (usd >= cfg.size && e.prints.length < 30) e.prints.push({ p, d });
    if (e.run?.t === t.time && e.run.d === d) { e.run.px.add(p); if (e.run.px.size === 5) e.sweeps.push({ p, d }); } else e.run = { t: t.time, d, px: new Set([p]) };
    S.ex.set(bar, e);
  };

  // per-bar value and direction vote
  const fpd = x => S.fp.get(x.t);
  const ex = x => S.ex.get(x.t);
  function calc() {
    const k = S.k; let cum = 0, sc = null, day = -1, pv = 0, vv = 0, p2 = 0, w = 0, rt = 0, apv = 0, av = 0, dayBars = [], prevVA = null, curVA = null;
    return memo = { rows: k.map((x, i) => {
      const d = S.delta(x).v, e = ex(x), f = fpd(x), tp = (x.h + x.l + x.c) / 3, dd = Math.floor(x.t / 86400e3);
      if (ses(x.t) !== sc) { sc = ses(x.t); cum = 0; } cum += d;
      if (dd !== day) { day = dd; pv = vv = p2 = 0; prevVA = curVA; dayBars = []; }
      pv += tp * x.v; vv += x.v; p2 += tp * tp * x.v; dayBars.push(x);
      curVA = profile(dayBars, 24);
      const vw = vv ? pv / vv : tp, sd = Math.sqrt(Math.max(0, (vv ? p2 / vv : 0) - vw * vw));
      if (anchor !== null && x.t >= anchor) { apv += tp * x.v; av += x.v; }
      w += e?.whale || 0; rt += e?.retail || 0;
      const win = k.slice(Math.max(0, i - 19), i + 1), ds = win.map(y => S.delta(y).v), mean = ds.reduce((a, b) => a + b, 0) / ds.length, dev = Math.sqrt(ds.reduce((a, b) => a + (b - mean) ** 2, 0) / ds.length) || 1;
      const prevD = i ? S.delta(k[i - 1]).v : 0, z = (d - mean) / dev;
      let cp = null, best = 0; for (const [p, [s, b]] of f?.rows || []) if (s + b > best) { best = s + b; cp = +p; }
      const o = oi.get(Math.floor(x.t / S.ms) * S.ms), rv = x.v / (win.reduce((a, y) => a + y.v, 0) / win.length || 1), bk = book.get(x.t);
      const d80 = prevVA && i && (k[i - 1].c < prevVA.val && x.c > prevVA.val ? 1 : k[i - 1].c > prevVA.vah && x.c < prevVA.vah ? -1 : 0);
      return { x, d, pct: x.v ? Math.max(-100, Math.min(100, d / x.v * 100)) : 0, scvd: cum, vw, sd, av: av ? apv / av : null, va: curVA, w, rt, z, cp, e, rv, oid: o, bk, d80: d80 || 0, flip: Math.sign(d) !== Math.sign(prevD) && Math.abs(z) > 1 ? Math.sign(d) : 0 };
    }) };
  }
  const sg = Math.sign;
  const VOTE = {
    dpct: r => Math.abs(r.pct) > 15 ? sg(r.pct) : 0, scvd: r => sg(r.scvd), maxmin: r => r.e ? sg(r.e.cum) : 0, zs: r => Math.abs(r.z) > cfg.z ? sg(r.z) : 0, whale: r => sg(r.e?.whale || 0), flip: r => r.flip,
    cpoc: r => r.cp ? sg(r.x.c - r.cp) : 0, dpoc: r => sg(r.x.c - r.va.poc), d80: r => r.d80, vwapb: r => sg(r.x.c - r.vw), avwap: r => r.av ? sg(r.x.c - r.av) : 0,
    pressure: r => Math.abs(r.pct) > 10 ? sg(r.pct) : 0, sweep: r => sg(r.e?.sweeps.reduce((s, q) => s + q.d, 0) || 0), depth: r => r.bk ? (r.bk.bid > 55 ? 1 : r.bk.bid < 45 ? -1 : 0) : 0,
    oid: r => r.oid > 0 ? sg(r.x.c - r.x.o) : 0, rvol: r => r.rv > 1.5 ? sg(r.x.c - r.x.o) : 0,
  };

  function sample() {
    const x = S.k.at(-1); if (!x || !S.bids.length || !S.asks.length) return;
    const bq = S.bids.reduce((s, r) => s + r[1], 0), aq = S.asks.reduce((s, r) => s + r[1], 0), e = book.get(x.t) || { pull: 0, q: bq + aq };
    e.pull += bq - aq - (e.net ?? bq - aq); e.net = bq - aq; e.bid = bq / (bq + aq) * 100; book.set(x.t, e);
  }

  S.overlayX = (c, { X, Y, pw, ph, start, end, bw }) => {
    geo = { start, bw };
    const on = S.on, { rows } = calc(), vis = rows.slice(start, end);
    const path = (get, col, dash = []) => { c.strokeStyle = col; c.setLineDash(dash); c.beginPath(); let pen = false; vis.forEach((r, j) => { const v = get(r); if (v == null) return pen = false; c[pen ? 'lineTo' : 'moveTo'](X(start + j), Y(v)); pen = true; }); c.stroke(); c.setLineDash([]); };
    const dot = (i, p, col, s = 3) => { c.fillStyle = col; c.beginPath(); c.arc(X(i), Y(p), s, 0, 7); c.fill(); };
    const hist = (pr, x0, wd, col) => { const m = Math.max(...pr.bins) || 1; c.fillStyle = col; pr.bins.forEach((v, j) => c.fillRect(x0, Y(pr.min + (j + 1) * pr.step), v / m * wd, Math.max(1, Y(pr.min + j * pr.step) - Y(pr.min + (j + 1) * pr.step) - 1))); };
    if (on.vrp) hist(profile(vis.map(r => r.x)), 0, pw * .25, '#4d8dff40');
    if (on.sprof) { let a = 0; for (let j = 1; j <= vis.length; j++) if (j === vis.length || ses(vis[j].x.t) !== ses(vis[a].x.t)) { if (j - a > 2) hist(profile(vis.slice(a, j).map(r => r.x), 20), X(start + a), (j - a) * bw * .7, '#c58bff33'); a = j; } }
    if (on.hvn) { const p = profile(vis.map(r => r.x)); p.bins.forEach((v, j, a) => { if (j < 1 || j > a.length - 2) return; const t = v > a[j - 1] && v >= a[j + 1] ? 'HVN' : v < a[j - 1] && v <= a[j + 1] ? 'LVN' : ''; if (!t) return; const y = Y(p.min + (j + .5) * p.step); c.fillStyle = t === 'HVN' ? Y_ : chartTheme().dim; c.fillRect(pw - 40, y, 12, 1); c.fillText(t, pw - 26, y + 3); }); }
    if (on.dpoc) { path(r => r.va.poc, Y_); path(r => r.va.vah, '#7f93c9', [3, 3]); path(r => r.va.val, '#7f93c9', [3, 3]); }
    if (on.vwapb) { path(r => r.vw, '#ff9f43'); for (const n of [1, 2, 3]) for (const s of [1, -1]) path(r => r.vw + s * n * r.sd, '#ff9f43' + ['99', '66', '44'][n - 1]); }
    if (on.avwap) path(r => r.av, '#7fd4ff');
    vis.forEach((r, j) => {
      const i = start + j, x = r.x;
      if (on.cpoc && r.cp) dot(i, r.cp, Y_, 2);
      if (on.zs && VOTE.zs(r)) { c.fillStyle = r.z > 0 ? G : R; c.fillText('⚡', X(i) - 4, Y(r.z > 0 ? x.l : x.h) + (r.z > 0 ? 14 : -5)); }
      if (on.flip && r.flip) dot(i, r.flip > 0 ? x.l : x.h, r.flip > 0 ? G : R);
      if (on.d80 && r.d80) { c.fillStyle = Y_; c.fillText('80%', X(i) - 9, Y(r.d80 > 0 ? x.l : x.h) + (r.d80 > 0 ? 24 : -15)); }
      if (on.sweep) for (const s of r.e?.sweeps || []) { c.fillStyle = s.d > 0 ? G : R; c.fillText(s.d > 0 ? '⇈' : '⇊', X(i) - 4, Y(s.p)); }
      if (on.tfilter) for (const q of r.e?.prints || []) dot(i, q.p, (q.d > 0 ? G : R) + 'aa', 3);
    });
    if (on.spread && S.bids.length && S.asks.length) { const b = +S.bids[0][0], a = +S.asks[0][0], bps = (a - b) / a * 1e4, usd = S.bids.slice(0, 10).concat(S.asks.slice(0, 10)).reduce((s, r) => s + r[0] * r[1], 0); c.fillStyle = bps > 3 || usd < S.bigMin * 2 ? R : chartTheme().dim; c.fillText(`Spread ${bps.toFixed(2)}bp · top10 $${short(usd)}`, 4, 28); }
    const votes = Object.keys(VOTE).filter(key => on[key]).map(key => VOTE[key](key === 'oid' && rows.findLast(r => r.oid != null) || rows.at(-1))), up = votes.filter(v => v > 0).length, dn = votes.filter(v => v < 0).length;
    if (votes.length) { c.fillStyle = up > dn ? G : dn > up ? R : chartTheme().dim; c.fillText(`Confluence ▲${up} ▼${dn} / ${votes.length}`, 4, ph - 14); const el = $('of-conf'); if (el) el.textContent = `▲${up} ▼${dn}`; }
    panes(vis, pw, bw);
  };

  function panes(vis, pw, bw) {
    const cv = $('of-panes'), list = PANES.filter(k => S.on[k]); if (!cv) return;
    const H = +cfg.pane, W = cv.clientWidth, r = devicePixelRatio || 1;
    cv.style.display = list.length ? 'block' : 'none'; cv.style.height = list.length * H + 'px';
    if (!list.length) return;
    cv.width = W * r; cv.height = list.length * H * r;
    const c = cv.getContext('2d'); c.scale(r, r); c.font = '10px Inter, sans-serif';
    list.forEach((key, n) => {
      const top = n * H, name = EXTRA.find(e => e[0] === key)[1];
      const bars = (get, base = 0) => { const v = vis.map(get), m = Math.max(1e-9, ...v.map(a => Math.abs((a ?? base) - base))), signed = v.some(a => a < base), zero = top + (signed ? H / 2 + 5 : H - 2), sc = (signed ? H / 2 - 7 : H - 14) / m; v.forEach((a, j) => { if (a == null) return; const h = (a - base) * sc; c.fillStyle = h >= 0 ? G : R; c.fillRect(j * bw + bw * .15, zero - Math.max(0, h), bw * .7, Math.abs(h)); }); return v.at(-1); };
      const lines = sets => { const all = sets.flatMap(s => s[0]).filter(a => a != null), lo = Math.min(...all), span = Math.max(...all) - lo || 1; for (const [v, col] of sets) { c.strokeStyle = col; c.beginPath(); v.forEach((a, j) => c[j ? 'lineTo' : 'moveTo']((j + .5) * bw, top + H - 3 - (a - lo) / span * (H - 16))); c.stroke(); } return sets[0][0].at(-1); };
      let val;
      if (key === 'dpct') val = bars(a => a.pct);
      else if (key === 'scvd') val = lines([[vis.map(a => a.scvd), B]]);
      else if (key === 'maxmin') { const m = Math.max(1e-9, ...vis.map(a => Math.max(a.e?.max || 0, -(a.e?.min || 0)))); vis.forEach((a, j) => { if (!a.e) return; const mid = top + H / 2 + 5, s = (H / 2 - 7) / m; c.fillStyle = G; c.fillRect(j * bw + bw * .3, mid - a.e.max * s, bw * .4, a.e.max * s); c.fillStyle = R; c.fillRect(j * bw + bw * .3, mid, bw * .4, -a.e.min * s); }); val = vis.at(-1).e?.max; }
      else if (key === 'whale') val = lines([[vis.map(a => a.w), Y_], [vis.map(a => a.rt), B]]);
      else if (key === 'speed') val = bars(a => a.e ? a.e.n / (S.ms / 1000) : null);
      else if (key === 'pressure') val = bars(a => a.e ? 50 + a.pct / 2 : null, 50);
      else if (key === 'avgsz') val = bars(a => a.e ? a.e.usd / a.e.n : null);
      else if (key === 'depth') val = bars(a => a.bk?.bid, 50);
      else if (key === 'pull') val = bars(a => a.bk?.pull);
      else if (key === 'oid') val = bars(a => a.oid) ?? vis.findLast(a => a.oid != null)?.oid;      // the candle still forming has no reading yet
      else if (key === 'rvol') val = bars(a => a.rv);
      else if (key === 'curve') { const side = (rows, col, x0, dir) => { let s = 0; const v = rows.slice(0, 100).map(q => s += q[1]); return { v, col, x0, dir }; }; const sides = [side(S.bids, G, pw / 2, -1), side(S.asks, R, pw / 2, 1)], m = Math.max(1e-9, ...sides.map(s => s.v.at(-1) || 0)); for (const s of sides) { c.strokeStyle = s.col; c.beginPath(); c.moveTo(s.x0, top + H - 3); s.v.forEach((a, j) => c.lineTo(s.x0 + s.dir * (j + 1) / s.v.length * pw / 2, top + H - 3 - a / m * (H - 16))); c.stroke(); } }
      c.fillStyle = chartTheme().dim; c.fillText(`${name}${val == null ? (key === 'curve' ? '' : ' · data එකතු වෙමින්') : ' ' + short(val)}`, 3, top + 10);
      c.fillStyle = chartTheme().grid; c.fillRect(0, top, W, 1);
    });
  }

  // menu tools
  const menu = $('of-menu');
  const test = () => { const { rows } = calc(), out = []; for (const key in VOTE) { if (!S.on[key] || key === 'depth') continue; let w = 0, l = 0, skip = 0; rows.slice(0, -1).forEach((r, i) => { const v = VOTE[key](r), later = rows[i + 5]; if (!v || !later || i < skip || i + 5 >= rows.length - 1) return; skip = i + 5; (later.x.c - r.x.c) * v > 0 ? w++ : l++; }); out.push(`${EXTRA.find(e => e[0] === key)[1]}: ${w + l ? `ජය ${w} · පරාජය ${l} (${Math.round(w / (w + l) * 100)}%)` : 'data මදි'}`); } return out.join('<br>') || 'Indicator එකක් on කරන්න.'; };
  const tools = {
    off: () => apply([]), mine: () => apply(load('of_mine', PRESETS.Scalp)), keep: () => { save('of_mine', Object.keys(S.on).filter(k => S.on[k])); $('of-out2').textContent = 'My set save වුණා.'; },
    anchor: () => { arm = true; $('of-out2').textContent = 'Anchor කරන්න ඕන candle එක tap කරන්න (Anchored VWAP on කරලා).'; },
    land: async () => { try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); await screen.orientation.lock('landscape'); chart.draw(); } catch (_) { $('of-out2').textContent = 'මේ browser එකේ හරවන්න බැහැ. Phone එකේ auto-rotate on කරන්න.'; } },
    test: () => { $('of-out2').innerHTML = `<b>ඊළඟ candles 5 අනුව</b> (fees නැතුව)<br>${test()}`; },
  };
  menu.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const { tool, preset, help, bell } = b.dataset;
    if (tool) tools[tool]();
    if (preset) apply(PRESETS[preset]);
    if (help) $('of-out2').textContent = helpOf(help);
    if (bell) { alerts[bell] = !alerts[bell]; delete last[bell]; seen[bell] = S.k.at(-2)?.t; b.setAttribute('aria-pressed', alerts[bell]); save('of_alerts', alerts); }
  });
  menu.querySelectorAll('[data-bell]').forEach(b => { b.hidden = !VOTE[b.dataset.bell]; b.setAttribute('aria-pressed', !!alerts[b.dataset.bell]); });
  menu.querySelectorAll('[data-help]').forEach(b => b.hidden = !helpOf(b.dataset.help));
  $('of-search').oninput = e => { const q = e.target.value.toLowerCase(); menu.querySelectorAll('.ofx-item').forEach(el => el.hidden = !el.textContent.toLowerCase().includes(q)); };
  menu.querySelectorAll('[data-cfg]').forEach(i => { i.value = cfg[i.dataset.cfg]; i.onchange = () => { const v = +i.value; if (!(v >= 0)) return; cfg[i.dataset.cfg] = v; save('of_cfg', cfg); S.ratio = cfg.ratio || 3; chart.draw(); }; });
  $('of-cv').addEventListener('pointerdown', e => { if (!arm || !geo) return; arm = false; const x = S.k[geo.start + Math.floor(e.offsetX / geo.bw)]; if (x) { anchor = x.t; chart.draw(); } });

  return () => {
    if (!S.k.length) return;
    if (cfg.big > 0) S.bigMin = cfg.big;
    sample();
    if (Date.now() - oiAt > 60e3) {
      oiAt = Date.now();
      const iv = { '1m': '5min', '5m': '5min', '15m': '15min', '1H': '1h', '4H': '4h', '12H': '4h', '1D': '1d' }[tf];
      api(`open-interest?category=linear&symbol=${sym()}&intervalTime=${iv}&limit=200`).then(l => { const m = new Map(); l.reverse().forEach((r, i) => { if (!i) return; const bar = Math.floor((r.timestamp - 1) / S.ms) * S.ms;      /* a reading taken AT 11:00 closes the 10:00 candle */ m.set(bar, (m.get(bar) || 0) + r.openInterest - l[i - 1].openInterest); }); oi = m; }).catch(() => {});      // asked again after a minute, not twice a second
    }
    const keys = Object.keys(alerts).filter(k => alerts[k] && S.on[k] && VOTE[k]);
    if (keys.length && !S.replaying && S.k.length > 2) {
      const t = S.k.at(-2).t, due = keys.filter(k => seen[k] !== t && (k !== 'oid' || oi.has(Math.floor(t / S.ms) * S.ms)));      // open interest arrives a little after the close
      if (due.length) { const r = calc().rows.at(-2); for (const key of due) { const v = VOTE[key](r); if (seen[key] && v && v !== last[key]) notify(`${pair} ${tf} ${EXTRA.find(x => x[0] === key)[1]} ${v > 0 ? '▲' : '▼'}`); last[key] = v; seen[key] = t; } }
    }
  };
}

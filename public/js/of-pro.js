// Pro tools for the Order Flow page
import { detect, makePlan } from './of-detect.js';
import { dp, short } from './of-chart.js';
import { sendTelegramAlert } from './api.js';

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
const opt = load('of_opt_v2', { heat: false, fp: false, sess: false, sound: false, tg: false });
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, ch => `&#${ch.charCodeAt(0)};`);
let audio = null;
function beep() {
  if (!opt.sound || !audio) return;
  if (audio.state === 'suspended') audio.resume();
  const o = audio.createOscillator(); o.connect(audio.destination); o.frequency.value = 880; o.start(); o.stop(audio.currentTime + 0.15);
}
export const notify = text => { beep(); if (opt.tg) sendTelegramAlert('', '', text).then(r => { if (r && !r.ok && $('of-pro-msg')) $('of-pro-msg').textContent = 'Telegram: ' + r.error; }).catch(() => {}); };

export const proShell = () => `<section><div class="ofx-chips">${[['heat', 'Heatmap'], ['fp', 'Footprint cells'], ['sess', 'Sessions'], ['sound', 'Sound'], ['tg', 'Telegram']].map(([k, v]) => `<button data-opt="${k}" aria-pressed="${!!opt[k]}">${v}</button>`).join('')}<button data-pro="replay">▶ Replay</button><button data-pro="ai">AI සාරාංශය</button></div><p id="of-pro-msg"></p></section>
<div id="of-pro"></div>
<section><h3>Watchlist</h3><input id="of-add" placeholder="SOL"><button data-pro="add">එකතු කරන්න</button><div id="of-watch"></div></section>
<section><h3>Trade journal</h3><input id="of-in" type="number" placeholder="Entry"><input id="of-out" type="number" placeholder="Exit"><select id="of-side"><option>LONG</option><option>SHORT</option></select><button data-pro="journal">Save</button><div id="of-journal"></div></section>`;

export function mountPro(S, { pair, tf, api, sym, chart }) {
  const heat = new Map(), shown = new Map(), ice = new Map();
  let mtf = [], oi = [], long = null, replay = null, sig = load('of_signals', []), watch = load('of_watch', ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']), quotes = {}, n = 0, lastBig = '';
  S.minBars = 8;

  const slow = async () => {
    for (const [name, iv] of [['15m', '15'], ['1H', '60'], ['4H', '240']]) try {
      const l = await api(`kline?category=linear&symbol=${sym()}&interval=${iv}&limit=200`);
      const a = detect(l.reverse().slice(0, -1).map(r => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] })));
      mtf = [...mtf.filter(x => x[0] !== name), [name, a?.trend || 0]];
    } catch (_) {}
    try { oi = (await api(`open-interest?category=linear&symbol=${sym()}&intervalTime=15min&limit=30`)).reverse().map(x => +x.openInterest); } catch (_) {}
    try { const d = (await api(`kline?category=linear&symbol=${sym()}&interval=D&limit=90`)).map(r => ({ h: +r[2], l: +r[3], v: +r[5] })); const top = Math.max(...d.map(x => x.h)), min = Math.min(...d.map(x => x.l)), step = (top - min) / 60, b = Array(60).fill(0); for (const x of d) { const i = Math.floor((x.l - min) / step), j = Math.min(59, Math.floor((x.h - min) / step)); for (let q = i; q <= j; q++) b[q] += x.v / (j - i + 1); } long = min + (b.indexOf(Math.max(...b)) + 0.5) * step; } catch (_) {}
    for (const w of watch) try { const [t] = await api(`tickers?category=linear&symbol=${w}`); quotes[w] = t; } catch (_) {}
    paintWatch();
  };
  const paintWatch = () => { const el = $('of-watch'); if (el) el.innerHTML = watch.map(w => `<p><button data-pick="${esc(w)}">${esc(w)}</button> ${quotes[w] ? `${+quotes[w].lastPrice} <span class="${quotes[w].price24hPcnt >= 0 ? 'up' : 'dn'}">${(quotes[w].price24hPcnt * 100).toFixed(2)}%</span>` : '…'} <button data-del="${esc(w)}">✕</button></p>`).join(''); };
  const paintJournal = () => { $('of-journal').innerHTML = load('of_journal', []).slice(0, 8).map(j => `<p>${esc(j.pair)} ${esc(j.side)} ${+j.in} → ${+j.out} <b class="${j.pct >= 0 ? 'up' : 'dn'}">${j.pct.toFixed(2)}%</b></p>`).join('') || 'තාම trades නැහැ.'; };

  // closed candles only; a bar that touches both levels counts as a loss
  function settle() {
    for (const s of sig) {
      if (s.r || s.pair !== pair || s.tf !== tf) continue;
      if (!S.k.length) continue;
      if (S.k[0].t > s.t) { s.r = 'unknown'; continue; }
      for (const x of S.k.slice(0, -1)) {
        if (x.t <= s.t) continue;
        if (s.d > 0 ? x.l <= s.sl : x.h >= s.sl) { s.r = 'loss'; break; }
        if (s.d > 0 ? x.h >= s.tp : x.l <= s.tp) { s.r = 'win'; break; }
      }
    }
    const p = S.plan, t = S.k.at(-1).t;
    if (p && !replay && !sig.some(s => s.pair === pair && s.tf === tf && (!s.r || s.t === t))) {
      sig.push({ pair, tf, t, d: p.d, sl: p.sl, tp: p.tp });
      notify(`${pair} ${tf} ${p.d > 0 ? 'LONG' : 'SHORT'} entry ${p.entry.toFixed(dp(p.entry))} SL ${p.sl.toFixed(dp(p.sl))} TP ${p.tp.toFixed(dp(p.tp))}`);
    }
    sig = sig.slice(-200); const sj = JSON.stringify(sig); if (sj !== settle.last) { settle.last = sj; save('of_signals', sj ? sig : []); }
  }

  function events() {
    const k = S.k, out = [];
    for (let i = Math.max(21, k.length - 80); i < k.length - 1; i++) {
      const prev = k.slice(i - 20, i), hi = Math.max(...prev.map(x => x.h)), lo = Math.min(...prev.map(x => x.l)), x = k[i];
      if (x.h > hi && x.c < hi) out.push({ i, p: x.h, text: 'Stop hunt', col: '#f23f68' });
      if (x.l < lo && x.c > lo) out.push({ i, p: x.l, text: 'Stop hunt', col: '#1fc7a0' });
      const d = k.slice(i - 9, i + 1).reduce((s, y) => s + S.delta(y).v, 0), est = S.delta(x).real ? '' : '~';
      if (x.h > hi && d < 0) out.push({ i, p: x.h, text: 'Div▼' + est, col: '#f5b642' });
      if (x.l < lo && d > 0) out.push({ i, p: x.l, text: 'Div▲' + est, col: '#f5b642' });
    }
    return out.slice(-6);
  }

  S.overlay = (c, { X, Y, pw, ph, start, end, bw }) => {
    for (let i = start; i < end; i++) {
      const x = S.k[i];
      if (opt.sess) { const h = new Date(x.t).getUTCHours(); if (S.ms < 86400e3) [[0, 8, '#6b8cff'], [7, 16, '#f5b642'], [13, 22, '#c58bff']].forEach(([a, b, col], row) => { if (h >= a && h < b) { c.fillStyle = col; c.fillRect(X(i) - bw / 2, ph - 10 + row * 3, bw, 2); } }); }
      if (opt.heat) { const m = heat.get(x.t); if (m) { const top = Math.max(...m.values()); for (const [p, q] of m) { c.fillStyle = `rgba(255,170,40,${0.1 + q / top * 0.5})`; c.fillRect(X(i) - bw / 2, Y(p) - 1, bw, 3); } } }
      const f = S.fp.get(x.t);
      if (opt.fp && f && bw >= 64) {      // merge ticks into 13px rows so numbers never overlap
        const cells = new Map();
        for (const [p, [s, b]] of f.rows) { const row = Math.floor(Y(+p) / 13), v = cells.get(row) || [0, 0]; v[0] += s; v[1] += b; cells.set(row, v); }
        c.textAlign = 'center';
        for (const [row, [s, b]] of cells) { c.fillStyle = '#0d1424e6'; c.fillRect(X(i) - bw / 2 + 1, row * 13, bw - 2, 12); c.fillStyle = b > s ? '#9ff5df' : '#ffb3c4'; c.fillText(`${short(s)}×${short(b)}`, X(i), row * 13 + 10); }
        c.textAlign = 'start';
      }
    }
    if (S.on.signals) for (const e of events()) if (e.i >= start && e.i < end) { c.fillStyle = e.col; c.fillText(e.text, X(e.i) - 14, Y(e.p) + (e.col === '#1fc7a0' ? 14 : -6)); }
    if (S.on.signals) for (const [p] of ice) { c.fillStyle = '#7fd4ff'; c.fillText('◆ iceberg~', pw * 0.6, Y(p) + 3); }
    if (long) { c.strokeStyle = '#ff7ad9'; c.beginPath(); c.moveTo(0, Y(long)); c.lineTo(pw, Y(long)); c.stroke(); c.fillStyle = '#ff7ad9'; c.fillText('90D POC', 3, Y(long) - 3); }
  };

  const acts = {
    replay: b => {
      const bar = $('of-rp');
      const stop = () => { clearInterval(replay); replay = null; S.replaying = false; bar.hidden = true; S.analyse(); b.textContent = '▶ Replay'; chart.live(); };
      if (replay) return stop();
      let off = Math.max(0, Math.min(100, S.k.length - 40)), speed = 1, paused = false;
      const step = () => { if (off <= 0) return stop(); S.a = detect(S.k.slice(0, S.k.length - off)); S.plan = S.a && makePlan(S.a, null); chart.seek(off--); };
      const run = () => { clearInterval(replay); replay = setInterval(() => paused || step(), 500 / speed); S.timers.push(replay); };
      bar.hidden = false; S.replaying = true; b.textContent = '■ නවත්වන්න';
      bar.onclick = e => { const x = e.target.closest('button'); if (!x) return; const k = x.dataset.rp; if (k === 'step') { paused = true; step(); } if (k === 'pause') paused = !paused; if (k === 'speed') { speed = speed === 4 ? 1 : speed * 2; x.textContent = speed + '×'; run(); } bar.querySelector('[data-rp=pause]').textContent = paused ? '▶' : '⏸'; };
      run();
    },
    ai: async () => {
      const msg = $('of-pro-msg'); msg.textContent = 'AI එකෙන් අහමින්…';
      try {
        const r = await (await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task: 'ask', pair, tf, lang: 'si', question: 'Summarise this order flow data in simple Sinhala, with the main risks.', context: { price: S.k.at(-1).c, trend: S.a?.trend, support: S.a?.sup, resistance: S.a?.res, plan: S.plan, mtf, delta20: S.k.slice(-20).reduce((s, x) => s + S.delta(x).v, 0) } }) })).json();
        msg.textContent = r.ok ? r.text : 'AI: ' + r.error;
      } catch (_) { msg.textContent = 'AI එකට සම්බන්ධ වෙන්න බැරි වුණා.'; }
    },
    add: () => { const v = $('of-add').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!v) return; const w = v.endsWith('USDT') ? v : v + 'USDT'; if (!watch.includes(w)) watch.push(w); save('of_watch', watch); $('of-add').value = ''; slow(); },
    journal: () => { const a = +$('of-in').value, b = +$('of-out').value, side = $('of-side').value; if (!(a > 0 && b > 0)) return; save('of_journal', [{ pair, side, in: a, out: b, pct: (b - a) / a * 100 * (side === 'LONG' ? 1 : -1) }, ...load('of_journal', [])].slice(0, 100)); paintJournal(); },
  };
  document.querySelector('.ofx').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const { opt: o, pro, pick, del } = b.dataset;
    if (o) { opt[o] = !opt[o]; b.setAttribute('aria-pressed', opt[o]); save('of_opt_v2', opt); if (o === 'sound' && opt.sound) audio ||= new AudioContext(); chart.draw(); }
    if (pro) acts[pro](b);
    if (pick) window.dispatchEvent(new CustomEvent('of-pick', { detail: pick }));
    if (del) { watch = watch.filter(w => w !== del); save('of_watch', watch); paintWatch(); }
  };
  paintJournal(); paintWatch();

  return () => {
    if (!S.k.length || !$('of-pro')) return;
    if (n === 0) slow();
    n = (n + 1) % 120;
    if (n % 4 !== 1 || replay) return;
    const t = S.k.at(-1).t, m = heat.get(t) || new Map();
    for (const book of [S.bids, S.asks]) for (const [p, q] of [...book].sort((a, b) => b[1] - a[1]).slice(0, 4)) m.set(+p, Math.max(q, m.get(+p) || 0));
    heat.set(t, m); if (heat.size > 400) heat.delete(heat.keys().next().value);
    for (const [p, q] of [...S.bids, ...S.asks]) shown.set((+p).toFixed(dp(+p)), Math.max(q, shown.get((+p).toFixed(dp(+p))) || 0));
    for (const [p, [s, b]] of S.fp.get(t)?.rows || []) if (shown.has(p) && (s + b) > shown.get(p) * 3 && (s + b) * p > S.bigMin) ice.set(+p, t);
    for (const [p, at] of ice) if (at < t - S.ms * 10) ice.delete(p);
    const big = S.tape[0];
    if (big && big.id !== lastBig) { if (lastBig && big.qty * big.price >= S.bigMin * 5) beep(); lastBig = big.id; }
    settle();
    const mine = sig.filter(s => s.pair === pair && s.tf === tf), w = mine.filter(s => s.r === 'win').length, l = mine.filter(s => s.r === 'loss').length;
    const change = oi.length > 1 ? (oi.at(-1) / oi[0] - 1) * 100 : null;
    $('of-pro').innerHTML = `<section><h3>Multi-timeframe</h3><p>${['15m', '1H', '4H'].map(name => { const v = mtf.find(x => x[0] === name)?.[1]; return `${name} ${v > 0 ? '<b class="up">▲</b>' : v < 0 ? '<b class="dn">▼</b>' : '—'}`; }).join(' · ')}</p><p>OI වෙනස (පැය 7): ${change === null ? '—' : change.toFixed(2) + '%'} · 90D POC: ${long ? long.toFixed(dp(long)) : '—'}</p></section>
    <section><h3>Signal වාර්තාව</h3><p>ජය ${w} · පරාජය ${l} · ${w + l ? 'win rate ' + Math.round(w / (w + l) * 100) + '%' : 'තාම ප්‍රතිඵල නැහැ'}</p><small>මේ phone එකේ page එක open කරපු වෙලාවල signals පමණයි. Fees ගණන් ගෙන නැහැ.</small></section>`;
  };
}

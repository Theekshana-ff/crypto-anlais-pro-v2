// Live Order Flow page (CryptoAnlais Pro): Bybit WebSocket feed -> footprint, Delta/CVD, book imbalance, big prints, signal + Entry / SL / TP.
import { formatPrice, escapeHtml, coinLogoHtml } from './coins.js';
import { formatHeaderDateTime } from './datetime.js';
import {
  OF_TFS, ofTfMs, niceTick, atrOf, createFlowStore, addTrade, addSpotTrade, addLiquidation, setBook, analyzeFlow, imbalanceOf,
  liveCandleView, marketDirection, flowGuide, flowSteps, createSignalTracker, rangeSince, trackStats
} from './orderflow-engine.js';
import { mountRiskCalc } from './risk.js';
import { eventNear } from './events.js';

const WS_PERP = 'wss://stream.bybit.com/v5/public/linear';
const WS_SPOT = 'wss://stream.bybit.com/v5/public/spot';
const TF_MIN = { '1m': 1, '5m': 5, '15m': 15, '1H': 60 };
const num = (x) => { const n = Number(x); return Number.isFinite(n) ? n : NaN; };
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

// ---------------------------------------------------------------- page shell (header, coin search, timeframe row); the live part is filled by mountOrderFlow
export function renderOrderFlowShell({ coin, ofTf, isLive, isStale }) {
  const HAMBURGER_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`;
  const SEARCH_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b7280" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>`;
  const chgCls = coin.change >= 0 ? 'up' : 'down';
  return `
    <header class="page-header-card">
      <div class="page-header-left">
        <button class="menu-btn menu-btn-inline" data-action="open-drawer" aria-label="Open menu">${HAMBURGER_SVG}</button>
        <div class="page-title">Order Flow · Live</div>
      </div>
      <div class="page-header-right" data-live-clock="1">${formatHeaderDateTime()}</div>
    </header>
    ${!isLive ? `<div class="data-banner data-banner-sim">⚠ <b>Candle data offline</b> — chart context unavailable, live order flow still runs.</div>` : (isStale ? `<div class="data-banner data-banner-stale">⚠ <b>Stale candles</b></div>` : '')}
    <div class="search-wrap" data-search-container="1">
      <div class="coin-bar-card">
        <div class="coin-bar-left">
          ${SEARCH_SVG}
          ${coinLogoHtml(coin.base)}
          <input type="text" class="coin-bar-input" data-coin-search="1" value="${escapeHtml(coin.base)}/USDT" placeholder="Search coin (BTC, ETH, SOL...)" autocomplete="off" spellcheck="false" />
        </div>
        <div class="coin-bar-right">
          <span class="live-price-val" data-live-price="1">${formatPrice(coin.price)}</span>
          <span class="live-pct-val ${chgCls}" data-live-pct="1">${Number.isFinite(coin.change) ? (coin.change >= 0 ? '+' : '') + coin.change.toFixed(2) + '%' : ''}</span>
        </div>
      </div>
      <div class="search-dropdown hidden" data-search-dropdown="1"></div>
    </div>
    <div class="tf-row"><div class="tf-pills">
      ${OF_TFS.map((t) => `<button class="tf-btn ${t === ofTf ? 'active' : ''}" data-of-tf="${t}">${t}</button>`).join('')}
    </div></div>
    <div id="of-root" class="of-root"></div>
    <div class="page-footer-note">Bybit Perp live trades + order book · Educational analysis only — financial advice නොවෙයි</div>
  `;
}

// ---------------------------------------------------------------- WebSocket helper (auto reconnect, ping, re-subscribe)
function openFeed(url, topics, onMsg, onState) {
  let ws = null, stopped = false, attempt = 0, pingT = null, retryT = null;
  const clear = () => { clearInterval(pingT); pingT = null; };
  const connect = () => {
    if (stopped || typeof WebSocket === 'undefined') return;
    onState('connecting');
    try { ws = new WebSocket(url); } catch (_) { schedule(); return; }
    ws.onopen = () => {
      attempt = 0; onState('open');
      try { ws.send(JSON.stringify({ op: 'subscribe', args: topics })); } catch (_) { /* reconnect handles it */ }
      clear(); pingT = setInterval(() => { try { ws.send(JSON.stringify({ op: 'ping' })); } catch (_) { /* closed */ } }, 20000);
    };
    ws.onmessage = (ev) => { let m = null; try { m = JSON.parse(ev.data); } catch (_) { return; } if (m) onMsg(m); };
    ws.onerror = () => { onState('error'); };
    ws.onclose = () => { clear(); if (!stopped) { onState('closed'); schedule(); } };
  };
  const schedule = () => { if (stopped) return; attempt++; retryT = setTimeout(connect, Math.min(15000, 800 * 2 ** Math.min(attempt, 5))); };
  connect();
  const stop = () => { stopped = true; clear(); clearTimeout(retryT); try { if (ws) ws.close(); } catch (_) { /* already closed */ } };
  return { close: stop };
}

// ---------------------------------------------------------------- live forward-test record (kept on this device only)
const LS_TRACK = 'ca_of_track_v1';
const LS_ALERT = 'ca_of_alert';
function loadTrack() {
  try {
    const j = JSON.parse(localStorage.getItem(LS_TRACK) || '[]');
    return Array.isArray(j) ? j.filter((x) => x && typeof x.outcome === 'string' && Number.isFinite(x.r)).slice(-100) : [];
  } catch (_) { return []; }
}
function saveTrack(h) { try { localStorage.setItem(LS_TRACK, JSON.stringify(h.slice(-100))); } catch (_) { /* storage blocked */ } }
function beep(S) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      S.ac = S.ac || new AC();
      const o = S.ac.createOscillator(), g = S.ac.createGain();
      o.connect(g); g.connect(S.ac.destination); o.frequency.value = 880; g.gain.value = 0.08; o.start(); o.stop(S.ac.currentTime + 0.18);
    }
  } catch (_) { /* audio blocked */ }
  try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (_) { /* no vibration */ }
}

// ---------------------------------------------------------------- session (one per pair + timeframe, survives page re-renders)
let cur = null;
export function destroyOrderFlow() {
  if (!cur) return;
  cur.stop();
  cur = null;
}

export function updateOrderFlowCandles(candles) {
  if (cur && Array.isArray(candles) && candles.length) cur.candles = candles;
}

export function mountOrderFlow({ pair, tf, candles = [] }) {
  const root = document.getElementById('of-root');
  if (!root || !/^[A-Z0-9]{2,20}USDT$/.test(pair)) return;
  const key = `${pair}|${tf}`;
  if (cur && cur.key !== key) destroyOrderFlow();
  if (!cur) cur = createSession(pair, tf, candles);
  cur.attach(root, candles);
}

function createSession(pair, tf, seedCandles) {
  const tfMs = ofTfMs(tf);
  const atr0 = atrOf(seedCandles) || (seedCandles.length ? seedCandles[seedCandles.length - 1].close * 0.004 : 0);
  const refPrice = seedCandles.length ? seedCandles[seedCandles.length - 1].close : 1;
  const store = createFlowStore({ tfMs, tick: niceTick((atr0 || refPrice * 0.004) / 8) });
  const S = {
    key: `${pair}|${tf}`, pair, tf, store, candles: seedCandles, root: null, dom: {}, last: {},
    perp: 'connecting', spot: 'connecting', perpMissing: false, recvAt: 0, bookAt: 0, startedAt: Date.now(), lastRes: null,
    bids: new Map(), asks: new Map(), feeds: [], timer: null,
    tracker: createSignalTracker({ history: loadTrack(), onClose: (rec, hist) => saveTrack(hist) }), evalT: 0, lockId: null, view: null, risk: null,
    alert: (() => { try { return localStorage.getItem(LS_ALERT) === '1'; } catch (_) { return false; } })()
  };

  const onPerp = (m) => {
    if (m.success === false) { if (/publicTrade\./.test(String(m.ret_msg || '')) || /publicTrade\./.test(JSON.stringify(m.args || m.req_id || ''))) S.perpMissing = true; return; }   // only a failed TRADE subscription means the symbol is not on Bybit Perp (a missing liquidation or book topic just leaves that panel empty)
    if (!m.topic || !m.data) return;
    const now = Date.now();
    if (m.topic.startsWith('publicTrade.')) {
      S.recvAt = now;
      for (const x of m.data) addTrade(store, { t: num(x.T), p: num(x.p), v: num(x.v), side: x.S === 'Buy' ? 'buy' : 'sell' });
    } else if (m.topic.startsWith('orderbook.')) {
      const d = m.data;
      if (m.type === 'snapshot') { S.bids.clear(); S.asks.clear(); }
      for (const [p, s] of d.b || []) { if (num(s) === 0) S.bids.delete(p); else S.bids.set(p, num(s)); }
      for (const [p, s] of d.a || []) { if (num(s) === 0) S.asks.delete(p); else S.asks.set(p, num(s)); }
      const bids = [...S.bids].map(([p, s]) => [num(p), s]).filter((l) => l[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 50);
      const asks = [...S.asks].map(([p, s]) => [num(p), s]).filter((l) => l[0] > 0).sort((a, b) => a[0] - b[0]).slice(0, 50);
      if (bids.length && asks.length && bids[0][0] < asks[0][0]) { setBook(store, { bids, asks }); S.bookAt = now; }
    } else if (m.topic.startsWith('allLiquidation.') || m.topic.startsWith('liquidation.')) {
      for (const x of Array.isArray(m.data) ? m.data : [m.data]) addLiquidation(store, { t: num(x.T || x.updatedTime) || now, p: num(x.p || x.price), v: num(x.v || x.size), longLiquidated: x.S === 'Buy' });
    }
  };
  const onSpot = (m) => {
    if (!m.topic || !m.data || !m.topic.startsWith('publicTrade.')) return;
    for (const x of m.data) addSpotTrade(store, { t: num(x.T), p: num(x.p), v: num(x.v), side: x.S === 'Buy' ? 'buy' : 'sell' });
  };
  S.feeds.push(openFeed(WS_PERP, [`publicTrade.${pair}`, `orderbook.50.${pair}`, `allLiquidation.${pair}`], onPerp, (st) => { S.perp = st; }));
  S.feeds.push(openFeed(WS_SPOT, [`publicTrade.${pair}`], onSpot, (st) => { S.spot = st; }));

  S.attach = (root, candles) => {
    S.root = root; S.candles = candles && candles.length ? candles : S.candles; S.last = {};
    root.innerHTML = `
      <div id="of-status"></div>
      <section class="card" id="of-signal"></section>
      <section class="card of-new" id="of-dir"></section>
      <section class="card of-new" id="of-guide"></section>
      <section class="chart-card of-card">
        <div class="card-title-row"><div class="card-title">Footprint (Bid × Ask)</div><span class="stat-sub" id="of-fp-sub"></span></div>
        <div class="of-canvas-wrap"><canvas id="of-fp" class="of-canvas"></canvas></div>
        <div class="chart-legend">
          <span class="legend-item"><span class="legend-line" style="background:#2563eb"></span> Entry</span>
          <span class="legend-item"><span class="legend-line" style="background:#dc2626"></span> SL</span>
          <span class="legend-item"><span class="legend-line" style="background:#16a34a"></span> TP1 / TP2</span>
          <span class="legend-item"><span class="legend-line" style="background:#f59e0b"></span> POC / VAH / VAL</span>
          <span class="legend-item">◯ Absorption</span><span class="legend-item">◆ Iceberg</span>
        </div>
      </section>
      <section class="chart-card of-card">
        <div class="card-title-row"><div class="card-title">Delta + CVD (15s buckets, 10 min)</div></div>
        <div class="of-canvas-wrap"><canvas id="of-cvd" class="of-canvas"></canvas></div>
        <div class="chart-legend"><span class="legend-item"><span class="legend-line" style="background:#3b82f6"></span> CVD Perp</span><span class="legend-item"><span class="legend-line" style="background:#f59e0b"></span> CVD Spot</span><span class="legend-item"><span class="legend-line" style="background:#94a3b8"></span> Price</span></div>
      </section>
      <section class="card" id="of-risk"></section>
      <section class="card" id="of-track"></section>
      <section class="card" id="of-metrics"></section>
      <section class="card" id="of-book"></section>
      <section class="card" id="of-tape"></section>
      <section class="card" id="of-checks"></section>
      <section class="card of-new" id="of-steps"></section>`;
    S.dom = { status: root.querySelector('#of-status'), signal: root.querySelector('#of-signal'), fp: root.querySelector('#of-fp'), cvd: root.querySelector('#of-cvd'), fpSub: root.querySelector('#of-fp-sub'), metrics: root.querySelector('#of-metrics'), book: root.querySelector('#of-book'), tape: root.querySelector('#of-tape'), checks: root.querySelector('#of-checks'), track: root.querySelector('#of-track'), dir: root.querySelector('#of-dir'), guide: root.querySelector('#of-guide'), steps: root.querySelector('#of-steps') };
    try { S.risk = mountRiskCalc(root.querySelector('#of-risk'), () => { const v = S.view; return v && v.lock ? v.lock.plan : null; }); } catch (_) { S.risk = null; }
    if (!root.__ofBound && typeof root.addEventListener === 'function') {
      root.__ofBound = true;
      root.addEventListener('click', (e) => {
        const b = e.target && e.target.closest ? e.target.closest('[data-of-act]') : null;
        if (!b) return;
        if (b.dataset.ofAct === 'alert') {
          S.alert = !S.alert;
          try { localStorage.setItem(LS_ALERT, S.alert ? '1' : '0'); } catch (_) { /* ignore */ }
          if (S.alert) beep(S);
          S.last = {}; S.tick();
        } else if (b.dataset.ofAct === 'clear-track') {
          S.tracker.history.length = 0; saveTrack([]); S.last = {}; S.tick();
        }
      });
    }
    S.tick();
  };

  S.tick = () => {
    if (!S.root || !S.root.isConnected || (typeof document !== 'undefined' && document.hidden)) return;
    try {
      const last = store.trades[store.trades.length - 1];
      const price = last ? last.p : (S.candles.length ? S.candles[S.candles.length - 1].close : 0);
      const atr = atrOf(S.candles) || price * 0.004;
      const nowMs = Date.now();
      const feedLive = S.perp === 'open' && !S.perpMissing && S.recvAt > 0 && nowMs - S.recvAt < 20000;
      const res = analyzeFlow(store, { price, atr, candles: S.candles, tfMinutes: TF_MIN[S.tf] || 5, feedLive, bookAgeMs: S.bookAt ? nowMs - S.bookAt : 0, event: eventNear(nowMs) });
      S.lastRes = res;
      const rg = rangeSince(store, S.evalT || store.lastTradeAt);
      S.evalT = store.lastTradeAt + 1;
      const view0 = S.tracker.update(res, nowMs, { price, hi: rg.hi, lo: rg.lo, tfMs: store.tfMs, pair: S.pair, tf: S.tf });
      S.view = view0;
      if (view0.lock && view0.lock.id !== S.lockId) { S.lockId = view0.lock.id; if (S.alert) beep(S); }
      const set = (el, html, k) => { if (el && S.last[k] !== html) { S.last[k] = html; el.innerHTML = html; } };
      set(S.dom.status, statusHtml(S, res), 'status');
      set(S.dom.signal, signalHtml(S, res, view0, price, nowMs), 'signal');
      set(S.dom.track, trackHtml(S, view0), 'track');
      if (S.risk) S.risk.refresh();
      const view = liveCandleView(store, price, 9);
      const md = marketDirection(store, res, view);
      set(S.dom.dir, directionHtml(S, res, view, md), 'dir');
      set(S.dom.guide, guideHtml(flowGuide(store, res, view, price, md)), 'guide');
      set(S.dom.metrics, metricsHtml(store, res), 'metrics');
      set(S.dom.book, bookHtml(store, res), 'book');
      set(S.dom.tape, tapeHtml(store), 'tape');
      set(S.dom.checks, checksHtml(res), 'checks');
      set(S.dom.steps, stepsHtml(flowSteps(store, res, view, price, md), md), 'steps');
      if (S.dom.fpSub) S.dom.fpSub.textContent = `tick ${formatPrice(store.tick)} · ${S.tf}`;
      const dark = document.body.classList.contains('dark');
      drawFootprint(S.dom.fp, { store, candles: S.candles, res, price, dark, plan: view0.lock ? { ...view0.lock.plan, signal: view0.lock.dir } : null });
      drawCvd(S.dom.cvd, { store, price, dark });
    } catch (e) { if (typeof console !== 'undefined') console.warn('order flow tick', e); }
  };
  S.timer = setInterval(S.tick, 500);
  S.stop = () => { clearInterval(S.timer); for (const f of S.feeds) f.close(); S.root = null; };
  return S;
}

// ---------------------------------------------------------------- HTML panels
function statusHtml(S, res) {
  const store = S.store;
  const age = S.recvAt ? Math.max(0, Math.round((Date.now() - S.recvAt) / 1000)) : null;
  if (S.perpMissing) return `<div class="data-banner data-banner-sim">⚠ <b>${escapeHtml(S.pair)}</b> Bybit Perp එකේ නෑ. වෙනත් coin එකක් තෝරන්න (BTC, ETH, SOL...).</div>`;
  if (S.perp !== 'open') return `<div class="data-banner data-banner-sim">⚠ <b>Live නෑ</b> — Bybit feed එකට සම්බන්ධ වෙමින් (${escapeHtml(S.perp)}). Signal සහ Entry/SL/TP වැඩ නොකරයි.</div>`;
  if (age === null) return `<div class="data-banner data-banner-stale">⏳ Bybit සම්බන්ධයි, පළමු trade එක බලාපොරොත්තුවෙන්…</div>`;
  if (age > 20) return `<div class="data-banner data-banner-stale">⚠ <b>Stale</b> — trade නැතිව තත්පර ${age}ක්. Signal අක්‍රියයි.</div>`;
  const spotTxt = S.spot === 'open' && store.nSpot ? 'Spot ✓' : 'Spot ✗';
  const q = res && res.quality ? res.quality : {};
  const bookTxt = q.bookAgeS == null ? 'book ✗' : (q.bookAgeS > 15 ? `book stale ${q.bookAgeS}s` : `book ${q.bookAgeS}s`);
  const warn = (q.bookAgeS != null && q.bookAgeS > 15) ? 'data-banner data-banner-stale' : 'of-live';
  return `<div class="${warn === 'of-live' ? 'of-live' : 'of-live of-stale'}"><span class="of-dot"></span><b>LIVE</b> · Bybit Perp · ${spotTxt} · ${bookTxt} · ${q.tradesPerMin != null ? q.tradesPerMin + ' trades/min' : ''} · trades ${store.nTrades.toLocaleString('en-US')} · last ${age}s</div>`;
}

const mmss = (ms) => { const t = Math.max(0, Math.round(ms / 1000)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const OUTCOME_TXT = { SL: 'Stop loss ❌', TP1: 'TP1 ✅', TP2: 'TP2 ✅✅', EXP: 'Expired ⏱', FLIP: 'Flipped ↔' };
const rTxt = (r) => `${r >= 0 ? '+' : ''}${Number(r).toFixed(2)}R`;

function groupsStrip(groups, want) {
  return `<div class="of-groups">${groups.map((g) => {
    const st = g.stance === 0 ? '–' : (g.stance === want ? '✓' : '✗');
    const cls = g.stance === 0 ? '' : (g.stance === want ? 'up' : 'down');
    return `<span class="of-grp ${cls}"><b>${st}</b> ${escapeHtml(g.label)}</span>`;
  }).join('')}</div>`;
}

function signalHtml(S, res, view, price, nowMs) {
  const alertBtn = `<button type="button" class="tz-toggle-btn of-alert-btn${S.alert ? ' on' : ''}" data-of-act="alert" title="Signal lock වුණාම sound / vibrate">${S.alert ? '🔔 On' : '🔕 Off'}</button>`;
  const title = `Live Signal · Entry / TP / SL (${escapeHtml(S.tf)})`;
  const L = view.lock;
  const warnList = (arr) => (arr && arr.length ? `<ul class="of-warns">${arr.map((w) => `<li>⚠ ${escapeHtml(w)}</li>`).join('')}</ul>` : '');
  const lastBanner = (() => {
    const c = view.lastClosed;
    if (!c || L || nowMs - c.closedAt > 90e3) return '';
    return `<div class="of-last ${c.r > 0 ? 'up' : (c.r < 0 ? 'down' : '')}">අන්තිම signal: ${escapeHtml(c.dir)} · ${OUTCOME_TXT[c.outcome] || c.outcome} · ${rTxt(c.r)}</div>`;
  })();

  if (L) {
    const p = L.plan, long = L.dir === 'LONG', risk = Math.abs(p.entry - p.sl) || 1e-12;
    const unreal = (long ? price - p.entry : p.entry - price) / risk;
    const badge = long ? 'badge-green' : 'badge-red';
    const gradeBadge = `<span class="badge ${L.grade === 'A' ? 'badge-green' : (L.grade === 'B' ? 'badge-blue' : 'badge-amber')}">Grade ${L.grade}</span>`;
    const stTxt = L.status === 'tp1' ? 'TP1 hit ✓ · SL → Entry' : 'Active';
    const chips = [
      `<span class="of-chip">⏱ ${mmss(nowMs - L.t)} / ${mmss(L.ttlMs)}</span>`,
      `<span class="of-chip ${unreal >= 0 ? 'up' : 'down'}">දැන් ${rTxt(unreal)}</span>`,
      `<span class="of-chip">${escapeHtml(stTxt)}</span>`,
      L.late ? '<span class="of-chip down">Entry එකෙන් ඈත් — chase කරන්න එපා</span>' : '',
      L.faded ? '<span class="of-chip down">Edge එක අඩු වුණා (WAIT ' + Math.round((nowMs - L.waitSince) / 1000) + 's)</span>' : ''
    ].join('');
    return `<div class="card-title-row"><div class="card-title">${title}</div>${alertBtn}</div>
    <div class="of-lock-head"><span class="badge ${badge}">${long ? '▲ LONG' : '▼ SHORT'} · LOCKED</span> ${gradeBadge}<span class="stat-sub">groups ${L.aligned}/6 එකඟ${L.against ? ' · ' + L.against + ' විරුද්ධ' : ''}</span></div>
    <div class="of-chips">${chips}</div>
    <div class="grid-2" style="margin-top:8px;">
      <div class="stat-box-soft"><div class="stat-label">Entry Zone</div><div class="stat-val-sm">${formatPrice(p.entryLow)} – ${formatPrice(p.entryHigh)}</div><div class="stat-sub">Mid: ${formatPrice(p.entry)}</div></div>
      <div class="stat-box-soft"><div class="stat-label">Stop Loss (${p.slPct}%)</div><div class="stat-val-sm down">${formatPrice(p.sl)}</div><div class="stat-sub">${escapeHtml(p.slBasis || '')}</div></div>
      <div class="stat-box-soft"><div class="stat-label">Take Profit 1</div><div class="stat-val-sm up">${formatPrice(p.tp1)}</div><div class="stat-sub">${escapeHtml(p.tp1Basis || '')} · RR 1:${p.rr1} after fees</div></div>
      <div class="stat-box-soft"><div class="stat-label">Take Profit 2</div><div class="stat-val-sm up">${formatPrice(p.tp2)}</div><div class="stat-sub">${escapeHtml(p.tp2Basis || '')} · RR 1:${p.rr2} after fees</div></div>
    </div>
    ${groupsStrip(L.groups, long ? 1 : -1)}
    ${warnList(L.warnings)}
    <div class="stat-sub" style="margin-top:6px;">මේ plan එක signal එක confirm වුණු මොහොතේ <b>lock</b> කළා — tick එකක් ගානේ වෙනස් වෙන්නේ නෑ. SL / TP1 touch වුණාම, විනාඩි ${Math.round(L.ttlMs / 60000)}ක් ගියාම, හෝ ප්‍රතිවිරුද්ධ signal එකක් confirm වුණාම ස්වයංක්‍රීයව වැසෙනවා. Fees (0.11% round trip) RR එකට ඇතුළත්. Grade = එකඟ වන <i>independent</i> groups ගණන (win probability නෙවෙයි).</div>`;
  }

  if (view.state === 'confirming' && view.cand) {
    const c = view.cand;
    return `<div class="card-title-row"><div class="card-title">${title}</div>${alertBtn}</div>
    <div class="of-lock-head"><span class="badge badge-amber">⏱ ${c.dir} confirm වෙමින් ${Math.min(c.need, Math.floor(c.secs))}/${c.need}s</span><span class="stat-sub">grade ${escapeHtml(res.grade)} · groups ${res.aligned}/6</span></div>
    <div class="stat-sub" style="margin-top:6px;">Signal එක තත්පර ${c.need}ක් නොසැලී තියෙන්න ඕන. ඊට කලින් ඇතුල් වෙන්න එපා — Entry / SL / TP lock වෙන්නේ confirm වුණාම.</div>${warnList(res.warnings)}${lastBanner}`;
  }
  return `<div class="card-title-row"><div class="card-title">${title}</div>${alertBtn}</div>
    <div class="of-lock-head"><span class="badge badge-amber">⏳ WAIT</span></div>
    <div class="stat-sub" style="margin-top:6px;">${escapeHtml(res.reason || 'No directional edge right now.')}</div>${lastBanner}`;
}

function trackHtml(S, view) {
  const st = view.stats, h = S.tracker.history;
  const head = `<div class="card-title-row"><div class="card-title">📊 Live forward-test (මේ device එකේ)</div>${h.length ? '<button type="button" class="tz-toggle-btn" data-of-act="clear-track">Clear</button>' : ''}</div>`;
  if (!st.n) return `${head}<div class="stat-sub" style="margin-top:6px;">Lock වුණු හැම signal එකකම ප්‍රතිඵලය (SL / TP1 / TP2) live tape එකෙන්ම මෙතන සටහන් වෙනවා. "Entry එකේ ඇතුල් වුණා නම් මොකද වෙන්නේ" කියන honest ගණන. තවම signals නෑ.</div>`;
  const g = (k) => trackStats(h, (x) => x.grade === k);
  const gl = ['A', 'B', 'C'].map((k) => { const x = g(k); return x.n ? `<span class="of-chip">${k}: ${x.n} · ${x.avgR >= 0 ? '+' : ''}${x.avgR.toFixed(2)}R</span>` : ''; }).join('');
  const rows = h.slice(-6).reverse().map((x) => `<div class="of-kv"><span class="of-time">${new Date(x.t).toISOString().slice(11, 16)} ${escapeHtml(String(x.pair || '').replace(/USDT$/, ''))} ${escapeHtml(x.tf || '')}</span><span class="${x.dir === 'LONG' ? 'up' : 'down'}">${escapeHtml(x.dir)} ${escapeHtml(x.grade || '')}</span><span class="of-tag ${x.r > 0 ? 'up' : (x.r < 0 ? 'down' : '')}">${OUTCOME_TXT[x.outcome] || escapeHtml(x.outcome)} · ${rTxt(x.r)}</span></div>`).join('');
  const small = st.n < 30 ? `<div class="stat-sub" style="margin-top:6px;">⚠ Signals ${st.n}ක් පමණයි — 30ට අඩු sample එකකින් win rate එකට විශ්වාස කරන්න බෑ.</div>` : '';
  return `${head}<div class="grid-2" style="margin-top:8px;">
    <div class="stat-box-soft"><div class="stat-label">Signals</div><div class="stat-val-sm">${st.n}</div><div class="stat-sub">✅ ${st.wins} · ❌ ${st.losses} · ⏱ ${st.other}</div></div>
    <div class="stat-box-soft"><div class="stat-label">Win rate (TP vs SL)</div><div class="stat-val-sm">${st.winRate == null ? '–' : (st.winRate * 100).toFixed(0) + '%'}</div><div class="stat-sub">avg ${st.avgR >= 0 ? '+' : ''}${st.avgR.toFixed(2)}R · total ${rTxt(st.sumR)}</div></div>
  </div><div class="of-chips" style="margin-top:6px;">${gl}</div>${small}${rows}
  <div class="stat-sub" style="margin-top:6px;">Fills Entry mid එකේ කියලා උපකල්පනය. SL සහ TP එකම මොහොතේ touch වුණොත් SL ලෙස ගණන් ගන්නවා. Slippage / funding ඇතුළත් නෑ.</div>`;
}

function metricsHtml(store, res) {
  const cell = (label, val, cls = '') => `<div class="stat-box-soft"><div class="stat-label">${escapeHtml(label)}</div><div class="stat-val-sm ${cls}">${escapeHtml(String(val))}</div></div>`;
  const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(0)}%`;
  const pr = res.profile;
  return `<div class="card-title-row"><div class="card-title">Order Flow Metrics</div></div><div class="grid-2" style="margin-top:8px;">
    ${cell('Delta 1m', pct(res.d1), res.d1 >= 0 ? 'up' : 'down')}
    ${cell('Delta 5m', pct(res.d5), res.d5 >= 0 ? 'up' : 'down')}
    ${cell('Spot delta 5m', store.nSpot ? pct(res.sp5) : 'n/a', res.sp5 >= 0 ? 'up' : 'down')}
    ${cell('Book imbalance', res.book.ok ? (res.book.obi >= 0 ? '+' : '') + res.book.obi.toFixed(2) : 'n/a', res.book.ok && res.book.obi >= 0 ? 'up' : 'down')}
    ${cell('Session VWAP', res.vwap ? formatPrice(res.vwap) : 'n/a')}
    ${cell('Session POC', pr ? formatPrice(pr.poc) : 'n/a')}
    ${cell('VAH / VAL', pr ? `${formatPrice(pr.vah)} / ${formatPrice(pr.val)}` : 'n/a')}
    ${cell('Spread', res.book.ok ? res.book.spreadPct.toFixed(3) + '%' : 'n/a')}
  </div>`;
}

function bookHtml(store, res) {
  const b = store.book;
  if (!b || !res.book.ok) return `<div class="card-title-row"><div class="card-title">Order Book</div></div><div class="stat-sub">${res.book.stale ? '⚠ Order book stale — update නැහැ. Signal අක්‍රියයි.' : 'Order book එකතු කරමින්…'}</div>`;
  const rows = (levels, cls, n) => {
    const s = levels.slice(0, n), mx = Math.max(...s.map((l) => l[1]), 1e-12);
    return s.map((l) => `<div class="of-ob-row"><div class="of-ob-bar ${cls}" style="width:${Math.max(2, (l[1] / mx) * 100).toFixed(0)}%"></div><span class="of-ob-p ${cls === 'ask' ? 'down' : 'up'}">${formatPrice(l[0])}</span><span class="of-ob-s">${fmtVol(l[1])}</span></div>`).join('');
  };
  const bidPct = res.book.bidVol + res.book.askVol > 0 ? (res.book.bidVol / (res.book.bidVol + res.book.askVol)) * 100 : 50;
  const wall = (w, name, cls) => w ? `<div class="of-kv"><span>${name}</span><span class="${cls}">${formatPrice(w.p)} · ${fmtVol(w.s)}</span></div>` : `<div class="of-kv"><span>${name}</span><span>none</span></div>`;
  return `<div class="card-title-row"><div class="card-title">Order Book · Imbalance & Walls</div></div>
    <div class="of-imb"><div style="width:${(100 - bidPct).toFixed(0)}%;background:#dc2626"></div><div style="width:${bidPct.toFixed(0)}%;background:#16a34a"></div></div>
    <div class="of-kv"><span>Ask ${(100 - bidPct).toFixed(0)}%</span><span>Bid ${bidPct.toFixed(0)}% · OBI ${res.book.obi >= 0 ? '+' : ''}${res.book.obi.toFixed(2)}</span></div>
    ${wall(res.book.bidWall, 'Bid wall', 'up')}${wall(res.book.askWall, 'Ask wall', 'down')}
    <div class="of-ob">${rows([...b.asks.slice(0, 6)].reverse(), 'ask', 6)}<div class="of-ob-mid">${formatPrice(res.book.bestBid)} · ${formatPrice(res.book.bestAsk)}</div>${rows(b.bids, 'bid', 6)}</div>`;
}

function tapeHtml(store) {
  const items = [];
  for (const x of store.bigPrints) items.push({ t: x.t, html: `<span class="${x.side === 'buy' ? 'up' : 'down'}">${x.side === 'buy' ? 'BUY' : 'SELL'} ${fmtVol(x.v)} @ ${formatPrice(x.p)}</span><span class="of-tag">big print</span>` });
  for (const x of store.liqs) items.push({ t: x.t, html: `<span class="${x.longLiquidated ? 'down' : 'up'}">${x.longLiquidated ? 'Long' : 'Short'} liq ${fmtVol(x.v)} @ ${formatPrice(x.p)}</span><span class="of-tag">liquidation</span>` });
  for (const x of store.events) items.push({ t: x.t, html: `<span>${x.kind === 'absorption' ? 'Absorption' : 'Iceberg'} @ ${formatPrice(x.price)}</span><span class="of-tag ${x.side === 'bid' ? 'up' : 'down'}">${x.side === 'bid' ? 'bid held' : 'offer held'} · ×${x.ratio.toFixed(1)}</span>` });
  items.sort((a, b) => b.t - a.t);
  const rows = items.slice(0, 12).map((i) => `<div class="of-kv"><span class="of-time">${new Date(i.t).toISOString().slice(11, 19)}</span>${i.html}</div>`).join('');
  return `<div class="card-title-row"><div class="card-title">Big Prints · Liquidations · Absorption / Iceberg</div></div>${rows || '<div class="stat-sub">තවම ලොකු prints නෑ.</div>'}`;
}

function checksHtml(res) {
  const want = res.signal === 'LONG' ? 1 : (res.signal === 'SHORT' ? -1 : 0);
  const li = res.comps.map((c) => {
    const good = want ? c.dir === want : c.dir !== 0;
    const mark = want ? (c.dir === want ? '<span class="chk-ok">✓</span>' : (c.dir === -want ? '<span class="chk-no" title="against"></span>' : '<span class="chk-no"></span>')) : (c.dir ? `<span class="${c.dir > 0 ? 'chk-ok' : 'chk-no'}">${c.dir > 0 ? '▲' : '▼'}</span>` : '<span class="chk-no"></span>');
    return `<li>${mark}<span>${escapeHtml(c.label)}: <b>${escapeHtml(c.val)}</b>${want && c.dir === -want ? ' (against)' : ''}</span></li>`;
  }).join('');
  return `<div class="card-title-row"><div class="card-title">Signal Checklist</div><span class="stat-sub">score ${res.score}</span></div><ul class="checklist" style="margin-top:8px;">${li}</ul>`;
}


// ---------------------------------------------------------------- Market Direction, "what to look at" table and the step-by-step guide (all live)
function directionHtml(S, res, view, md) {
  const live = S.perp === 'open' && !S.perpMissing && S.recvAt > 0 && Date.now() - S.recvAt < 20000;
  const head = '<div class="card-title-row"><div class="card-title">1. Market Direction හඳුනාගන්න</div><span class="stat-sub">live candle</span></div>';
  if (!live) return `${head}<div class="stat-sub" style="margin-top:6px;">Live feed එක නැති නිසා දිශාව පෙන්නන්නේ නෑ. Feed එක ආපු ගමන් මෙතන live footprint එක පේනවා.</div>`;
  if (!view) return `${head}<div class="stat-sub" style="margin-top:6px;">Live candle එකේ trades එකතු කරමින්…</div>`;
  const cls = md.dir > 0 ? 'up' : (md.dir < 0 ? 'down' : 'flat');
  const mmss = (ms) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
  const votes = md.votes.map((v) => `<span class="of-vote ${v.dir > 0 ? 'up' : (v.dir < 0 ? 'down' : '')}">${escapeHtml(v.label)} ${escapeHtml(String(v.val))}</span>`).join('');
  const b = view.bar;
  const bar = (v, side) => v > 0 ? `<span class="of-fpt-bar ${side}" style="width:${Math.max(8, (v / view.maxVol) * 100).toFixed(0)}%">${fmtVol(v)}</span>` : '';
  const rows = view.rows.map((r) => {
    const mk = `${r.abs ? '<span class="of-mk" title="Absorption">◯</span>' : ''}${r.ice ? '<span class="of-mk" title="Iceberg">◆</span>' : ''}${r.imb === 'buy' ? '<span class="of-mk up" title="Buy imbalance 3x">▲</span>' : (r.imb === 'sell' ? '<span class="of-mk down" title="Sell imbalance 3x">▼</span>' : '')}`;
    return `<div class="of-fpt-row${r.isPoc ? ' poc' : ''}${r.isPrice ? ' px' : ''}">
      <div class="of-fpt-l">${bar(r.bid, 'bid')}</div>
      <div class="of-fpt-m"><b>${formatPrice(r.price)}</b><small>${fmtVol(r.bid)} × ${fmtVol(r.ask)}${r.isPoc ? ' · POC' : ''}${r.isPrice ? ' ◀' : ''}</small>${mk}</div>
      <div class="of-fpt-r">${bar(r.ask, 'ask')}</div>
      <div class="of-fpt-d ${r.delta > 0 ? 'up' : (r.delta < 0 ? 'down' : '')}">${r.delta > 0 ? '+' : (r.delta < 0 ? '−' : '')}${fmtVol(Math.abs(r.delta))}</div>
    </div>`;
  }).join('');
  const t = new Date(b.t).toISOString().slice(11, 16);
  return `${head}
    <div class="of-verdict ${cls}"><div><div class="of-verdict-sub">දැන් දිශාව (live)</div><div class="of-verdict-main">${escapeHtml(md.label)}</div></div><div class="of-verdict-r">Delta ${b.deltaPct >= 0 ? '+' : ''}${(b.deltaPct * 100).toFixed(0)}%<br>CVD ${md.cvd.state === 'rising' ? 'ඉහළට' : (md.cvd.state === 'falling' ? 'පහළට' : 'පැත්තකට')}</div></div>
    <div class="of-votes">${votes}</div>
    <div class="of-fpt-title">Footprint · දැන් ගමන් කරන candle එක (live)</div>
    <div class="stat-sub" style="text-align:center;">${escapeHtml(S.tf)} candle ${t} UTC · වැසෙන්න ${mmss(view.closesInMs)} · O ${formatPrice(b.open)} · H ${formatPrice(b.high)} · L ${formatPrice(b.low)} · C ${formatPrice(b.close)}</div>
    <div class="of-fpt">
      <div class="of-fpt-head"><span>Bid volume<small>(sells hitting bid)</small></span><span>Price<small>bid × ask</small></span><span>Ask volume<small>(buys lifting offer)</small></span><span>Delta</span></div>
      ${rows}
      <div class="of-fpt-row sum"><div class="of-fpt-l down">${fmtVol(view.sumBid)}</div><div class="of-fpt-m"><small>${view.clipped ? 'පෙන්නන rows' : 'candle එක'}</small></div><div class="of-fpt-r up">${fmtVol(view.sumAsk)}</div><div class="of-fpt-d ${view.sumAsk - view.sumBid >= 0 ? 'up' : 'down'}">${view.sumAsk - view.sumBid >= 0 ? '+' : '−'}${fmtVol(Math.abs(view.sumAsk - view.sumBid))}</div></div>
    </div>
    <div class="stat-sub" style="margin-top:4px;">◯ absorption · ◆ iceberg · ▲▼ imbalance (3x) · ◀ දැන් price</div>
    <ul class="of-legend">
      <li><span class="up">●</span> Green numbers = Buyers market orders වැඩියි.</li>
      <li><span class="down">●</span> Red numbers = Sellers market orders වැඩියි.</li>
      <li>Delta Negative (−) = Sellers බලවත්.</li>
      <li>Delta Positive (+) = Buyers බලවත්.</li>
    </ul>`;
}

function guideHtml(rows) {
  const li = rows.map((r) => `<div class="of-guide-row"><b>${escapeHtml(r.name)}</b><div>${escapeHtml(r.meaning)}<div class="of-guide-now ${r.cls}">දැන්: ${escapeHtml(r.reading)}</div></div></div>`).join('');
  return `<div class="card-title-row"><div class="card-title">බලන්න ඕන දේ · තේරුම · දැන් (live)</div></div><div class="of-guide">${li}</div>`;
}

function stepsHtml(g, md) {
  const mark = (s) => (s === 'ok' ? '<span class="of-st ok">✓</span>' : (s === 'against' ? '<span class="of-st bad">✗</span>' : '<span class="of-st">–</span>'));
  const li = g.steps.map((x) => `<li><div class="of-step-h"><b>${x.n}. ${escapeHtml(x.title)}</b> ${mark(x.state)}</div><div class="of-step-t">${escapeHtml(x.text)}</div><div class="of-step-n ${x.state === 'ok' ? 'up' : (x.state === 'against' ? 'down' : '')}">දැන්: ${escapeHtml(x.note)}</div></li>`).join('');
  const dirTxt = md.dir > 0 ? 'Buyers පැත්තට' : (md.dir < 0 ? 'Sellers පැත්තට' : 'නොපැහැදිලියි');
  return `<div class="card-title-row"><div class="card-title">📝 Order Flow වලින් analysis කරන හැටි</div><span class="stat-sub">එකඟ ${g.agree}/5</span></div>
    <div class="stat-sub" style="margin:4px 0 8px;">පියවර 6ක්. හැම පියවරකම දැන් live තත්ත්වය ✓ (දිශාවට එකඟයි) / ✗ (විරුද්ධයි) / – (මධ්‍යස්ථයි) විදියට පේනවා. දැන් දිශාව: <b>${dirTxt}</b>.</div>
    <ol class="of-steps">${li}</ol>
    <div class="stat-sub" style="margin-top:8px;border-top:1px solid rgba(148,163,184,.25);padding-top:8px;">Educational analysis only · financial advice නොවෙයි</div>`;
}

// ---------------------------------------------------------------- canvas: footprint
function prep(canvas, h) {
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

export function drawFootprint(canvas, { store, candles, res, price, dark, plan: planOverride }) {
  const g = prep(canvas, 380);
  if (!g) return null;
  const { ctx, w, h } = g;
  const padL = 52, padR = 84, padT = 8, padB = 20;
  const plotW = w - padL - padR, plotH = h - padT - padB, right = padL + plotW;
  const cols = w < 420 ? 4 : (w < 700 ? 6 : 9);
  const colW = plotW / cols;
  const tfMs = store.tfMs, tick = store.tick;
  const refT = store.lastTradeAt || (candles.length ? candles[candles.length - 1].time : Date.now());
  const lastOpen = Math.floor(refT / tfMs) * tfMs;
  const slots = [];
  for (let k = cols - 1; k >= 0; k--) {
    const t = lastOpen - k * tfMs;
    slots.push({ t, bar: store.bars.get(t) || null, candle: candles.find((c) => c.time === t) || null });
  }
  const fg = dark ? '#e2e8f0' : '#0f172a', muted = '#6b7280', grid = dark ? '#263348' : '#e5e7eb';
  const plan = planOverride !== undefined ? planOverride : (res && res.plan && res.plan.signal !== 'WAIT' ? res.plan : null);
  let lo = Infinity, hi = -Infinity;
  for (const s of slots) {
    const b = s.bar || s.candle;
    if (b) { lo = Math.min(lo, b.low); hi = Math.max(hi, b.high); }
  }
  if (!Number.isFinite(lo)) { lo = price * 0.998; hi = price * 1.002; }
  const span0 = Math.max(hi - lo, tick * 6);
  const room = (v) => Number.isFinite(v) && v > lo - span0 * 0.8 && v < hi + span0 * 0.8;
  const lvls = plan ? [plan.entry, plan.sl, plan.tp1, plan.tp2].filter(room) : [];
  const pr = res && res.profile;
  const extra = [...lvls, price, ...(pr ? [pr.poc].filter(room) : [])];
  for (const v of extra) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  lo -= tick * 2; hi += tick * 2;
  let loI = Math.floor(lo / tick), hiI = Math.ceil(hi / tick);
  const maxRows = Math.max(10, Math.floor(plotH / 13));
  const m = Math.max(1, Math.ceil((hiI - loI + 1) / maxRows));      // ticks per displayed row
  loI = Math.floor(loI / m) * m;
  const nRows = Math.ceil((hiI - loI + 1) / m);
  const rowH = plotH / nRows;
  const yOfIdx = (i) => padT + plotH - (((i - loI) / m) + 1) * rowH;          // top of row containing tick index i
  const yOfPrice = (p) => padT + plotH - ((p / tick - loI) / m) * rowH;
  if (!Number.isFinite(rowH) || rowH <= 0) return null;

  ctx.font = '500 9.5px Inter, sans-serif'; ctx.textBaseline = 'middle';
  ctx.strokeStyle = grid; ctx.lineWidth = 1;
  const labelEvery = Math.max(1, Math.round(16 / rowH));
  for (let r = 0; r < nRows; r++) {
    const y = padT + plotH - (r + 1) * rowH;
    if (r % labelEvery === 0) { ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.fillText(formatPrice((loI + r * m) * tick), padL - 4, y + rowH / 2); }
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(right, y); ctx.stroke();
  }

  // cells
  const grouped = slots.map((s) => {
    if (!s.bar) return null;
    const rows = new Map();
    for (const [idx, lv] of s.bar.levels) {
      const r = Math.floor((idx - loI) / m);
      if (r < 0 || r >= nRows) continue;
      const cur = rows.get(r) || [0, 0];
      cur[0] += lv[0]; cur[1] += lv[1]; rows.set(r, cur);
    }
    return rows;
  });
  let maxCell = 1e-12;
  for (const rows of grouped) if (rows) for (const lv of rows.values()) maxCell = Math.max(maxCell, lv[0], lv[1]);
  const showText = colW >= 56 && rowH >= 11;
  ctx.font = `500 ${rowH >= 13 ? 9.5 : 8.5}px Inter, sans-serif`;
  slots.forEach((s, ci) => {
    const x0 = padL + ci * colW, cx = x0 + colW / 2, rows = grouped[ci];
    const b = s.bar || s.candle;
    if (b) {                                                      // candle body + wick on the left edge of the column
      const up = b.close >= b.open;
      ctx.strokeStyle = up ? '#16a34a' : '#dc2626'; ctx.lineWidth = 1;
      const wx = x0 + 3.5;
      ctx.beginPath(); ctx.moveTo(wx, yOfPrice(b.high)); ctx.lineTo(wx, yOfPrice(b.low)); ctx.stroke();
      ctx.fillStyle = up ? '#16a34a' : '#dc2626';
      const yo = yOfPrice(b.open), yc = yOfPrice(b.close);
      ctx.fillRect(wx - 2, Math.min(yo, yc), 4, Math.max(1, Math.abs(yo - yc)));
    }
    if (!rows) {
      if (s.candle) { ctx.fillStyle = muted; ctx.textAlign = 'center'; ctx.fillText('no footprint', cx + 2, padT + plotH / 2 + ci * 0); }
      return;
    }
    let pocR = -1, pocV = -1; const imb = new Array(nRows).fill(null);
    for (const [r, lv] of rows) {
      if (lv[0] + lv[1] > pocV) { pocV = lv[0] + lv[1]; pocR = r; }
      const big = Math.max(lv[0], lv[1]) >= maxCell * 0.08;
      imb[r] = big ? imbalanceOf(lv, 3) : null;
    }
    for (const [r, lv] of rows) {
      const y = padT + plotH - (r + 1) * rowH;
      const bw = (colW - 9) / 2, bx = x0 + 8;
      ctx.fillStyle = `rgba(220,38,38,${(0.12 + 0.6 * (lv[0] / maxCell)).toFixed(2)})`; ctx.fillRect(bx, y + 0.5, bw - 0.5, rowH - 1);
      ctx.fillStyle = `rgba(22,163,74,${(0.12 + 0.6 * (lv[1] / maxCell)).toFixed(2)})`; ctx.fillRect(bx + bw + 0.5, y + 0.5, bw - 0.5, rowH - 1);
      if (imb[r]) { ctx.strokeStyle = imb[r] === 'buy' ? '#16a34a' : '#dc2626'; ctx.lineWidth = 1.2; ctx.strokeRect(imb[r] === 'buy' ? bx + bw + 0.5 : bx, y + 0.5, bw - 0.5, rowH - 1); }
      if (showText) {
        ctx.fillStyle = fg; ctx.textAlign = 'right'; ctx.fillText(fmtVol(lv[0]), bx + bw - 2, y + rowH / 2);
        ctx.textAlign = 'left'; ctx.fillText(fmtVol(lv[1]), bx + bw + 3, y + rowH / 2);
      }
    }
    // stacked imbalances (3+ levels in a row) get a bar on the right edge of the column
    let run = 0, dir = null;
    for (let r = 0; r <= nRows; r++) {
      const d = r < nRows ? imb[r] : null;
      if (d && d === dir) run++; else { if (dir && run >= 3) { ctx.fillStyle = dir === 'buy' ? '#16a34a' : '#dc2626'; ctx.fillRect(x0 + colW - 3, padT + plotH - r * rowH, 2, run * rowH); } dir = d; run = d ? 1 : 0; }
    }
    if (pocR >= 0) { ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.5; ctx.strokeRect(x0 + 8, padT + plotH - (pocR + 1) * rowH + 0.5, colW - 9, rowH - 1); }
    ctx.fillStyle = s.bar.buy - s.bar.sell >= 0 ? '#16a34a' : '#dc2626'; ctx.textAlign = 'center'; ctx.font = '600 9.5px Inter, sans-serif';
    ctx.fillText(`Δ ${(s.bar.buy - s.bar.sell >= 0 ? '+' : '-') + fmtVol(Math.abs(s.bar.buy - s.bar.sell))}`, cx + 2, h - 8);
    ctx.font = `500 ${rowH >= 13 ? 9.5 : 8.5}px Inter, sans-serif`;
  });

  // absorption / iceberg markers
  for (const e of store.events) {
    const ci = slots.findIndex((s) => s.t === Math.floor(e.t / tfMs) * tfMs);
    if (ci < 0) continue;
    const y = yOfPrice(e.price) - rowH / 2, x = padL + ci * colW + colW - 10;
    ctx.lineWidth = 1.6; ctx.strokeStyle = e.kind === 'absorption' ? '#f59e0b' : '#8b5cf6';
    ctx.beginPath();
    if (e.kind === 'absorption') ctx.arc(x, y, 4.5, 0, Math.PI * 2); else { ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath(); }
    ctx.stroke();
  }

  // level lines + right-hand labels
  const hline = (p, col, label, dash, lw = 1.2) => {
    if (!Number.isFinite(p)) return;
    const y = yOfPrice(p);
    if (y < padT - 2 || y > padT + plotH + 2) return;
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(right, y); ctx.stroke(); ctx.restore();
    ctx.fillStyle = col; ctx.font = '600 9.5px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`${label} ${formatPrice(p)}`, right + 4, y);
  };
  if (pr) { hline(pr.poc, '#f59e0b', 'POC', [], 1.3); hline(pr.vah, '#f59e0b', 'VAH', [2, 3], 1); hline(pr.val, '#f59e0b', 'VAL', [2, 3], 1); }
  if (res && res.vwap) hline(res.vwap, '#0ea5e9', 'VWAP', [1, 3], 1);
  if (plan) { hline(plan.tp2, '#16a34a', 'TP2', [5, 3]); hline(plan.tp1, '#16a34a', 'TP1', [5, 3]); hline(plan.entry, '#2563eb', 'Entry', [], 1.4); hline(plan.sl, '#dc2626', 'SL', [5, 3], 1.4); }
  hline(price, dark ? '#e2e8f0' : '#0f172a', 'Last', [3, 3], 1);
  ctx.textBaseline = 'alphabetic';
  return { rows: nRows, m };
}

// ---------------------------------------------------------------- canvas: delta bars + CVD (perp / spot) + price, 15s buckets over 10 minutes
export function bucketSeries(store, bucketMs = 15000, n = 40) {
  const end = Math.floor((store.lastTradeAt || Date.now()) / bucketMs) * bucketMs;
  const t0 = end - (n - 1) * bucketMs;
  const out = Array.from({ length: n }, (_, i) => ({ t: t0 + i * bucketMs, delta: 0, spot: 0, price: null }));
  for (let i = store.trades.length - 1; i >= 0; i--) {
    const x = store.trades[i];
    if (x.t < t0) break;
    const b = out[Math.min(n - 1, Math.floor((x.t - t0) / bucketMs))];
    b.delta += x.side === 'buy' ? x.v : -x.v;
    if (b.price === null) b.price = x.p;                         // newest trade in the bucket = its close
  }
  for (let i = store.spot.length - 1; i >= 0; i--) {
    const x = store.spot[i];
    if (x.t < t0) break;
    out[Math.min(n - 1, Math.floor((x.t - t0) / bucketMs))].spot += x.side === 'buy' ? x.v : -x.v;
  }
  let c = 0, s = 0, lastP = null;
  for (const b of out) { c += b.delta; s += b.spot; b.cvd = c; b.scvd = s; if (b.price === null) b.price = lastP; else lastP = b.price; }
  let first = out.find((b) => b.price !== null);
  for (const b of out) { if (b.price === null) b.price = first ? first.price : null; }
  return out;
}

export function drawCvd(canvas, { store, price, dark }) {
  const g = prep(canvas, 190);
  if (!g) return null;
  const { ctx, w, h } = g;
  const padL = 8, padR = 52, padT = 10, barsH = 62, gap = 12;
  const plotW = w - padL - padR, right = padL + plotW;
  const ser = bucketSeries(store);
  const n = ser.length, step = plotW / n;
  const grid = dark ? '#263348' : '#e5e7eb';
  const midY = padT + barsH / 2;
  ctx.strokeStyle = grid; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(padL, midY); ctx.lineTo(right, midY); ctx.stroke();
  const maxD = Math.max(...ser.map((b) => Math.abs(b.delta)), 1e-12);
  ser.forEach((b, i) => {
    const bh = (Math.abs(b.delta) / maxD) * (barsH / 2 - 2);
    ctx.fillStyle = b.delta >= 0 ? 'rgba(22,163,74,0.65)' : 'rgba(220,38,38,0.65)';
    ctx.fillRect(padL + i * step + 1, b.delta >= 0 ? midY - bh : midY, Math.max(1.5, step - 2), Math.max(1, bh));
  });
  const top = padT + barsH + gap, lh = h - top - 8;
  const line = (vals, col, lw, dash) => {
    const v = vals.filter((x) => Number.isFinite(x));
    if (v.length < 2) return;
    const lo = Math.min(...v), hi = Math.max(...v), rng = Math.max(hi - lo, 1e-12);
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash || []); ctx.beginPath();
    let started = false;
    vals.forEach((x, i) => { if (!Number.isFinite(x)) return; const px = padL + (i + 0.5) * step, py = top + ((hi - x) / rng) * lh; if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py); });
    ctx.stroke(); ctx.restore();
  };
  line(ser.map((b) => b.price), '#94a3b8', 1.2, [3, 3]);
  if (store.nSpot) line(ser.map((b) => b.scvd), '#f59e0b', 1.5, [4, 3]);
  line(ser.map((b) => b.cvd), '#3b82f6', 2);
  ctx.font = '600 9.5px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const lastB = ser[n - 1];
  ctx.fillStyle = '#3b82f6'; ctx.fillText(`CVD ${lastB.cvd >= 0 ? '+' : '-'}${fmtVol(Math.abs(lastB.cvd))}`, right + 3, top + 8);
  if (store.nSpot) { ctx.fillStyle = '#f59e0b'; ctx.fillText(`Spot ${lastB.scvd >= 0 ? '+' : '-'}${fmtVol(Math.abs(lastB.scvd))}`, right + 3, top + 22); }
  ctx.fillStyle = '#94a3b8'; ctx.fillText(formatPrice(price), right + 3, top + 36);
  ctx.textBaseline = 'alphabetic';
  return ser;
}

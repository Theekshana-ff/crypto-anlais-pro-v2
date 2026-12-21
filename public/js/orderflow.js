// Live Order Flow page (CryptoAnlais Pro): Bybit WebSocket feed -> footprint, Delta/CVD, book imbalance, big prints, signal + Entry / SL / TP.
import { mountLiqHeat } from './of-liqheat.js';
import { computeAdvanced, advancedHtml } from './of-advanced.js';
import { formatPrice, escapeHtml, coinLogoHtml, bybitPerpFor } from './coins.js';
import { formatHeaderDateTime } from './datetime.js';
import {
  OF_TFS, ofTfMs, ofTfMinutes, ofClock, niceTick, atrOf, createFlowStore, addTrade, seedTrades, addHistTrade, histWindow, addEstimatedBars, estSourceInterval, addSpotTrade, addLiquidation, setBook, analyzeFlow, imbalanceOf,
  liveCandleView, marketDirection, flowGuide, flowSteps, createSignalTracker, rangeSince, trackStats, bookMetrics, detectExhaustion
} from './orderflow-engine.js';
import { mountFootprint, createFpState } from './footprint.js';
import { mountKeyChart, createKcState } from './of-keychart.js';
import { mountLiquidity, createLqState } from './of-liquidity.js';
import { prep, VP_MODES, drawProfile, drawDepth, drawObi, drawZ, profileStats } from './of-charts.js';
import { eventNear } from './events.js';

const WS_PERP = 'wss://stream.bybit.com/v5/public/linear';
const WS_SPOT = 'wss://stream.bybit.com/v5/public/spot';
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
    <div class="tf-row"><div class="tf-pills of-tf-pills">
      ${OF_TFS.map((t) => `<button class="tf-btn ${t === ofTf ? 'active' : ''}" data-of-tf="${t}">${t}</button>`).join('')}
    </div></div>
    <div id="of-root" class="of-root"></div>
    <div class="page-footer-note">Bybit Perp live trades + order book · Educational analysis only — financial advice නොවෙයි</div>
  `;
}

// ---------------------------------------------------------------- WebSocket helper (auto reconnect, ping, re-subscribe)
function openFeed(url, topics, onMsg, onState) {
  let ws = null, seen = 0, stopped = false, attempt = 0, pingT = null, retryT = null;
  const clear = () => { clearInterval(pingT); pingT = null; };
  const connect = () => {
    if (stopped || typeof WebSocket === 'undefined') return;
    onState('connecting');
    try { ws = new WebSocket(url); } catch (_) { schedule(); return; }
    ws.onopen = () => {
      attempt = 0; seen = Date.now(); onState('open');
      // trades + book go in the first message; each liquidation topic is sent alone (a rejected optional topic must not cancel the rest)
      const isOptional = (t) => /^(allLiquidation|liquidation)\./.test(t);
      const groups = [topics.filter((t) => !isOptional(t)), ...topics.filter(isOptional).map((t) => [t])].filter((g) => g.length);
      for (const g of groups) { try { ws.send(JSON.stringify({ op: 'subscribe', args: g })); } catch (_) { /* reconnect handles it */ } }
      clear(); pingT = setInterval(() => { if (Date.now() - seen > 45000) { try { ws.close(); } catch (_) { /* closed */ } return; } try { ws.send(JSON.stringify({ op: 'ping' })); } catch (_) { /* closed */ } }, 20000);
    };
    ws.onmessage = (ev) => { seen = Date.now(); let m = null; try { m = JSON.parse(ev.data); } catch (_) { return; } if (m) onMsg(m); };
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
    return Array.isArray(j) ? j.filter((x) => x && typeof x.outcome === 'string' && Number.isFinite(x.r) && Number.isFinite(x.t)).slice(-100) : [];
  } catch (_) { return []; }
}
function saveTrack(h) { try { localStorage.setItem(LS_TRACK, JSON.stringify(h.slice(-100))); } catch (_) { /* storage blocked */ } }
function beep(S) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      S.ac = S.ac || new AC();
      if (S.ac.state === 'suspended' && S.ac.resume) { try { S.ac.resume(); } catch (_) { /* needs a tap first */ } }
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
  // The live tape works in minutes, so on 4H and longer the price grid must not be sized from a 4H / 1D candle (ATR grows roughly with the square root of time).
  const tickAtr = (atr0 || refPrice * 0.004) * Math.sqrt(Math.min(1, 60 / ofTfMinutes(tf)));
  const store = createFlowStore({ tfMs, tick: niceTick(tickAtr / 8) });
  const S = {
    key: `${pair}|${tf}`, pair, tf, store, candles: seedCandles, root: null, dom: {}, last: {},
    perp: 'connecting', spot: 'connecting', perpMissing: false, recvAt: 0, bookAt: 0, startedAt: Date.now(), lastRes: null,
    bids: new Map(), asks: new Map(), feeds: [], timer: null,
    tracker: createSignalTracker({ history: loadTrack(), onClose: (rec, hist) => saveTrack(hist) }), evalT: 0, lockId: null, view: null, fpState: createFpState(), fp: null, kcState: createKcState(), kc: null, lqState: createLqState(), lq: null, histState: 'idle', histBars: 0, vpMode: 'total', obiHist: [], obiAt: 0,
    alert: (() => { try { return localStorage.getItem(LS_ALERT) === '1'; } catch (_) { return false; } })()
  };

  // v2.54.0: 1000PEPEUSDT-style perps: the tape is converted back to the spot coin (price / mult, size x mult) so it lines up with the chart.
  const px = bybitPerpFor(pair);
  S.perpSymbol = px.symbol; S.perpMult = px.mult;

  const onPerp = (m) => {
    if (m.success === false) { if (/publicTrade\./.test(String(m.ret_msg || '')) || /publicTrade\./.test(JSON.stringify(m.args || m.req_id || ''))) S.perpMissing = true; return; }   // only a failed TRADE subscription means the symbol is not on Bybit Perp (a missing liquidation or book topic just leaves that panel empty)
    if (!m.topic || !m.data) return;
    const now = Date.now();
    if (m.topic.startsWith('publicTrade.')) {
      S.recvAt = now;
      for (const x of m.data) addTrade(store, { t: num(x.T), p: num(x.p) / px.mult, v: num(x.v) * px.mult, side: x.S === 'Buy' ? 'buy' : 'sell' });
    } else if (m.topic.startsWith('orderbook.')) {
      const d = m.data;
      if (m.type === 'snapshot') { S.bids.clear(); S.asks.clear(); }
      for (const [p, s] of d.b || []) { if (num(s) === 0) S.bids.delete(p); else S.bids.set(p, num(s)); }
      for (const [p, s] of d.a || []) { if (num(s) === 0) S.asks.delete(p); else S.asks.set(p, num(s)); }
      const bids = [...S.bids].map(([p, s]) => [num(p) / px.mult, s * px.mult]).filter((l) => l[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 50);
      const asks = [...S.asks].map(([p, s]) => [num(p) / px.mult, s * px.mult]).filter((l) => l[0] > 0).sort((a, b) => a[0] - b[0]).slice(0, 50);
      if (bids.length && asks.length && bids[0][0] < asks[0][0]) { setBook(store, { bids, asks }); S.bookAt = now; }
    } else if (m.topic.startsWith('allLiquidation.') || m.topic.startsWith('liquidation.')) {
      for (const x of Array.isArray(m.data) ? m.data : [m.data]) addLiquidation(store, { t: num(x.T || x.updatedTime) || now, p: num(x.p || x.price) / px.mult, v: num(x.v || x.size) * px.mult, longLiquidated: x.S === 'Buy' });
    }
  };
  const onSpot = (m) => {
    if (!m.topic || !m.data || !m.topic.startsWith('publicTrade.')) return;
    for (const x of m.data) addSpotTrade(store, { t: num(x.T), p: num(x.p), v: num(x.v), side: x.S === 'Buy' ? 'buy' : 'sell' });
  };
  // Seed only with real Bybit executed trades. The public endpoint is capped (max 1000), not a complete archive.
  S.historicalLoading = true; S.historicalError = null;
  const historyRequestedAt = Date.now();
  fetch(`/api/trades?symbol=${encodeURIComponent(px.symbol)}&category=linear&limit=1000`, { cache:'no-store' })
    .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then(j => {
      if (!j.ok || !Array.isArray(j.trades)) throw new Error(j.error || 'Invalid trade response');
      // Keep a small overlap buffer out to avoid duplicating prints received by the live socket.
      seedTrades(store, j.trades.filter(tr => tr.t < historyRequestedAt - 2500));
      store.historicalTradeMeta = { source:'Bybit public recent executed trades', count:j.trades.filter(tr=>tr.t < historyRequestedAt - 2500).length,
        completeHistoricalArchive:false, coverage:j.coverage, note:j.note, fetchedAt:Date.now() };
      S.historicalLoading = false; S.last = {}; if (S.tick) S.tick();
      S.backfill();
    }).catch(e => { S.historicalLoading=false; S.historicalError=String(e.message||e); store.historicalTradeMeta={source:'none',count:0,completeHistoricalArchive:false,error:S.historicalError}; S.last={}; if(S.tick) S.tick(); S.backfill(); });


  // v2.56: footprint numbers for the candles that closed BEFORE the page was opened. Real executed trades (Binance futures aggTrades, same symbol),
  // fetched forward in pages; only complete bars are kept. History bars are tagged hist and never feed the live signal.
  S.backfill = async () => {
    if (S.histState !== 'idle') return;
    const win = histWindow(store);
    if (!win) { S.histState = 'skip'; await S.estimate(); return; }
    S.histState = 'loading';
    const rows = [];
    let fromId = null, done = false, reqs = 0, total = 0, src = '';
    try {
      while (!done && reqs < 14 && total < 120000 && !S.stopped) {
        const q = `/api/trades-history?symbol=${encodeURIComponent(px.symbol)}&startTime=${win.startMs}&endTime=${Math.floor(win.endMs)}` + (fromId !== null ? `&fromId=${fromId}` : '') + (src ? `&src=${src}` : '');
        const r = await fetch(q, { cache: 'no-store' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        if (!j.ok || !Array.isArray(j.trades)) throw new Error(j.error || 'bad response');
        reqs++; total += j.trades.length; src = j.source || src; S.histSource = src;
        for (const x of j.trades) { const tr = { t: x[0], p: x[1] / px.mult, v: x[2] * px.mult, side: x[3] ? 'buy' : 'sell' }; rows.push(tr); addHistTrade(store, tr); }
        done = !!j.done || j.nextFromId == null;
        fromId = j.nextFromId;
        S.last = {}; if (S.tick) S.tick();
      }
      if (!done && rows.length) {            // ran out of budget: drop the bars that were not fully covered
        const covered = Math.floor(rows[rows.length - 1].t / store.tfMs) * store.tfMs;
        for (const [t, b] of [...store.bars]) if (b.hist && t >= covered) store.bars.delete(t);
      }
      S.histBars = [...store.bars.values()].filter((b) => b.hist || b.partialFilled).length;
      S.histState = rows.length ? 'ok' : 'empty';
    } catch (e) { S.histState = 'error'; S.histError = String((e && e.message) || e); }
    S.last = {}; if (S.tick) S.tick();
    await S.estimate();
  };

  // Candles that real trades could not cover (before the window, or the exchange was unreachable): ESTIMATED footprint from klines (clearly flagged).
  S.estimate = async () => {
    if (S.estState) return;
    S.estState = 'loading';
    try {
      const iv = estSourceInterval(store.tfMs);
      const r = await fetch(`/api/klines?symbol=${encodeURIComponent(pair)}&interval=${iv}&limit=1000`, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const rows = await r.json();
      if (!Array.isArray(rows)) throw new Error('bad klines');
      S.estBars = addEstimatedBars(store, rows);
      S.estState = S.estBars ? 'ok' : 'empty';
    } catch (e) {
      S.estState = 'error'; S.estError = String((e && e.message) || e);
      setTimeout(() => { if (!S.stopped) { S.estState = null; S.estimate(); } }, 30000);
    }
    S.last = {}; if (S.tick) S.tick();
  };

  S.feeds.push(openFeed(WS_PERP, [`publicTrade.${px.symbol}`, `orderbook.50.${px.symbol}`, `allLiquidation.${px.symbol}`], onPerp, (st) => { S.perp = st; }));
  S.feeds.push(openFeed(WS_SPOT, [`publicTrade.${pair}`], onSpot, (st) => { S.spot = st; }));

  S.attach = (root, candles) => {
    S.root = root; S.candles = candles && candles.length ? candles : S.candles; S.last = {};
    root.innerHTML = `
      <div id="of-status"></div>
      <section class="chart-card of-card kc-card" id="of-kc-card"></section>
      <section class="card" id="of-signal"></section>
      <section class="card" id="of-adv"></section>
      <section class="chart-card of-card" id="of-fp-card"></section>
      <section class="chart-card of-card" id="of-liqheat"></section>
      <section class="chart-card of-card" id="of-lq-card"></section>
      <section class="chart-card of-card">
        <div class="card-title-row"><div class="card-title">Delta + CVD (15s buckets, 10 min)</div></div>
        <div class="of-canvas-wrap"><canvas id="of-cvd" class="of-canvas"></canvas></div>
        <div class="chart-legend"><span class="legend-item"><span class="legend-line" style="background:#3b82f6"></span> CVD Perp</span><span class="legend-item"><span class="legend-line" style="background:#f59e0b"></span> CVD Spot</span><span class="legend-item"><span class="legend-line" style="background:#94a3b8"></span> Price</span></div>
      </section>
      <section class="card of-new" id="of-dir"></section>
      <section class="card of-new" id="of-guide"></section>
      <section class="chart-card of-card">
        <div class="card-title-row"><div class="card-title">Volume Profile (session + exchange recent trades)</div><div class="fp-bar fp-bar-inline">${VP_MODES.map(([k, l]) => `<button class="fp-btn ${S.vpMode === k ? 'on' : ''}" data-of-act="vp" data-v="${k}">${l}</button>`).join('')}</div></div>
        <div class="of-canvas-wrap"><canvas id="of-vp" class="of-canvas"></canvas></div>
        <div class="stat-sub">Executed trades only. POC / VAH / VAL are computed from available trade rows; Bybit recent-trade endpoint is capped (not a full historical archive). No missing trades are synthesized.</div>
      </section>
      <section class="chart-card of-card">
        <div class="card-title-row"><div class="card-title">Depth of Market</div><span class="stat-sub" id="of-depth-sub"></span></div>
        <div class="of-canvas-wrap"><canvas id="of-depth" class="of-canvas"></canvas></div>
        <div class="stat-sub">Price වටේ cumulative Bid (කොළ) vs Ask (රතු). එක පැත්තක් ඉහළ නම් ඒ පැත්තේ liquidity වැඩියි.</div>
      </section>
      <section class="chart-card of-card">
        <div class="card-title-row"><div class="card-title">Order Book Imbalance (OBI)</div><span class="stat-sub" id="of-obi-sub"></span></div>
        <div class="of-canvas-wrap"><canvas id="of-obi" class="of-canvas"></canvas></div>
        <div class="card-title-row" style="margin-top:8px;"><div class="card-title">Volume Z-score (5s)</div></div>
        <div class="of-canvas-wrap"><canvas id="of-z" class="of-canvas"></canvas></div>
        <div class="stat-sub">OBI +1 = Bids බර, −1 = Asks බර. Z-score: පසුගිය විනාඩි 2 සාමාන්‍යයට වඩා volume කොච්චර අසාමාන්‍යද (z≥2 = අසාමාන්‍ය spike).</div>
      </section>
      <section class="card" id="of-track"></section>
      <section class="card" id="of-metrics"></section>
      <section class="card" id="of-book"></section>
      <section class="card" id="of-tape"></section>
      <section class="card" id="of-checks"></section>
      <section class="card of-new" id="of-steps"></section>`;
    S.stopHeat?.(); S.lq?.destroy?.(); S.heatState = S.heatState || {};
    const heatEl = root.querySelector('#of-liqheat');
    if (heatEl?.addEventListener) { try { S.stopHeat = mountLiqHeat(heatEl, S.pair, S.heatState); } catch (e) { console.warn('liq heatmap mount', e); } }
    S.dom = { adv: root.querySelector('#of-adv'), status: root.querySelector('#of-status'), kcCard: root.querySelector('#of-kc-card'), signal: root.querySelector('#of-signal'), fpCard: root.querySelector('#of-fp-card'), lqCard: root.querySelector('#of-lq-card'), cvd: root.querySelector('#of-cvd'), vp: root.querySelector('#of-vp'), depth: root.querySelector('#of-depth'), depthSub: root.querySelector('#of-depth-sub'), obi: root.querySelector('#of-obi'), obiSub: root.querySelector('#of-obi-sub'), z: root.querySelector('#of-z'), metrics: root.querySelector('#of-metrics'), book: root.querySelector('#of-book'), tape: root.querySelector('#of-tape'), checks: root.querySelector('#of-checks'), track: root.querySelector('#of-track'), dir: root.querySelector('#of-dir'), guide: root.querySelector('#of-guide'), steps: root.querySelector('#of-steps') };
    try { S.kc = mountKeyChart(S.dom.kcCard, S.kcState); } catch (e) { S.kc = null; if (typeof console !== 'undefined') console.warn('key chart mount', e); }
    try { S.fp = mountFootprint(S.dom.fpCard, S.fpState); } catch (e) { S.fp = null; if (typeof console !== 'undefined') console.warn('footprint mount', e); }
    try { S.lq = mountLiquidity(S.dom.lqCard, S.lqState); } catch (e) { S.lq = null; if (typeof console !== 'undefined') console.warn('liquidity mount', e); }
    root.__ofS = S;   // the listener is bound once per root, so it must look up the CURRENT session
    if (!root.__ofBound && typeof root.addEventListener === 'function') {
      root.__ofBound = true;
      root.addEventListener('click', (e) => {
        const b = e.target && e.target.closest ? e.target.closest('[data-of-act]') : null;
        if (!b) return;
        const S = root.__ofS;
        if (b.dataset.ofAct === 'alert') {
          S.alert = !S.alert;
          try { localStorage.setItem(LS_ALERT, S.alert ? '1' : '0'); } catch (_) { /* ignore */ }
          if (S.alert) beep(S);
          S.last = {}; S.tick();
        } else if (b.dataset.ofAct === 'vp') {
          S.vpMode = b.dataset.v || 'total';
          root.querySelectorAll('[data-of-act="vp"]').forEach((x) => x.classList.toggle('on', x.dataset.v === S.vpMode));
          S.tick();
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
      const res = analyzeFlow(store, { price, atr, candles: S.candles, tfMinutes: ofTfMinutes(S.tf) || 5, feedLive, bookAgeMs: S.bookAt ? nowMs - S.bookAt : 0, event: eventNear(nowMs) });
      S.lastRes = res;
      const rg = rangeSince(store, S.evalT || store.lastTradeAt);
      S.evalT = store.lastTradeAt + 1;
      const view0 = S.tracker.update(res, nowMs, { price, hi: rg.hi, lo: rg.lo, tfMs: store.tfMs, pair: S.pair, tf: S.tf });
      S.view = view0;
      if (view0.lock && view0.lock.id !== S.lockId) { S.lockId = view0.lock.id; if (S.alert) beep(S); }
      const set = (el, html, k) => { if (el && S.last[k] !== html) { S.last[k] = html; el.innerHTML = html; } };
      set(S.dom.status, statusHtml(S, res), 'status');
      set(S.dom.adv, advancedHtml(computeAdvanced(store, price, nowMs)), 'adv');
      set(S.dom.signal, signalHtml(S, res, view0, price, nowMs), 'signal');
      set(S.dom.track, trackHtml(S, view0), 'track');
      const view = liveCandleView(store, price, 9);
      const md = marketDirection(store, res, view);
      set(S.dom.dir, directionHtml(S, res, view, md), 'dir');
      set(S.dom.guide, guideHtml(flowGuide(store, res, view, price, md)), 'guide');
      set(S.dom.metrics, metricsHtml(store, res), 'metrics');
      set(S.dom.book, bookHtml(store, res), 'book');
      set(S.dom.tape, tapeHtml(store), 'tape');
      set(S.dom.checks, checksHtml(res), 'checks');
      set(S.dom.steps, stepsHtml(flowSteps(store, res, view, price, md), md), 'steps');
      const dark = document.body.classList.contains('dark');
      if (S.kc) {
        const L = view0.lock, st0 = view0.stats;
        let openR = null;
        if (L) { const risk = Math.abs(L.plan.entry - L.plan.sl) || 1e-12; openR = (L.dir === 'LONG' ? price - L.plan.entry : L.plan.entry - price) / risk; }
        S.kc.draw({ store, candles: S.candles, res, price, atr, dark, pair: S.pair, tf: S.tf, plan: L ? { ...L.plan, signal: L.dir } : null, pnl: { inst: S.pair.replace(/USDT$/, ''), side: L ? L.dir : null, openR, closedR: st0 && st0.n ? st0.sumR : null, n: st0 ? st0.n : 0 } });
      }
      let fpExtra = '';
      {
        let realN = 0;
        for (const b of store.bars.values()) if (b.hist && !b.est) realN++;
        const hs = { loading: ' · history loading…', error: ` · history ✗ (${S.histError || ''})`, empty: ' · history ✗ (no trades)', ok: '' }[S.histState] || '';
        const es = S.estState === 'loading' ? ' · est loading…' : (S.estState === 'error' ? ' · est ✗' : '');
        fpExtra = `${hs}${realN ? ` · real hist ${realN}` : ''}${es}${S.histSource ? ' · ' + S.histSource.replace('binance-', '').replace('-aggTrades', '') : ''}`;
      }
      if (S.fp) S.fp.draw({ store, candles: S.candles, res, price, dark, subExtra: fpExtra, plan: view0.lock ? { ...view0.lock.plan, signal: view0.lock.dir } : null });
      if (S.heatState) S.heatState.live = price;
      if (S.lq) S.lq.draw({ pair: S.pair, store, price, dark });
      drawCvd(S.dom.cvd, { store, price, dark });
      const bm = bookMetrics(store.book, price);
      if (bm.ok && nowMs - S.obiAt >= 1000) { S.obiAt = nowMs; S.obiHist.push({ t: nowMs, obi: bm.obi }); if (S.obiHist.length > 300) S.obiHist.shift(); }
      drawProfile(S.dom.vp, { store, mode: S.vpMode, price, dark });
      const vpStats = profileStats(store);
      const vpNote = S.historicalLoading ? 'Loading Bybit executed trades…' : (S.historicalError ? `Exchange recent trades unavailable (${S.historicalError}). Showing live trades only.` : `Source: Bybit executed trades · POC ${vpStats.ok ? formatPrice(vpStats.poc) : '—'} · VAH ${vpStats.ok ? formatPrice(vpStats.vah) : '—'} · VAL ${vpStats.ok ? formatPrice(vpStats.val) : '—'} · HVN ${vpStats.ok ? vpStats.hvn.length : 0} · LVN ${vpStats.ok ? vpStats.lvn.length : 0} · Full archive: unavailable`);
      const vpNoteEl = S.dom.vp?.parentElement?.parentElement?.querySelector('.stat-sub'); if (vpNoteEl) vpNoteEl.textContent = vpNote;
      const ds = drawDepth(S.dom.depth, { store, price, dark });
      if (S.dom.depthSub) S.dom.depthSub.textContent = ds ? `spread ${bm.ok ? bm.spreadPct.toFixed(3) + '%' : '-'}` : '';
      drawObi(S.dom.obi, { hist: S.obiHist, dark });
      if (S.dom.obiSub) S.dom.obiSub.textContent = bm.ok ? `OBI ${(bm.obi >= 0 ? '+' : '') + bm.obi.toFixed(2)} · ${bm.obi > 0.1 ? 'Bids බර' : (bm.obi < -0.1 ? 'Asks බර' : 'සමතුලිතයි')}` : '';
      drawZ(S.dom.z, { store, dark });
    } catch (e) { if (typeof console !== 'undefined') console.warn('order flow tick', e); }
  };
  S.timer = setInterval(S.tick, 500);
  S.stop = () => { S.stopped = true; clearInterval(S.timer); S.stopHeat?.(); S.lq?.destroy?.(); for (const f of S.feeds) f.close(); S.root = null; };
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

const mmss = ofClock;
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
  const rows = h.slice(-6).reverse().map((x) => `<div class="of-kv"><span class="of-time">${Number.isFinite(x.t) ? new Date(x.t).toISOString().slice(11, 16) : '--:--'} ${escapeHtml(String(x.pair || '').replace(/USDT$/, ''))} ${escapeHtml(x.tf || '')}</span><span class="${x.dir === 'LONG' ? 'up' : 'down'}">${escapeHtml(x.dir)} ${escapeHtml(x.grade || '')}</span><span class="of-tag ${x.r > 0 ? 'up' : (x.r < 0 ? 'down' : '')}">${OUTCOME_TXT[x.outcome] || escapeHtml(x.outcome)} · ${rTxt(x.r)}</span></div>`).join('');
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
  const ex = detectExhaustion(store);
  const exText = !ex.ready ? 'collecting' : (ex.side === 'buy' ? 'Buyers fading' : (ex.side === 'sell' ? 'Sellers fading' : 'not confirmed'));
  return `<div class="card-title-row"><div class="card-title">Order Flow Metrics</div></div><div class="grid-2" style="margin-top:8px;">
    ${cell('Delta 1m', pct(res.d1), res.d1 >= 0 ? 'up' : 'down')}
    ${cell('Delta 5m', pct(res.d5), res.d5 >= 0 ? 'up' : 'down')}
    ${cell('Spot delta 5m', store.nSpot ? pct(res.sp5) : 'n/a', res.sp5 >= 0 ? 'up' : 'down')}
    ${cell('Book imbalance', res.book.ok ? (res.book.obi >= 0 ? '+' : '') + res.book.obi.toFixed(2) : 'n/a', res.book.ok && res.book.obi >= 0 ? 'up' : 'down')}
    ${cell('Session VWAP', res.vwap ? formatPrice(res.vwap) : 'n/a')}
    ${cell('Session POC', pr ? formatPrice(pr.poc) : 'n/a')}
    ${cell('VAH / VAL', pr ? `${formatPrice(pr.vah)} / ${formatPrice(pr.val)}` : 'n/a')}
    ${cell('Spread', res.book.ok ? res.book.spreadPct.toFixed(3) + '%' : 'n/a')}
    ${cell('Trade exhaustion', exText, ex.side === 'buy' ? 'up' : (ex.side === 'sell' ? 'down' : ''))}
  </div><div class="stat-sub">Exhaustion is a three-bar delta contraction heuristic, not a reversal signal.</div>`;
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
  const mmss = ofClock;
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
    if (b.delta === 0) return;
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

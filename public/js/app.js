import { coinLogoHtml, getCoinByPair, searchCoins, formatPrice, formatPct, escapeHtml, coinCatalog, getTopCoins, TOP_MODES } from './coins.js';
import { within, loadAllTickers, fetchCandles, fetchCryptoNews, connectLivePriceStream, fetchFuturesMetrics, connectKlineStream, sendTelegramAlert, fetchTelegramStatus, TF_MS, sourceName } from './api.js';
import { CA_TIMEFRAMES, renderChartAnalysisPage, mountChartAnalysis, destroyChartAnalysis } from './chart-analysis.js';
import { ideaFor } from './ideaview.js';
import { THEORY_ID_SET, analyzeTheory, renderTheoryChart, renderTheoryPage } from './theories.js';
import { M5, mountM5, shellHtml } from './m5pages.js';
import { mountLearn } from './learn.js';
import { renderOrderFlowShell, mountOrderFlow, destroyOrderFlow, OF_TFS } from './orderflow.js';
import {
  analyzeZones, analyzeSMC, analyzePatterns, analyzeMA,
  CLOUD_AHEAD, analyzeIchimoku, analyzeRSI, analyzeMACD, analyzeBollinger,
  analyzeVolumeProfile, analyzeFibonacci, analyzeConfluence, computeBTCCorrelation
} from './indicators.js';
import { setIdea,
  renderHomeChart, renderZonesChart, renderSMCChart, renderPatternsChart,
  renderMAChart, renderIchimokuChart, renderRSIChart, renderMACDChart,
  renderBollingerChart, renderVPVRChart, renderFibChart, renderMTFChart, MTF_CHART_LAYERS, attachChartInspector, chartWindow
} from './charts.js';
import { runMarketIntelligence } from './intelligence.js';
import { createAIState, buildAIContext, renderAIPage, mountAI } from './ai.js';
import { startOnlineCounter } from './online.js';
import { bindResults, book, loadResults, renderResultsPage } from './results.js';
import { positionSize } from './risk.js';
import { METHOD_TEST, cachedPlan, mountPlan, runSetupScan, scan } from './tradeplan.js';
import { mountNav, openSection, pageHeaderHtml, paintNav, setUiContext, sparkSvg } from './ui.js';
import {
  MTF_METHODS, MTF_ALL_TFS, MTF_DEFAULT_TFS, MTF_MIN_SELECT, MTF_MAX_TFS, buildMTFMatrix, summarizeMTF, buildFocusReport, buildTradePlans, buildAllMethodPlans, buildChartOverlay, PLAN_METHODS,
  normalizeTfs, withTimeframe, sameTfs, parseMtfHash, buildMtfHash, tfMinutes as tfMinutesOf
} from './mtf.js';
import { mountToday } from './today.js';
import { mountMtfPro } from './mtfpro.js';
import { applyLayerPreset, clampView, attachMtfGestures, candleCountdown } from './mtfview.js';
import { runBacktest, runSMCBacktest } from './backtest.js';
import { forecastTheory, buildMTFForecast, buildForecastPlanSet, calcPositionSize, btcTrendOf, stabilizeSignal } from './forecast.js';
import { eventNear } from './events.js';
import { buildStaged, scanHotCoins } from './staged.js';
import { makeLogEntry, upsertLog, resolveAll, logStatsByTf, formatForecastAlert } from './forecastlog.js';
import { evaluateSignalReliability, summarizeReliability } from './reliability.js';
import {
  SITE_NAME, MENU_ITEMS, formatHeaderDateTime,
  renderHomePage, renderZonesPage, renderSMCPage, renderPatternsPage,
  renderMAPage, renderIchimokuPage, renderRSIPage, renderMACDPage,
  renderBollingerPage, renderVPVRPage, renderFibPage, renderScannerPage, renderBacktestPage, renderMTFPage, renderAIFrame, setFootSource
} from './pages.js';

// Storage can throw (blocked cookies, some private modes). Never let that blank the app.
function lsGet(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
function lsSet(key, value) { try { localStorage.setItem(key, value); } catch (_) {} }
const PAIR_RE = /^[A-Z0-9]{2,20}USDT$/;

function loadJsonLS(key, fallback) {
  try {
    const v = JSON.parse(lsGet(key) || 'null');
    return v != null ? v : fallback;
  } catch (_) {
    return fallback;
  }
}

function loadMtfLayers() {
  const base = { bos: true, choch: false, ob: false, fvg: false, ote: false, gp: false, fib: false, liq: false, forecast: false, fplan: true, plan: true, vol: true, ema: false };
  for (const l of MTF_CHART_LAYERS) if (l.group === 'theory') base[l.id] = false;
  const saved = loadJsonLS('ca_mtf_layers_v2', null);
  if (saved && typeof saved === 'object') for (const k of Object.keys(base)) if (typeof saved[k] === 'boolean') base[k] = saved[k];
  return base;
}

const MAIN_TFS = ['5m', '15m', '1H', '4H', '1D'];
const savedList = (key, fallback, ok) => { const v = loadJsonLS(key, fallback); return Array.isArray(v) ? v.filter(ok) : fallback; };

const state = {
  route: 'home',
  pair: (PAIR_RE.test(String(lsGet('ca_pair') || '').toUpperCase()) ? String(lsGet('ca_pair')).toUpperCase() : 'BTCUSDT'),
  tf: MAIN_TFS.includes(lsGet('ca_tf')) ? lsGet('ca_tf') : '4H',
  caTf: CA_TIMEFRAMES.includes(lsGet('ca_ca_tf')) ? lsGet('ca_ca_tf') : '1H',
  ofTf: OF_TFS.includes(lsGet('ca_of_tf')) ? lsGet('ca_of_tf') : '4H',
  topMode: (['hot', 'gainers', 'losers', 'volume', 'watch'].includes(lsGet('ca_topmode')) ? lsGet('ca_topmode') : 'hot'),
  kzTz: lsGet('ca_kztz') || 'SLST',
  watchlist: savedList('ca_watchlist', ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], p => PAIR_RE.test(String(p))),
  alerts: savedList('ca_alerts', [], a => a && PAIR_RE.test(String(a.pair)) && a.target > 0),
  tgEnv: null,         // true when the server has TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID set
  chartZoom: 48,
  chartPan: 0,
  pageViews: {},       // per-page chart zoom/pan: { delta, pan }
  wsConnected: false,
  candles: [],
  mtf: { '1D': null, '4H': null, '1H': null, '15m': null, '5m': null },
  mtfTfs: [],          // timeframes the current MTF analysis uses (applied)
  mtfPending: [],      // chips being edited, applied with the Analyze button
  mtfFocus: null,      // timeframe shown in the chart and SMC / ICT insights
  mtfWant: null,       // timeframes asked for by a link / button (one shot, handed to the MTF page)
  mtfEntry: null,      // v2.33: the timeframe the person wants to enter on (Smart Entry)
  mtfZoom: 64,
  mtfPan: 0,
  mtfFs: false,        // v2.35: MTF chart full screen
  mtfCdTimer: null,    // v2.35: candle countdown timer
  futures: null,
  btcCorr: null,
  btHtf: null,
  mtfHistory: [],
  mtfHistoryOpen: false,
  mtfRecordNext: false,
  dataQuality: { isLive: false, isStale: false, valid: false },
  isLive: false,
  isStale: false,
  dataSource: 'loading',
  newsState: { ok: false, items: [], error: null, loaded: false },
  ai: createAIState(),   // v2.45.0: AI Analyst page state (answers survive a re-render)
  scannerState: { loading: false, rows: [], tf: null },
  signalMemo: {},      // per coin + timeframes: last shown signal (keeps WAIT / WATCH from flickering)
  alignScan: null,    // { loading, rows, done, total, key, loadedAt } coins where every selected timeframe agrees
  mtfMethod: (MTF_METHODS.some(m => m.id === lsGet('ca_mtfmethod')) ? lsGet('ca_mtfmethod') : 'all'),
  mtfPlanMethod: (['smc', 'ict', 'fib', 'fc'].includes(lsGet('ca_mtf_planmethod')) ? lsGet('ca_mtf_planmethod') : 'smc'),   // method shown in the Entry/SL/TP card and on the chart
  mtfLayers: loadMtfLayers(),   // chart overlays: { bos, choch, ob, fvg, gp, fib, liq, forecast, fplan, plan, th-* (11 theories) }
  mtfData: null,      // { pair, tfs, tfData, matrix, loadedAt } for the Multi-Timeframe Bias page
  mtfReq: 0,          // request counter: late responses for an old coin are dropped
  layersOpen: false,
  layers: {
    zones: { supply: true, demand: true, pivots: true },
    smc: { ob: true, fvg: true, sweep: true },
    patterns: { bottoms: true, candlePat: true, neckline: true },
    ma: { ema20: true, ema50: true, ema200: true },
    ichimoku: { tenkan: true, kijun: true, cloud: true, chikou: true },
    rsi: { rsi: true, levels: true, divergence: true },
    macd: { macd: true, signal: true, hist: true },
    bollinger: { bands: true, mid: true, squeeze: true },
    vpvr: { vpvr: true, vwap: true, poc: true }
  }
};

const appEl = document.getElementById('app');
const drawerEl = document.getElementById('nav-drawer');
const backdropEl = document.getElementById('drawer-backdrop');
const drawerNavEl = document.getElementById('drawer-nav');
const drawerPreviewEl = document.getElementById('drawer-coin-preview');
const drawerCloseBtn = document.getElementById('drawer-close');
const toastContainer = document.getElementById('toast-container');

document.getElementById('drawer-site-name').textContent = SITE_NAME;

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const sw = navigator.serviceWorker;
    let old = !!sw.controller, waiting = false;
    // A page that stays open keeps running the old code. When a new version takes over, load it: at once, or as soon as
    // nothing is being typed, drawn or answered.
    const swap = () => {
      if (!waiting || (!document.hidden && (userIsTyping() || state.route === 'ai' || state.route === 'chart-analysis'))) return;
      waiting = false; location.reload();
    };
    sw.addEventListener('controllerchange', () => { if (old) { waiting = true; swap(); } old = true; });
    sw.register('/sw.js').then((reg) => {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); swap(); });
      setInterval(() => { if (!document.hidden) reg.update().catch(() => {}); swap(); }, 600000);
    }).catch(() => {});
  });
}

function showToast(title, body) {
  if (!toastContainer) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<div style="font-weight:700;margin-bottom:2px;">${escapeHtml(title)}</div><div>${escapeHtml(body)}</div>`;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 6000);
}

function playAlertBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.12;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => { osc.stop(); ctx.close(); }, 250);
  } catch (_) {}
}

// Does the server hold the Telegram bot? Asked once, by whichever page needs it first; without an answer (null) again after a minute.
let tgAsk = null, tgAt = 0;
function askTelegram() {
  if (state.tgEnv === null && Date.now() - tgAt > 60000) { tgAt = Date.now(); tgAsk = fetchTelegramStatus().then((ok) => (state.tgEnv = ok)); }
  return tgAsk || Promise.resolve(state.tgEnv);
}
async function telegram(text) {
  const token = lsGet('ca_tg_token'), chat = lsGet('ca_tg_chat');
  if ((token && chat) || (await askTelegram()) !== false) sendTelegramAlert(token, chat, text);
}

function checkPriceAlerts(pair, livePrice) {
  if (!Number.isFinite(livePrice) || livePrice <= 0) return;
  let changed = false;
  const remaining = [];
  for (const a of state.alerts) {
    if (a.pair === pair) {
      const hit = (a.dir === 'above' && livePrice >= a.target) || (a.dir === 'below' && livePrice <= a.target);
      if (hit) {
        changed = true;
        const msg = `${pair} reached ${formatPrice(livePrice)} (Target ${a.dir === 'above' ? '≥' : '≤'} ${formatPrice(a.target)})`;
        playAlertBeep();
        showToast('🔔 Price Alert Triggered!', msg);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try { new Notification('CryptoAnlais Price Alert', { body: msg }); } catch (_) {}
        }
        // Telegram must not depend on browser-notification permission.
        telegram(`🔔 <b>CryptoAnlais Price Alert</b>\n${msg.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}`);
        continue;
      }
    }
    remaining.push(a);
  }
  if (changed) {
    state.alerts = remaining;
    lsSet('ca_alerts', JSON.stringify(state.alerts));
    if (state.route === 'home' && !userIsTyping()) renderCurrentView();
  }
}

// Alerts on coins that are not open have no live stream: they are checked against each fresh ticker list.
function checkOtherCoinAlerts() {
  for (const pair of new Set(state.alerts.map(a => a.pair))) {
    if (pair === state.pair) continue;
    const c = getCoinByPair(pair);
    if (c.live) checkPriceAlerts(pair, c.price);
  }
}

// True while the person is filling in a box: a re-render would wipe it.
const userIsTyping = () => !!document.activeElement?.matches('input, textarea, select');

// Pages that keep themselves up to date (or hold the reader's work): the timers below must not rebuild them.
const selfRefreshing = () => !!(M5[state.route] && !M5[state.route].coin) || ['learn', 'results', 'scanner', 'backtest', 'chart-analysis', 'ai', 'theory-orderflow'].includes(state.route);
function paintChange(change) {
  document.querySelectorAll('[data-live-pct="1"]').forEach(el => {
    el.textContent = `${formatPct(change)}${el.dataset.suffix || ''}`;
    el.classList.toggle('up', change >= 0);
    el.classList.toggle('down', change < 0);
  });
}

let stopWs = null;
let stopKlineWs = null;
function startKlineAutoRefresh(pair, tf) {
  if (stopKlineWs) { stopKlineWs(); stopKlineWs = null; }
  stopKlineWs = connectKlineStream(pair, tf, () => {
    if (userIsTyping()) return;
    if (selfRefreshing()) return;
    loadAndRender(true);
  });
}
function startLiveStream(pair) {
  if (stopWs) { stopWs(); stopWs = null; }
  startKlineAutoRefresh(pair, state.tf);
  state.wsConnected = false;
  stopWs = connectLivePriceStream(pair, (tick) => {
    if (tick.pair !== state.pair) return;
    state.wsConnected = true;
    const coin = getCoinByPair(state.pair);
    coin.price = tick.price;
    if (tick.change != null) coin.change = tick.change;
    if (Number.isFinite(tick.high) && tick.high > 0) coin.high24h = tick.high;
    if (Number.isFinite(tick.low) && tick.low > 0) coin.low24h = tick.low;

    // Update live price in DOM without re-rendering page
    document.querySelectorAll('[data-live-price="1"]').forEach(el => {
      const prefix = el.dataset.prefix || '';
      el.textContent = `${prefix}${formatPrice(tick.price)}`;
    });
    if (tick.change != null) paintChange(tick.change);
    checkPriceAlerts(tick.pair, tick.price);
  });
}

function openDrawer() {
  renderDrawer();
  drawerEl.classList.add('open');
  backdropEl.classList.remove('hidden');
}

// Bell: the price alert box lives on Home
function showAlertSection() {
  const el = document.getElementById('acc-alerts');
  if (!el) return;
  el.open = true;
  el.scrollIntoView({ block: 'center' });
}
function openAlerts() {
  openSection('alerts');
  if (state.route === 'home') { showAlertSection(); return; }
  state.showAlerts = true;
  navigate('home');
}

// Small 24h lines in the Home coin list: real 1H closes, kept 10 minutes
const sparkCache = new Map();
async function paintSparks() {
  const pairs = [...new Set([...appEl.querySelectorAll('[data-spark]')].map(el => el.dataset.spark))];
  const paint = (pair) => {
    const svg = sparkSvg(sparkCache.get(pair)?.closes);
    if (svg && state.route === 'home') appEl.querySelectorAll(`[data-spark="${pair}"]`).forEach(el => { el.innerHTML = svg; });
  };
  pairs.forEach(paint);
  const todo = pairs.filter(p => !(sparkCache.get(p)?.until > Date.now()));
  todo.forEach(p => sparkCache.set(p, { closes: sparkCache.get(p)?.closes, until: Date.now() + 60000 }));
  await Promise.all([0, 1, 2].map(async () => {
    for (let p = todo.shift(); p; p = todo.shift()) {
      try {
        const r = await fetchCandles(p, '1H', 25);
        if (r.isLive && !r.isStale) { sparkCache.set(p, { closes: r.candles.slice(-25).map(c => c.close), until: Date.now() + 600000 }); paint(p); }
      } catch (_) { /* the row simply has no line */ }
    }
  }));
}

function closeDrawer() {
  drawerEl.classList.remove('open');
  backdropEl.classList.add('hidden');
}

drawerCloseBtn.addEventListener('click', closeDrawer);
backdropEl.addEventListener('click', closeDrawer);

const themeToggleBtn = document.getElementById('theme-toggle');
const themeToggleLabel = document.getElementById('theme-toggle-label');
function applyTheme(dark) {
  document.body.classList.toggle('dark', dark);
  if (themeToggleLabel) themeToggleLabel.textContent = dark ? 'Dark ☾' : 'Light ☀';
  lsSet('ca_theme', dark ? 'dark' : 'light');
}
applyTheme(lsGet('ca_theme') === 'dark');
if (themeToggleBtn) {
  themeToggleBtn.addEventListener('click', () => {
    applyTheme(!document.body.classList.contains('dark'));
    if (state.candles.length) renderCurrentView();
  });
}

const navEl = document.getElementById('bottom-nav');
mountNav(navEl, (id) => {
  if (id === 'menu') { openDrawer(); return; }
  closeDrawer();
  navigate(id === 'chart' ? 'chart-analysis' : id);
});

function renderDrawer() {
  const coin = getCoinByPair(state.pair);
  drawerPreviewEl.innerHTML = `
    <div style="display:flex;align-items:center;gap:9px;">
      ${coinLogoHtml(coin.base)}
      <div>
        <div style="font-size:13.5px;font-weight:700;">${escapeHtml(coin.base)}/USDT</div>
        <div style="font-size:11px;color:var(--text-muted);">${escapeHtml(coin.name)}</div>
      </div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:13px;font-weight:700;">${formatPrice(coin.price)}</div>
      <div style="font-size:11px;font-weight:700;" class="${coin.change >= 0 ? 'up' : 'down'}">${formatPct(coin.change)}</div>
    </div>
  `;

  let html = '';
  let lastCat = '';
  for (const m of MENU_ITEMS) {
    if (m.cat !== lastCat && m.id !== 'home') {
      html += `<div class="drawer-section-label">${escapeHtml(m.cat)}</div>`;
      lastCat = m.cat;
    }
    html += `
      <button class="drawer-link ${state.route === m.id ? 'active' : ''}" data-drawer-route="${escapeHtml(m.id)}">
        <span class="drawer-link-num">${escapeHtml(m.num)}</span>
        <span>${escapeHtml(m.short)}</span>
      </button>
    `;
  }
  drawerNavEl.innerHTML = html;

  drawerNavEl.querySelectorAll('[data-drawer-route]').forEach(btn => {
    btn.addEventListener('click', () => {
      navigate(btn.dataset.drawerRoute);
      closeDrawer();
    });
  });
}

function parseHashRoute() {
  const raw = (location.hash || '#home').replace(/^#\/?/, '').split('?')[0].trim();
  return MENU_ITEMS.some(m => m.id === raw) ? raw : 'home';
}

function navigate(routeId, opts = {}) {
  if (!MENU_ITEMS.some(m => m.id === routeId)) routeId = 'home';
  state.route = routeId;
  paintNav(navEl, routeId);
  state.layersOpen = false;
  state.mtfRecordNext = routeId === 'mtf' || !!opts.record;
  const target = routeId === 'mtf' ? mtfHash() : `#${routeId}`;
  if (location.hash !== target) {
    // a new page is a new step, so the phone's Back button returns to the page before instead of leaving the app
    history.pushState(null, '', target);
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
  loadAndRender();
}

async function selectCoin(pair) {
  state.pair = pair;
  state.chartZoom = 48;
  state.chartPan = 0;
  state.pageViews = {};
  lsSet('ca_pair', pair);
  startLiveStream(pair);
  if (state.route === 'mtf') { state.mtfRecordNext = true; syncMtfHash(); }
  await loadAndRender();
}

// Chart Analysis > Saved analyses: open another coin / timeframe with its drawings
async function openSavedAnalysis({ pair, tf }) {
  if (!PAIR_RE.test(String(pair || '')) || !['1m', '5m', '15m', '1H', '4H', '1D', '1W'].includes(tf)) return;
  state.caTf = tf;
  lsSet('ca_ca_tf', tf);
  if (pair !== state.pair) await selectCoin(pair);
  else await loadAndRender();
}

window.addEventListener('of-pick', (e) => { if (PAIR_RE.test(e.detail)) selectCoin(e.detail); });

async function selectOrderFlowTf(tf) {
  if (!OF_TFS.includes(tf) || tf === state.ofTf) return;
  state.ofTf = tf;
  lsSet('ca_of_tf', tf);
  markTf('data-of-tf', tf);
  await loadAndRender();
}

async function selectTimeframe(tf) {
  if (!MAIN_TFS.includes(tf)) return;
  state.tf = tf;
  startKlineAutoRefresh(state.pair, tf);
  state.chartPan = 0;
  state.pageViews = {};
  lsSet('ca_tf', tf);
  markTf('data-tf', tf);
  await loadAndRender();
}

let scanSeq = 0;
async function scanCoin(c, tf) {
  const res = await fetchCandles(c.pair, tf, 600);
  if (!res.isLive || res.isStale || !res.candles.length) return null;   // simulated / old candles are never scanned
  // Same higher / lower timeframe context as the SMC page: without it the trend check fails and no setup can ever show.
  const ctx = await Promise.all(MAIN_TFS.map(t => (t === tf ? res : fetchCandles(c.pair, t, 90))));
  const mtfMap = Object.fromEntries(MAIN_TFS.map((t, i) => [t, ctx[i].isLive && !ctx[i].isStale ? ctx[i].candles : null]));
  const rsi = analyzeRSI(res.candles);
  const ma = analyzeMA(res.candles);
  const bb = analyzeBollinger(res.candles);

  let tag = 'Neutral';
  let tagType = 'gray';
  if (rsi.current <= 30) { tag = 'RSI Oversold'; tagType = 'green'; }
  else if (rsi.current >= 70) { tag = 'RSI Overbought'; tagType = 'red'; }
  else if (bb.badgeType === 'purple') { tag = 'BB Squeeze'; tagType = 'purple'; }
  else if (rsi.divergence) { tag = `${rsi.divergence.type} Div`; tagType = rsi.divergence.type === 'Bullish' ? 'green' : 'red'; }
  else if (ma.trendType === 'green') { tag = 'Uptrend'; tagType = 'green'; }
  else if (ma.trendType === 'red') { tag = 'Downtrend'; tagType = 'red'; }

  const smcRes = analyzeSMC(res.candles, mtfMap, res.dataQuality);
  const st = smcRes && smcRes.setup ? smcRes.setup : null;
  const smcTag = st && st.direction && st.direction !== 'NONE' && st.status !== 'NO TRADE'
    ? `${st.direction} · ${st.status.replace('ENTRY ', '').replace('SETUP ', '')}`
    : tag;
  const smcType = st && st.status === 'ENTRY CONFIRMED' ? 'green' : (st && st.status === 'WAITING FOR ENTRY' ? 'blue' : tagType);
  const cachedT = getTrust(c.pair, tf);
  return {
    pair: c.pair,
    base: c.base,
    price: res.livePrice || c.price,
    rsi: rsi.current,
    trendType: ma.trendType,
    trendLabel: ma.trendType === 'green' ? 'Bullish' : (ma.trendType === 'red' ? 'Bearish' : 'Mixed'),
    tag,
    tagType,
    smcTag,
    smcType,
    grade: cachedT ? cachedT.grade : '—',
    gradeType: cachedT ? cachedT.tone : 'gray'
  };
}
const keepScroll = (fn) => { const y = window.scrollY; fn(); window.scrollTo({ top: y, behavior: 'instant' }); };
const loadBook = () => loadResults(() => { if (state.route === 'results' && !userIsTyping()) keepScroll(renderCurrentView); });
const scanSetups = () => runSetupScan(() => { if (state.route === 'scanner' && !userIsTyping()) keepScroll(renderCurrentView); });
setInterval(() => { if (state.route === 'scanner' && !document.hidden && !scan.loading && Date.now() - scan.at > 180000) scanSetups(); }, 30000);

async function runMarketScanner() {
  const seq = ++scanSeq;          // a newer scan (other timeframe / Rescan) drops this one
  const tf = state.tf;
  const coins = getTopCoins('hot', 12);
  state.scannerState = { loading: true, rows: [], tf, done: 0, total: coins.length };
  keepScroll(renderCurrentView);

  const rows = new Array(coins.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < coins.length && seq === scanSeq) {
      const i = next++;
      try { rows[i] = await within(scanCoin(coins[i], tf), 15000); } catch (_) { rows[i] = null; }
      if (seq !== scanSeq) return;
      state.scannerState.done++;
      const el = document.querySelector('[data-tech-done]');
      if (el) el.textContent = `Coins ${state.scannerState.done}/${coins.length}`;
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (seq !== scanSeq) return;

  state.scannerState = { loading: false, rows: rows.filter(Boolean), tf };
  if (state.route === 'scanner') keepScroll(renderCurrentView);
}

// ---- Multi-Timeframe Bias: selection, history, deep links ----
const MTF_HIST_KEY = 'ca_mtf_hist';
function initMtfSelection() {
  const saved = normalizeTfs(loadJsonLS('ca_mtf_tfs', null));
  state.mtfTfs = saved.length >= MTF_MIN_SELECT ? saved : [...MTF_DEFAULT_TFS];
  state.mtfPending = [...state.mtfTfs];
  const f = lsGet('ca_mtf_focus');
  state.mtfFocus = MTF_ALL_TFS.includes(f) ? f : null;
  const en = lsGet('ca_mtf_entry');
  state.mtfEntry = MTF_ALL_TFS.includes(en) ? en : null;
  const h = loadJsonLS(MTF_HIST_KEY, []);
  state.mtfHistory = Array.isArray(h) ? h.filter(x => x && Number.isFinite(x.t)).slice(0, 30) : [];
}
function resolveMtfFocus(tfs) {
  if (state.mtfFocus && tfs.includes(state.mtfFocus)) return state.mtfFocus;
  return tfs.includes('1H') ? '1H' : tfs[Math.floor(tfs.length / 2)];
}
// Entry timeframe of the Smart Entry: the person's choice when it is still selected, else the shortest selected timeframe.
function resolveMtfEntry(tfs) {
  if (state.mtfEntry && tfs.includes(state.mtfEntry)) return state.mtfEntry;
  return [...tfs].sort((a, b) => tfMinutesOf(a) - tfMinutesOf(b))[0];
}
function saveMtfSelection() {
  lsSet('ca_mtf_tfs', JSON.stringify(state.mtfTfs));
  if (state.mtfFocus) lsSet('ca_mtf_focus', state.mtfFocus);
}
function mtfHash() { return buildMtfHash(state.pair, state.mtfTfs, resolveMtfFocus(state.mtfTfs)); }
function syncMtfHash() {
  if (state.route !== 'mtf') return;
  const h = mtfHash();
  if (location.hash !== h) history.replaceState(null, '', h);
}
// Apply #mtf?pair=..&tf=..&focus=.. . Returns true when something changed.
function applyMtfHashParams() {
  const q = parseMtfHash(location.hash);
  if (!q) return false;
  let changed = false;
  if (q.pair && q.pair !== state.pair) {
    state.pair = q.pair; lsSet('ca_pair', q.pair); startLiveStream(q.pair); changed = true;
  }
  if (q.tfs && !sameTfs(q.tfs, state.mtfTfs)) {
    state.mtfWant = q.tfs; state.mtfTfs = q.tfs; state.mtfPending = [...q.tfs]; changed = true;
  }
  if (q.focus && q.focus !== state.mtfFocus) { state.mtfFocus = q.focus; changed = true; }
  if (changed) saveMtfSelection();
  return changed;
}
// Open the MTF page for a coin with a timeframe picked elsewhere (home / scanner). The timeframe is added to the
// selection when it is missing and becomes the chart / insights timeframe.
function openMTF(pair, tf) {
  if (PAIR_RE.test(String(pair || ''))) {
    state.pair = pair; lsSet('ca_pair', pair); startLiveStream(pair);
  }
  const next = withTimeframe(state.mtfTfs, tf);
  if (next.length >= MTF_MIN_SELECT) { state.mtfTfs = next; state.mtfPending = [...next]; }
  if (MTF_ALL_TFS.includes(tf)) { state.mtfFocus = tf; state.mtfWant = [tf]; }
  saveMtfSelection();
  navigate('mtf', { record: true });
}
function recordMtfHistory(summary) {
  const coin = getCoinByPair(state.pair);
  const entry = {
    t: Date.now(), pair: state.pair, base: coin.base, tfs: [...state.mtfTfs], method: state.mtfMethod,
    dir: summary.reliable ? summary.direction : 'Unavailable', conf: summary.confidence
  };
  const prev = state.mtfHistory[0];
  // Same result as the previous entry within one minute is not worth another row.
  if (prev && prev.pair === entry.pair && prev.dir === entry.dir && prev.conf === entry.conf && sameTfs(prev.tfs, entry.tfs) && entry.t - prev.t < 60000) return;
  state.mtfHistory = [entry, ...state.mtfHistory].slice(0, 30);
  lsSet(MTF_HIST_KEY, JSON.stringify(state.mtfHistory));
}

// ---- Forecast forward-test log (update 10) ----
const FC_LOG_KEY = 'ca_fc_log_v1';
const FC_ALERTED_KEY = 'ca_fc_alerted_v1';
function loadFcLog() {
  try { const v = JSON.parse(lsGet(FC_LOG_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; }
}

// Builds what the forecast needs besides candles (funding, BTC trend, live record), writes down this round of forecasts,
// checks the old ones against the candles that came after them, and sends a Telegram message for a NEW high-quality plan
// when the person switched that on.
function prepareForecastContext(pair, tfs, tfData, futures, btcRes, isAlt) {
  let log = resolveAll(loadFcLog(), pair, tfData);
  const ctx = {
    futures: futures && futures.ok ? futures : null,
    btcDir: btcRes && btcRes.isLive && !btcRes.isStale ? btcTrendOf(btcRes.candles) : 0,
    isAlt,
    theories: lsGet('ca_fc_theory') !== '0',
    eventNear: eventNear(),
    logStats: logStatsByTf(log, pair, tfs)
  };
  try {
    const fc = buildMTFForecast(tfData, tfs, resolveMtfFocus(tfs), undefined, ctx);
    const entries = (fc.perTf || []).filter(r => r.ok).map(r => makeLogEntry({ pair, tf: r.tf, row: r, tfMs: TF_MS[r.tf] }));
    log = upsertLog(log, entries);
    lsSet(FC_LOG_KEY, JSON.stringify(log));
    ctx.logStats = logStatsByTf(log, pair, tfs);
    if (lsGet('ca_fc_tg') === '1') {
      if (state.tgEnv === null) askTelegram();      // known at the next refresh
      let alerted = [];
      try { alerted = JSON.parse(lsGet(FC_ALERTED_KEY) || '[]'); } catch (_) { alerted = []; }
      const rowsFc = fc.perTf || [];
      for (const r of rowsFc) {
        const e = r.ok ? makeLogEntry({ pair, tf: r.tf, row: r, tfMs: TF_MS[r.tf] }) : null;
        const txt = e ? formatForecastAlert(pair, r) : null;
        if (!txt || alerted.includes(e.id)) continue;
        const tgTok = lsGet('ca_tg_token'), tgChat = lsGet('ca_tg_chat');
        if ((tgTok && tgChat) || state.tgEnv) {
          sendTelegramAlert(tgTok, tgChat, `🎯 <b>CryptoAnlais Forecast</b>\n${txt.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}`);
          alerted.push(e.id);
        }
      }
      // One alert per coin + timeframe + direction every 6 hours when the BUY / SELL signal passes EVERY gate.
      const sg = fc.overall && fc.overall.signal;
      if (sg && sg.plan && (sg.action === 'BUY' || sg.action === 'SELL')) {
        const sid = `sig:${pair}:${sg.tf}:${sg.action}:${Math.floor(Date.now() / (6 * 3600 * 1000))}`;
        const tTok = lsGet('ca_tg_token'), tChat = lsGet('ca_tg_chat');
        if (!alerted.includes(sid) && ((tTok && tChat) || state.tgEnv)) {
          const f = (v) => (Number.isFinite(v) ? formatPrice(v) : '—');
          const pl = sg.plan, up = Math.round(fc.overall.upProb * 100);
          const msg = [
            `${pair} · ${sg.action === 'BUY' ? '▲ BUY' : '▼ SELL'} signal (${sg.tf}) · grade ${sg.grade}`,
            `Entry (LIMIT): ${f(pl.entryLow)} - ${f(pl.entryHigh)}`,
            `Stop Loss: ${f(pl.stopLoss)} (${pl.slPct}%)`,
            `TP1: ${f(pl.tp1)} (RR 1:${pl.rr1})${Number.isFinite(pl.tp2) ? ` | TP2: ${f(pl.tp2)}` : ''}`,
            `Up ${up}% / Down ${100 - up}% · gates ${sg.gates.filter(g => g.ok).length}/${sg.gates.length} සමත්`,
            'Probability estimate, not a guarantee. Use a Stop Loss.'
          ].join('\n');
          sendTelegramAlert(tTok, tChat, `🎯 <b>CryptoAnlais Signal</b>\n${msg.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}`);
          alerted.push(sid);
        }
      }
      lsSet(FC_ALERTED_KEY, JSON.stringify(alerted.slice(-100)));
    }
  } catch (_) { /* the forecast still works without the log */ }
  return ctx;
}

// v2.33: scan the hottest coins (most traded, biggest movers) with the Smart Entry stages on the SAME timeframes and
// the same entry timeframe the person chose. Matches are shown 5 at a time. Runs in the background.
// v2.54.0: the scan pool is selectable. 40 = the old default (24h volume above 20M USDT); larger pools lower the volume floor so far more coins are checked.
const ALIGN_POOLS = { 40: 20_000_000, 100: 5_000_000, 250: 1_000_000, 500: 300_000 };
const ALIGN_TTL = 5 * 60 * 1000;
function alignPool() { const n = Number(lsGet('ca_align_pool')); return ALIGN_POOLS[n] ? n : 40; }
function alignKey() { return `${state.mtfTfs.join(',')}|${resolveMtfEntry(state.mtfTfs)}|${alignPool()}`; }
async function runAlignScan(force = false) {
  const tfs = [...state.mtfTfs];
  const entryTf = resolveMtfEntry(tfs);
  const key = alignKey();
  const cur = state.alignScan;
  if (cur && cur.loading && cur.key === key) return;
  if (!force && cur && cur.key === key && !cur.loading && Date.now() - cur.loadedAt < ALIGN_TTL) return;
  const hotScore = (c) => Math.abs(c.change || 0) * Math.log10((c.vol || 1) + 1);
  const pool = alignPool();
  const coins = getTopCoins('hot', pool, ALIGN_POOLS[pool]).map(c => ({ pair: c.pair, base: c.base, change: c.change, vol: c.vol, hot: hotScore(c) }));
  const keep = cur && cur.key === key ? { filter: cur.filter, shown: cur.shown } : {};
  state.alignScan = { loading: true, rows: [], done: 0, total: coins.length, pool, key, loadedAt: Date.now(), filter: keep.filter || 'all', shown: keep.shown || 5 };
  if (state.route === 'mtf') renderCurrentView();
  const stillValid = () => state.alignScan && state.alignScan.key === key && alignKey() === key;
  let lastPaint = 0;
  const out = await scanHotCoins({
    coins, tfs, entryTf, fetchFn: fetchCandles, concurrency: 3, shouldStop: () => !stillValid(),
    onProgress: (p) => {
      if (!stillValid()) return;
      state.alignScan = { ...state.alignScan, done: p.done, rows: p.found };
      const el = state.route === 'mtf' ? document.querySelector('[data-align-status="1"]') : null;
      if (el) el.textContent = `Scanning ${p.done}/${p.total} coins… ${p.found.length} match so far`;
      // paint the first matches as soon as they exist, without stealing focus from the search box
      if (state.route === 'mtf' && p.found.length && Date.now() - lastPaint > 4000 && !document.activeElement?.matches('[data-coin-search="1"]')) { lastPaint = Date.now(); renderCurrentView(); }
    }
  });
  if (!stillValid()) return;
  state.alignScan = { ...state.alignScan, loading: false, rows: out.rows, failed: out.failed, done: out.scanned, total: out.total, loadedAt: Date.now() };
  if (state.route === 'mtf' && !document.activeElement?.matches('[data-coin-search="1"]')) renderCurrentView();
}

async function loadMTF({ record = false } = {}) {
  const token = ++state.mtfReq;
  const pair = state.pair;
  const tfs = [...state.mtfTfs];
  // Show the loading card only when there is nothing for THIS coin and these timeframes yet; otherwise keep the old data while refreshing.
  if (!state.mtfData || state.mtfData.pair !== pair || !sameTfs(state.mtfData.tfs, tfs)) {
    state.mtfData = null;
    renderCurrentView();
  }
  // 500 candles (not 250): more past signals = a track record that can actually be trusted.
  const isAlt = pair !== 'BTCUSDT';
  const [results, futures, btcRes] = await Promise.all([
    Promise.all(tfs.map(tf => fetchCandles(pair, tf, 500))),
    fetchFuturesMetrics(pair).catch(() => null),
    isAlt ? fetchCandles('BTCUSDT', '4H', 250).catch(() => null) : Promise.resolve(null)
  ]);
  if (token !== state.mtfReq || state.route !== 'mtf' || pair !== state.pair || !sameTfs(tfs, state.mtfTfs)) return;
  const tfData = {};
  tfs.forEach((tf, i) => { tfData[tf] = results[i]; });
  const ctx = prepareForecastContext(pair, tfs, tfData, futures, btcRes, isAlt);
  state.mtfData = { pair, tfs, tfData, ctx, matrix: buildMTFMatrix(tfData, Date.now(), tfs), loadedAt: Date.now() };
  const liveRes = results.find(r => r && r.isLive && r.livePrice > 0);
  if (liveRes) getCoinByPair(pair).price = liveRes.livePrice;
  if (record) recordMtfHistory(summarizeMTF(state.mtfData.matrix, state.mtfMethod));
  syncMtfHash();
  renderCurrentView();
  runAlignScan();   // background: does not block the page
}

// Each call gets a sequence number; a slower, older response must never overwrite a newer pair/timeframe/route.
let loadSeq = 0;
let newsLoading = false;
const NEWS_MAX_AGE_MS = 10 * 60 * 1000, NEWS_RETRY_MS = 60 * 1000;
async function refreshHomeNews() {
  const n = state.newsState;
  if (newsLoading || (n.loaded && Date.now() - n.at < (n.ok ? NEWS_MAX_AGE_MS : NEWS_RETRY_MS))) return;
  newsLoading = true;
  try {
    const res = await fetchCryptoNews();
    // a failed refresh keeps the headlines that are already on screen
    state.newsState = res.ok || !n.ok ? { ...res, loaded: true, at: Date.now() } : { ...n, at: Date.now() - NEWS_MAX_AGE_MS + NEWS_RETRY_MS };
  } catch (_) {
    if (!n.ok) state.newsState = { ok: false, items: [], error: 'News load වුණේ නැහැ.', loaded: true, at: Date.now() };
  } finally { newsLoading = false; }
  if (state.route === 'home' && state.candles.length && !userIsTyping()) renderCurrentView();
}
// Every coin / timeframe tap answers at once: a thin moving line on top while the data is on its way.
let loadingTimer = null;
async function loadAndRender(background = false) {
  if (!background) { clearTimeout(loadingTimer); loadingTimer = setTimeout(() => document.body.classList.add('is-loading'), 200); }
  const mine = loadSeq + 1;
  try { await loadPage(); }
  finally { if (mine === loadSeq) { clearTimeout(loadingTimer); document.body.classList.remove('is-loading'); } }
}
const markTf = (attr, tf) => appEl.querySelectorAll(`[${attr}]`).forEach(b => b.classList.toggle('active', b.getAttribute(attr) === tf));

async function loadPage() {
  const seq = ++loadSeq;
  if (state.route === 'mtf') {
    renderCurrentView();
    return;
  }
  if (state.route === 'learn') { renderCurrentView(); return; }      // plain reading: no live data
  if (state.route === 'results') {
    if (Date.now() - book.at > 600000) loadBook(); else renderCurrentView();
    return;
  }
  if (M5[state.route] && !M5[state.route].coin) { renderCurrentView(); return; }      // these load the whole market themselves
  if (state.route === 'scanner') {
    if (!scan.loading && Date.now() - scan.at > 120000) scanSetups();
    if (state.scannerState.tf !== state.tf || (!state.scannerState.rows.length && !state.scannerState.loading)) {
      runMarketScanner();
    } else {
      renderCurrentView();
    }
    return;
  }

  const coin = getCoinByPair(state.pair);
  const activeTf = state.route === 'chart-analysis' ? state.caTf : (state.route === 'theory-orderflow' ? state.ofTf : state.tf);
  const reqPair = state.pair;
  const klineRes = await fetchCandles(state.pair, activeTf, ['backtest', 'ma', 'chart-analysis'].includes(state.route) ? 1000 : (['home', 'ai', 'theory-dow', 'harmonic', 'divergence'].includes(state.route) ? 600 : 250));      // EMA200 needs a long run-up to match other charts
  if (seq !== loadSeq || reqPair !== state.pair) return;
  state.candles = state.route === 'chart-analysis' ? klineRes.candles.slice(-300) : klineRes.candles;
  state.warmup = state.route === 'chart-analysis' ? klineRes.candles.slice(0, -300) : [];
  state.liveCandle = klineRes.isLive && !klineRes.isStale ? klineRes.liveCandle || null : null;
  state.isLive = klineRes.isLive;
  state.isStale = !!klineRes.isStale;
  state.dataSource = klineRes.dataSource || 'unknown';
  setFootSource(sourceName(state.dataSource));
  state.dataQuality = klineRes.dataQuality || { isLive: state.isLive, isStale: state.isStale, valid: state.isLive && !state.isStale };
  if (klineRes.livePrice > 0) coin.price = klineRes.livePrice;

  if (state.route === 'home') refreshHomeNews();   // not awaited: slow news sources must not hold the page back

  if (state.route === 'smc' || state.route === 'home' || state.route === 'ai') {
    const tfs = ['1D', '4H', '1H', '15m', '5m'];
    const [results, futRes, btcRes] = await Promise.all([
      Promise.all(tfs.map(tf => (tf === state.tf ? Promise.resolve(klineRes) : fetchCandles(state.pair, tf, 90)))),
      fetchFuturesMetrics(state.pair),
      state.pair !== 'BTCUSDT' ? fetchCandles('BTCUSDT', state.tf, 60) : Promise.resolve(null)
    ]);
    if (seq !== loadSeq || reqPair !== state.pair) return;
    state.mtf = {
      '1D': results[0].isLive && !results[0].isStale ? results[0].candles : null,
      '4H': results[1].isLive && !results[1].isStale ? results[1].candles : null,
      '1H': results[2].isLive && !results[2].isStale ? results[2].candles : null,
      '15m': results[3].isLive && !results[3].isStale ? results[3].candles : null,
      '5m': results[4].isLive && !results[4].isStale ? results[4].candles : null
    };
    state.futures = futRes && futRes.ok ? futRes : null;
    state.btcCorr = (btcRes && btcRes.isLive && btcRes.candles) ? computeBTCCorrelation(state.candles, btcRes.candles) : null;
  }

  if (state.route === 'backtest') {
    const [d1Res, h4Res] = await Promise.all([
      fetchCandles(state.pair, '1D', 300),
      fetchCandles(state.pair, '4H', 500)
    ]);
    if (seq !== loadSeq || reqPair !== state.pair) return;
    state.btHtf = {
      '1D': d1Res.isLive && !d1Res.isStale ? d1Res.candles : null,
      '4H': h4Res.isLive && !h4Res.isStale ? h4Res.candles : null
    };
  }

  renderCurrentView();
}

const rcInputs = { planKey: '' };
function bindRiskCalculator() {
  const balEl = document.getElementById('rc-balance');
  const riskEl = document.getElementById('rc-risk');
  const levEl = document.getElementById('rc-lev');
  const dailyEl = document.getElementById('rc-daily');
  const entryEl = document.getElementById('rc-entry');
  const slEl = document.getElementById('rc-sl');
  if (!balEl || !riskEl || !entryEl || !slEl) return;

  const update = () => {
    const bal = parseFloat(balEl.value) || 0;
    const riskPct = parseFloat(riskEl.value) || 0;
    const lev = Math.max(1, Math.min(125, parseFloat(levEl?.value) || 1));
    const dailyPct = parseFloat(dailyEl?.value) || 3;
    const entry = parseFloat(entryEl.value) || 0;
    const sl = parseFloat(slEl.value) || 0;
    const valid = entry > 0 && sl > 0 && sl !== entry;   // no stop = no position size
    const size = valid ? positionSize({ balance: bal, riskPct, entry, sl, leverage: lev }) : { ok: false };   // same maths as the calculator on the other pages
    const riskUsd = size.ok ? size.riskUsd : bal * (riskPct / 100);
    const dailyUsd = bal * (dailyPct / 100);
    const dist = valid ? Math.abs(entry - sl) : 0;
    const distPct = entry > 0 ? (dist / entry) * 100 : 0;
    const qty = size.ok ? size.qty : 0, posUsd = size.ok ? size.notional : 0, marginUsd = size.ok ? size.margin : 0;

    const rEl = document.getElementById('rc-risk-usd');
    const pEl = document.getElementById('rc-pos-usd');
    const qEl = document.getElementById('rc-qty');
    const sEl = document.getElementById('rc-sl-pct');
    if (rEl) rEl.textContent = `$${riskUsd.toFixed(2)} / $${dailyUsd.toFixed(0)}`;
    if (pEl) pEl.textContent = posUsd > 0 ? `$${posUsd.toFixed(0)} (M: $${marginUsd.toFixed(0)})` : '—';
    if (qEl) qEl.textContent = qty > 0 ? (qty >= 1 ? qty.toFixed(4) : qty.toPrecision(4)) : '—';
    if (sEl) sEl.textContent = distPct > 0 ? `${size.ok ? formatPrice(Math.max(0, size.liqPrice)) : '—'} (${distPct.toFixed(2)}%)${size.liqBeforeStop ? ' ⚠' : ''}` : '—';
  };
  // What the person typed survives the automatic page refresh. Entry / SL only for this coin + timeframe.
  const planKey = `${state.pair}|${state.tf}`;
  if (rcInputs.planKey !== planKey) { rcInputs.planKey = planKey; delete rcInputs['rc-entry']; delete rcInputs['rc-sl']; }
  [balEl, riskEl, levEl, dailyEl, entryEl, slEl].filter(Boolean).forEach(el => {
    if (rcInputs[el.id] != null) el.value = rcInputs[el.id];
    el.addEventListener('input', () => { rcInputs[el.id] = el.value; update(); });
  });
  update();
}

// ---- Signal trust cache: backtest grades are stored so the SMC page can show them ----
const TRUST_KEY = 'ca_trust_v1';
const TRUST_MAX_AGE_MS = 24 * 3600 * 1000;
const trustCache = (() => { const v = loadJsonLS(TRUST_KEY, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; })();
function trustId(pair, tf) { return `${pair}|${tf}`; }
function saveTrust(pair, tf, summary) {
  trustCache[trustId(pair, tf)] = summary;
  const keys = Object.keys(trustCache);
  if (keys.length > 40) {
    keys.sort((x, y) => (trustCache[x].at || 0) - (trustCache[y].at || 0)).slice(0, keys.length - 40).forEach(k => delete trustCache[k]);
  }
  lsSet(TRUST_KEY, JSON.stringify(trustCache));
}
function getTrust(pair, tf) {
  const t = trustCache[trustId(pair, tf)];
  return t && Date.now() - (t.at || 0) <= TRUST_MAX_AGE_MS ? t : null;
}

// Image fallbacks without inline handlers (lets the CSP drop 'unsafe-inline' for scripts).
document.addEventListener('error', (e) => {
  const t = e.target;
  if (!(t instanceof HTMLImageElement)) return;
  if (t.classList.contains('news-thumb')) { t.style.display = 'none'; return; }
  if (t.dataset.fb1 === undefined) return;
  const step = Number(t.dataset.s || 0);
  const next = [t.dataset.fb1, t.dataset.fb2, t.dataset.fb3][step];
  if (next) { t.dataset.s = String(step + 1); t.src = next; }
}, true);

// Chart-only PNG: the MTF canvas on the page background with a small title and footer.
function buildChartImageBlob(srcCanvas, title) {
  const scale = srcCanvas.clientWidth ? srcCanvas.width / srcCanvas.clientWidth : 1;
  const headH = Math.round(34 * scale), footH = Math.round(22 * scale);
  const out = document.createElement('canvas');
  out.width = srcCanvas.width;
  out.height = srcCanvas.height + headH + footH;
  const ctx = out.getContext('2d');
  let bg = '#ffffff';
  try {
    for (let el = srcCanvas.parentElement; el; el = el.parentElement) {
      const c = getComputedStyle(el).backgroundColor;
      if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) { bg = c; break; }
    }
  } catch (_) {}
  let fg = '#111827';
  try { fg = getComputedStyle(document.body).color || fg; } catch (_) {}
  ctx.fillStyle = bg; ctx.fillRect(0, 0, out.width, out.height);
  ctx.fillStyle = fg; ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(14 * scale)}px Inter, sans-serif`;
  ctx.fillText(title, Math.round(10 * scale), Math.round(headH / 2));
  ctx.drawImage(srcCanvas, 0, headH);
  ctx.globalAlpha = 0.6;
  ctx.font = `600 ${Math.round(10 * scale)}px Inter, sans-serif`;
  const stamp = `CryptoAnlais Pro · ${new Date().toLocaleString()}`;
  ctx.fillText(stamp, Math.round(10 * scale), headH + srcCanvas.height + Math.round(footH / 2));
  ctx.globalAlpha = 1;
  return new Promise((resolve) => out.toBlob((b) => resolve(b), 'image/png'));
}

// every page except Order Flow (own live card) and the scanner gets the same tested trade card
function renderCurrentView() {
  renderRoute();
  if ((M5[state.route] && !M5[state.route].coin) || state.route === 'learn' || state.route === 'theory-orderflow' || state.route === 'scanner' || state.route === 'results' || (state.route === 'mtf' && appEl.querySelector('[data-tp-card]')?.dataset.tpCard === state.pair)) return;
  mountPlan(appEl, state.pair, () => state.redrawTheory?.());
}

function renderRoute() {
  state.redrawTheory = null;
  const coin = getCoinByPair(state.pair);
  const candles = state.candles;
  const meta = { isLive: state.isLive, isStale: state.isStale, dataSource: state.dataSource };

  setUiContext({ pair: state.pair, starred: state.watchlist.includes(state.pair) });
  paintNav(navEl, state.route);
  if (state.route !== 'chart-analysis') destroyChartAnalysis();
  if (state.route !== 'theory-orderflow') destroyOrderFlow(true);
  if (state.route !== 'mtf') document.body.classList.remove('mtf-fs-lock');
  appEl.classList.toggle('wide-mode', state.route === 'home' || state.route === 'scanner' || state.route === 'results' || state.route === 'mtf' || state.route === 'chart-analysis' || state.route === 'theory-orderflow');

  if (state.route === 'chart-analysis') {
    appEl.innerHTML = renderChartAnalysisPage({ coin, tf: state.caTf, ...meta });
    bindViewEvents();
    appEl.querySelectorAll('[data-ca-tf]').forEach(btn => btn.addEventListener('click', () => {
      const nextTf = btn.dataset.caTf;
      if (!nextTf || nextTf === state.caTf) return;
      state.caTf = nextTf;
      lsSet('ca_ca_tf', nextTf);
      loadAndRender();
    }));
    mountChartAnalysis({ pair: state.pair, tf: state.caTf, candles: state.candles, warmup: state.warmup, source: sourceName(state.dataSource), isLive: state.isLive && !state.isStale, showToast, onOpenAnalysis: openSavedAnalysis });
    return;
  }

  if (M5[state.route]) {
    appEl.innerHTML = shellHtml(state.route, { coin, tf: state.tf, ...meta });
    bindViewEvents();
    mountM5(appEl, state.route, {
      candles, tf: state.tf, isLive: state.isLive, pair: state.pair,
      onGo: navigate,
      onPick: (pair, tf) => { if (tf && tf !== state.tf) { state.tf = tf; lsSet('ca_tf', tf); } state.pair = pair; if (!M5[state.route].coin) navigate('supertrend'); selectCoin(pair); }
    });
    return;
  }

  if (state.route === 'theory-orderflow') {
    appEl.innerHTML = renderOrderFlowShell({ coin, ofTf: state.ofTf, ...meta });
    bindViewEvents();
    mountOrderFlow({ pair: state.pair, tf: state.ofTf, candles });
    return;
  }

  if (THEORY_ID_SET.has(state.route)) {
    const analysis = analyzeTheory(state.route, candles, state.dataQuality);
    let theoryFc = null;
    try { theoryFc = forecastTheory(state.route, state.tf, candles); } catch (_) { theoryFc = null; }
    appEl.innerHTML = renderTheoryPage({ coin, tf: state.tf, analysis, theoryFc, tested: METHOD_TEST[state.route], ...meta });
    bindViewEvents();
    const pair = state.pair, onPair = { pair, tf: state.tf, k: state.isLive && !state.isStale ? candles : null };
    const idea = ideaFor(document.getElementById('main-chart')?.closest('.chart-canvas-wrap'), () => onPair, () => state.redrawTheory?.());
    state.redrawTheory = () => requestAnimationFrame(() => {
      const canvas = document.getElementById('main-chart');
      if (canvas && analysis.ok && pair === state.pair) {
        const s = cachedPlan(pair)?.plan;      // the chart shows the levels of the trade card, not the method's own ones
        const drawn = renderTheoryChart(canvas, candles, { ...analysis, plan: s ? { signal: s.d > 0 ? 'LONG' : 'SHORT', entry: s.entry, sl: s.sl, tp1: s.tp, tp2: null } : { signal: 'WAIT' } }, theoryFc, idea());
        const ohlcEl = document.getElementById('ohlc-bar');
        if (ohlcEl) attachChartInspector(canvas, candles, 80, ohlcEl, 0, drawn && drawn.futureSlots ? drawn.futureSlots : 0);
      }
    });
    state.redrawTheory();
    return;
  }

  if (state.route === 'mtf') {
    if (mountMtfPro(appEl, state.pair, selectCoin, state.mtfWant)) bindViewEvents();
    state.mtfWant = null;
    return;
  }

  if (false) {
    const md = state.mtfData && state.mtfData.pair === state.pair ? state.mtfData : null;
    const focus = resolveMtfFocus(md ? md.tfs : state.mtfTfs);
    let report = null;
    let planSets = null;
    let forecast = null;
    let staged = null;
    if (md) {
      const summary = summarizeMTF(md.matrix, state.mtfMethod);
      report = buildFocusReport(md.tfData, focus, summary);
      planSets = buildAllMethodPlans(md.tfData, summary);
      try { forecast = buildMTFForecast(md.tfData, md.tfs, focus, undefined, { ...(md.ctx || {}), eventNear: eventNear(), livePrice: coin.price }); if (forecast && md.ctx) { forecast.live = md.ctx.logStats; forecast.tgOn = lsGet('ca_fc_tg') === '1'; forecast.theoriesOn = md.ctx.theories !== false; } } catch (_) { forecast = null; }
      if (forecast && forecast.ok && forecast.overall.signal) {
        const mk = `${state.pair}|${md.tfs.join(",")}`;
        const st = stabilizeSignal(forecast.overall.signal, state.signalMemo[mk]);
        forecast.overall.signal = st.sig; state.signalMemo[mk] = st.memo;
      }
      try { planSets.fc = buildForecastPlanSet(forecast, planSets.smc.biasUsable, planSets.smc.wantDir, md.tfs); } catch (_) { /* plan tab stays empty */ }
      try {
        const entryTf = resolveMtfEntry(md.tfs);
        const fcP = planSets.fc && Array.isArray(planSets.fc.plans) ? planSets.fc.plans.find(p => p.tf === entryTf) : null;
        staged = buildStaged(md.tfData, md.tfs, entryTf, { matrix: md.matrix, fcPlan: fcP, eventNear: eventNear(), forecastLean: forecast && forecast.ok ? forecast.overall.lean : null });
      } catch (_) { staged = null; }
    }
    appEl.innerHTML = renderMTFPage({
      coin, method: state.mtfMethod, matrix: md ? md.matrix : null, loading: !md, loadedAt: md ? md.loadedAt : null,
      tfs: state.mtfTfs, pending: state.mtfPending, focusTf: focus, report, planSets, planMethod: state.mtfPlanMethod, chartLayers: state.mtfLayers,
      history: state.mtfHistory, historyOpen: state.mtfHistoryOpen, forecast, aligned: state.alignScan,
      staged, entryTf: resolveMtfEntry(md ? md.tfs : state.mtfTfs), chartFs: state.mtfFs,
      coinsMeta: Object.fromEntries(coinCatalog.filter(c => c.live).map(c => [c.pair, { price: c.price, change: c.change }]))
    });
    bindViewEvents();
    document.body.classList.toggle('mtf-fs-lock', !!state.mtfFs);
    const mtfCanvas = document.getElementById('mtf-chart');
    if (mtfCanvas) {
      const fc = md && md.tfData[focus];
      if (report && report.ok && fc && fc.candles.length) {
        const overlay = buildChartOverlay(md.tfData, focus);
        const set = planSets && planSets[state.mtfPlanMethod];
        const plan = set && set.plans ? set.plans.find(x => x.tf === focus) : null;
        requestAnimationFrame(() => {
          const fcRow = forecast && forecast.ok ? (forecast.perTf.find(r => r.tf === focus && r.ok) || null) : null;
          const fcPlan = planSets && planSets.fc && planSets.fc.plans ? (planSets.fc.plans.find(x => x.tf === focus) || null) : null;
          const thList = [];
          for (const l of MTF_CHART_LAYERS) {
            if (l.group !== 'theory' || !state.mtfLayers[l.id]) continue;
            const tid = 'theory-' + l.id.slice(3);
            try { const a = analyzeTheory(tid, fc.candles.slice(-300), { isLive: true, isStale: false }); if (a && a.ok) thList.push({ id: tid, ok: true, bias: a.bias, plan: a.plan, overlay: a.overlay }); } catch (_) { /* that theory is skipped */ }
          }
          const mtfOhlc = document.getElementById('mtf-ohlc-bar');
          if (overlay) {
            // v2.35: the chart can be redrawn on its own (drag / pinch / crosshair) without rebuilding the whole page
            let geo = null;
            const sig = forecast && forecast.ok ? forecast.overall.signal : null;
            const draw = () => {
              const height = state.mtfFs ? Math.max(300, Math.min(900, window.innerHeight - 250)) : 330;
              geo = renderMTFChart(mtfCanvas, fc.candles, overlay, state.mtfLayers, plan, state.mtfZoom, state.mtfPan, fcRow, fcPlan, sig, thList, { height });
            };
            draw();
            attachMtfGestures(mtfCanvas, {
              getGeo: () => geo,
              getView: () => ({ zoom: state.mtfZoom, pan: state.mtfPan }),
              setView: (z, p2) => { const v = clampView(fc.candles.length, z, p2); state.mtfZoom = v.zoom; state.mtfPan = v.pan; return v; },
              redraw: draw,
              ohlcEl: mtfOhlc
            });
            // v2.35: time left until the newest candle closes
            if (state.mtfCdTimer) { clearInterval(state.mtfCdTimer); state.mtfCdTimer = null; }
            const lastC = fc.candles[fc.candles.length - 1];
            const tfMs = tfMinutesOf(focus) * 60000;
            const tick = () => {
              const el = document.getElementById('mtf-cd');
              if (!el) { clearInterval(state.mtfCdTimer); state.mtfCdTimer = null; return; }
              const t = candleCountdown(lastC.time, tfMs, Date.now());
              el.textContent = t ? `⏱ ${t}` : '';
            };
            tick();
            state.mtfCdTimer = setInterval(tick, 1000);
          } else {
            renderHomeChart(mtfCanvas, fc.candles, state.mtfZoom, state.mtfPan);
            if (mtfOhlc) attachChartInspector(mtfCanvas, fc.candles, state.mtfZoom, mtfOhlc, state.mtfPan);
          }
        });
      } else if (mtfCanvas.parentElement) {
        mtfCanvas.parentElement.style.display = 'none';
      }
    }
    return;
  }

  if (state.route === 'learn') {
    mountLearn(appEl, () => pageHeaderHtml('පාඩම්', 'LIVE'), bindViewEvents);
    return;
  }
  if (state.route === 'results') {
    appEl.innerHTML = renderResultsPage(pageHeaderHtml('Signal Results', 'LIVE'));
    bindViewEvents();
    bindResults(appEl);
    return;
  }
  if (state.route === 'scanner') {
    appEl.innerHTML = renderScannerPage({ tf: state.tf, scannerState: state.scannerState, ...meta });
    bindViewEvents();
    return;
  }
  if (state.route === 'backtest') {
    const bt = runBacktest(candles);
    const smcBt = runSMCBacktest(candles, { htfMap: state.btHtf });
    const rel = evaluateSignalReliability(smcBt, { isLive: state.isLive, isStale: state.isStale, htfApproximated: !smcBt.usedRealHtf });
    saveTrust(state.pair, state.tf, summarizeReliability(rel, { candles: candles.length }));
    appEl.innerHTML = renderBacktestPage({ coin, tf: state.tf, bt, smcBt, rel, ...meta });
    bindViewEvents();
    return;
  }

  if (state.route === 'ai') {
    const key = `${state.pair}|${state.tf}`;
    if (state.aiKey !== key) {   // another coin / timeframe: earlier answers no longer describe what is on screen
      state.aiKey = key;
      const fresh = createAIState();
      state.ai.explain = fresh.explain; state.ai.news = fresh.news; state.ai.plan = fresh.plan; state.ai.multi = fresh.multi; state.ai.chat = []; state.ai.asking = false;
    }
    appEl.innerHTML = renderAIFrame({ tf: state.tf, isLive: state.isLive, isStale: state.isStale, bodyHtml: renderAIPage({ coin, tf: state.tf, ai: state.ai }) });
    bindViewEvents();
    mountAI(appEl.querySelector('#ai-root'), state.ai, () => {
      const c = state.candles || [];
      const enough = c.length >= 60;
      const price = c.length ? c[c.length - 1].close : null;
      const confluence = enough ? analyzeConfluence(c, state.mtf, state.dataQuality) : null;
      const intelligence = enough ? runMarketIntelligence(c, state.mtf, state.dataQuality, state.newsState) : null;
      return { pair: state.pair, tf: state.tf, livePrice: getCoinByPair(state.pair).price, context: buildAIContext({ pair: state.pair, tf: state.tf, price, isLive: state.isLive, confluence, intelligence }) };
    });
    return;
  }

  if (!candles.length) return;

  let html = '';
  let drawFn = null;
  // Drawing only: the running candle is added at the right edge. All calculations keep to closed candles.
  const live = state.liveCandle && state.liveCandle.time > candles.at(-1).time ? state.liveCandle : null;
  const shown = live ? [...candles, live] : candles;
  const withLive = d => live ? { ...d, live: true, price: live.close, ...(d.recent ? { recent: [...d.recent, live] } : {}) } : d;
  let winTotal = shown.length;

  switch (state.route) {
    case 'home': {
      const confluence = analyzeConfluence(candles, state.mtf, state.dataQuality);
      const intelligence = runMarketIntelligence(candles, state.mtf, state.dataQuality, state.newsState);
      html = renderHomePage({
        coin, tf: state.tf, candles, ...meta,
        newsState: state.newsState,
        confluence,
        intelligence,
        watchlist: state.watchlist,
        alerts: state.alerts,
        wsConnected: state.wsConnected,
        topMode: state.topMode
      });
      drawFn = (cv) => renderHomeChart(cv, shown, state.chartZoom, state.chartPan);
      break;
    }
    case 'zones': {
      const data = analyzeZones(candles);
      html = renderZonesPage({ coin, tf: state.tf, data, layers: state.layers.zones, layersOpen: state.layersOpen, ...meta });
      drawFn = (cv) => renderZonesChart(cv, shown, withLive(data), state.layers.zones, getPageView());
      break;
    }
    case 'smc': {
      const data = analyzeSMC(candles, state.mtf, state.dataQuality);
      html = renderSMCPage({ coin, tf: state.tf, data, layers: state.layers.smc, layersOpen: state.layersOpen, kzTz: state.kzTz, trust: getTrust(state.pair, state.tf), ...meta });
      drawFn = (cv) => renderSMCChart(cv, shown, withLive(data), state.layers.smc, getPageView());
      break;
    }
    case 'patterns': {
      const data = analyzePatterns(candles);
      html = renderPatternsPage({ coin, tf: state.tf, data, layers: state.layers.patterns, layersOpen: state.layersOpen, ...meta });
      drawFn = (cv) => renderPatternsChart(cv, shown, withLive(data), state.layers.patterns, getPageView());
      break;
    }
    case 'ma': {
      const data = analyzeMA(candles);
      html = renderMAPage({ coin, tf: state.tf, data, layers: state.layers.ma, ...meta });
      drawFn = (cv) => renderMAChart(cv, shown, withLive(data), state.layers.ma, getPageView());
      break;
    }
    case 'ichimoku': {
      const data = analyzeIchimoku(candles);
      html = renderIchimokuPage({ coin, tf: state.tf, data, layers: state.layers.ichimoku, ...meta });
      drawFn = (cv) => renderIchimokuChart(cv, shown, withLive(data), state.layers.ichimoku, getPageView());
      break;
    }
    case 'rsi': {
      const data = analyzeRSI(candles);
      html = renderRSIPage({ coin, tf: state.tf, data, layers: state.layers.rsi, ...meta });
      drawFn = (cv) => renderRSIChart(cv, shown, withLive(data), state.layers.rsi, getPageView());
      break;
    }
    case 'macd': {
      const data = analyzeMACD(candles);
      html = renderMACDPage({ coin, tf: state.tf, data, layers: state.layers.macd, ...meta });
      drawFn = (cv) => renderMACDChart(cv, shown, withLive(data), state.layers.macd, getPageView());
      break;
    }
    case 'bollinger': {
      const data = analyzeBollinger(candles);
      html = renderBollingerPage({ coin, tf: state.tf, data, layers: state.layers.bollinger, ...meta });
      drawFn = (cv) => renderBollingerChart(cv, shown, withLive(data), state.layers.bollinger, getPageView());
      break;
    }
    case 'vpvr': {
      const data = analyzeVolumeProfile(candles);
      html = renderVPVRPage({ coin, tf: state.tf, data, layers: state.layers.vpvr, ...meta });
      winTotal = data.recent.length + (live ? 1 : 0);
      drawFn = (cv) => renderVPVRChart(cv, shown, withLive(data), state.layers.vpvr, getPageView());
      break;
    }
    case 'fibonacci': {
      const data = analyzeFibonacci(candles);
      html = renderFibPage({ coin, tf: state.tf, data, ...meta });
      winTotal = data.recent.length + (live ? 1 : 0);
      drawFn = (cv) => renderFibChart(cv, shown, withLive(data), getPageView());
      break;
    }
  }

  appEl.innerHTML = html;
  bindViewEvents();
  if (state.route === 'home') {
    paintSparks(); mountToday(appEl, { onCoin: selectCoin });
    if (state.showAlerts) { state.showAlerts = false; showAlertSection(); }
  }
  if (state.route === 'smc') bindRiskCalculator();

  const canvas = document.getElementById('main-chart');
  const onPair = { pair: state.pair, tf: state.tf, k: state.isLive && !state.isStale ? candles : null };
  const idea = ideaFor(canvas?.closest('.chart-canvas-wrap'), () => onPair, () => { if (canvas && drawFn && canvas.isConnected) { setIdea(idea()); drawFn(canvas); } });
  const ohlcEl = document.getElementById('ohlc-bar');
  const visCountMap = { home: state.chartZoom, zones: 34, smc: 34, patterns: 34, ma: 40, ichimoku: 40, rsi: 36, macd: 36, bollinger: 38, vpvr: 34, fibonacci: 34 };
  if (canvas && drawFn) {
    requestAnimationFrame(() => {
      setIdea(idea());
      drawFn(canvas);
      const defCount = visCountMap[state.route] || 36;
      if (state.route === 'home') {
        attachChartInspector(canvas, shown, defCount, ohlcEl, state.chartPan);
      } else {
        const pw = chartWindow(winTotal, defCount, getPageView());
        const pv = state.pageViews[state.route];
        if (pv) { pv.pan = pw.pan; pv.delta = pw.count - defCount; }
        attachChartInspector(canvas, shown, pw.count, ohlcEl, pw.pan, state.route === 'ichimoku' ? Math.max(0, CLOUD_AHEAD - pw.pan) : 0);
      }
    });
  }
}

function getPageView() {
  return state.pageViews[state.route] || { delta: 0, pan: 0 };
}

function ensurePageView() {
  return state.pageViews[state.route] || (state.pageViews[state.route] = { delta: 0, pan: 0 });
}

function bindViewEvents() {
  appEl.querySelectorAll('[data-action="open-drawer"]').forEach(btn => btn.addEventListener('click', openDrawer));
  appEl.querySelectorAll('[data-action="open-alerts"]').forEach(btn => btn.addEventListener('click', openAlerts));
  appEl.querySelectorAll('[data-action="focus-search"]').forEach(btn => btn.addEventListener('click', () => appEl.querySelector('[data-coin-search="1"]')?.focus()));
  appEl.querySelectorAll('[data-route]').forEach(btn => btn.addEventListener('click', () => navigate(btn.dataset.route)));
  appEl.querySelectorAll('[data-select-coin]').forEach(btn => btn.addEventListener('click', () => selectCoin(btn.dataset.selectCoin)));
  appEl.querySelectorAll('[data-top-mode]').forEach(btn => btn.addEventListener('click', () => {
    const m = btn.dataset.topMode;
    if (!(m === 'watch' || TOP_MODES.some(x => x.id === m)) || m === state.topMode) return;
    state.topMode = m;
    try { lsSet('ca_topmode', m); } catch (_) {}
    renderCurrentView();
  }));
  appEl.querySelectorAll('[data-tf]').forEach(btn => btn.addEventListener('click', () => selectTimeframe(btn.dataset.tf)));
  appEl.querySelectorAll('[data-of-tf]').forEach(btn => btn.addEventListener('click', () => selectOrderFlowTf(btn.dataset.ofTf)));

  // Multi-Timeframe Bias: method picker + refresh
  appEl.querySelectorAll('[data-mtf-method]').forEach(btn => btn.addEventListener('click', () => {
    const m = btn.dataset.mtfMethod;
    if (!MTF_METHODS.some(x => x.id === m) || m === state.mtfMethod) return;
    state.mtfMethod = m;
    lsSet('ca_mtfmethod', m);
    const pm = m === 'fibonacci' ? 'fib' : m;
    if (PLAN_METHODS.some(x => x.id === pm)) { state.mtfPlanMethod = pm; lsSet('ca_mtf_planmethod', pm); }
    renderCurrentView();
  }));
  appEl.querySelectorAll('[data-action="mtf-refresh"]').forEach(btn => btn.addEventListener('click', () => { loadMTF({ record: true }); }));

  // Aligned-coins strip: open a coin / rescan
  appEl.querySelectorAll('[data-action="align-pick"]').forEach(btn => btn.addEventListener('click', () => selectCoin(btn.dataset.pair)));
  appEl.querySelectorAll('[data-action="align-rescan"]').forEach(btn => btn.addEventListener('click', () => { runAlignScan(true); }));
  appEl.querySelectorAll('[data-action="align-pool"]').forEach(btn => btn.addEventListener('click', () => {
    const n = Number(btn.dataset.pool);
    if (!ALIGN_POOLS[n] || n === alignPool()) return;
    lsSet('ca_align_pool', String(n));
    runAlignScan(true);
  }));
  appEl.querySelectorAll('[data-action="picks-more"]').forEach(btn => btn.addEventListener('click', () => {
    if (state.alignScan) { state.alignScan = { ...state.alignScan, shown: (state.alignScan.shown || 5) + 5 }; renderCurrentView(); }
  }));
  appEl.querySelectorAll('[data-action="picks-filter"]').forEach(btn => btn.addEventListener('click', () => {
    if (state.alignScan) { state.alignScan = { ...state.alignScan, filter: btn.dataset.filter, shown: 5 }; renderCurrentView(); }
  }));
  // Smart Entry: choose the timeframe to enter on (chart + plan follow it, the hot-coin scan is redone for it)
  appEl.querySelectorAll('[data-mtf-entry]').forEach(btn => btn.addEventListener('click', () => {
    const tf = btn.dataset.mtfEntry;
    if (!MTF_ALL_TFS.includes(tf) || tf === state.mtfEntry) return;
    state.mtfEntry = tf; state.mtfFocus = tf;
    lsSet('ca_mtf_entry', tf); saveMtfSelection(); syncMtfHash();
    renderCurrentView();
    runAlignScan(true);
  }));

  // Forecast card: Telegram alerts for high-quality plans only (off by default)
  appEl.querySelectorAll('[data-action="fc-tg-toggle"]').forEach(btn => btn.addEventListener('click', () => {
    const on = lsGet('ca_fc_tg') === '1';
    lsSet('ca_fc_tg', on ? '0' : '1');
    showToast('Forecast alerts', on ? 'Telegram forecast alerts නවත්වලා.' : 'High-quality forecast plan එකක් ආවොත් විතරක් Telegram එකට යවනවා.');
    renderCurrentView();
  }));

  // Forecast card: use the 11 market theories as an input (on by default)
  appEl.querySelectorAll('[data-action="fc-theory-toggle"]').forEach(btn => btn.addEventListener('click', () => {
    const on = lsGet('ca_fc_theory') !== '0';
    lsSet('ca_fc_theory', on ? '0' : '1');
    showToast('Theory input', on ? 'Theories 11 forecast එකට භාවිතා කිරීම නවත්වලා.' : 'Theories 11 forecast එකට සම්බන්ධයි (ඔප්පු වූ edge එකට අනුව පමණක්).');
    if (state.mtfData && state.mtfData.ctx) state.mtfData.ctx.theories = !on;
    renderCurrentView();
  }));

  // Forecast card: copy the plan as text
  appEl.querySelectorAll('[data-action="fc-copy-plan"]').forEach(btn => btn.addEventListener('click', async () => {
    const txt = btn.dataset.planText || '';
    if (!txt) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(txt);
      else {
        const ta = document.createElement('textarea');
        ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      showToast('Plan copied', 'Entry / SL / TP clipboard එකට copy වුණා.');
    } catch (_) {
      showToast('Copy failed', 'Copy කරන්න බැරි වුණා.');
    }
  }));

  // Forecast card: position-size calculator (account, risk %) for the forecast trade idea
  const fcRiskBox = document.getElementById('fc-risk-box');
  if (fcRiskBox) {
    const acctEl = document.getElementById('fc-acct'), pctEl = document.getElementById('fc-riskpct'), outEl = document.getElementById('fc-risk-out');
    const sa = lsGet('ca_fc_acct'), sp = lsGet('ca_fc_riskpct');
    if (acctEl && sa) acctEl.value = sa;
    if (pctEl && sp) pctEl.value = sp;
    const n2 = (v) => (v >= 1000 ? Math.round(v).toLocaleString('en-US') : (v >= 1 ? v.toFixed(2) : Number(v.toPrecision(3)).toString()));
    const calc = () => {
      if (!acctEl || !pctEl || !outEl) return;
      const d = fcRiskBox.dataset;
      const r = calcPositionSize({ account: acctEl.value, riskPct: pctEl.value, entry: d.entry, stop: d.stop });
      if (!r) { outEl.innerHTML = '<span class="mtf-dim">Account එකත් Risk % (0–100) එකත් නිවැරදිව ඇතුල් කරන්න.</span>'; return; }
      const entry = Number(d.entry);
      const gain = (tp) => (Number.isFinite(Number(tp)) && Number(tp) > 0 ? `+${n2(r.units * Math.abs(Number(tp) - entry))} USDT` : '—');
      outEl.innerHTML = `
        <div class="kv-row"><span>Max loss if Stop Loss hits</span><b class="down">−${n2(r.riskAmt)} USDT</b></div>
        <div class="kv-row"><span>Position size</span><b>${n2(r.units)} ${escapeHtml(d.base || '')}</b></div>
        <div class="kv-row"><span>Position value</span><b>${n2(r.notional)} USDT${r.leverage > 1 ? ` (≈ ${r.leverage.toFixed(1)}× leverage)` : ''}</b></div>
        <div class="kv-row"><span>Profit at TP1</span><b class="up">${gain(d.tp1)}</b></div>
        <div class="kv-row"><span>Profit at TP2</span><b class="up">${gain(d.tp2)}</b></div>
        <div class="kv-row"><span>Profit at TP3</span><b class="up">${gain(d.tp3)}</b></div>`;
    };
    if (acctEl) acctEl.addEventListener('input', () => { lsSet('ca_fc_acct', acctEl.value); calc(); });
    if (pctEl) pctEl.addEventListener('input', () => { lsSet('ca_fc_riskpct', pctEl.value); calc(); });
    calc();
  }

  // Multi-Timeframe Bias: manual timeframes, presets, focus, history, links from other pages
  // MTF chart zoom / pan / share-as-image
  const mtfCandleCount = () => {
    const md = state.mtfData && state.mtfData.pair === state.pair ? state.mtfData : null;
    const f = resolveMtfFocus(md ? md.tfs : state.mtfTfs);
    const fc = md && md.tfData && md.tfData[f];
    return fc && fc.candles ? fc.candles.length : 0;
  };
  appEl.querySelectorAll('[data-mtf-zoom]').forEach(btn => btn.addEventListener('click', () => {
    const total = mtfCandleCount();
    if (!total) return;
    const act = btn.dataset.mtfZoom;
    if (act === 'in') state.mtfZoom = Math.max(18, state.mtfZoom - 12);
    else if (act === 'out') state.mtfZoom = Math.min(Math.max(18, Math.min(180, total)), state.mtfZoom + 14);
    else if (act === 'reset') { state.mtfZoom = 64; state.mtfPan = 0; }
    state.mtfPan = Math.max(0, Math.min(Math.max(0, total - state.mtfZoom), state.mtfPan));
    keepScroll(renderCurrentView);
  }));
  appEl.querySelectorAll('[data-mtf-pan]').forEach(btn => btn.addEventListener('click', () => {
    const total = mtfCandleCount();
    if (!total) return;
    const step = Math.max(5, Math.floor(state.mtfZoom / 4));
    if (btn.dataset.mtfPan === 'left') state.mtfPan = Math.min(Math.max(0, total - state.mtfZoom), state.mtfPan + step);
    else state.mtfPan = Math.max(0, state.mtfPan - step);
    keepScroll(renderCurrentView);
  }));
  appEl.querySelectorAll('[data-action="mtf-share-chart"]').forEach(btn => btn.addEventListener('click', async () => {
    const cv = document.getElementById('mtf-chart');
    if (!cv || !cv.width || !cv.height) { showToast('Share Chart', 'Chart එක තාම load වෙලා නැහැ.'); return; }
    btn.disabled = true;
    try {
      const focus = String(state.mtfFocus || '').toUpperCase();
      const title = `${state.pair} · ${focus} · ${String(state.mtfPlanMethod || '').toUpperCase()}`;
      const blob = await buildChartImageBlob(cv, title);
      if (!blob) { showToast('Share Chart', 'Image එක හදන්න බැරි වුණා.'); return; }
      const name = `${state.pair}_${focus}_chart.png`.replace(/[^A-Za-z0-9_.-]/g, '_');
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        try { await navigator.share({ files: [file], title: `CryptoAnlais ${title}` }); return; }
        catch (e) { if (e && e.name === 'AbortError') return; /* otherwise fall back to download */ }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      showToast('Chart Saved', 'Image එක download වුණා. Gallery / Downloads බලන්න.');
    } catch (_) {
      showToast('Share Chart', 'Share කරන්න බැරි වුණා.');
    } finally {
      btn.disabled = false;
    }
  }));

  appEl.querySelectorAll('[data-mtf-tf-toggle]').forEach(btn => btn.addEventListener('click', () => {
    const tf = btn.dataset.mtfTfToggle;
    if (!MTF_ALL_TFS.includes(tf)) return;
    const cur = new Set(state.mtfPending);
    if (cur.has(tf)) cur.delete(tf);
    else if (cur.size < MTF_MAX_TFS) cur.add(tf);
    else { showToast('Timeframes', `Maximum ${MTF_MAX_TFS} timeframes.`); return; }
    state.mtfPending = normalizeTfs([...cur]);
    keepScroll(renderCurrentView);
  }));
  appEl.querySelectorAll('[data-mtf-preset]').forEach(sel => sel.addEventListener('change', () => {
    const tfs = normalizeTfs(String(sel.value || '').split(','));
    if (tfs.length < MTF_MIN_SELECT) return;
    state.mtfPending = tfs;
    state.mtfTfs = [...tfs];
    saveMtfSelection();
    state.mtfRecordNext = true;
    syncMtfHash();
    loadAndRender();
  }));
  appEl.querySelectorAll('[data-action="mtf-analyze"]').forEach(btn => btn.addEventListener('click', () => {
    const tfs = normalizeTfs(state.mtfPending);
    if (tfs.length < MTF_MIN_SELECT) { showToast('Timeframes', `Pick at least ${MTF_MIN_SELECT} timeframes.`); return; }
    state.mtfTfs = tfs;
    state.mtfPending = [...tfs];
    saveMtfSelection();
    syncMtfHash();
    loadMTF({ record: true });
  }));
  appEl.querySelectorAll('[data-mtf-plan-method]').forEach(btn => btn.addEventListener('click', () => {
    const m = btn.dataset.mtfPlanMethod;
    if (!PLAN_METHODS.some(x => x.id === m) || m === state.mtfPlanMethod) return;
    state.mtfPlanMethod = m;
    lsSet('ca_mtf_planmethod', m);
    keepScroll(renderCurrentView);
  }));
  // v2.35: layer presets, full screen, copy plan
  appEl.querySelectorAll('[data-mtf-layerpreset]').forEach(btn => btn.addEventListener('click', () => {
    const next = applyLayerPreset(btn.dataset.mtfLayerpreset, state.mtfLayers);
    if (!next) return;
    state.mtfLayers = next;
    lsSet('ca_mtf_layers_v2', JSON.stringify(next));
    keepScroll(renderCurrentView);
  }));
  appEl.querySelectorAll('[data-action="mtf-fullscreen"]').forEach(btn => btn.addEventListener('click', () => {
    state.mtfFs = !state.mtfFs;
    keepScroll(renderCurrentView);
  }));
  appEl.querySelectorAll('[data-mtf-copyplan]').forEach(btn => btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    let txt = '';
    try { txt = decodeURIComponent(btn.dataset.mtfCopyplan || ''); } catch (_) { txt = ''; }
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
    } catch (_) {
      try { const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
      catch (_2) { showToast('Copy plan', 'Copy කරන්න බැරි වුණා.'); return; }
    }
    showToast('Copy plan', 'Plan එක copy වුණා. Notes / chat එකට paste කරන්න.');
  }));
  appEl.querySelectorAll('[data-mtf-layer]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.dataset.mtfLayer;
    if (!MTF_CHART_LAYERS.some(l => l.id === id)) return;
    state.mtfLayers = { ...state.mtfLayers, [id]: !state.mtfLayers[id] };
    lsSet('ca_mtf_layers_v2', JSON.stringify(state.mtfLayers));
    keepScroll(renderCurrentView);
  }));
  appEl.querySelectorAll('[data-mtf-plan-cell]').forEach(btn => btn.addEventListener('click', () => {
    const [m, tf] = String(btn.dataset.mtfPlanCell || '').split('|');
    if (!PLAN_METHODS.some(x => x.id === m) || !MTF_ALL_TFS.includes(tf)) return;
    state.mtfPlanMethod = m; lsSet('ca_mtf_planmethod', m);
    state.mtfFocus = tf; state.mtfPan = 0; saveMtfSelection(); syncMtfHash();
    keepScroll(renderCurrentView);
  }));
  appEl.querySelectorAll('[data-mtf-focus]').forEach(btn => btn.addEventListener('click', () => {
    const tf = btn.dataset.mtfFocus;
    if (!MTF_ALL_TFS.includes(tf) || tf === state.mtfFocus) return;
    state.mtfFocus = tf;
    state.mtfPan = 0;
    saveMtfSelection();
    syncMtfHash();
    keepScroll(renderCurrentView);
  }));
  appEl.querySelectorAll('[data-action="mtf-history-toggle"]').forEach(btn => btn.addEventListener('click', () => {
    state.mtfHistoryOpen = !state.mtfHistoryOpen;
    keepScroll(renderCurrentView);
  }));
  appEl.querySelectorAll('[data-action="mtf-history-clear"]').forEach(btn => btn.addEventListener('click', () => {
    state.mtfHistory = [];
    lsSet(MTF_HIST_KEY, '[]');
    keepScroll(renderCurrentView);
  }));
  appEl.querySelectorAll('[data-mtf-open]').forEach(btn => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const [pair, tf] = String(btn.dataset.mtfOpen || '').split('|');
    openMTF(pair, tf);
  }));

  // Watchlist star toggle
  appEl.querySelectorAll('[data-toggle-star]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.toggleStar;
      if (state.watchlist.includes(p)) state.watchlist = state.watchlist.filter(x => x !== p);
      else state.watchlist = [p, ...state.watchlist].slice(0, 15);
      lsSet('ca_watchlist', JSON.stringify(state.watchlist));
      btn.classList.toggle('starred', state.watchlist.includes(p));
      if (state.route === 'home') keepScroll(renderCurrentView);
    });
  });

  // Kill zone UTC / SLST toggle
  appEl.querySelectorAll('[data-action="toggle-kz-tz"]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.kzTz = state.kzTz === 'SLST' ? 'UTC' : 'SLST';
      lsSet('ca_kztz', state.kzTz);
      renderCurrentView();
    });
  });

  // Chart Zoom & Pan
  appEl.querySelectorAll('[data-chart-zoom]').forEach(btn => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.chartZoom;
      if (act === 'in') state.chartZoom = Math.max(18, state.chartZoom - 12);
      else if (act === 'out') state.chartZoom = Math.min(Math.min(180, state.candles.length), state.chartZoom + 14);
      else if (act === 'reset') { state.chartZoom = 48; state.chartPan = 0; }
      renderCurrentView();
    });
  });
  appEl.querySelectorAll('[data-chart-pan]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dir = btn.dataset.chartPan;
      const step = Math.max(5, Math.floor(state.chartZoom / 4));
      if (dir === 'left') state.chartPan = Math.min(Math.max(0, state.candles.length - state.chartZoom), state.chartPan + step);
      else state.chartPan = Math.max(0, state.chartPan - step);
      renderCurrentView();
    });
  });

  // Per-page chart Zoom & Pan (all analysis pages)
  appEl.querySelectorAll('[data-view-zoom]').forEach(btn => btn.addEventListener('click', () => {
    const v = ensurePageView();
    const act = btn.dataset.viewZoom;
    if (act === 'in') v.delta = Math.max(v.delta - 8, -40);
    else if (act === 'out') v.delta = Math.min(v.delta + 10, 60);
    else { v.delta = 0; v.pan = 0; }
    renderCurrentView();
  }));
  appEl.querySelectorAll('[data-view-pan]').forEach(btn => btn.addEventListener('click', () => {
    const v = ensurePageView();
    const step = 6;
    if (btn.dataset.viewPan === 'left') v.pan = Math.min(v.pan + step, Math.max(0, state.candles.length - 12));
    else v.pan = Math.max(0, v.pan - step);
    renderCurrentView();
  }));

  // Price Alerts
  const addAlertBtn = document.getElementById('alert-add-btn');
  if (addAlertBtn) {
    addAlertBtn.addEventListener('click', () => {
      const target = parseFloat(document.getElementById('alert-price')?.value || '');
      const dir = document.getElementById('alert-dir')?.value === 'below' ? 'below' : 'above';
      if (!Number.isFinite(target) || target <= 0) return;
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
      state.alerts.push({ id: String(Date.now()), pair: state.pair, dir, target });
      lsSet('ca_alerts', JSON.stringify(state.alerts));
      showToast('Alert Saved', `${state.pair} ${dir === 'above' ? '≥' : '≤'} ${formatPrice(target)}`);
      renderCurrentView();
    });
  }
  appEl.querySelectorAll('[data-del-alert]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.alerts = state.alerts.filter(a => a.id !== btn.dataset.delAlert);
      lsSet('ca_alerts', JSON.stringify(state.alerts));
      renderCurrentView();
    });
  });

  // Telegram Bot Alerts (browser credentials, or server env vars on Vercel)
  const tgStatusEl = document.getElementById('tg-env-status');
  const paintTgStatus = () => {
    if (!tgStatusEl) return;
    tgStatusEl.textContent = state.tgEnv
      ? '✅ Vercel env connected (TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID). Token / Chat ID මෙතන type කරන්න ඕන නෑ.'
      : 'ℹ️ Vercel env set කරලා නැහැ. Token + Chat ID මෙතන save කරන්න, නැත්නම් Vercel env variables දාන්න.';
  };
  if (tgStatusEl) {
    paintTgStatus();
    if (state.tgEnv === null) askTelegram().then(paintTgStatus);
  }
  const tgSaveBtn = document.getElementById('tg-save-btn');
  if (tgSaveBtn) {
    tgSaveBtn.addEventListener('click', () => {
      const tok = (document.getElementById('tg-token')?.value || '').trim();
      const chat = (document.getElementById('tg-chat')?.value || '').trim();
      if (!tok && !chat) {
        lsSet('ca_tg_token', ''); lsSet('ca_tg_chat', '');
        showToast('Telegram', state.tgEnv ? 'Saved values cleared. Vercel env will be used.' : 'Saved values cleared.');
        return;
      }
      if (!/^[0-9]{6,15}:[A-Za-z0-9_-]{20,60}$/.test(tok) || !/^-?[0-9]{4,20}$/.test(chat)) {
        showToast('Telegram', 'Bot Token හෝ Chat ID format එක වැරදියි.');
        return;
      }
      lsSet('ca_tg_token', tok); lsSet('ca_tg_chat', chat);
      showToast('Telegram Saved', 'Price alerts දැන් ඔබේ Telegram එකට යයි.');
    });
  }
  const tgTestBtn = document.getElementById('tg-test-btn');
  if (tgTestBtn) {
    tgTestBtn.addEventListener('click', async () => {
      const tok = (document.getElementById('tg-token')?.value || '').trim();
      const chat = (document.getElementById('tg-chat')?.value || '').trim();
      tgTestBtn.disabled = true;
      const r = await sendTelegramAlert(tok, chat, '✅ <b>CryptoAnlais</b>\nTest alert: Telegram connection works.');
      tgTestBtn.disabled = false;
      showToast(r.ok ? 'Telegram Test' : 'Telegram Error', r.ok ? 'Test alert යැව්වා. Telegram බලන්න.' : String(r.error || 'Failed'));
    });
  }

  // Market Scanner actions
  appEl.querySelectorAll('[data-action="results-reload"]').forEach(btn => btn.addEventListener('click', loadBook));
  appEl.querySelectorAll('[data-action="run-setup-scan"]').forEach(btn => btn.addEventListener('click', scanSetups));
  appEl.querySelectorAll('[data-setup-pick]').forEach(btn => btn.addEventListener('click', () => {
    state.pair = btn.dataset.setupPick;
    lsSet('ca_pair', state.pair);
    startLiveStream(state.pair);
    state.ofTf = '4H';      // the timeframe the setup belongs to
    lsSet('ca_of_tf', '4H');
    navigate('theory-orderflow');
  }));
  appEl.querySelectorAll('[data-action="run-scanner"]').forEach(btn => btn.addEventListener('click', runMarketScanner));
  appEl.querySelectorAll('[data-scan-pick]').forEach(row => {
    row.addEventListener('click', async () => {
      state.pair = row.dataset.scanPick;
      lsSet('ca_pair', state.pair);
      startLiveStream(state.pair);
      navigate('smc');
    });
  });

  appEl.querySelectorAll('[data-action="toggle-layers-panel"]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.layersOpen = !state.layersOpen;
      const bar = document.getElementById('layers-bar');
      if (bar) bar.classList.toggle('hidden', !state.layersOpen);
    });
  });

  appEl.querySelectorAll('[data-layer-key]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.layerKey;
      const bag = state.layers[state.route];
      if (bag && key in bag) {
        bag[key] = !bag[key];
        renderCurrentView();
      }
    });
  });

  // Auto-Detect Coin Search Bar (Z)
  appEl.querySelectorAll('[data-search-container="1"]').forEach(container => {
    const input = container.querySelector('[data-coin-search="1"]');
    const dropdown = container.querySelector('[data-search-dropdown="1"]');
    if (!input || !dropdown) return;

    const renderDropdown = (query) => {
      const results = searchCoins(query, 12);
      if (!results.length) {
        dropdown.innerHTML = `<div class="search-dropdown-header">Coin එකක් හමු නොවුණි ("${escapeHtml(query)}")</div>`;
      } else {
        dropdown.innerHTML = `
          <div class="search-dropdown-header">${query ? 'Auto-Detected Coins' : 'Top Popular Coins'}</div>
          ${results.map(c => `
            <button type="button" class="search-item" data-pick-pair="${escapeHtml(c.pair)}">
              <div class="search-item-left">
                ${coinLogoHtml(c.base)}
                <div>
                  <div class="search-item-pair">${escapeHtml(c.base)}/USDT</div>
                  <div class="search-item-name">${escapeHtml(c.name)}${c.src && c.src !== 'bn' ? ` <span class="search-item-src">${c.src === 'bbp' || c.src === 'bnf' ? 'Perp' : 'Bybit'}</span>` : ''}</div>
                </div>
              </div>
              <div class="search-item-right">
                <div class="search-item-price">${formatPrice(c.price)}</div>
                <div class="search-item-pct ${c.change >= 0 ? 'up' : 'down'}">${formatPct(c.change)}</div>
              </div>
            </button>
          `).join('')}
        `;
      }
      dropdown.classList.remove('hidden');

      dropdown.querySelectorAll('[data-pick-pair]').forEach(item => {
        item.addEventListener('mousedown', (e) => {
          e.preventDefault();
          dropdown.classList.add('hidden');
          selectCoin(item.dataset.pickPair);
        });
      });
    };

    input.addEventListener('focus', () => {
      if (input.classList.contains('coin-bar-input')) input.select();
      renderDropdown(input.classList.contains('coin-bar-input') ? '' : input.value);
    });
    input.addEventListener('input', () => renderDropdown(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = searchCoins(input.value, 1)[0];
        if (first) {
          dropdown.classList.add('hidden');
          input.blur();
          selectCoin(first.pair);
        }
      } else if (e.key === 'Escape') {
        dropdown.classList.add('hidden');
        input.blur();
      }
    });
    input.addEventListener('blur', () => {
      setTimeout(() => {
        dropdown.classList.add('hidden');
        if (input.classList.contains('coin-bar-input')) {
          const cur = getCoinByPair(state.pair);
          input.value = `${cur.base}/USDT`;
        }
      }, 150);
    });
  });
}

setInterval(() => {
  const txt = formatHeaderDateTime();
  document.querySelectorAll('[data-live-clock="1"]').forEach(el => { el.textContent = txt; });
}, 15000);

let resizeTimer = null;
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  if (document.activeElement?.matches('[data-coin-search="1"]')) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.candles.length && !['theory-orderflow', 'chart-analysis', 'learn'].includes(state.route)) renderCurrentView();      // the first two redraw themselves, a lesson needs no redraw
  }, 150);
});

window.addEventListener('hashchange', () => {
  const next = parseHashRoute();
  if (next !== state.route) {
    state.route = next;
    if (next === 'mtf') applyMtfHashParams();
    loadAndRender();
  } else if (next === 'mtf' && applyMtfHashParams()) {
    loadAndRender();
  }
});

async function init() {
  initMtfSelection();
  startOnlineCounter();
  state.route = parseHashRoute();
  if (state.route === 'mtf') { applyMtfHashParams(); state.mtfRecordNext = true; }
  startLiveStream(state.pair);
  await loadAndRender();
  const tickerRes = await loadAllTickers();
  if (tickerRes.ok) checkOtherCoinAlerts();
  if (tickerRes.ok && !userIsTyping() && state.route !== 'learn') {      // a lesson has no prices: a repaint would only wipe the answer
    if (state.route === 'theory-orderflow') paintChange(getCoinByPair(state.pair).change || 0); else renderCurrentView();
  }
  setInterval(async () => {
    if (document.hidden && !state.alerts.some(a => a.pair !== state.pair)) return;   // hidden tab: poll only when an alert needs it
    const tick = await loadAllTickers();
    if (tick.ok) checkOtherCoinAlerts();
    if (document.hidden || userIsTyping()) return;   // do not wipe what the user is typing
    if (state.route === 'theory-orderflow' && tick.ok) paintChange(getCoinByPair(state.pair).change || 0);
    if (!selfRefreshing()) await loadAndRender(true);
  }, 45000);
}

init().catch((err) => {
  console.error('CryptoAnlais init failed', err);
  const root = document.getElementById('app');
  if (root) {
    root.innerHTML = '<div class="loading-splash"><div>⚠ App එක පූරණය කිරීමට නොහැකි විය. Page එක refresh කරන්න.</div></div>';
  }
});

document.addEventListener('input', (e) => {
  if (e.target && e.target.id === 'tg-key') { try { localStorage.setItem('ca_tg_key', e.target.value.trim()); } catch (_) {} }
});

// v2.35: Esc closes the full-screen MTF chart
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.mtfFs && state.route === 'mtf') { state.mtfFs = false; renderCurrentView(); }
});

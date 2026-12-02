import { coinLogoHtml, getCoinByPair, searchCoins, formatPrice, formatPct } from './coins.js';
import { loadAllTickers, fetchCandles, fetchCryptoNews } from './api.js';
import {
  analyzeZones, analyzeSMC, analyzePatterns, analyzeMA,
  analyzeIchimoku, analyzeRSI, analyzeMACD, analyzeBollinger,
  analyzeVolumeProfile, analyzeFibonacci
} from './indicators.js';
import {
  renderHomeChart, renderZonesChart, renderSMCChart, renderPatternsChart,
  renderMAChart, renderIchimokuChart, renderRSIChart, renderMACDChart,
  renderBollingerChart, renderVPVRChart, renderFibChart, attachChartInspector
} from './charts.js';
import {
  SITE_NAME, MENU_ITEMS, formatHeaderDateTime,
  renderHomePage, renderZonesPage, renderSMCPage, renderPatternsPage,
  renderMAPage, renderIchimokuPage, renderRSIPage, renderMACDPage,
  renderBollingerPage, renderVPVRPage, renderFibPage
} from './pages.js';

const state = {
  route: 'home',
  pair: localStorage.getItem('ca_pair') || 'BTCUSDT',
  tf: localStorage.getItem('ca_tf') || '4H',
  candles: [],
  d1Candles: null,
  m15Candles: null,
  isLive: false,
  news: [],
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

document.getElementById('drawer-site-name').textContent = SITE_NAME;

function openDrawer() {
  renderDrawer();
  drawerEl.classList.add('open');
  backdropEl.classList.remove('hidden');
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
  localStorage.setItem('ca_theme', dark ? 'dark' : 'light');
}
applyTheme(localStorage.getItem('ca_theme') === 'dark');
if (themeToggleBtn) {
  themeToggleBtn.addEventListener('click', () => {
    applyTheme(!document.body.classList.contains('dark'));
    if (state.candles.length) renderCurrentView();
  });
}


function renderDrawer() {
  const coin = getCoinByPair(state.pair);
  drawerPreviewEl.innerHTML = `
    <div style="display:flex;align-items:center;gap:9px;">
      ${coinLogoHtml(coin.base)}
      <div>
        <div style="font-size:13.5px;font-weight:700;">${coin.base}/USDT</div>
        <div style="font-size:11px;color:var(--text-muted);">${coin.name}</div>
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
      html += `<div class="drawer-section-label">${m.cat}</div>`;
      lastCat = m.cat;
    }
    html += `
      <button class="drawer-link ${state.route === m.id ? 'active' : ''}" data-drawer-route="${m.id}">
        <span class="drawer-link-num">${m.num}</span>
        <span>${m.short}</span>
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
  const raw = (location.hash || '#home').replace(/^#\/?/, '').trim();
  return MENU_ITEMS.some(m => m.id === raw) ? raw : 'home';
}

function navigate(routeId) {
  if (!MENU_ITEMS.some(m => m.id === routeId)) routeId = 'home';
  state.route = routeId;
  state.layersOpen = false;
  if (location.hash !== `#${routeId}`) {
    history.replaceState(null, '', `#${routeId}`);
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
  loadAndRender();
}

async function selectCoin(pair) {
  state.pair = pair;
  localStorage.setItem('ca_pair', pair);
  await loadAndRender();
}

async function selectTimeframe(tf) {
  state.tf = tf;
  localStorage.setItem('ca_tf', tf);
  await loadAndRender();
}

let currentComputedData = null;

async function loadAndRender() {
  const coin = getCoinByPair(state.pair);
  const klineRes = await fetchCandles(state.pair, state.tf, 210);
  state.candles = klineRes.candles;
  state.isLive = klineRes.isLive;
  if (klineRes.livePrice > 0) coin.price = klineRes.livePrice;

  if (state.route === 'home' && !state.news.length) {
    state.news = await fetchCryptoNews();
  }

  // For SMC multi-timeframe bias, load 1D & 15m lazily
  if (state.route === 'smc') {
    const [d1, m15] = await Promise.all([
      fetchCandles(state.pair, '1D', 70),
      fetchCandles(state.pair, '15m', 70)
    ]);
    state.d1Candles = d1.candles;
    state.m15Candles = m15.candles;
  }

  renderCurrentView();
}

function renderCurrentView() {
  const coin = getCoinByPair(state.pair);
  const candles = state.candles;
  if (!candles.length) return;

  appEl.classList.toggle('wide-mode', state.route === 'home');

  let html = '';
  let drawFn = null;

  switch (state.route) {
    case 'home': {
      html = renderHomePage({ coin, tf: state.tf, candles, isLive: state.isLive, news: state.news });
      drawFn = (cv) => renderHomeChart(cv, candles);
      break;
    }
    case 'zones': {
      const data = analyzeZones(candles);
      currentComputedData = data;
      html = renderZonesPage({ coin, tf: state.tf, data, layers: state.layers.zones, layersOpen: state.layersOpen, isLive: state.isLive });
      drawFn = (cv) => renderZonesChart(cv, candles, data, state.layers.zones);
      break;
    }
    case 'smc': {
      const data = analyzeSMC(candles, state.d1Candles, state.m15Candles);
      currentComputedData = data;
      html = renderSMCPage({ coin, tf: state.tf, data, layers: state.layers.smc, layersOpen: state.layersOpen, isLive: state.isLive });
      drawFn = (cv) => renderSMCChart(cv, candles, data, state.layers.smc);
      break;
    }
    case 'patterns': {
      const data = analyzePatterns(candles);
      currentComputedData = data;
      html = renderPatternsPage({ coin, tf: state.tf, data, layers: state.layers.patterns, layersOpen: state.layersOpen, isLive: state.isLive });
      drawFn = (cv) => renderPatternsChart(cv, candles, data, state.layers.patterns);
      break;
    }
    case 'ma': {
      const data = analyzeMA(candles);
      currentComputedData = data;
      html = renderMAPage({ coin, tf: state.tf, data, layers: state.layers.ma, isLive: state.isLive });
      drawFn = (cv) => renderMAChart(cv, candles, data, state.layers.ma);
      break;
    }
    case 'ichimoku': {
      const data = analyzeIchimoku(candles);
      currentComputedData = data;
      html = renderIchimokuPage({ coin, tf: state.tf, data, layers: state.layers.ichimoku, isLive: state.isLive });
      drawFn = (cv) => renderIchimokuChart(cv, candles, data, state.layers.ichimoku);
      break;
    }
    case 'rsi': {
      const data = analyzeRSI(candles);
      currentComputedData = data;
      html = renderRSIPage({ coin, tf: state.tf, data, layers: state.layers.rsi, isLive: state.isLive });
      drawFn = (cv) => renderRSIChart(cv, candles, data, state.layers.rsi);
      break;
    }
    case 'macd': {
      const data = analyzeMACD(candles);
      currentComputedData = data;
      html = renderMACDPage({ coin, tf: state.tf, data, layers: state.layers.macd, isLive: state.isLive });
      drawFn = (cv) => renderMACDChart(cv, candles, data, state.layers.macd);
      break;
    }
    case 'bollinger': {
      const data = analyzeBollinger(candles);
      currentComputedData = data;
      html = renderBollingerPage({ coin, tf: state.tf, data, layers: state.layers.bollinger, isLive: state.isLive });
      drawFn = (cv) => renderBollingerChart(cv, candles, data, state.layers.bollinger);
      break;
    }
    case 'vpvr': {
      const data = analyzeVolumeProfile(candles);
      currentComputedData = data;
      html = renderVPVRPage({ coin, tf: state.tf, data, layers: state.layers.vpvr, isLive: state.isLive });
      drawFn = (cv) => renderVPVRChart(cv, candles, data, state.layers.vpvr);
      break;
    }
    case 'fibonacci': {
      const data = analyzeFibonacci(candles);
      currentComputedData = data;
      html = renderFibPage({ coin, tf: state.tf, data, isLive: state.isLive });
      drawFn = (cv) => renderFibChart(cv, candles, data);
      break;
    }
  }

  appEl.innerHTML = html;
  bindViewEvents();

  const canvas = document.getElementById('main-chart');
  const ohlcEl = document.getElementById('ohlc-bar');
  const visCountMap = { home: 48, zones: 34, smc: 34, patterns: 34, ma: 40, ichimoku: 40, rsi: 36, macd: 36, bollinger: 38, vpvr: 34, fibonacci: 34 };
  if (canvas && drawFn) {
    requestAnimationFrame(() => {
      drawFn(canvas);
      attachChartInspector(canvas, candles, visCountMap[state.route] || 36, ohlcEl);
    });
  }
}

function bindViewEvents() {
  // Open drawer (Menu C)
  appEl.querySelectorAll('[data-action="open-drawer"]').forEach(btn => {
    btn.addEventListener('click', openDrawer);
  });

  // Route buttons
  appEl.querySelectorAll('[data-route]').forEach(btn => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });

  // Top coins strip click (D)
  appEl.querySelectorAll('[data-select-coin]').forEach(btn => {
    btn.addEventListener('click', () => selectCoin(btn.dataset.selectCoin));
  });

  // Timeframe buttons
  appEl.querySelectorAll('[data-tf]').forEach(btn => {
    btn.addEventListener('click', () => selectTimeframe(btn.dataset.tf));
  });

  // Toggle collapsible layers bar
  appEl.querySelectorAll('[data-action="toggle-layers-panel"]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.layersOpen = !state.layersOpen;
      const bar = document.getElementById('layers-bar');
      if (bar) bar.classList.toggle('hidden', !state.layersOpen);
    });
  });

  // Individual layer toggle pills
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

  // Auto-Detect Coin Search Bar (Z) with Logos!
  appEl.querySelectorAll('[data-search-container="1"]').forEach(container => {
    const input = container.querySelector('[data-coin-search="1"]');
    const dropdown = container.querySelector('[data-search-dropdown="1"]');
    if (!input || !dropdown) return;

    const renderDropdown = (query) => {
      const results = searchCoins(query, 12);
      if (!results.length) {
        dropdown.innerHTML = `<div class="search-dropdown-header">Coin එකක් හමු නොවුණි ("${query}")</div>`;
      } else {
        dropdown.innerHTML = `
          <div class="search-dropdown-header">${query ? 'Auto-Detected Coins' : 'Top Popular Coins'}</div>
          ${results.map(c => `
            <button type="button" class="search-item" data-pick-pair="${c.pair}">
              <div class="search-item-left">
                ${coinLogoHtml(c.base)}
                <div>
                  <div class="search-item-pair">${c.base}/USDT</div>
                  <div class="search-item-name">${c.name}</div>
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
      if (input.classList.contains('coin-bar-input')) {
        input.select();
      }
      renderDropdown(input.classList.contains('coin-bar-input') ? '' : input.value);
    });

    input.addEventListener('input', () => {
      renderDropdown(input.value);
    });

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

// Live Date/Time Clock updater
setInterval(() => {
  const txt = formatHeaderDateTime();
  document.querySelectorAll('[data-live-clock="1"]').forEach(el => {
    el.textContent = txt;
  });
}, 15000);

// Redraw chart on window resize (ignore mobile keyboard height changes)
let resizeTimer = null;
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  if (document.activeElement?.matches('[data-coin-search="1"]')) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.candles.length) renderCurrentView();
  }, 150);
});

window.addEventListener('hashchange', () => {
  const next = parseHashRoute();
  if (next !== state.route) {
    state.route = next;
    loadAndRender();
  }
});

// Boot Application
async function init() {
  state.route = parseHashRoute();
  await loadAndRender();
  // Enrich all 400+ Binance USDT coins & live news in background
  const updated = await loadAllTickers();
  if (updated && !document.activeElement?.matches('[data-coin-search="1"]')) {
    renderCurrentView();
  }
  // Auto-refresh prices/candles every 45s (skip if typing in search)
  setInterval(async () => {
    await loadAllTickers();
    if (document.activeElement?.matches('[data-coin-search="1"]')) return;
    await loadAndRender();
  }, 45000);
}

init();

import { killZoneList, kzLabel } from './datetime.js';
import { onlineBadgeHtml } from './online.js';
import { formatHeaderDateTime } from './datetime.js';

export { formatHeaderDateTime };
import { eventWarning } from './events.js';
import { MTF_TIMEFRAMES, MTF_WEIGHTS, MTF_METHODS, MTF_METHOD_IDS, MTF_THEORY_IDS, MTF_MIN_TFS, MTF_MIN_COVERAGE, MTF_ALL_TFS, MTF_MIN_SELECT, MTF_MAX_TFS, MTF_PRESETS, summarizeMTF, biasStrength, weightOf, buildMarketSummary, presetLabel, sameTfs, tfMinutes as tfMinutesOf, PLAN_METHODS } from './mtf.js';
import { MTF_CHART_LAYERS } from './charts.js';
import { LAYER_PRESETS, planCopyText, pctMove, fmtPctSigned } from './mtfview.js';
import { THEORY_METHODS } from './theories.js';
import { planStatus } from './forecast.js';
import { STAGE_ROLES, methodLabel } from './staged.js';
import { buildConsensus } from './consensus.js';
import { coinLogoHtml, formatPrice, formatPct, formatCompactVol, coinCatalog, escapeHtml, sanitizeUrl, getTopCoins, hasLiveTickers, TOP_MODES } from './coins.js';

function pageChartControls() {
  return `<div class="chart-toolbar">
        <span style="font-size:11px;color:var(--text-muted);">Chart Zoom &amp; Pan</span>
        <div class="zoom-btns">
          <button type="button" class="zoom-btn" data-view-pan="left" title="Pan Older">◀</button>
          <button type="button" class="zoom-btn" data-view-zoom="in" title="Zoom In">+</button>
          <button type="button" class="zoom-btn" data-view-zoom="out" title="Zoom Out">−</button>
          <button type="button" class="zoom-btn" data-view-pan="right" title="Pan Newer">▶</button>
          <button type="button" class="zoom-btn" data-view-zoom="reset" title="Reset">Reset</button>
        </div>
      </div>`;
}


// localStorage can throw (blocked storage / private mode): never let it break rendering
function safeLsGet(key) { try { return (typeof localStorage !== 'undefined' && localStorage.getItem(key)) || ''; } catch (_) { return ''; } }

export const SITE_NAME = 'CryptoAnlais';

const METHODS_GUIDE_ROWS = [
  { id: 'zones', cat: 'Price Action & Structure', name: 'Support & Resistance + Supply/Demand Zones', best: 'Identifying key psychological price levels where buyers or sellers consistently step in.' },
  { id: 'smc', cat: 'Price Action & Structure', name: 'Smart Money Concepts (SMC) / ICT', best: 'Tracking institutional liquidity sweeps, Fair Value Gaps (FVGs), and Order Blocks.' },
  { id: 'patterns', cat: 'Price Action & Structure', name: 'Candlestick & Chart Patterns', best: 'Spotting reversals and continuations (e.g., Head & Shoulders, Bull Flags, Double Bottoms).' },
  { id: 'ma', cat: 'Trend-Following', name: 'Moving Averages (EMA 20, 50, 200)', best: 'Determining overall trend direction and acting as dynamic support/resistance.' },
  { id: 'ichimoku', cat: 'Trend-Following', name: 'Ichimoku Cloud', best: 'Viewing trend direction, momentum, and support/resistance levels all in one glance.' },
  { id: 'rsi', cat: 'Momentum Oscillators', name: 'Relative Strength Index (RSI)', best: 'Identifying overbought (>70) or oversold (<30) conditions and spotting bullish/bearish divergences.' },
  { id: 'macd', cat: 'Momentum Oscillators', name: 'MACD (Moving Average Convergence Divergence)', best: 'Catching momentum shifts and trend reversals via signal line crossovers.' },
  { id: 'bollinger', cat: 'Volatility', name: 'Bollinger Bands', best: 'Measuring market volatility and spotting "squeezes" before explosive breakouts.' },
  { id: 'vpvr', cat: 'Volume Analysis', name: 'Volume Profile (VPVR) & VWAP', best: 'Seeing where the highest volume of trading occurred at specific price levels (Point of Control).' },
  { id: 'fibonacci', cat: 'Mathematical Levels', name: 'Fibonacci Retracement & Extension', best: 'Predicting pullback targets (especially the 0.618 "Golden Pocket") and future price targets.' }
];

function formatCandlesAgoSi(candlesAgo, tf) {
  const hrsPer = tf === '5m' ? (5/60) : tf === '15m' ? 0.25 : tf === '1H' ? 1 : tf === '4H' ? 4 : 24;
  const totalHrs = Math.max(1, Math.round(candlesAgo * hrsPer));
  if (totalHrs >= 24) {
    const days = Math.max(1, Math.round(totalHrs / 24));
    return `දින ${days}කට පෙර (${tf} candles ${candlesAgo}ක්)`;
  }
  return `පැය ${totalHrs}කට පෙර (${tf} candles ${candlesAgo}ක්)`;
}

export const MENU_ITEMS = [
  { id: 'home', num: '⌂', title: 'Home', short: 'Home Dashboard', cat: 'Overview' },
  { id: 'mtf', num: '🧭', title: 'Multi-Timeframe Bias', short: 'Multi-Timeframe Bias (custom timeframes)', cat: 'Multi-Timeframe' },
  { id: 'chart-analysis', num: '📈', title: 'Chart Analysis', short: 'TradingView-style Live Chart & Drawing Tools', cat: 'Charting' },
  { id: 'zones', num: '1', title: 'Crypto Zones', short: 'Support & Resistance + Supply/Demand', cat: 'Price Action' },
  { id: 'smc', num: '2', title: 'SMC / ICT', short: 'Smart Money Concepts (OB, FVG, Liquidity)', cat: 'Price Action' },
  { id: 'patterns', num: '3', title: 'Patterns', short: 'Candlestick & Chart Patterns', cat: 'Price Action' },
  { id: 'ma', num: '4', title: 'Moving Averages', short: 'EMA 20, 50 & 200', cat: 'Trend' },
  { id: 'ichimoku', num: '5', title: 'Ichimoku Cloud', short: 'Tenkan, Kijun, Cloud & Chikou', cat: 'Trend' },
  { id: 'rsi', num: '6', title: 'RSI (14)', short: 'Relative Strength Index & Divergence', cat: 'Momentum' },
  { id: 'macd', num: '7', title: 'MACD (12, 26, 9)', short: 'MACD, Signal & Histogram', cat: 'Momentum' },
  { id: 'bollinger', num: '8', title: 'Bollinger Bands (20, 2)', short: 'Volatility & Squeeze Breakout', cat: 'Volatility' },
  { id: 'vpvr', num: '9', title: 'Volume Profile and VWAP', short: 'VPVR, POC, VAH/VAL & VWAP', cat: 'Volume' },
  { id: 'fibonacci', num: '10', title: 'Fibonacci', short: 'Retracement (Golden Pocket) & Extension', cat: 'Math Levels' },
  ...THEORY_METHODS,
  { id: 'scanner', num: '⚡', title: 'Market Scanner', short: 'Live Top Coins Scanner (RSI / Squeeze / Trend)', cat: 'Pro Tools' },
  { id: 'backtest', num: '📊', title: 'Backtester', short: 'Zero-Look-Ahead Backtest & Walk-Forward', cat: 'Pro Tools' },
  { id: 'ai', num: '✨', title: 'AI Analyst', short: 'AI Analyst (explain, news summary, Q&A)', cat: 'AI' }
];

const HAMBURGER_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`;
const SEARCH_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b7280" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>`;
const LAYERS_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`;


function renderDataStatusBanner(isLive, isStale) {
  if (!isLive) {
    return `<div class="data-banner data-banner-sim">⚠ <b>Simulated Fallback Data</b> — Live Binance API unreachable. Do not use simulated candles for live trading decisions.</div>`;
  }
  if (isStale) {
    return `<div class="data-banner data-banner-stale">⚠ <b>Stale Market Data Detected</b> — Latest closed candle timestamp is delayed.</div>`;
  }
  return '';
}

function renderAnalysisHeader(title, rightText) {
  return `
    <header class="page-header-card">
      <div class="page-header-left">
        <button class="menu-btn menu-btn-inline" data-action="open-drawer" aria-label="Open menu">${HAMBURGER_SVG}</button>
        <div class="page-title">${escapeHtml(title)}</div>
      </div>
      <div class="topbar-right">${onlineBadgeHtml()}<div class="page-header-right" data-live-clock="${rightText === 'LIVE' ? '1' : '0'}">${rightText === 'LIVE' ? formatHeaderDateTime() : escapeHtml(rightText)}</div></div>
    </header>
  `;
}

function renderCoinSearchBar(coin) {
  const chgCls = coin.change >= 0 ? 'up' : 'down';
  return `
    <div class="search-wrap" data-search-container="1">
      <div class="coin-bar-card">
        <div class="coin-bar-left">
          ${SEARCH_SVG}
          ${coinLogoHtml(coin.base)}
          <input
            type="text"
            class="coin-bar-input"
            data-coin-search="1"
            value="${escapeHtml(coin.base)}/USDT"
            placeholder="Search coin (BTC, ETH, SOL...)"
            autocomplete="off"
            spellcheck="false"
          />
        </div>
        <div class="coin-bar-right">
          <span class="live-price-val" data-live-price="1">${formatPrice(coin.price)}</span>
          <span class="live-pct-val ${chgCls}" data-live-pct="1">${formatPct(coin.change)}</span>
        </div>
      </div>
      <div class="search-dropdown hidden" data-search-dropdown="1"></div>
    </div>
  `;
}

function renderTimeframes(activeTf, showLayersBtn = false) {
  const tfs = ['5m', '15m', '1H', '4H', '1D'];
  return `
    <div class="tf-row">
      <div class="tf-pills">
        ${tfs.map(tf => `<button class="tf-btn ${tf === activeTf ? 'active' : ''}" data-tf="${tf}">${tf}</button>`).join('')}
      </div>
      ${showLayersBtn ? `<button class="layers-toggle-btn" data-action="toggle-layers-panel">${LAYERS_SVG} Layers</button>` : ''}
    </div>
  `;
}

function renderLayerPills(pills, stateLayers, hidden = false) {
  return `
    <div class="layers-bar ${hidden ? 'hidden' : ''}" id="layers-bar">
      <span class="layers-label">Layers</span>
      ${pills.map(p => {
        const isOn = !!stateLayers[p.key];
        return `<button class="layer-pill ${isOn ? `active-${p.color}` : ''}" data-layer-key="${escapeHtml(p.key)}">${escapeHtml(p.label)}</button>`;
      }).join('')}
    </div>
  `;
}

function timeAgo(unixSec) {
  const diffMin = Math.max(1, Math.floor((Date.now() / 1000 - unixSec) / 60));
  if (diffMin < 60) return `${diffMin}m ago`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function pageFooter(isLive, isStale = false) {
  const srcText = !isLive ? 'Simulated fallback data (offline)' : (isStale ? 'Live Binance data (stale)' : 'Live Binance data');
  return `<div class="page-footer-note">${srcText} · Educational analysis only — financial advice නොවෙයි</div>`;
}

// =========================================================================
// HOME PAGE (Preserved Design & Navigation)
// =========================================================================
export function renderHomePage({ coin, tf, candles, isLive, isStale, newsState, confluence, intelligence, watchlist = [], alerts = [], wsConnected = false, topMode = 'hot' }) {
  const topCoins = getTopCoins(topMode, 12);
  const topIsLive = hasLiveTickers();
  const chgCls = coin.change >= 0 ? 'up' : 'down';
  const high24 = coin.high24h || Math.max(...candles.slice(-24).map(c => c.high));
  const low24 = coin.low24h || Math.min(...candles.slice(-24).map(c => c.low));

  let newsHtml = '';
  if (newsState && newsState.ok && Array.isArray(newsState.items) && newsState.items.length > 0) {
    newsHtml = newsState.items.slice(0, 6).map(n => {
      const safeUrl = sanitizeUrl(n.url);
      if (!safeUrl) return '';
      const tagSym = String(n.categories || 'BTC').split('|')[0].toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5) || 'BTC';
      const safeImg = sanitizeUrl(n.imageurl);
      return `
        <a class="news-card news-card-rich" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">
          ${safeImg ? `<img class="news-thumb" src="${escapeHtml(safeImg)}" alt="${escapeHtml(tagSym)}" loading="lazy" />` : ''}
          <div class="news-content">
            <div class="news-meta">
              <span class="news-coin-tag">${coinLogoHtml(tagSym, 'coin-logo-sm')} ${escapeHtml(tagSym)}</span>
              <span>${escapeHtml(n.source)} · ${timeAgo(n.published_on)}</span>
            </div>
            <div class="news-title">${escapeHtml(n.title)}</div>
            ${n.body ? `<div class="news-body">${escapeHtml(n.body)}...</div>` : ''}
          </div>
        </a>
      `;
    }).join('');
  } else {
    newsHtml = `
      <div class="news-unavailable">
        <b>Live Crypto News Unavailable</b>
        <div>${escapeHtml(newsState?.loaded === false ? 'News load වෙනවා…' : newsState?.error || 'Unable to reach CryptoCompare API right now. No fabricated headlines are shown.')}</div>
      </div>
    `;
  }

  return `
    <header class="home-topbar">
      <button class="site-brand-btn" data-route="home">
        <span class="brand-dot"></span>
        <span class="site-name-text">${SITE_NAME}</span>
      </button>

      <div class="search-wrap" data-search-container="1">
        <div class="home-search-input-box">
          ${SEARCH_SVG}
          <input
            type="text"
            class="search-input"
            data-coin-search="1"
            placeholder="Coin search (BTC, SOL...)"
            autocomplete="off"
            spellcheck="false"
          />
        </div>
        <div class="search-dropdown hidden" data-search-dropdown="1"></div>
      </div>

      <div class="topbar-right">
        ${onlineBadgeHtml()}
        <div class="datetime-pill" data-live-clock="1">${formatHeaderDateTime()}</div>
      </div>
    </header>

    ${renderDataStatusBanner(isLive, isStale)}

    <div class="home-subbar">
      <button class="menu-btn" data-action="open-drawer" aria-label="Open analysis menu">${HAMBURGER_SVG}</button>
      <div class="top-coins-strip" aria-label="Top coins today">
        ${topCoins.map(c => `
          <button class="top-coin-chip ${c.pair === coin.pair ? 'active' : ''}" data-select-coin="${escapeHtml(c.pair)}">
            ${coinLogoHtml(c.base, 'coin-logo-sm')}
            <span class="top-coin-sym">${escapeHtml(c.base)}</span>
            <span class="top-coin-price">${formatPrice(c.price)}</span>
            <span class="top-coin-chg ${c.change >= 0 ? 'up' : 'down'}">${formatPct(c.change)}</span>
          </button>
        `).join('')}
      </div>
    </div>
    <div class="top-mode-row">
      <div class="top-mode-tabs" role="tablist" aria-label="Top coins ranking">
        ${TOP_MODES.map(m => `<button class="top-mode-tab ${m.id === topMode ? 'active' : ''}" role="tab" data-top-mode="${m.id}">${m.label}</button>`).join('')}
      </div>
      <span class="top-mode-note">${topIsLive ? 'Live 24h · ≥ $20M volume' : 'Sample list (live tickers loading…)'}</span>
    </div>
    <div class="mtf-open-row">
      <button type="button" class="mtf-open-btn" data-mtf-open="${escapeHtml(coin.pair)}|${escapeHtml(tf)}">🧭 ${escapeHtml(coin.base)} · Multi-Timeframe Bias <span class="mtf-open-tf">${escapeHtml(String(tf).toUpperCase())} included</span></button>
    </div>

    ${watchlist.length ? `
    <section class="card card-compact">
      <div class="card-title-row" style="margin-bottom:6px;">
        <div class="card-title" style="font-size:13.5px;">★ My Watchlist</div>
        <span class="badge badge-amber">${watchlist.length} Saved</span>
      </div>
      <div class="top-coins-strip">
        ${watchlist.map(p => {
          const wc = coinCatalog.find(c => c.pair === p) || { pair: p, base: p.replace(/USDT$/, ''), price: 0, change: 0 };
          return `
            <button class="top-coin-chip ${wc.pair === coin.pair ? 'active' : ''}" data-select-coin="${escapeHtml(wc.pair)}">
              ${coinLogoHtml(wc.base, 'coin-logo-sm')}
              <span class="top-coin-sym">${escapeHtml(wc.base)}</span>
              <span class="top-coin-price">${formatPrice(wc.price)}</span>
              <span class="top-coin-chg ${wc.change >= 0 ? 'up' : 'down'}">${formatPct(wc.change)}</span>
            </button>
          `;
        }).join('')}
      </div>
    </section>
    ` : ''}

    <section class="chart-card">
      <div class="card-title-row" style="margin-bottom:8px;">
        <div style="display:flex;align-items:center;gap:9px;">
          ${coinLogoHtml(coin.base, 'coin-logo-lg')}
          <div>
            <div style="font-size:16px;font-weight:800;line-height:1.15;display:flex;align-items:center;gap:6px;">
              <span>${escapeHtml(coin.base)}/USDT</span>
              <button class="star-btn ${watchlist.includes(coin.pair) ? 'starred' : ''}" data-toggle-star="${escapeHtml(coin.pair)}" title="Add to Watchlist">${watchlist.includes(coin.pair) ? '★' : '☆'}</button>
            </div>
            <div style="font-size:11.5px;color:var(--text-muted);">${wsConnected ? '<span class="ws-dot"></span>Live WS · ' : ''}${escapeHtml(coin.name)}</div>
          </div>
        </div>
        <div style="text-align:right;">
          <div class="live-price-val" style="font-size:18px;" data-live-price="1" data-prefix="$">$${formatPrice(coin.price)}</div>
          <div class="live-pct-val ${chgCls}" data-live-pct="1" data-suffix=" (24h)">${formatPct(coin.change)} (24h)</div>
        </div>
      </div>

      ${renderTimeframes(tf, false)}

      <div class="chart-toolbar">
        <span style="font-size:11px;color:var(--text-muted);">Chart Zoom &amp; Pan</span>
        <div class="zoom-btns">
          <button type="button" class="zoom-btn" data-chart-pan="left" title="Pan Older">◀</button>
          <button type="button" class="zoom-btn" data-chart-zoom="in" title="Zoom In">+</button>
          <button type="button" class="zoom-btn" data-chart-zoom="out" title="Zoom Out">−</button>
          <button type="button" class="zoom-btn" data-chart-pan="right" title="Pan Newer">▶</button>
          <button type="button" class="zoom-btn" data-chart-zoom="reset" title="Reset">Reset</button>
        </div>
      </div>

      <div class="chart-canvas-wrap" style="margin-top:10px;">
        <div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas>
      </div>

      <div class="home-stats-row">
        <div class="home-mini-stat">
          <div class="home-mini-label">24h High</div>
          <div class="home-mini-val up">${formatPrice(high24)}</div>
        </div>
        <div class="home-mini-stat">
          <div class="home-mini-label">24h Low</div>
          <div class="home-mini-val down">${formatPrice(low24)}</div>
        </div>
        <div class="home-mini-stat">
          <div class="home-mini-label">24h Volume</div>
          <div class="home-mini-val">${formatCompactVol(coin.vol || 0)}</div>
        </div>
      </div>
    </section>


    ${confluence && !confluence.insufficientData ? `
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Weighted Confluence Score (${tf})</div>
        <span class="badge badge-${confluence.badgeType}">${confluence.verdict} (${confluence.netScore > 0 ? '+' : ''}${confluence.netScore})</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;">
        <span class="up">Bullish: ${confluence.bullishWeight}%</span>
        <span class="neutral-c">Neutral: ${confluence.neutralWeight}%</span>
        <span class="down">Bearish: ${confluence.bearishWeight}%</span>
      </div>
      <div class="conf-bar">
        <div class="conf-seg-bull" style="width:${confluence.bullishWeight}%"></div>
        <div class="conf-seg-neut" style="width:${confluence.neutralWeight}%"></div>
        <div class="conf-seg-bear" style="width:${confluence.bearishWeight}%"></div>
      </div>
      <div class="kv-list" style="margin-top:6px;">
        ${confluence.pillars.map(p => {
          const cls = p.signal === 'Bullish' ? 'up' : (p.signal === 'Bearish' ? 'down' : 'neutral-c');
          return `<div class="kv-row" style="padding:6px 0;font-size:12px;"><span><b>${escapeHtml(p.name)}</b> (${p.weight}%)</span><span class="${cls}" style="font-weight:700;">${escapeHtml(p.explanation)}</span></div>`;
        }).join('')}
      </div>
      <div class="stat-sub" style="margin-top:6px;">${escapeHtml(confluence.disclaimer)}</div>
    </section>
    ` : ''}

    ${intelligence && !intelligence.insufficientData ? `
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Market Intelligence (${tf})</div>
        <span class="badge badge-blue">${escapeHtml(intelligence.signalQuality.grade)}</span>
      </div>
      <div class="stat-sub" style="margin-bottom:8px;">Engine: ${escapeHtml(intelligence.engineType)}</div>
      <div class="grid-2">
        <div class="stat-box-soft"><div class="stat-label">Market Regime</div><div class="stat-val-sm">${escapeHtml(intelligence.regime)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Trend Strength</div><div class="stat-val-sm">${intelligence.trendStrength.score}/100 · ${escapeHtml(intelligence.trendStrength.label)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Volatility (ATR%)</div><div class="stat-val-sm">${escapeHtml(intelligence.volatility.state)} (${intelligence.volatility.atrPct}%)</div></div>
        <div class="stat-box-soft"><div class="stat-label">Volume Anomaly</div><div class="stat-val-sm">${escapeHtml(intelligence.volumeAnomaly.label)} (${intelligence.volumeAnomaly.rvol ?? '—'}x)</div></div>
        <div class="stat-box-soft"><div class="stat-label">Breakout / Trap</div><div class="stat-val-sm">${escapeHtml(intelligence.breakout.type)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Liquidity State</div><div class="stat-val-sm">${escapeHtml(intelligence.liquidity.summary)}</div></div>
      </div>
    </section>
    ` : ''}

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Price Alert (${escapeHtml(coin.base)}/USDT)</div>
        <button type="button" class="tz-toggle-btn" data-route="scanner">⚡ Open Market Scanner</button>
      </div>
      <div class="alert-form">
        <select id="alert-dir" class="calc-input" style="width:auto;">
          <option value="above">Price Above ≥</option>
          <option value="below">Price Below ≤</option>
        </select>
        <input id="alert-price" type="number" step="any" class="calc-input" style="flex:1;min-width:110px;" placeholder="Target price (e.g. ${coin.price})" />
        <button type="button" id="alert-add-btn" class="alert-btn">+ Set Alert</button>
      </div>
      ${alerts.filter(a => a.pair === coin.pair).map(a => `
        <div class="alert-item">
          <span>🔔 <b>${escapeHtml(a.pair)}</b> ${a.dir === 'above' ? '≥' : '≤'} <b>${formatPrice(a.target)}</b></span>
          <button type="button" class="alert-del" data-del-alert="${escapeHtml(a.id)}">✕</button>
        </div>
      `).join('')}
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">📲 Telegram Bot Alerts</div>
        <span class="badge badge-blue">Auto-Notify</span>
      </div>
      <div class="stat-sub" style="margin-bottom:8px;">Price Alerts සහ Confirmed SMC Setups ඔබේ Telegram වෙත සෘජුවම ලබාගන්න.</div>
      <div id="tg-env-status" class="stat-sub" style="margin-bottom:8px;"></div>
      <div class="calc-grid">
        <div class="calc-field">
          <label>Bot Token</label>
          <input id="tg-token" type="password" class="calc-input" placeholder="123456:ABC-DEF..." value="${escapeHtml(safeLsGet('ca_tg_token'))}" />
        </div>
        <div class="calc-field">
          <label>Chat ID</label>
          <input id="tg-chat" type="text" class="calc-input" placeholder="e.g. 987654321" value="${escapeHtml(safeLsGet('ca_tg_chat'))}" />
        </div>
      </div>
      <div class="calc-field">
        <label>Alert Key (only for server credentials; saved as you type)</label>
        <input id="tg-key" type="password" class="calc-input" value="${escapeHtml(safeLsGet('ca_tg_key'))}" />
      </div>
      <div style="display:flex;gap:8px;margin-top:8px;">
        <button type="button" id="tg-save-btn" class="alert-btn" style="flex:1;">Save Telegram</button>
        <button type="button" id="tg-test-btn" class="tz-toggle-btn" style="flex:1;">Send Test Alert</button>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Technical Analysis Tools (21)</div>
        <span class="badge badge-blue">${escapeHtml(coin.base)}/USDT</span>
      </div>
      <div class="methods-grid">
        ${MENU_ITEMS.slice(1).map(m => `
          <button class="method-btn" data-route="${escapeHtml(m.id)}">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="method-num">${escapeHtml(m.num)}</span>
              <div style="min-width:0;">
                <div class="method-label">${escapeHtml(m.title)}</div>
                <div class="method-cat">${escapeHtml(m.cat)}</div>
              </div>
            </div>
            <span style="color:var(--text-muted);font-size:13px;">›</span>
          </button>
        `).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Top Crypto Technical Analysis Methods</div>
        <span class="badge badge-gray">Tap to Open</span>
      </div>
      <div class="methods-table-wrap">
        <table class="methods-table">
          <thead>
            <tr>
              <th>Category</th>
              <th>Method / Indicator Name</th>
              <th>Best Used For</th>
            </tr>
          </thead>
          <tbody>
            ${METHODS_GUIDE_ROWS.map(row => `
              <tr data-route="${escapeHtml(row.id)}">
                <td class="mt-cat">${escapeHtml(row.cat)}</td>
                <td class="mt-name">${escapeHtml(row.name)}</td>
                <td>${escapeHtml(row.best)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Top Crypto News</div>
        <span class="badge ${newsState?.ok ? 'badge-green' : 'badge-red'}">${newsState?.ok ? `${escapeHtml(newsState.source || 'Live')} Feed` : (newsState?.loaded === false ? 'Loading' : 'Unavailable')}</span>
      </div>
      <div class="news-list">${newsHtml}</div>
    </section>

    ${pageFooter(isLive, isStale)}
  `;
}

// =========================================================================
// PAGE 1: CRYPTO ZONES
// =========================================================================
export function renderZonesPage({ coin, tf, data, layers, layersOpen, isLive, isStale }) {
  const nearestText = Math.abs(data.distRes) < Math.abs(data.distSup) ? 'රතු පෙදෙසයි (Supply)' : 'කොළ පෙදෙසයි (Demand)';
  const dots = (status, col) => {
    const filled = status === 'Fresh' ? 3 : (status === 'Tested' ? 2 : 1);
    return `<span class="strength-dots">${[0, 1, 2].map(i => `<span class="dot ${i < filled ? col : ''}"></span>`).join('')}</span>`;
  };

  return `
    ${renderAnalysisHeader('Crypto Zones', 'LIVE')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, true)}
    ${renderLayerPills([
      { key: 'supply', label: 'Supply', color: 'red' },
      { key: 'demand', label: 'Demand', color: 'green' },
      { key: 'pivots', label: 'මිල හැරුණු තැන', color: 'blue' }
    ], layers, !layersOpen)}

    <section class="chart-card">
      ${pageChartControls()}
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-swatch" style="background:rgba(220,38,38,0.45)"></span> Supply</span>
        <span class="legend-item"><span class="legend-swatch" style="background:rgba(22,163,74,0.45)"></span> Demand</span>
        <span class="legend-item"><span class="legend-circle"></span> මිල හැරුණු තැන</span>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.badgeType}">${data.positionBadge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico down">↘</span><span>රතු පෙදෙස: මිල මෙතනින් බොහෝවිට පහළට හැරුණා (${formatPrice(data.supply.low)} – ${formatPrice(data.supply.high)})</span></li>
        <li><span class="insight-ico up">↗</span><span>කොළ පෙදෙස: මිල මෙතනින් බොහෝවිට ඉහළට හැරුණා (${formatPrice(data.demand.low)} – ${formatPrice(data.demand.high)})</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">◎</span><span>දැන් මිල කලාප දෙක අතරයි. ළඟම තියෙන්නේ ${nearestText}</span></li>
      </ul>
    </section>

    <div class="grid-2">
      <div class="stat-box">
        <div class="stat-label">ළඟම Resistance</div>
        <div class="stat-val down">${formatPrice(data.supply.high)}</div>
        <div class="stat-sub">${formatPct(data.distRes)} ඉහළින්</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">ළඟම Support</div>
        <div class="stat-val up">${formatPrice(data.demand.low)}</div>
        <div class="stat-sub">${formatPct(data.distSup)} පහළින්</div>
      </div>
    </div>

    <section class="card">
      <div class="kv-list">
        <div class="kv-row">
          <div class="kv-left"><span class="badge badge-red">Supply</span><span class="kv-mid">${formatPrice(data.supply.low)} – ${formatPrice(data.supply.high)}</span></div>
          <div class="kv-left">${dots(data.supply.status, 'red')}<span class="kv-right">${data.supply.status}</span></div>
        </div>
        <div class="kv-row">
          <div class="kv-left"><span class="badge badge-green">Demand</span><span class="kv-mid">${formatPrice(data.demand.low)} – ${formatPrice(data.demand.high)}</span></div>
          <div class="kv-left">${dots(data.demand.status, 'green')}<span class="kv-right">${data.demand.status}</span></div>
        </div>
        ${data.brokenSupport ? `
        <div class="kv-row">
          <div class="kv-left"><span class="badge badge-gray">Secondary Support</span><span class="kv-mid">${formatPrice(data.brokenSupport)}</span></div>
          <div class="kv-left">${dots('Tested', 'gray')}<span class="kv-right">Historical</span></div>
        </div>` : ''}
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:10px;">මුල් වතාවද? මෙහෙම බලන්න</div>
      <div class="grid-2" style="margin-bottom:8px;">
        <div class="guide-box"><div class="guide-box-icon">👁</div>නිල් ඉර (මිල) කොහෙද බලන්න</div>
        <div class="guide-box"><div class="guide-box-icon">▢</div>ළඟම රතු/කොළ කොටුව සොයන්න</div>
      </div>
      <div class="guide-box"><div class="guide-box-icon">✓</div>Fresh කොටු ශක්තිමත්. Broken ඒවා නොසලකන්න</div>
    </section>

    ${pageFooter(isLive, isStale)}
  `;
}

// =========================================================================
// PAGE 2: SMC / ICT (Authentic Structure + 4-TF MTF + LONG / SHORT / NO TRADE)
// =========================================================================
const TRUST_BADGE = { green: 'badge-green', amber: 'badge-amber', red: 'badge-red', gray: 'badge-gray' };

/** Full reliability card (Backtest page). */
export function renderReliabilityCard(rel, coin, tf) {
  if (!rel) return '';
  const st = rel.stats || {};
  const cls = TRUST_BADGE[rel.tone] || 'badge-gray';
  return `
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Signal Reliability · ${escapeHtml(coin.base)}/USDT · ${escapeHtml(tf)}</div>
        <span class="badge ${cls}">${escapeHtml(rel.grade)} · ${escapeHtml(rel.label)}</span>
      </div>
      <div class="info-note"><span class="info-ico">${rel.allowTrust ? 'i' : '!'}</span><span><b>${escapeHtml(rel.headline)}</b> ${escapeHtml(rel.advice)}</span></div>
      ${rel.n >= 10 ? `
        <div class="grid-2" style="margin:10px 0;">
          <div class="stat-box-soft"><div class="stat-label">Win rate (95% range)</div><div class="stat-val-sm">${st.winRatePct}%</div><div class="stat-sub">${st.winRateLowPct}% – ${st.winRateHighPct}% · break-even ${st.breakEvenWinRatePct}%</div></div>
          <div class="stat-box-soft"><div class="stat-label">Avg R per trade (95% range)</div><div class="stat-val-sm ${st.avgR >= 0 ? 'up' : 'down'}">${st.avgR}R</div><div class="stat-sub">${st.avgRLow}R to ${st.avgRHigh}R</div></div>
          <div class="stat-box-soft"><div class="stat-label">Profit factor (costs x2)</div><div class="stat-val-sm ${st.stressedProfitFactor >= 1 ? 'up' : 'down'}">${st.profitFactor} (${st.stressedProfitFactor})</div></div>
          <div class="stat-box-soft"><div class="stat-label">Longest losing streak</div><div class="stat-val-sm">${st.maxLosingStreak}</div><div class="stat-sub">Max drawdown ${st.maxDrawdownPct}%</div></div>
        </div>
        <ul class="checklist">
          ${rel.checks.map(c => `<li>${c.na ? '<span class="chk-no"></span>' : (c.ok ? '<span class="chk-ok">✓</span>' : '<span class="chk-no"></span>')}<span>${escapeHtml(c.label)}${c.na ? ' (not enough data)' : ''}</span></li>`).join('')}
        </ul>
      ` : ''}
      ${rel.notes.map(n => `<div class="stat-sub" style="margin-top:6px;">• ${escapeHtml(n)}</div>`).join('')}
    </section>
  `;
}

/** Small banner for the SMC page. `trust` is a cached summary or null. */
export function renderTrustBanner(trust, coin, tf, hasSignal) {
  if (!trust) {
    return `
      <div class="info-note"><span class="info-ico">!</span><span><b>Not validated yet.</b> No backtest evidence is stored for ${escapeHtml(coin.base)}/USDT on ${escapeHtml(tf)}. Open the <a href="#backtest" style="color:inherit;text-decoration:underline;">Backtester</a> once to grade this signal. Until then treat the levels as an idea, not a recommendation.</span></div>`;
  }
  const cls = TRUST_BADGE[trust.tone] || 'badge-gray';
  const ageMin = Math.max(0, Math.round((Date.now() - (trust.at || 0)) / 60000));
  const age = ageMin < 90 ? `${ageMin} min ago` : `${Math.round(ageMin / 60)} h ago`;
  const warn = hasSignal && trust.grade !== 'B';
  return `
    <div class="info-note"><span class="info-ico">${warn ? '!' : 'i'}</span><span><span class="badge ${cls}">${escapeHtml(trust.grade)} · ${escapeHtml(trust.label)}</span> ${escapeHtml(trust.headline)} <i>${escapeHtml(trust.advice)}</i> <span style="opacity:.7;">(${trust.n} trades, graded ${escapeHtml(age)} · <a href="#backtest" style="color:inherit;text-decoration:underline;">details</a>)</span></span></div>`;
}

export function renderSMCPage({ coin, tf, data, layers, layersOpen, isLive, isStale, kzTz = 'SLST', trust = null, futures = null, btcCorr = null }) {
  const mtfStyle = (b) => {
    if (b === 'Bullish') return 'background:#dcfce7;color:#15803d;';
    if (b === 'Bearish') return 'background:#fee2e2;color:#b91c1c;';
    if (b === 'Unavailable') return 'background:#f3f4f6;color:#6b7280;';
    return 'background:#fef3c7;color:#b45309;';
  };
  const kzPos = Math.max(0, Math.min(99, (data.utcHours / 24) * 100));
  const klPct = (lv) => formatPct(((lv - data.price) / data.price) * 100);
  const setupBadgeCls = data.setup.status === 'ENTRY CONFIRMED' ? 'badge-green' : (data.setup.status === 'WAITING FOR ENTRY' ? 'badge-blue' : (data.setup.status === 'SETUP DETECTED' ? 'badge-amber' : (data.setup.status === 'INVALIDATED' ? 'badge-red' : 'badge-gray')));

  return `
    ${renderAnalysisHeader('SMC / ICT', 'Closed candles only')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, true)}
    ${renderLayerPills([
      { key: 'ob', label: 'Order Blocks', color: 'green' },
      { key: 'fvg', label: 'FVG', color: 'blue' },
      { key: 'sweep', label: 'Sweep', color: 'red' }
    ], layers, !layersOpen)}

    <section class="chart-card">
      ${pageChartControls()}
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-swatch" style="background:#dc2626"></span> Bearish OB</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#16a34a"></span> Bullish OB</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#2563eb"></span> FVG</span>
        <span class="legend-item"><span class="legend-circle"></span> Sweep</span>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-amber">${data.zoneBadge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico down">↘</span><span>Bearish OB: ${data.bearishOB ? `${formatPrice(data.bearishOB.low)} – ${formatPrice(data.bearishOB.high)} (${data.bearishOB.status})` : 'No valid Bearish OB detected'}</span></li>
        <li><span class="insight-ico up">↗</span><span>Bullish OB: ${data.bullishOB ? `${formatPrice(data.bullishOB.low)} – ${formatPrice(data.bullishOB.high)} (${data.bullishOB.status})` : 'No valid Bullish OB detected'}</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">▢</span><span>FVG: ${data.fvg ? `${data.fvg.type} (${formatPrice(data.fvg.low)} – ${formatPrice(data.fvg.high)}, ${data.fvg.status})` : 'No valid Fair Value Gap detected'}</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">◎</span><span>දැන් මිල range එකේ ${Math.round(data.pctInRange)}% මට්ටමේ පවතී (Structure: <b>${data.structureTrend}</b>)</span></li>
      </ul>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Multi-timeframe bias (1D · 4H · 1H · 15m · 5m)</div>
        <span class="badge ${data.bias.hasConflict ? 'badge-red' : (data.bias.trendAligned ? 'badge-green' : 'badge-amber')}">${data.bias.hasConflict ? 'Conflict' : (data.bias.trendAligned ? 'Aligned' : 'Mixed')}</span>
      </div>
      <div class="info-note"><span class="info-ico">i</span><span>HTF Bias (1D/4H): <b>${data.bias.htfBias}</b> · LTF Confirm (1H/15m/5m): <b>${data.bias.ltfConfirm}</b>${data.bias.missingTimeframes?.length ? ` · Missing: <b>${data.bias.missingTimeframes.join(', ')}</b>` : ''}</span></div>
      <div class="grid-5">
        <div class="mtf-box" style="${mtfStyle(data.bias.d1)}"><div class="mtf-tf">1D</div><div class="mtf-val">${data.bias.d1}</div></div>
        <div class="mtf-box" style="${mtfStyle(data.bias.h4)}"><div class="mtf-tf">4H</div><div class="mtf-val">${data.bias.h4}</div></div>
        <div class="mtf-box" style="${mtfStyle(data.bias.h1)}"><div class="mtf-tf">1H</div><div class="mtf-val">${data.bias.h1}</div></div>
        <div class="mtf-box" style="${mtfStyle(data.bias.m15)}"><div class="mtf-tf">15m</div><div class="mtf-val">${data.bias.m15}</div></div>
        <div class="mtf-box" style="${mtfStyle(data.bias.m5)}"><div class="mtf-tf">5m</div><div class="mtf-val">${data.bias.m5}</div></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Market structure (${tf})</div>
      <div class="grid-2">
        <div class="stat-box-soft"><div class="stat-label">Last BOS</div><div class="stat-val-sm">${data.lastBOS ? `${data.lastBOS.dir} · ${formatPrice(data.lastBOS.level)}` : 'None'}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Last CHoCH</div><div class="stat-val-sm">${data.lastCHoCH ? `${data.lastCHoCH.dir} · ${formatPrice(data.lastCHoCH.level)}` : 'None'}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Swing high</div><div class="stat-val-sm">${formatPrice(data.swingHigh)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Swing low</div><div class="stat-val-sm">${formatPrice(data.swingLow)}</div></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Premium / discount</div>
      <div class="pd-bar-wrap">
        <div class="pd-seg-disc"><div class="pd-seg-ote"></div></div>
        <div class="pd-seg-prem"></div>
        <div class="pd-eq-line"></div>
        <div class="pd-marker" style="left:${Math.max(4, Math.min(96, data.pctInRange))}%"></div>
      </div>
      <div class="pd-labels">
        <span>${formatPrice(data.swingLow)}</span>
        <span style="color:var(--green-dark);font-weight:700;">OTE</span>
        <span>EQ (${formatPrice(data.eq)})</span>
        <span>${formatPrice(data.swingHigh)}</span>
      </div>
      <div class="stat-sub">Buy OTE: <b>${formatPrice(data.oteLow)} – ${formatPrice(data.oteHigh)}</b> · Sell OTE: <b>${formatPrice(data.oteShortLow)} – ${formatPrice(data.oteShortHigh)}</b></div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Key levels</div>
      <div class="kv-list">
        <div class="kv-row"><span>PWH (prev week high)</span><span class="kv-mid">${formatPrice(data.keyLevels.pwh)} <span class="${data.keyLevels.pwh >= data.price ? 'down' : 'up'}">${klPct(data.keyLevels.pwh)}</span></span></div>
        <div class="kv-row"><span>PDH (prev day high)</span><span class="kv-mid">${formatPrice(data.keyLevels.pdh)} <span class="${data.keyLevels.pdh >= data.price ? 'down' : 'up'}">${klPct(data.keyLevels.pdh)}</span></span></div>
        <div class="kv-row"><span>PDL (prev day low)</span><span class="kv-mid">${formatPrice(data.keyLevels.pdl)} <span class="${data.keyLevels.pdl < data.price ? 'up' : 'down'}">${klPct(data.keyLevels.pdl)}</span></span></div>
        <div class="kv-row"><span>PWL (prev week low)</span><span class="kv-mid">${formatPrice(data.keyLevels.pwl)} <span class="${data.keyLevels.pwl < data.price ? 'up' : 'down'}">${klPct(data.keyLevels.pwl)}</span></span></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Zones and liquidity</div>
      <div class="kv-list">
        <div class="kv-row"><div class="kv-left"><span class="badge badge-red">Bearish OB</span><span class="kv-mid">${data.bearishOB ? `${formatPrice(data.bearishOB.low)} – ${formatPrice(data.bearishOB.high)}` : 'None'}</span></div><span class="kv-right">${data.bearishOB ? data.bearishOB.status : '—'}</span></div>
        <div class="kv-row"><div class="kv-left"><span class="badge badge-green">Bullish OB</span><span class="kv-mid">${data.bullishOB ? `${formatPrice(data.bullishOB.low)} – ${formatPrice(data.bullishOB.high)}` : 'None'}</span></div><span class="kv-right">${data.bullishOB ? data.bullishOB.status : '—'}</span></div>
        <div class="kv-row"><div class="kv-left"><span class="badge badge-blue">${data.fvg ? data.fvg.type : 'FVG'}</span><span class="kv-mid">${data.fvg ? `${formatPrice(data.fvg.low)} – ${formatPrice(data.fvg.high)}` : 'None'}</span></div><span class="kv-right">${data.fvg ? data.fvg.status : '—'}</span></div>
        <div class="kv-row"><div class="kv-left"><span class="badge badge-amber">BSL / EQH</span><span class="kv-mid">${data.eqh ? formatPrice(data.eqh.level) : formatPrice(data.swingHigh)}</span></div><span class="kv-right">${data.bslSweep ? 'Swept' : 'Resting'}</span></div>
        <div class="kv-row"><div class="kv-left"><span class="badge badge-amber">SSL / EQL</span><span class="kv-mid">${data.eql ? formatPrice(data.eql.level) : formatPrice(data.swingLow)}</span></div><span class="kv-right">${data.sslSweep ? 'Swept' : 'Resting'}</span></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Kill zones (${kzTz === 'SLST' ? 'SLST +05:30' : 'UTC'})</div>
        <button type="button" class="tz-toggle-btn" data-action="toggle-kz-tz">Switch to ${kzTz === 'SLST' ? 'UTC' : 'SLST (+05:30)'}</button>
      </div>
      <div class="kz-bar">
        <div class="kz-seg kz-asia" style="left:${killZoneList()[0][1] / 24 * 100}%"></div>
        <div class="kz-seg kz-london" style="left:${killZoneList()[1][1] / 24 * 100}%"></div>
        <div class="kz-seg kz-ny" style="left:${killZoneList()[2][1] / 24 * 100}%"></div>
        <div class="kz-now" style="left:${kzPos}%"></div>
      </div>
      <div class="pd-labels">
        <span>Asia (${kzLabel(killZoneList()[0][1], killZoneList()[0][2], kzTz === 'SLST' ? 5.5 : 0)})</span>
        <span>London (${kzLabel(killZoneList()[1][1], killZoneList()[1][2], kzTz === 'SLST' ? 5.5 : 0)})</span>
        <span>NY (${kzLabel(killZoneList()[2][1], killZoneList()[2][2], kzTz === 'SLST' ? 5.5 : 0)})</span>
      </div>
      <div class="stat-sub">දැන්: <b>${data.activeKZ}</b></div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Trade Setup Engine ${data.setup.direction && data.setup.direction !== 'NONE' ? `(${data.setup.direction})` : ''}</div>
        <span class="badge ${setupBadgeCls}">${escapeHtml(data.setup.status)}</span>
      </div>
      <div class="info-note"><span class="info-ico">i</span><span><b>${escapeHtml(data.setup.status)}:</b> ${escapeHtml(data.setup.reason || '')}</span></div>
      ${renderTrustBanner(trust, coin, tf, data.setup.entryMid != null)}
      <div class="stat-sub" style="margin:4px 0 8px;">A setup is a rule-based idea, not a prediction. No setup has a guaranteed win rate.</div>
      ${data.setup.entryMid != null ? `
        <div class="grid-2">
          <div class="stat-box-soft"><div class="stat-label">Entry Zone (${escapeHtml(data.setup.entrySource || '')})</div><div class="stat-val-sm">${formatPrice(data.setup.entryLow)} – ${formatPrice(data.setup.entryHigh)}</div><div class="stat-sub">Proximity: ${escapeHtml(data.setup.proximity?.state || '')} (${data.setup.proximity?.distancePct ?? 0}%)</div></div>
          <div class="stat-box-soft"><div class="stat-label">${data.setup.entryType === 'MARKET' ? 'Entry · MARKET (now)' : 'Entry · LIMIT (zone mid)'}</div><div class="stat-val-sm">${formatPrice(data.setup.entryPrice)}</div><div class="stat-sub">${data.setup.entryType === 'MARKET' ? 'Closed-candle trigger confirmed' : 'Do not enter until price reaches it'}</div></div>
          <div class="stat-box-soft"><div class="stat-label">Stop Loss (${data.setup.riskInAtr} ATR · ${data.setup.slPct}%)</div><div class="stat-val-sm down">${formatPrice(data.setup.stopLoss)}</div><div class="stat-sub">Beyond sweep wick / zone</div></div>
          <div class="stat-box-soft"><div class="stat-label">TP1 / TP2 / TP3</div><div class="stat-val-sm up">${formatPrice(data.setup.tp1)}${data.setup.tp2 ? ` / ${formatPrice(data.setup.tp2)}` : ''}${data.setup.tp3 ? ` / ${formatPrice(data.setup.tp3)}` : ''}</div></div>
          <div class="stat-box-soft"><div class="stat-label">RR after fees (TP1 / TP2)</div><div class="stat-val-sm">1:${data.setup.rr1} / 1:${data.setup.rr2}</div></div>
        </div>
      ` : (data.setup.reference && !data.setup.signalsDisabled ? `
        <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);margin-bottom:6px;">Reference Levels (${data.setup.reference.direction} · Unconfirmed / Rejected)</div>
        <div class="grid-2" style="opacity:0.82;">
          <div class="stat-box-soft"><div class="stat-label">Ref Entry Zone</div><div class="stat-val-sm">${formatPrice(data.setup.reference.entryLow)} – ${formatPrice(data.setup.reference.entryHigh)}</div></div>
          <div class="stat-box-soft"><div class="stat-label">Ref Stop Loss</div><div class="stat-val-sm down">${formatPrice(data.setup.reference.stopLoss)}</div></div>
          <div class="stat-box-soft"><div class="stat-label">Ref TP1 / TP2</div><div class="stat-val-sm up">${formatPrice(data.setup.reference.tp1)}${data.setup.reference.tp2 ? ` / ${formatPrice(data.setup.reference.tp2)}` : ''}</div></div>
          <div class="stat-box-soft"><div class="stat-label">Ref RR (TP1 / TP2)</div><div class="stat-val-sm">1:${data.setup.reference.rr1} / 1:${data.setup.reference.rr2}</div></div>
        </div>
      ` : '')}
      <ul class="checklist">
        ${data.setup.checks.map(c => `<li>${c.ok ? '<span class="chk-ok">✓</span>' : '<span class="chk-no"></span>'}<span>${escapeHtml(c.label)}</span></li>`).join('')}
      </ul>
    </section>
    ${futures && futures.ok ? `
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Futures Sentiment (Binance Perpetual)</div>
        <span class="badge ${futures.fundingRate > 0.0005 ? 'badge-red' : (futures.fundingRate < -0.0003 ? 'badge-green' : 'badge-blue')}">Funding ${futures.fundingRate != null ? `${(futures.fundingRate * 100).toFixed(4)}%` : '—'}</span>
      </div>
      <div class="grid-2">
        <div class="stat-box-soft"><div class="stat-label">Open Interest</div><div class="stat-val-sm">${futures.openInterest != null ? formatCompactVol(futures.openInterest * (futures.markPrice || data.price)) : '—'}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Long / Short Ratio</div><div class="stat-val-sm">${futures.longShortRatio != null ? futures.longShortRatio.toFixed(2) : '—'}</div><div class="stat-sub">${futures.longAccount != null ? `L ${Math.round(futures.longAccount * 100)}% / S ${Math.round(futures.shortAccount * 100)}%` : 'Global accounts'}</div></div>
      </div>
    </section>
    ` : ''}

    ${btcCorr && coin.pair !== 'BTCUSDT' ? `
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">BTC Correlation Filter</div>
        <span class="badge ${btcCorr.btcTrend === 'Bullish' ? 'badge-green' : (btcCorr.btcTrend === 'Bearish' ? 'badge-red' : 'badge-amber')}">BTC ${btcCorr.btcTrend} (${btcCorr.btcChgPct >= 0 ? '+' : ''}${btcCorr.btcChgPct}%)</span>
      </div>
      <div class="info-note"><span class="info-ico">i</span><span>Correlation with BTC: <b>${btcCorr.corr} (${btcCorr.strength})</b>. ${Math.abs(btcCorr.corr) >= 0.65 && data.setup.direction && ((data.setup.direction === 'LONG' && btcCorr.btcTrend === 'Bearish') || (data.setup.direction === 'SHORT' && btcCorr.btcTrend === 'Bullish')) ? '⚠ <b>Warning:</b> Setup direction opposes BTC trend!' : 'BTC trend check complete.'}</span></div>
    </section>
    ` : ''}

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Futures Position, Leverage &amp; Risk Calculator</div>
        <span class="badge badge-blue">Pro Risk Mgmt</span>
      </div>
      <div class="calc-grid">
        <div class="calc-field">
          <label>Account Balance (USDT)</label>
          <input id="rc-balance" type="number" step="any" class="calc-input" value="1000" />
        </div>
        <div class="calc-field">
          <label>Risk per Trade (%)</label>
          <input id="rc-risk" type="number" step="0.1" class="calc-input" value="1" />
        </div>
        <div class="calc-field">
          <label>Leverage (1x–125x)</label>
          <input id="rc-lev" type="number" min="1" max="125" step="1" class="calc-input" value="5" />
        </div>
        <div class="calc-field">
          <label>Daily Max Loss (%)</label>
          <input id="rc-daily" type="number" step="0.5" class="calc-input" value="3" />
        </div>
        <div class="calc-field">
          <label>Entry Price</label>
          <input id="rc-entry" type="number" step="any" class="calc-input" value="${(data.setup.entryMid || data.setup.reference?.entryMid) ? Number((data.setup.entryMid || data.setup.reference.entryMid).toPrecision(8)) : Number(data.price.toPrecision(8))}" />
        </div>
        <div class="calc-field">
          <label>Stop Loss Price</label>
          <input id="rc-sl" type="number" step="any" class="calc-input" value="${(data.setup.stopLoss || data.setup.reference?.stopLoss) ? Number((data.setup.stopLoss || data.setup.reference.stopLoss).toPrecision(8)) : Number((data.price * 0.98).toPrecision(8))}" />
        </div>
      </div>
      <div class="grid-2" id="rc-output">
        <div class="stat-box-soft"><div class="stat-label">Max Risk / Daily Limit</div><div class="stat-val-sm down" id="rc-risk-usd">$10.00</div></div>
        <div class="stat-box-soft"><div class="stat-label">Position Size / Margin</div><div class="stat-val-sm" id="rc-pos-usd">—</div></div>
        <div class="stat-box-soft"><div class="stat-label">Coin Quantity</div><div class="stat-val-sm" id="rc-qty">—</div></div>
        <div class="stat-box-soft"><div class="stat-label">Est. Liquidation / SL%</div><div class="stat-val-sm" id="rc-sl-pct">—</div></div>
      </div>
    </section>


    ${pageFooter(isLive, isStale)}
  `;
}

// =========================================================================
// PAGE 3: PATTERNS
// =========================================================================
const CANDLE_GUIDE = [
  { name: 'Hammer', tag: 'Bullish', cls: 'green', desc: 'පහළට ගිහින් ආපහු ඉහළට ඇදුණා. පතුලක පෙනෙනවා', svg: `<svg width="60" height="50" viewBox="0 0 60 50"><line x1="30" y1="8" x2="30" y2="44" stroke="#16a34a" stroke-width="2"/><rect x="24" y="10" width="12" height="9" fill="#16a34a" rx="1"/></svg>` },
  { name: 'Shooting star', tag: 'Bearish', cls: 'red', desc: 'ඉහළට ගිහින් ආපහු පහළට ඇදුණා. මුදුනක පෙනෙනවා', svg: `<svg width="60" height="50" viewBox="0 0 60 50"><line x1="30" y1="6" x2="30" y2="42" stroke="#dc2626" stroke-width="2"/><rect x="24" y="31" width="12" height="9" fill="#dc2626" rx="1"/></svg>` },
  { name: 'Doji', tag: 'Neutral', cls: 'gray', desc: 'ගැනුම්කරුවන් සහ විකුණුම්කරුවන් සමානයි. ඊළඟ candle බලන්න', svg: `<svg width="60" height="50" viewBox="0 0 60 50"><line x1="30" y1="8" x2="30" y2="42" stroke="#6b7280" stroke-width="1.8"/><line x1="21" y1="25" x2="39" y2="25" stroke="#374151" stroke-width="2.2"/></svg>` },
  { name: 'Bullish engulfing', tag: 'Bullish', cls: 'green', desc: 'ලොකු කොළ candle එකක් කලින් රතු එක සම්පූර්ණයෙන් වහනවා', svg: `<svg width="70" height="50" viewBox="0 0 70 50"><line x1="25" y1="16" x2="25" y2="34" stroke="#dc2626" stroke-width="1.6"/><rect x="20" y="19" width="10" height="12" fill="#dc2626"/><line x1="43" y1="9" x2="43" y2="41" stroke="#16a34a" stroke-width="1.8"/><rect x="36" y="13" width="14" height="24" fill="#16a34a"/></svg>` },
  { name: 'Bearish engulfing', tag: 'Bearish', cls: 'red', desc: 'ලොකු රතු candle එකක් කලින් කොළ එක සම්පූර්ණයෙන් වහනවා', svg: `<svg width="70" height="50" viewBox="0 0 70 50"><line x1="25" y1="16" x2="25" y2="34" stroke="#16a34a" stroke-width="1.6"/><rect x="20" y="19" width="10" height="12" fill="#16a34a"/><line x1="43" y1="9" x2="43" y2="41" stroke="#dc2626" stroke-width="1.8"/><rect x="36" y="13" width="14" height="24" fill="#dc2626"/></svg>` },
  { name: 'Morning star', tag: 'Bullish', cls: 'green', desc: 'රතු, පොඩි, කොළ candle 3ක්. පහළ trend එක නවතිනවා', svg: `<svg width="80" height="50" viewBox="0 0 80 50"><rect x="14" y="12" width="11" height="18" fill="#dc2626"/><line x1="40" y1="30" x2="40" y2="42" stroke="#6b7280" stroke-width="1.6"/><rect x="36" y="34" width="8" height="4" fill="#6b7280"/><rect x="55" y="12" width="11" height="19" fill="#16a34a"/></svg>` },
  { name: 'Evening star', tag: 'Bearish', cls: 'red', desc: 'කොළ, පොඩි, රතු candle 3ක්. ඉහළ trend එක නවතිනවා', svg: `<svg width="80" height="50" viewBox="0 0 80 50"><rect x="14" y="18" width="11" height="18" fill="#16a34a"/><line x1="40" y1="8" x2="40" y2="20" stroke="#6b7280" stroke-width="1.6"/><rect x="36" y="12" width="8" height="4" fill="#6b7280"/><rect x="55" y="18" width="11" height="19" fill="#dc2626"/></svg>` },
  { name: 'Marubozu', tag: 'Momentum', cls: 'gray', desc: 'wick නෑ. එක පැත්තකට බලවත් ගමනක්', svg: `<svg width="60" height="50" viewBox="0 0 60 50"><rect x="23" y="9" width="14" height="32" fill="#16a34a" rx="1"/></svg>` }
];

const CHART_GUIDE = [
  { name: 'Double top', tag: 'Reversal · bearish', cls: 'red', desc: 'එකම මුදුනක් දෙපාරක් අල්ලලා හැරෙනවා, neckline බිඳුණොත් පහළට', svg: `<svg width="96" height="50" viewBox="0 0 96 50"><line x1="12" y1="34" x2="84" y2="34" stroke="#9ca3af" stroke-dasharray="3 3"/><polyline points="12,42 30,14 48,34 66,14 84,44" fill="none" stroke="#dc2626" stroke-width="2"/></svg>` },
  { name: 'Double bottom', tag: 'Reversal · bullish', cls: 'green', desc: 'එකම පතුලක් දෙපාරක් අල්ලලා හැරෙනවා, neckline බිඳුණොත් ඉහළට', svg: `<svg width="96" height="50" viewBox="0 0 96 50"><line x1="12" y1="16" x2="84" y2="16" stroke="#9ca3af" stroke-dasharray="3 3"/><polyline points="12,10 30,38 48,16 66,38 84,8" fill="none" stroke="#16a34a" stroke-width="2"/></svg>` },
  { name: 'Head & shoulders', tag: 'Reversal · bearish', cls: 'red', desc: 'මැද මුදුන ඉහළම, දෙපැත්තේ පොඩි මුදුන් දෙකක්', svg: `<svg width="96" height="50" viewBox="0 0 96 50"><line x1="10" y1="35" x2="86" y2="35" stroke="#9ca3af" stroke-dasharray="3 3"/><polyline points="10,42 24,22 36,35 48,10 60,35 72,22 86,44" fill="none" stroke="#dc2626" stroke-width="2"/></svg>` },
  { name: 'Inverse H&S', tag: 'Reversal · bullish', cls: 'green', desc: 'මැද පතුල ගැඹුරුම, දෙපැත්තේ පොඩි පතුල් දෙකක්', svg: `<svg width="96" height="50" viewBox="0 0 96 50"><line x1="10" y1="16" x2="86" y2="16" stroke="#9ca3af" stroke-dasharray="3 3"/><polyline points="10,10 24,28 36,16 48,42 60,16 72,28 86,8" fill="none" stroke="#16a34a" stroke-width="2"/></svg>` },
  { name: 'Ascending triangle', tag: 'Continuation · bullish', cls: 'green', desc: 'පැතලි උඩ රේඛාවක්, ඉහළ යන පහළ රේඛාවක්. බොහෝවිට ඉහළට break වෙනවා', svg: `<svg width="96" height="50" viewBox="0 0 96 50"><line x1="12" y1="16" x2="82" y2="16" stroke="#9ca3af" stroke-dasharray="3 3"/><line x1="12" y1="42" x2="80" y2="18" stroke="#9ca3af" stroke-dasharray="3 3"/><polyline points="14,40 28,16 40,32 54,16 64,25 76,16 86,8" fill="none" stroke="#16a34a" stroke-width="2"/></svg>` },
  { name: 'Descending triangle', tag: 'Continuation · bearish', cls: 'red', desc: 'පැතලි පහළ රේඛාවක්, පහළ යන උඩ රේඛාවක්. බොහෝවිට පහළට break වෙනවා', svg: `<svg width="96" height="50" viewBox="0 0 96 50"><line x1="12" y1="36" x2="82" y2="36" stroke="#9ca3af" stroke-dasharray="3 3"/><line x1="12" y1="10" x2="80" y2="34" stroke="#9ca3af" stroke-dasharray="3 3"/><polyline points="14,12 28,36 40,20 54,36 64,28 76,36 86,44" fill="none" stroke="#dc2626" stroke-width="2"/></svg>` },
  { name: 'Bull flag', tag: 'Continuation · bullish', cls: 'green', desc: 'වේගවත් ඉහළ ගමනකට පස්සේ පොඩි පහළ channel එකක්', svg: `<svg width="96" height="50" viewBox="0 0 96 50"><polyline points="14,42 36,12 48,22 58,15 68,25 84,8" fill="none" stroke="#16a34a" stroke-width="2"/></svg>` },
  { name: 'Falling wedge', tag: 'Reversal · bullish', cls: 'green', desc: 'හැකිලෙන පහළ යන හැඩය. ඉහළට break වෙන්න පුළුවන්', svg: `<svg width="96" height="50" viewBox="0 0 96 50"><line x1="14" y1="12" x2="78" y2="30" stroke="#9ca3af" stroke-dasharray="3 3"/><line x1="14" y1="28" x2="78" y2="36" stroke="#9ca3af" stroke-dasharray="3 3"/><polyline points="16,14 30,30 42,20 54,33 66,26 84,12" fill="none" stroke="#16a34a" stroke-width="2"/></svg>` }
];

export function renderPatternsPage({ coin, tf, data, layers, layersOpen, isLive, isStale }) {
  const cp = data.chartPattern;
  return `
    ${renderAnalysisHeader('Patterns', 'Closed candles only')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, true)}
    ${renderLayerPills([
      { key: 'bottoms', label: 'Bottoms', color: 'green' },
      { key: 'candlePat', label: 'Candle pattern', color: 'blue' },
      { key: 'neckline', label: 'Neckline', color: 'gold' }
    ], layers, !layersOpen)}

    <section class="chart-card">
      ${pageChartControls()}
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-circle" style="border-color:#16a34a"></span> Bottoms</span>
        <span class="legend-item"><span class="legend-swatch" style="border:1.5px dashed #2563eb;background:transparent"></span> Candle pattern</span>
        <span class="legend-item"><span class="legend-line" style="background:#f59e0b"></span> Neckline</span>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${cp.status === 'Confirmed' ? 'green' : 'amber'}">${data.badge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico" style="color:var(--blue)">◎</span><span><b>${cp.name}:</b> ${cp.status === 'None' ? 'දැනට පැහැදිලි double bottom එකක් නැහැ.' : (cp.status === 'Failed' ? `මිල ${formatPrice(cp.baseLevel)} ට යටින් close වුණා, pattern එක අසාර්ථකයි.` : `මිල ${formatPrice(cp.baseLevel)} ළඟින් ආධාරකය අල්ලා හැරුණා.`)}</span></li>
        <li><span class="insight-ico up">↗</span><span><b>${data.primaryCandle.name}:</b> ${data.primaryCandle.status === 'None' ? 'අවසන් candles වල පැහැදිලි reversal pattern එකක් නැත' : 'Closed candle මගින් confirm විය'}</span></li>
        ${cp.status === 'None' || cp.status === 'Failed' ? '' : `<li><span class="insight-ico" style="color:var(--amber)">◯</span><span>Neckline ${formatPrice(cp.neckline)} ට උඩින් candle එකක් close වුණොත් විතරයි pattern එක confirm</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">▢</span><span>Confirm වුණොත් target <b>${formatPrice(cp.target)}</b></span></li>`}
      </ul>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Detected now (${tf})</div>
      <div class="kv-list">
        ${data.detectedList.map(d => {
          const stCls = d.status === 'Confirmed' ? 'up' : (d.status === 'Failed' ? 'down' : '');
          const stCol = d.status === 'Forming' ? 'color:var(--amber);' : '';
          return `<div class="kv-row"><div class="kv-left"><span class="badge ${d.kind === 'Candle' ? 'badge-blue' : 'badge-gray'}">${d.kind}</span><span>${d.name} · ${tf}</span></div><span class="kv-right ${stCls}" style="${stCol}">${d.status}</span></div>`;
        }).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Candlestick patterns</div>
      <div class="pattern-grid">
        ${CANDLE_GUIDE.map(p => `
          <div class="pattern-card">
            <div class="pattern-svg-box">${p.svg}</div>
            <div class="pattern-name">${p.name}</div>
            <div><span class="badge badge-${p.cls}">${p.tag}</span></div>
            <div class="pattern-desc">${p.desc}</div>
          </div>
        `).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Chart patterns</div>
      <div class="pattern-grid">
        ${CHART_GUIDE.map(p => `
          <div class="pattern-card">
            <div class="pattern-svg-box">${p.svg}</div>
            <div class="pattern-name">${p.name}</div>
            <div><span class="badge badge-${p.cls}">${p.tag}</span></div>
            <div class="pattern-desc">${p.desc}</div>
          </div>
        `).join('')}
      </div>
    </section>

    ${pageFooter(isLive, isStale)}
  `;
}

// =========================================================================
// PAGE 4: MOVING AVERAGES
// =========================================================================
export function renderMAPage({ coin, tf, data, layers, isLive, isStale }) {
  return `
    ${renderAnalysisHeader('Moving Averages', 'LIVE')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'ema20', label: 'EMA 20', color: 'gold' },
      { key: 'ema50', label: 'EMA 50', color: 'blue' },
      { key: 'ema200', label: 'EMA 200', color: 'purple' }
    ], layers)}

    <section class="chart-card">
      ${pageChartControls()}
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-caption">○ ${data.lastCross ? `${data.lastCross.type} (EMA 20 ${data.lastCross.type === 'Golden Cross' ? 'ඉහළට' : 'පහළට'} cross වූ තැන)` : 'මෑත කාලීන EMA 20/50 cross එකක් නොමැත'}</div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.trendType}">${data.trendBadge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico ${data.v200 != null && data.price >= data.v200 ? 'up' : 'down'}">${data.v200 != null && data.price >= data.v200 ? '↗' : '↘'}</span><span>${data.v200 != null ? `මිල EMA 200 ට ${data.price >= data.v200 ? 'ඉහළින්' : 'පහළින්'}` : 'EMA 200 ගණනය කිරීමට candles 200ක් අවශ්‍යයි'}</span></li>
        <li><span class="insight-ico ${data.v20 >= data.v50 ? 'up' : 'down'}">${data.v20 >= data.v50 ? '↗' : '↘'}</span><span>EMA 20 ${data.v20 >= data.v50 ? '>' : '<'} EMA 50 (කෙටිකාලීන ප්‍රවණතාව ${data.v20 >= data.v50 ? 'ඉහළට' : 'පහළට'})</span></li>
      </ul>
    </section>

    <div class="grid-2">
      <div class="stat-box">
        <div class="stat-label">ළඟම EMA · 20</div>
        <div class="stat-val up">${data.v20 != null ? formatPrice(data.v20) : 'N/A'}</div>
        <div class="stat-sub">${data.pct20 != null ? formatPct(data.pct20) : '—'}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">ප්‍රධාන EMA · 200</div>
        <div class="stat-val up">${data.v200 != null ? formatPrice(data.v200) : 'N/A'}</div>
        <div class="stat-sub">${data.pct200 != null ? formatPct(data.pct200) : '—'}</div>
      </div>
    </div>

    <section class="card">
      <div class="kv-list">
        <div class="kv-row"><span style="color:#a16207;font-weight:700;">EMA 20</span><span class="kv-mid">${data.v20 != null ? formatPrice(data.v20) : 'N/A'}</span><span class="kv-right">${data.pct20 != null ? formatPct(data.pct20) : '—'}</span></div>
        <div class="kv-row"><span style="color:#1d4ed8;font-weight:700;">EMA 50</span><span class="kv-mid">${data.v50 != null ? formatPrice(data.v50) : 'N/A'}</span><span class="kv-right">${data.pct50 != null ? formatPct(data.pct50) : '—'}</span></div>
        <div class="kv-row"><span style="color:#6d28d9;font-weight:700;">EMA 200</span><span class="kv-mid">${data.v200 != null ? formatPrice(data.v200) : 'N/A'}</span><span class="kv-right">${data.pct200 != null ? formatPct(data.pct200) : '—'}</span></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:4px;">අන්තිම Cross එක</div>
      <div class="stat-sub" style="font-size:13px;">${data.lastCross ? `${data.lastCross.type} · ${formatCandlesAgoSi(data.lastCross.candlesAgo, tf)}` : 'ලබා ගත් historical candles තුළ EMA 20/50 cross එකක් හමු නොවුණි.'}</div>
    </section>

    ${pageFooter(isLive, isStale)}
  `;
}

// =========================================================================
// PAGE 5: ICHIMOKU CLOUD
// =========================================================================
export function renderIchimokuPage({ coin, tf, data, layers, isLive, isStale }) {
  const pctDiff = (v) => formatPct(((v - data.price) / data.price) * 100);
  return `
    ${renderAnalysisHeader('Ichimoku Cloud', 'LIVE')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'tenkan', label: 'Tenkan', color: 'blue' },
      { key: 'kijun', label: 'Kijun', color: 'gold' },
      { key: 'cloud', label: 'Cloud', color: 'green' },
      { key: 'chikou', label: 'Chikou', color: 'purple' }
    ], layers)}

    <section class="chart-card">
      ${pageChartControls()}
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-caption">○ ${data.lastCross ? `${data.lastCross.type} · ${formatCandlesAgoSi(data.lastCross.candlesAgo, tf)}` : 'Tenkan/Kijun cross නොමැත'}</div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.badgeType}">${data.badge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico">☁</span><span>මිල Cloud එකට ${data.aboveCloud ? 'ඉහළින් (ප්‍රවණතාව ඉහළට)' : (data.belowCloud ? 'පහළින් (ප්‍රවණතාව පහළට)' : 'ඇතුළත (තීරණාත්මක කලාපය)')}</span></li>
        <li><span class="insight-ico ${data.t >= data.k ? 'up' : 'down'}">${data.t >= data.k ? '↗' : '↘'}</span><span>Tenkan ${data.t >= data.k ? '>' : '<'} Kijun (momentum ${data.t >= data.k ? 'ඉහළට' : 'පහළට'})</span></li>
      </ul>
    </section>

    <div class="grid-2">
      <div class="stat-box">
        <div class="stat-label">Kijun-sen</div>
        <div class="stat-val up">${formatPrice(data.k)}</div>
        <div class="stat-sub">${pctDiff(data.k)}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Cloud ඉහළ කෙළවර</div>
        <div class="stat-val up">${formatPrice(data.cloudTop)}</div>
        <div class="stat-sub">${pctDiff(data.cloudTop)}</div>
      </div>
    </div>

    <section class="card">
      <div class="kv-list">
        <div class="kv-row"><span style="color:#1d4ed8;font-weight:700;">Tenkan</span><span class="kv-mid">${formatPrice(data.t)}</span><span class="kv-right">${pctDiff(data.t)}</span></div>
        <div class="kv-row"><span style="color:#a16207;font-weight:700;">Kijun</span><span class="kv-mid">${formatPrice(data.k)}</span><span class="kv-right">${pctDiff(data.k)}</span></div>
        <div class="kv-row"><span style="color:#15803d;font-weight:700;">Senkou A</span><span class="kv-mid">${formatPrice(data.sA)}</span><span class="kv-right">${pctDiff(data.sA)}</span></div>
        <div class="kv-row"><span style="color:#15803d;font-weight:700;">Senkou B</span><span class="kv-mid">${formatPrice(data.sB)}</span><span class="kv-right">${pctDiff(data.sB)}</span></div>
        <div class="kv-row"><span style="color:#6d28d9;font-weight:700;">Chikou</span><span class="kv-mid">${data.chikouBull == null ? 'N/A' : (data.chikouBull ? 'මිලට ඉහළින්' : 'මිලට පහළින්')}</span><span class="kv-right ${data.chikouBull ? 'up' : 'down'}">${data.chikouBull == null ? '—' : (data.chikouBull ? 'Bullish' : 'Bearish')}</span></div>
      </div>
    </section>

    ${pageFooter(isLive, isStale)}
  `;
}

// =========================================================================
// PAGE 6: RSI (14) — Bullish & Bearish Divergence
// =========================================================================
export function renderRSIPage({ coin, tf, data, layers, isLive, isStale }) {
  const r = Math.round(data.current);
  return `
    ${renderAnalysisHeader('RSI (14)', 'LIVE')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'rsi', label: 'RSI', color: 'purple' },
      { key: 'levels', label: '70 / 30', color: 'red' },
      { key: 'divergence', label: 'Divergence', color: 'green' }
    ], layers)}

    <section class="chart-card">
      ${pageChartControls()}
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-caption">○ ${data.divergence ? `${data.divergence.type} RSI divergence detected (${data.divergence.candlesAgo} candles ago)` : 'RSI 70 Overbought / 30 Oversold කලාප'}</div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.badgeType}">${data.badge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico" style="color:var(--blue)">◦</span><span>RSI ${r} (${r >= 70 ? 'Overbought' : (r <= 30 ? 'Oversold' : '30 සහ 70 අතර')})</span></li>
        <li><span class="insight-ico ${r >= 50 ? 'up' : 'down'}">${r >= 50 ? '↗' : '↘'}</span><span>RSI 50 ට ${r >= 50 ? 'ඉහළයි (momentum ඉහළට)' : 'පහළයි (momentum පහළට)'}</span></li>
        <li><span class="insight-ico">⇄</span><span>${data.divergence ? `${data.divergence.type} Divergence detected (${tf} candles ${data.divergence.candlesAgo}කට පෙර)` : 'දැන් confirmed RSI divergence එකක් නොමැත'}</span></li>
      </ul>
    </section>

    <div class="grid-2">
      <div class="stat-box">
        <div class="stat-label">Overbought වෙන්න</div>
        <div class="stat-val down">70</div>
        <div class="stat-sub">+${Math.round(data.toOverbought)} ඉතිරියි</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Oversold වෙන්න</div>
        <div class="stat-val up">30</div>
        <div class="stat-sub">-${Math.round(data.toOversold)} පහළින්</div>
      </div>
    </div>

    <section class="card">
      <div class="kv-list">
        <div class="kv-row"><span style="color:#6d28d9;font-weight:700;">RSI 14 දැන්</span><span class="kv-mid">${r}</span><span class="kv-right">${data.badge}</span></div>
        <div class="kv-row"><span>අන්තිම high</span><span class="kv-mid">${Math.round(data.maxRsi)}</span><span class="kv-right">පසුගිය candles 60</span></div>
        <div class="kv-row"><span>අන්තිම low</span><span class="kv-mid">${Math.round(data.minRsi)}</span><span class="kv-right">${data.minRsi <= 30 ? 'Oversold වුණා' : 'සාමාන්‍ය'}</span></div>
      </div>
    </section>

    ${pageFooter(isLive, isStale)}
  `;
}

// =========================================================================
// PAGE 7: MACD (12, 26, 9)
// =========================================================================
export function renderMACDPage({ coin, tf, data, layers, isLive, isStale }) {
  const fmtM = (v) => {
    const abs = Math.abs(v);
    if (abs >= 10) return v.toFixed(1);
    if (abs >= 0.1) return v.toFixed(3);
    return v.toFixed(abs > 0 ? Math.min(12, Math.max(6, 2 - Math.floor(Math.log10(abs)))) : 6);   // PEPE-size coins need more digits
  };
  return `
    ${renderAnalysisHeader('MACD (12, 26, 9)', 'LIVE')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'macd', label: 'MACD', color: 'blue' },
      { key: 'signal', label: 'Signal', color: 'gold' },
      { key: 'hist', label: 'Histogram', color: 'green' }
    ], layers)}

    <section class="chart-card">
      ${pageChartControls()}
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-caption">○ ${data.lastCross ? `${data.lastCross.type} crossover · ${formatCandlesAgoSi(data.lastCross.candlesAgo, tf)}` : 'මෑත කාලීන crossover එකක් නොමැත'}</div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.badgeType}">${data.badge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico ${data.bullish ? 'up' : 'down'}">${data.bullish ? '↗' : '↘'}</span><span>MACD, Signal line එකට ${data.bullish ? 'ඉහළින් (momentum ඉහළට)' : 'පහළින් (momentum පහළට)'}</span></li>
        <li><span class="insight-ico ${data.h >= 0 ? 'up' : 'down'}">▮</span><span>Histogram ${data.h >= 0 ? 'කොළ' : 'රතු'} පාටයි, ${data.histGrowing ? 'වැඩි වෙමින් පවතී' : 'අඩු වෙමින් පවතී'}</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">◦</span><span>MACD, zero line එකටත් ${data.aboveZero ? 'ඉහළින්' : 'පහළින්'}</span></li>
      </ul>
    </section>

    <div class="grid-2">
      <div class="stat-box">
        <div class="stat-label">MACD line</div>
        <div class="stat-val" style="color:var(--blue)">${fmtM(data.m)}</div>
        <div class="stat-sub">zero එකට ${data.aboveZero ? 'ඉහළින්' : 'පහළින්'}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Signal line</div>
        <div class="stat-val" style="color:#a16207">${fmtM(data.s)}</div>
        <div class="stat-sub">MACD ට ${data.bullish ? 'යටින්' : 'උඩින්'}</div>
      </div>
    </div>

    ${pageFooter(isLive, isStale)}
  `;
}

// =========================================================================
// PAGE 8: BOLLINGER BANDS (20, 2)
// =========================================================================
export function renderBollingerPage({ coin, tf, data, layers, isLive, isStale }) {
  const pctU = ((data.u - data.price) / data.price) * 100;
  const pctL = ((data.l - data.price) / data.price) * 100;
  const pctM = ((data.m - data.price) / data.price) * 100;
  return `
    ${renderAnalysisHeader('Bollinger Bands (20, 2)', 'LIVE')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'bands', label: 'Bands', color: 'blue' },
      { key: 'mid', label: 'Middle (SMA 20)', color: 'gold' },
      { key: 'squeeze', label: 'Squeeze', color: 'purple' }
    ], layers)}

    <section class="chart-card">
      ${pageChartControls()}
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-caption">○ ${data.expanding ? 'Breakout: Squeeze එකෙන් පස්සේ bands ඇරෙනවා' : 'Bands හැකිලෙමින් (Squeeze) පවතී'}</div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.badgeType}">${data.badge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico">↔</span><span>${data.expanding ? 'Bands ඇරෙමින් පවතී' : 'Bands හැකිලිලා (Squeeze)'}</span></li>
        <li><span class="insight-ico ${data.price >= data.m ? 'up' : 'down'}">${data.price >= data.m ? '↗' : '↘'}</span><span>මිල Middle band එකට ${data.price >= data.m ? 'ඉහළින්' : 'පහළින්'}</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">◦</span><span>Bandwidth: ${data.bandwidth.toFixed(1)}% · %B: ${data.pctB.toFixed(2)}</span></li>
      </ul>
    </section>

    <div class="grid-2">
      <div class="stat-box">
        <div class="stat-label">Upper band</div>
        <div class="stat-val down">${formatPrice(data.u)}</div>
        <div class="stat-sub">${formatPct(pctU)}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Lower band</div>
        <div class="stat-val up">${formatPrice(data.l)}</div>
        <div class="stat-sub">${formatPct(pctL)}</div>
      </div>
    </div>

    <section class="card">
      <div class="kv-list">
        <div class="kv-row"><span style="color:#a16207;font-weight:700;">Middle (SMA 20)</span><span class="kv-mid">${formatPrice(data.m)}</span><span class="kv-right">${formatPct(pctM)}</span></div>
        <div class="kv-row"><span style="color:#1d4ed8;font-weight:700;">Bandwidth</span><span class="kv-mid">${data.bandwidth.toFixed(1)}%</span><span class="kv-right">${data.expanding ? 'Expanding' : 'Compressing'}</span></div>
        <div class="kv-row"><span style="color:#6d28d9;font-weight:700;">%B</span><span class="kv-mid">${data.pctB.toFixed(2)}</span><span class="kv-right">${data.pctB > 0.7 ? 'Upper' : (data.pctB < 0.3 ? 'Lower' : 'Mid')}</span></div>
      </div>
    </section>

    ${pageFooter(isLive, isStale)}
  `;
}

// =========================================================================
// PAGE 9: VOLUME PROFILE (VPVR) & VWAP
// =========================================================================
export function renderVPVRPage({ coin, tf, data, layers, isLive, isStale }) {
  const pct = (v) => formatPct(((v - data.price) / data.price) * 100);
  return `
    ${renderAnalysisHeader('Volume Profile and VWAP', 'LIVE')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'vpvr', label: 'VPVR', color: 'blue' },
      { key: 'vwap', label: 'VWAP', color: 'purple' },
      { key: 'poc', label: 'POC', color: 'gold' }
    ], layers)}

    <section class="chart-card">
      ${pageChartControls()}
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-line" style="background:#f59e0b"></span> POC</span>
        <span class="legend-item"><span class="legend-line" style="background:#7c3aed"></span> VWAP</span>
        <span class="legend-item"><span class="legend-line" style="background:#3b82f6"></span> Value Area</span>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.badgeType}">${data.badge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico ${data.price >= data.poc ? 'up' : 'down'}">${data.price >= data.poc ? '↗' : '↘'}</span><span>මිල POC (${formatPrice(data.poc)}) එකට ${data.price >= data.poc ? 'ඉහළින්' : 'පහළින්'}</span></li>
        <li><span class="insight-ico ${data.price >= data.currentVwap ? 'up' : 'down'}">${data.price >= data.currentVwap ? '↗' : '↘'}</span><span>මිල VWAP (${formatPrice(data.currentVwap)}) එකට ${data.price >= data.currentVwap ? 'ඉහළින්' : 'පහළින්'}</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">◦</span><span>Value Area (70%): ${formatPrice(data.val)} – ${formatPrice(data.vah)}</span></li>
      </ul>
    </section>

    <div class="grid-2">
      <div class="stat-box">
        <div class="stat-label">POC</div>
        <div class="stat-val" style="color:#a16207">${formatPrice(data.poc)}</div>
        <div class="stat-sub">${pct(data.poc)}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">VWAP</div>
        <div class="stat-val" style="color:#6d28d9">${formatPrice(data.currentVwap)}</div>
        <div class="stat-sub">${pct(data.currentVwap)}</div>
      </div>
    </div>

    ${pageFooter(isLive, isStale)}
  `;
}

// =========================================================================
// PAGE 10: FIBONACCI RETRACEMENT & EXTENSION
// =========================================================================
export function renderFibPage({ coin, tf, data, isLive, isStale }) {
  return `
    ${renderAnalysisHeader('Fibonacci', 'Closed candles only')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}

    <section class="chart-card">
      ${pageChartControls()}
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-swatch" style="background:#f59e0b"></span> Golden Pocket</span>
        <span class="legend-item"><span class="legend-line" style="background:#15803d"></span> Target</span>
        <span class="legend-item"><span class="legend-line" style="background:#2563eb"></span> Current price</span>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Fibonacci retracement and extension</div>
        <span class="badge ${data.bullishImpulse ? 'badge-green' : 'badge-red'}">${data.bullishImpulse ? 'Bullish Impulse' : 'Bearish Impulse'}</span>
      </div>

      <div class="grid-2" style="margin-bottom:14px;">
        <div class="stat-box-soft"><div class="stat-label">Swing low</div><div class="stat-val" style="font-size:18px;">${formatPrice(data.swingLow)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Swing high</div><div class="stat-val" style="font-size:18px;">${formatPrice(data.swingHigh)}</div></div>
      </div>

      <div style="font-size:13.5px;font-weight:700;margin-bottom:6px;">Retracement (pullback)</div>
      <div class="kv-list" style="margin-bottom:14px;">
        ${data.retracements.map(r => `
          <div class="kv-row ${r.golden ? 'kv-row-highlight' : ''}">
            <span style="${r.golden ? 'color:#92400e;' : ''}">${r.ratio}</span>
            <span class="kv-mid" style="${r.golden ? 'color:#92400e;' : ''}">${formatPrice(r.price)}</span>
            <span class="kv-right" style="${r.golden ? 'color:#92400e;' : ''}">${r.tag}</span>
          </div>
        `).join('')}
      </div>

      <div style="font-size:13.5px;font-weight:700;margin-bottom:6px;">Extension (targets)</div>
      <div class="kv-list">
        ${data.extensions.map(e => `
          <div class="kv-row">
            <span>${e.ratio}</span>
            <span class="kv-mid">${formatPrice(e.price)}</span>
            <span class="kv-right up">${e.tag}</span>
          </div>
        `).join('')}
      </div>
    </section>

    ${pageFooter(isLive, isStale)}
  `;
}


// =========================================================================
// PRO TOOL: MARKET SCANNER (Top 12 USDT Coins — Real Closed Candles)
// =========================================================================
// v2.45.0: shell for the AI Analyst page (header, data banner, timeframe buttons) around the body built in ai.js.
export function renderAIFrame({ tf, isLive, isStale, bodyHtml }) {
  return `
    ${renderAnalysisHeader('AI Analyst', 'LIVE')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderTimeframes(tf, false)}
    ${bodyHtml}
  `;
}

export function renderScannerPage({ tf, scannerState, isLive, isStale }) {
  const rows = scannerState.rows || [];
  return `
    ${renderAnalysisHeader('Market Scanner', 'LIVE')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderTimeframes(tf, false)}

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Top Coins Technical Scanner (${tf})</div>
        <button type="button" class="tz-toggle-btn" data-action="run-scanner">${scannerState.loading ? 'Scanning...' : '↻ Rescan'}</button>
      </div>
      <div class="info-note"><span class="info-ico">i</span><span>Top USDT coins 12ක් real closed candles වලින් scan කර RSI Oversold/Overbought, Bollinger Squeeze, සහ EMA Trend පෙන්වයි. Coin එකක් tap කළොත් SMC page එකට යයි. 🧭 බොත්තම ${tf} timeframe එකත් සමඟ Multi-Timeframe Bias පිටුව විවෘත කරයි.</span></div>

      ${scannerState.loading ? `
        <div style="text-align:center;padding:24px;color:var(--text-muted);font-size:13px;">
          <div class="spinner" style="margin:0 auto 10px;"></div>
          Scanning live Binance candles...
        </div>
      ` : `
        <div class="methods-table-wrap">
          <table class="scanner-table">
            <thead>
              <tr>
                <th>Coin</th>
                <th>Price</th>
                <th>RSI 14</th>
                <th>Trend (EMA)</th>
                <th>SMC / ICT Setup</th>
                <th>Grade</th>
                <th>MTF</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? '' : '<tr><td colspan="7" style="text-align:center;padding:18px;">Live candles ගන්න බැරි වුණා. ↻ Rescan ඔබා නැවත උත්සාහ කරන්න.</td></tr>'}
              ${rows.map(r => `
                <tr data-scan-pick="${escapeHtml(r.pair)}">
                  <td style="font-weight:700;display:flex;align-items:center;gap:6px;">${coinLogoHtml(r.base, 'coin-logo-sm')} ${escapeHtml(r.base)}</td>
                  <td>${formatPrice(r.price)}</td>
                  <td class="${r.rsi <= 30 ? 'up' : (r.rsi >= 70 ? 'down' : '')}" style="font-weight:700;">${Math.round(r.rsi)}</td>
                  <td><span class="badge badge-${r.trendType}">${r.trendLabel}</span></td>
                  <td><span class="badge badge-${r.smcType || r.tagType}">${escapeHtml(r.smcTag || r.tag)}</span></td>
                  <td><span class="badge badge-${r.gradeType || 'gray'}">${escapeHtml(r.grade || '—')}</span></td>
                  <td><button type="button" class="mtf-mini-btn" data-mtf-open="${escapeHtml(r.pair)}|${escapeHtml(tf)}" aria-label="Open ${escapeHtml(r.base)} in Multi-Timeframe Bias with ${escapeHtml(tf)}">🧭 ${escapeHtml(String(tf).toUpperCase())}</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </section>

    ${pageFooter(isLive, isStale)}
  `;
}


// =========================================================================
// PRO TOOL: HISTORICAL BACKTESTING ENGINE (Zero Look-Ahead + Walk-Forward)
// =========================================================================
export function renderBacktestPage({ coin, tf, bt, smcBt = null, rel = null, isLive, isStale }) {
  return `
    ${renderAnalysisHeader('Backtester', 'Zero Look-Ahead')}
    ${renderDataStatusBanner(isLive, isStale)}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}

    ${renderReliabilityCard(rel, coin, tf)}

    ${smcBt ? `
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">SMC Signal Engine Backtest (${escapeHtml(coin.base)}/USDT · ${tf})</div>
        <span class="badge badge-amber">Fees 0.06% · Slip 0.05%</span>
      </div>
      <div class="info-note"><span class="info-ico">i</span><span>Tests the SAME entry / SL / TP the SMC page shows: sweep → structure break → OB/FVG zone. Limit orders fill only if price returns to the zone; 50% closes at TP1, stop moves to break-even, rest runs to TP2. Higher-timeframe bias is approximated from this timeframe only.</span></div>
      ${smcBt.insufficientData ? `
        <div class="news-unavailable"><b>Not enough candles</b><div>Need at least 160 closed candles.</div></div>
      ` : `
        <div class="grid-2" style="margin-bottom:10px;">
          <div class="stat-box-soft"><div class="stat-label">Trades (orders placed → filled)</div><div class="stat-val-sm">${smcBt.totalTrades} <span style="font-size:11px;opacity:.7;">(${smcBt.ordersPlaced} → ${smcBt.ordersFilled})</span></div></div>
          <div class="stat-box-soft"><div class="stat-label">Win Rate</div><div class="stat-val-sm">${smcBt.winRate}%</div></div>
          <div class="stat-box-soft"><div class="stat-label">Profit Factor</div><div class="stat-val-sm ${smcBt.profitFactor >= 1 ? 'up' : 'down'}">${smcBt.profitFactor}</div></div>
          <div class="stat-box-soft"><div class="stat-label">Max Drawdown</div><div class="stat-val-sm down">${smcBt.maxDrawdownPct}%</div></div>
          <div class="stat-box-soft"><div class="stat-label">Avg Realized R</div><div class="stat-val-sm ${smcBt.avgRR >= 0 ? 'up' : 'down'}">${smcBt.avgRR}R</div></div>
          <div class="stat-box-soft"><div class="stat-label">Net Return (1% Risk)</div><div class="stat-val-sm ${smcBt.netReturnPct >= 0 ? 'up' : 'down'}">${smcBt.netReturnPct >= 0 ? '+' : ''}${smcBt.netReturnPct}%</div></div>
        </div>
        <div class="kv-list" style="margin-bottom:8px;">
          <div class="kv-row"><span><b>Long</b></span><span class="kv-mid">${smcBt.longStats.trades} trades · ${smcBt.longStats.winRate}% WR</span><span class="kv-right ${smcBt.longStats.pnl >= 0 ? 'up' : 'down'}">$${smcBt.longStats.pnl}</span></div>
          <div class="kv-row"><span><b>Short</b></span><span class="kv-mid">${smcBt.shortStats.trades} trades · ${smcBt.shortStats.winRate}% WR</span><span class="kv-right ${smcBt.shortStats.pnl >= 0 ? 'up' : 'down'}">$${smcBt.shortStats.pnl}</span></div>
          ${smcBt.inSample ? `<div class="kv-row"><span><b>First 70%</b></span><span class="kv-mid">${smcBt.inSample.trades} trades · ${smcBt.inSample.winRate}% WR</span><span class="kv-right">PF ${smcBt.inSample.profitFactor}</span></div>` : ''}
          ${smcBt.outOfSample ? `<div class="kv-row"><span><b>Last 30%</b></span><span class="kv-mid">${smcBt.outOfSample.trades} trades · ${smcBt.outOfSample.winRate}% WR</span><span class="kv-right">PF ${smcBt.outOfSample.profitFactor}</span></div>` : ''}
        </div>
        ${smcBt.reliable ? '' : `<div class="info-note"><span class="info-ico">!</span><span><b>Small sample (${smcBt.totalTrades} trades):</b> fewer than 30 trades cannot prove anything either way. Try other coins / timeframes and look at the combined picture.</span></div>`}
      `}
    </section>
    ` : ''}

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Reference strategy: EMA 20/50 + RSI (not SMC) · ${escapeHtml(coin.base)}/USDT · ${tf}</div>
        <span class="badge badge-blue">Fees 0.1% · Slip 0.05%</span>
      </div>
      <div class="info-note"><span class="info-ico">i</span><span>Closed-candle bar-by-bar simulation (entries execute on next bar open; SL checked conservatively before TP). Past historical performance does not guarantee future results.</span></div>

      ${bt.insufficientData ? `
        <div class="news-unavailable"><b>Insufficient Historical Candles</b><div>Need at least 65 closed candles to run walk-forward backtest.</div></div>
      ` : `
        <div class="grid-2" style="margin-bottom:10px;">
          <div class="stat-box-soft"><div class="stat-label">Total Trades</div><div class="stat-val-sm">${bt.totalTrades}</div></div>
          <div class="stat-box-soft"><div class="stat-label">Win Rate</div><div class="stat-val-sm ${bt.winRate >= 50 ? 'up' : 'down'}">${bt.winRate}%</div></div>
          <div class="stat-box-soft"><div class="stat-label">Profit Factor</div><div class="stat-val-sm ${bt.profitFactor >= 1 ? 'up' : 'down'}">${bt.profitFactor}</div></div>
          <div class="stat-box-soft"><div class="stat-label">Max Drawdown</div><div class="stat-val-sm down">${bt.maxDrawdownPct}%</div></div>
          <div class="stat-box-soft"><div class="stat-label">Avg Realized R</div><div class="stat-val-sm">${bt.avgRR}R</div></div>
          <div class="stat-box-soft"><div class="stat-label">Net Return (1% Risk)</div><div class="stat-val-sm ${bt.netReturnPct >= 0 ? 'up' : 'down'}">${bt.netReturnPct >= 0 ? '+' : ''}${bt.netReturnPct}%</div></div>
        </div>

        <div class="kv-list" style="margin-bottom:12px;">
          <div class="kv-row"><span><b>Long Performance</b></span><span class="kv-mid">${bt.longStats.trades} trades · ${bt.longStats.winRate}% WR</span><span class="kv-right ${bt.longStats.pnl >= 0 ? 'up' : 'down'}">$${bt.longStats.pnl}</span></div>
          <div class="kv-row"><span><b>Short Performance</b></span><span class="kv-mid">${bt.shortStats.trades} trades · ${bt.shortStats.winRate}% WR</span><span class="kv-right ${bt.shortStats.pnl >= 0 ? 'up' : 'down'}">$${bt.shortStats.pnl}</span></div>
          ${bt.inSample ? `<div class="kv-row"><span><b>In-Sample (70%)</b></span><span class="kv-mid">${bt.inSample.trades} trades · PF ${bt.inSample.profitFactor}</span><span class="kv-right">${bt.inSample.netReturnPct}%</span></div>` : ''}
          ${bt.outOfSample ? `<div class="kv-row"><span><b>Out-of-Sample (30%)</b></span><span class="kv-mid">${bt.outOfSample.trades} trades · PF ${bt.outOfSample.profitFactor}</span><span class="kv-right">${bt.outOfSample.netReturnPct}%</span></div>` : ''}
        </div>

        ${bt.walkForward && bt.walkForward.length ? `
          <div style="font-size:13px;font-weight:700;margin-bottom:6px;">Walk-Forward Validation (3 Folds)</div>
          <div class="kv-list">
            ${bt.walkForward.map(w => `
              <div class="kv-row">
                <span>Fold ${w.fold} (${w.bars} bars)</span>
                <span class="kv-mid">${w.trades} trades · ${w.winRate}% WR · PF ${w.profitFactor}</span>
                <span class="kv-right ${w.netReturnPct >= 0 ? 'up' : 'down'}">${w.netReturnPct >= 0 ? '+' : ''}${w.netReturnPct}%</span>
              </div>
            `).join('')}
          </div>
        ` : ''}
      `}
    </section>

    ${pageFooter(isLive, isStale)}
  `;
}


// =========================================================================
// MULTI-TIMEFRAME BIAS PAGE (separate page: coin search + method picker + 5 timeframes)
// =========================================================================
const MTF_ARROW = { Bullish: '▲', Bearish: '▼', Neutral: '–', Unavailable: '×' };
const MTF_CLS = { Bullish: 'bull', Bearish: 'bear', Neutral: 'neutral', Unavailable: 'na' };

function mtfAge(ms) {
  if (ms == null) return '—';
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${Math.max(1, m)}m ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function mtfDirBadge(dir) {
  const type = dir === 'Bullish' ? 'green' : (dir === 'Bearish' ? 'red' : (dir === 'Neutral' ? 'amber' : 'gray'));
  return `<span class="badge badge-${type}">${MTF_ARROW[dir] || '×'} ${escapeHtml(dir === 'Unavailable' ? 'N/A' : dir)}</span>`;
}

function mtfCell(dir, note) {
  return `<span class="mtf-cell mtf-${MTF_CLS[dir] || 'na'}" title="${escapeHtml(note || dir)}" aria-label="${escapeHtml(dir)}">${MTF_ARROW[dir] || '×'}</span>`;
}

function mtfSigned(n) {
  const r = Math.round(n);
  return `${r > 0 ? '+' : ''}${r}%`;
}

function renderMTFMethodChips(active) {
  return `
    <div class="mtf-chips" role="tablist" aria-label="Trading method">
      ${MTF_METHODS.map(m => `<button type="button" class="mtf-chip ${m.id === active ? 'active' : ''}" role="tab" aria-selected="${m.id === active}" data-mtf-method="${escapeHtml(m.id)}">${escapeHtml(m.label)}</button>`).join('')}
    </div>
  `;
}

// v2.31: the 11 market theories on every selected timeframe (same layout as the Method x Timeframe matrix).
function renderMTFTheoryMatrix(matrix, tfs) {
  const rowsHtml = MTF_THEORY_IDS.map(id => {
    const m = MTF_METHODS.find(x => x.id === id);
    const s = summarizeMTF(matrix, id);
    const netTxt = s.reliable ? mtfSigned(s.net) : '—';
    const netCls = !s.reliable ? '' : (s.net >= 35 ? 'up' : (s.net <= -35 ? 'down' : ''));
    return `
      <tr>
        <td><button type="button" class="mtf-rowbtn" data-mtf-method="${escapeHtml(id)}">${escapeHtml(m ? m.label : id)}</button></td>
        ${s.rows.map(r => `<td>${mtfCell(r.dir, r.note)}</td>`).join('')}
        <td class="${netCls}" style="font-weight:700;white-space:nowrap;">${netTxt}</td>
      </tr>`;
  }).join('');
  const cons = summarizeMTF(matrix, 'theories');
  return `
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">11 Theories × Timeframe matrix</div>
        <span class="badge badge-gray">Tap a theory</span>
      </div>
      <div class="methods-table-wrap">
        <table class="mtf-matrix">
          <thead><tr><th>Theory</th>${tfs.map(tf => `<th>${escapeHtml(tf)}</th>`).join('')}<th>Net</th></tr></thead>
          <tbody>
            ${rowsHtml}
            <tr class="mtf-total-row">
              <td><b>Theory consensus</b></td>
              ${cons.rows.map(r => `<td>${mtfCell(r.dir, r.note)}</td>`).join('')}
              <td class="${!cons.reliable ? '' : (cons.net >= 35 ? 'up' : (cons.net <= -35 ? 'down' : ''))}" style="font-weight:800;white-space:nowrap;">${cons.reliable ? mtfSigned(cons.net) : '—'}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="mtf-legend"><span>${mtfCell('Bullish')} Bullish</span><span>${mtfCell('Bearish')} Bearish</span><span>${mtfCell('Neutral')} Neutral</span><span>${mtfCell('Unavailable')} Not usable</span></div>
    </section>`;
}

function renderMTFDataBanner(summary) {
  if (!summary) return '';
  const ex = summary.excluded || [];
  const wr = summary.warnings || [];
  let html = '';
  if (ex.length) {
    const cls = ex.length >= 3 ? 'data-banner-stale' : 'data-banner-sim';
    html += `<div class="data-banner ${cls}">⚠ <b>${ex.length} of ${summary.tfs ? summary.tfs.length : 5} timeframes excluded</b> from the bias (never counted as Bullish or Bearish): ${ex.map(e => `<b>${escapeHtml(e.tf)}</b> (${escapeHtml(e.reason)})`).join(', ')}.</div>`;
  }
  if (wr.length) {
    html += `<div class="data-banner data-banner-sim">ℹ ${wr.map(w => `<b>${escapeHtml(w.tf)}</b>: ${escapeHtml(w.warning)}`).join(' · ')}</div>`;
  }
  return html;
}

const MTF_TONE_CLS = { Bullish: 'bull', Bearish: 'bear', Neutral: 'neutral', Unavailable: 'na' };

function mtfClock(ms) {
  const d = new Date(ms);
  try { return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); }
  catch (_) { return d.toISOString().slice(0, 16).replace('T', ' '); }
}

function renderMTFTimeframeControls(applied, pending) {
  const sel = new Set(pending);
  const full = pending.length >= MTF_MAX_TFS;
  const dirty = !sameTfs(applied, pending);
  const presetSel = (pr) => {
    const cur = pr.options.find(o => sameTfs(o, pending));
    return `
      <label class="mtf-preset ${cur ? 'active' : ''}">
        <span class="mtf-preset-label">${escapeHtml(pr.label)}</span>
        <select class="mtf-select" data-mtf-preset="${escapeHtml(pr.id)}" aria-label="${escapeHtml(pr.label)}">
          <option value="" ${cur ? '' : 'selected'}>Choose…</option>
          ${pr.options.map(o => `<option value="${escapeHtml(o.join(','))}" ${cur === o ? 'selected' : ''}>${escapeHtml(presetLabel(o))}</option>`).join('')}
        </select>
      </label>`;
  };
  return `
    <section class="card" id="mtf-controls">
      <div class="card-title-row">
        <div class="card-title">⚡ Timeframe Presets</div>
      </div>
      <div class="mtf-presets">${MTF_PRESETS.map(presetSel).join('')}</div>

      <div class="card-title-row" style="margin-top:14px;">
        <div class="card-title">⚙ Custom Timeframes</div>
        <span class="badge badge-gray">${pending.length}/${MTF_MAX_TFS} selected</span>
      </div>
      <div class="mtf-tf-chips" role="group" aria-label="Custom timeframes">
        ${MTF_ALL_TFS.map(tf => {
          const on = sel.has(tf);
          const disabled = !on && full;
          return `<button type="button" class="mtf-tf-chip ${on ? 'active' : ''}" data-mtf-tf-toggle="${tf}" aria-pressed="${on}" ${disabled ? 'disabled' : ''}>${escapeHtml(tf.toUpperCase())}</button>`;
        }).join('')}
      </div>
      <div class="mtf-analyze-row">
        <div class="mtf-dim" style="font-size:12px;">
          ${pending.length < MTF_MIN_SELECT ? `Pick at least ${MTF_MIN_SELECT} timeframes.` : (dirty ? 'Selection changed. Tap Analyze to apply.' : `Analyzing: ${escapeHtml(presetLabel(applied))}`)}
        </div>
        <button type="button" class="mtf-analyze-btn" data-action="mtf-analyze" ${pending.length < MTF_MIN_SELECT ? 'disabled' : ''}>🔍 Analyze</button>
      </div>
    </section>`;
}

function renderMTFFinalCard(summary, meth, coin, loadedAt, tfsCount) {
  const reliable = summary.reliable;
  const dir = summary.direction;
  const tone = summary.tone;
  const big = !reliable ? 'NO DATA' : (dir === 'Bullish' ? 'BULLISH' : (dir === 'Bearish' ? 'BEARISH' : (dir === 'Conflict' ? 'CONFLICT' : 'NEUTRAL')));
  const arrow = dir === 'Bullish' && reliable ? '▲' : (dir === 'Bearish' && reliable ? '▼' : (reliable ? '◆' : '×'));
  const conf = summary.confidence;
  const msg = !reliable
    ? `At least ${MTF_MIN_TFS} reliable timeframes and ${MTF_MIN_COVERAGE}% of the weight are needed. No direction is shown on weak data.`
    : (summary.conflict
      ? 'Higher and lower timeframes point in opposite directions. Treat this as no trade bias until they agree.'
      : (dir === 'Bullish'
        ? (summary.verdict.startsWith('Strong') ? 'Strong bullish alignment across the weighted timeframes.' : 'Bullish pressure on the weighted timeframes.')
        : (dir === 'Bearish'
          ? (summary.verdict.startsWith('Strong') ? 'Strong bearish alignment across the weighted timeframes.' : 'Bearish pressure on the weighted timeframes.')
          : 'Mixed picture. No clear bias.')));
  const pos = Math.max(0, Math.min(100, (summary.net + 100) / 2));
  const grpTxt = (g) => (g ? `${escapeHtml(g.dir)} <span class="mtf-dim">(${mtfSigned(g.net)}, ${g.count} TF)</span>` : '<span class="mtf-dim">Unavailable</span>');
  return `
    <section class="card mtf-final mtf-final-${tone}">
      <div class="card-title-row">
        <div class="card-title">Bias verdict · ${escapeHtml(meth.label)}</div>
        <button type="button" class="tz-toggle-btn" data-action="mtf-refresh">↻ Refresh</button>
      </div>
      <div class="mtf-final-top">
        <div class="mtf-final-arrow">${arrow}</div>
        <div class="mtf-final-main">
          <div class="mtf-final-label">Final MTF Bias</div>
          <div class="mtf-final-big">${big}</div>
        </div>
      </div>
      <div class="mtf-conf-row">
        <span class="mtf-conf-label">Confidence</span>
        <span class="mtf-conf-val">${conf != null ? `${conf}%` : '—'}</span>
      </div>
      <div class="mtf-conf-bar" aria-hidden="true"><div class="mtf-conf-fill" style="width:${conf != null ? conf : 0}%"></div></div>
      <div class="mtf-final-msg">${escapeHtml(msg)}</div>
      <div class="mtf-final-sub">${escapeHtml(summary.verdict)}${reliable ? ` · Weighted net ${mtfSigned(summary.net)}` : ''} · Coverage ${summary.coverage}% (${summary.usableCount}/${tfsCount} timeframes)</div>

      <div class="mtf-meter ${reliable ? '' : 'mtf-meter-off'}" aria-hidden="true"><div class="mtf-meter-mark" style="left:${pos}%"></div></div>
      <div class="mtf-meter-labels"><span>Bearish −100</span><span>0</span><span>+100 Bullish</span></div>

      <div class="grid-2" style="margin-top:12px;">
        <div class="stat-box-soft"><div class="stat-label">Higher TF (${escapeHtml((summary.htfTfs || []).slice().reverse().join(' + '))})</div><div class="stat-val" style="font-size:14px;">${grpTxt(summary.htf)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Lower TF (${escapeHtml((summary.ltfTfs || []).slice().reverse().join(' + '))})</div><div class="stat-val" style="font-size:14px;">${grpTxt(summary.ltf)}</div></div>
      </div>
      <div class="info-note" style="margin:10px 0 0;"><span class="info-ico">i</span><span><b>Confidence</b> = how much of the usable weight agrees with the final bias. It shows alignment, not a chance that price will go that way.</span></div>
    </section>`;
}

function renderMTFResultsTable(summary, focusTf) {
  const rows = summary.rows;
  return `
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Timeframe Analysis Results</div>
        <span class="badge badge-gray">Tap a row for chart</span>
      </div>
      <div class="mtf-res">
        <div class="mtf-res-head"><span>Timeframe</span><span>Bias</span><span>Strength</span></div>
        ${rows.map(r => {
          const st = biasStrength(r);
          const cls = MTF_TONE_CLS[r.dir] || 'na';
          return `
          <button type="button" class="mtf-res-row ${r.tf === focusTf ? 'focus' : ''}" data-mtf-focus="${escapeHtml(r.tf)}" title="${escapeHtml(r.note || '')}">
            <span class="mtf-res-tf">${escapeHtml(r.tf.toUpperCase())}</span>
            <span class="mtf-res-bias mtf-t-${cls}">${MTF_ARROW[r.dir] || '×'} ${r.dir === 'Unavailable' ? 'N/A' : escapeHtml(r.dir)}</span>
            <span class="mtf-res-str">
              <span class="mtf-res-pct">${st != null ? `${st}%` : '—'}</span>
              <span class="mtf-res-bar"><span class="mtf-res-fill mtf-f-${cls}" style="width:${st != null ? st : 0}%"></span></span>
            </span>
          </button>`;
        }).join('')}
      </div>
      <div class="mtf-dim" style="font-size:11.5px;margin-top:8px;">Strength: 0% = fully bearish, 50% = neutral, 100% = fully bullish. Not usable timeframes show N/A and are never counted.</div>
    </section>`;
}

function renderMTFChartAndInsights(report, focusTf, coin, layers, planInfo, fs = false) {
  const ins = report && report.ok ? report.insights : [];
  const L = layers || {};
  const chipOf = (l) => `<button type="button" class="mtf-chip mtf-chip-sm ${L[l.id] ? 'active' : ''}" data-mtf-layer="${l.id}" aria-pressed="${!!L[l.id]}">${escapeHtml(l.label)}</button>`;
  const chips = MTF_CHART_LAYERS.map(chipOf).join('');
  const presets = Object.entries(LAYER_PRESETS).map(([id, pr]) => `<button type="button" class="mtf-chip mtf-chip-sm" data-mtf-layerpreset="${id}">${escapeHtml(pr.label)}</button>`).join('');
  return `
    <section class="card mtf-chart-card ${fs ? 'mtf-fs' : ''}" id="mtf-chart-card">
      <div class="card-title-row">
        <div class="card-title">Market Chart (${escapeHtml(focusTf.toUpperCase())})</div>
        <span class="mtf-cd" id="mtf-cd" title="Time until this candle closes"></span>
        <button type="button" class="zoom-btn mtf-fs-btn" data-action="mtf-fullscreen" aria-pressed="${fs ? 'true' : 'false'}">${fs ? '✕ Close' : '⛶ Full screen'}</button>
        <span class="badge badge-blue">${escapeHtml(coin.base)}/USDT</span>
      </div>
      <div class="mtf-presets" role="group" aria-label="Chart layer presets"><span class="mtf-dim">Quick view</span>${presets}</div>
      <div class="mtf-chips mtf-layer-chips">${chips}</div>
      <div class="chart-toolbar">
        <span style="font-size:11px;color:var(--text-muted);">MTF Chart Zoom &amp; Pan</span>
        <div class="zoom-btns">
          <button type="button" class="zoom-btn" data-mtf-pan="left" title="Pan Older">◀</button>
          <button type="button" class="zoom-btn" data-mtf-zoom="in" title="Zoom In">+</button>
          <button type="button" class="zoom-btn" data-mtf-zoom="out" title="Zoom Out">−</button>
          <button type="button" class="zoom-btn" data-mtf-pan="right" title="Pan Newer">▶</button>
          <button type="button" class="zoom-btn" data-mtf-zoom="reset" title="Reset">Reset</button>
        </div>
      </div>
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="mtf-ohlc-bar"></div><canvas id="mtf-chart" class="chart-canvas"></canvas></div>
      <button type="button" class="alert-btn" data-action="mtf-share-chart" style="width:100%;margin-top:8px;">📷 Share Chart as Image</button>
      <div class="mtf-dim" style="font-size:11px;margin-top:6px;">Drag the chart to move it, pinch (or Ctrl + wheel) to zoom, tap for a crosshair. Auto-drawn from closed candles: BOS / CHoCH, order blocks, FVG, golden pocket, Fibonacci, liquidity, the 🔮 Forecast Entry · SL · F1-F3 and any of the 11 theories you switch on${planInfo ? `, and the ${escapeHtml(planInfo)} Entry · SL · TP` : ''}. Pick the method in the plan card to change the levels.</div>
      ${report && !report.ok ? `<div class="info-note" style="margin:10px 0 0;"><span class="info-ico">!</span><span>${escapeHtml(focusTf)}: ${escapeHtml(report.reason)}</span></div>` : ''}
    </section>
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">💡 SMC &amp; ICT Insights</div>
        <span class="badge badge-gray">${escapeHtml(focusTf.toUpperCase())}</span>
      </div>
      ${ins.length ? `
        <div class="mtf-ins">
          ${ins.map(i => `
            <div class="mtf-ins-row">
              <span class="mtf-ins-label">${escapeHtml(i.label)}</span>
              <span class="mtf-ins-val mtf-t-${MTF_TONE_CLS[i.tone === 'bull' ? 'Bullish' : (i.tone === 'bear' ? 'Bearish' : 'Neutral')]}">${escapeHtml(i.value)}${i.note ? ` <span class="mtf-dim">· ${escapeHtml(i.note)}</span>` : ''}</span>
            </div>`).join('')}
        </div>` : `<div class="mtf-dim" style="font-size:13px;">No insights: ${escapeHtml(report ? report.reason : 'no data')}.</div>`}
    </section>`;
}

// ---- v2.8: Entry / Stop-loss / Take-profit for every selected timeframe ----
const PLAN_TIER_UI = {
  confirmed: { cls: 'ok', label: '✔ Entry confirmed' },
  waiting: { cls: 'ok', label: '⏳ At the zone' },
  detected: { cls: 'info', label: '📍 Setup ready · use LIMIT' },
  plan: { cls: 'warn', label: '⚠ Unconfirmed plan' },
  none: { cls: 'na', label: 'No valid levels' }
};

function renderPlanLadder(p, price) {
  const vals = [p.stopLoss, p.entryLow, p.entryHigh, p.tp1, p.tp2, p.tp3, price].filter(Number.isFinite);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  if (!(hi > lo)) return '';
  const pos = (v) => Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100));
  const mk = (v, cls, txt) => (Number.isFinite(v) ? `<span class="plan-mk plan-mk-${cls}" style="left:${pos(v).toFixed(1)}%"><i></i><em>${txt}</em></span>` : '');
  const zoneL = pos(Math.min(p.entryLow, p.entryHigh)), zoneW = Math.max(1.5, pos(Math.max(p.entryLow, p.entryHigh)) - zoneL);
  return `
    <div class="plan-ladder" aria-hidden="true">
      <div class="plan-ladder-bar">
        <span class="plan-zone" style="left:${zoneL.toFixed(1)}%;width:${zoneW.toFixed(1)}%"></span>
        ${mk(p.stopLoss, 'sl', 'SL')}${mk(p.tp1, 'tp', 'TP1')}${mk(p.tp2, 'tp', 'TP2')}${mk(p.tp3, 'tp', 'TP3')}${mk(price, 'px', 'Now')}
      </div>
    </div>`;
}

function renderPlanCard(p, focusTf, price, pair = '') {
  const ui = PLAN_TIER_UI[p.tier] || PLAN_TIER_UI.none;
  const fp = (n) => (Number.isFinite(n) ? formatPrice(n) : '—');
  const tfLabel = escapeHtml(String(p.tf).toUpperCase());
  if (!p.ok) {
    return `
      <div role="button" tabindex="0" class="plan-card plan-card-off ${p.tf === focusTf ? 'focus' : ''}" data-mtf-focus="${escapeHtml(p.tf)}">
        <div class="plan-head"><span class="plan-tf">${tfLabel}</span><span class="plan-tag plan-tag-na">No valid levels</span></div>
        <div class="plan-reason">${escapeHtml(p.reason || 'No valid setup right now.')}</div>
      </div>`;
  }
  const isLong = p.direction === 'LONG';
  const biasTag = p.counterBias ? '<span class="plan-flag plan-flag-warn">Against MTF bias</span>'
    : (p.noBias ? '<span class="plan-flag plan-flag-gray">No MTF bias</span>' : '<span class="plan-flag plan-flag-ok">With MTF bias</span>');
  const tps = [['TP1', p.tp1, p.rr1], ['TP2', p.tp2, p.rr2], ['TP3', p.tp3, p.rr3]].filter(x => Number.isFinite(x[1]));
  const entryRef = Number.isFinite(p.entryPrice) ? p.entryPrice : (p.entryLow + p.entryHigh) / 2;
  const gainTxt = (v) => { const m = pctMove(entryRef, v, p.direction); return m == null ? '' : ` · ${fmtPctSigned(m)}`; };
  const copyTxt = planCopyText(pair || '', p);
  return `
    <div role="button" tabindex="0" class="plan-card plan-${ui.cls} ${p.tf === focusTf ? 'focus' : ''}" data-mtf-focus="${escapeHtml(p.tf)}">
      <div class="plan-head">
        <span class="plan-tf">${tfLabel}</span>
        <span class="plan-dir ${isLong ? 'up' : 'down'}">${isLong ? '▲ LONG' : '▼ SHORT'}</span>
        <span class="plan-tag plan-tag-${ui.cls}">${ui.label}</span>
      </div>
      <div class="plan-flags">${biasTag}<span class="plan-flag plan-flag-gray">${p.checksOk}/${p.checksTotal} ${escapeHtml((PLAN_METHODS.find(m => m.id === p.method) || PLAN_METHODS[0]).checksLabel)} checks</span></div>
      ${renderPlanLadder(p, price)}
      <div class="kv-list plan-kv">
        <div class="kv-row"><span>Entry · ${escapeHtml(p.entryType)}</span><b>${p.entryType === 'MARKET' ? fp(p.entryPrice) : `${fp(p.entryLow)} – ${fp(p.entryHigh)}`}</b></div>
        <div class="kv-row"><span>Stop Loss${Number.isFinite(p.slPct) ? ` (${p.slPct}%)` : ''}</span><b class="down">${fp(p.stopLoss)}</b></div>
        ${tps.map(t => `<div class="kv-row"><span>${t[0]} · RR 1:${Number.isFinite(t[2]) ? t[2] : '—'}${gainTxt(t[1])}</span><b class="up">${fp(t[1])}</b></div>`).join('')}
      </div>
      <div class="plan-note">${escapeHtml(p.entrySource || '')}${p.distancePct != null && p.tier !== 'confirmed' ? ` · price is ${escapeHtml(String(p.distancePct))}% from the zone` : ''}</div>
      ${copyTxt ? `<button type="button" class="plan-copy" data-mtf-copyplan="${encodeURIComponent(copyTxt)}">📋 Copy plan</button>` : ''}
      ${Array.isArray(p.checks) && p.checks.length ? `<details class="plan-checks"><summary>Checks</summary><ul>${p.checks.map(c => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '✗'} ${escapeHtml(c.label)}</li>`).join('')}</ul></details>` : ''}
      ${p.tier === 'plan' && p.why && p.why.length ? `<ul class="mtf-plan-why">${p.why.map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul><div class="plan-note">Not a signal yet. Wait for these conditions. Use a limit order at the zone, never chase.</div>` : ''}
    </div>`;
}

const PLAN_TIER_ICON = { confirmed: '✔', waiting: '⏳', detected: '📍', plan: '⚠', none: '–' };

function renderPlanMethodMatrix(sets, method, focusTf) {
  const tfs = (sets.smc && sets.smc.plans ? sets.smc.plans : []).map(p => p.tf).sort((a, b) => tfMinutesOf(b) - tfMinutesOf(a));
  if (!tfs.length) return '';
  const cell = (m, tf) => {
    const set = sets[m.id];
    const p = set && set.plans ? set.plans.find(x => x.tf === tf) : null;
    if (!p || !p.ok) return `<td><button type="button" class="mtf-rowbtn plan-cell-off" data-mtf-plan-cell="${m.id}|${escapeHtml(tf)}">–</button></td>`;
    const up = p.direction === 'LONG';
    return `<td><button type="button" class="mtf-rowbtn plan-cell ${up ? 'up' : 'down'} ${m.id === method && tf === focusTf ? 'sel' : ''}" data-mtf-plan-cell="${m.id}|${escapeHtml(tf)}">${up ? '▲' : '▼'} ${PLAN_TIER_ICON[p.tier] || ''}</button></td>`;
  };
  // do the methods agree on the focus timeframe?
  const dirs = PLAN_METHODS.map(m => { const set = sets[m.id]; const p = set && set.plans ? set.plans.find(x => x.tf === focusTf) : null; return p && p.ok ? { m: m.label, d: p.direction } : null; }).filter(Boolean);
  let agree = '';
  if (dirs.length >= 2) {
    const longs = dirs.filter(x => x.d === 'LONG'), shorts = dirs.filter(x => x.d === 'SHORT');
    agree = longs.length === dirs.length || shorts.length === dirs.length
      ? `<div class="plan-agree plan-agree-ok">${dirs.length} methods agree on ${escapeHtml(focusTf.toUpperCase())}: ${escapeHtml(dirs.map(x => x.m).join(' + '))} → ${dirs[0].d}</div>`
      : `<div class="plan-agree plan-agree-warn">Methods disagree on ${escapeHtml(focusTf.toUpperCase())}: ${escapeHtml(dirs.map(x => `${x.m} ${x.d}`).join(' · '))} (${longs.length} long · ${shorts.length} short). Wait for agreement. Other cards on this page follow this warning.</div>`;
  }
  return `
    <div class="methods-table-wrap" style="margin-top:10px;">
      <table class="mtf-matrix mtf-data-table plan-matrix">
        <thead><tr><th>TF</th>${PLAN_METHODS.map(m => `<th>${escapeHtml(m.label)}</th>`).join('')}</tr></thead>
        <tbody>${tfs.map(tf => `<tr><td><b>${escapeHtml(tf.toUpperCase())}</b></td>${PLAN_METHODS.map(m => cell(m, tf)).join('')}</tr>`).join('')}</tbody>
      </table>
    </div>
    <div class="mtf-dim" style="font-size:11px;margin-top:4px;">▲ long · ▼ short · ✔ confirmed · ⏳ at zone · 📍 limit ready · ⚠ unconfirmed · – no valid levels. Tap a cell to open that plan.</div>
    ${agree}`;
}

function renderMTFTradePlans(sets, method, focusTf, coin) {
  if (!sets || !sets.smc || !Array.isArray(sets.smc.plans)) return '';
  const tp = sets[method] && Array.isArray(sets[method].plans) ? sets[method] : sets.smc;
  const mLabel = (PLAN_METHODS.find(m => m.id === (sets[method] ? method : 'smc')) || PLAN_METHODS[0]).label;
  const price = coin && Number.isFinite(coin.price) ? coin.price : null;
  const best = tp.best;
  const ready = tp.plans.filter(p => p.ok && (p.tier === 'confirmed' || p.tier === 'waiting' || p.tier === 'detected')).length;
  const tabs = `
    <div class="mtf-chips" role="tablist" aria-label="Entry SL TP method" style="margin-top:8px;">
      ${PLAN_METHODS.map(m => `<button type="button" class="mtf-chip ${m.id === (sets[method] ? method : 'smc') ? 'active' : ''}" role="tab" data-mtf-plan-method="${m.id}">${escapeHtml(m.label)}</button>`).join('')}
    </div>`;
  const how = {
    SMC: "Levels come from the SMC setup engine (sweep, structure break, zone, ≥ 1:1 after fees).",
    ICT: "Entry = order block / FVG (refined by the OTE 62–78.6% band). Stop beyond the zone and the sweep. Targets = real liquidity: equal highs/lows, previous day/week levels, swing.",
    Fibonacci: "Entry = golden pocket 0.618–0.65 of the last impulse leg. Stop beyond 0.786. Targets = swing extreme, then 1.272 and 1.618 extensions.",
    Forecast: "Entry = a pullback LIMIT zone next to price in the forecast direction. Stop beyond the last swing (or 1.5 ATR). Targets = nearest swing level and the edges of the expected-move range. The plan also shows how often similar setups worked on this coin."
  }[mLabel] || '';
  const bestBox = best ? `
    <div class="plan-best">
      <div class="plan-best-title">⭐ Best ${escapeHtml(mLabel)} timeframe right now: ${escapeHtml(String(best.tf).toUpperCase())} ${best.direction === 'LONG' ? '▲ LONG' : '▼ SHORT'}</div>
      <div class="plan-best-sub">${escapeHtml((PLAN_TIER_UI[best.tier] || PLAN_TIER_UI.none).label)} · ${best.checksOk}/${best.checksTotal} checks · RR 1:${best.rr1} / 1:${best.rr2}${best.aligned ? ' · follows the MTF bias' : ''}</div>
    </div>` : `
    <div class="info-note" style="margin:8px 0 0;"><span class="info-ico">i</span><span>No ${escapeHtml(mLabel)} entry is ready on any timeframe right now. Waiting is a valid decision. Unconfirmed plans below are for watching only.</span></div>`;
  return `
    <section class="card" id="mtf-trade-plans">
      <div class="card-title">🎯 Entry · SL · TP · by method &amp; timeframe</div>
      ${tabs}
      <div class="mtf-dim" style="font-size:12px;margin-top:6px;">${ready} of ${tp.plans.length} timeframes have a ready ${escapeHtml(mLabel)} setup. ${escapeHtml(how)} Every plan is checked again (SL on the loss side, targets beyond entry, TP1 ≥ 1:1 after fees).</div>
      ${bestBox}
      <div class="plan-grid">
        ${tp.plans.slice().sort((a, b) => tfMinutesOf(b.tf) - tfMinutesOf(a.tf)).map(p => renderPlanCard(p, focusTf, price, coin && coin.base ? `${coin.base}/USDT` : '')).join('')}
      </div>
      <div class="card-title" style="margin-top:14px;font-size:13px;">Method × timeframe</div>
      ${renderPlanMethodMatrix(sets, sets[method] ? method : 'smc', focusTf)}
      <div class="mtf-dim" style="font-size:11px;margin-top:8px;">Checks = how many of that method's conditions pass. It is not a win probability. Check the Backtester grade before using real money. Educational analysis only, not financial advice.</div>
    </section>`;
}

// v2.42.0: SMC trend card. One row per timeframe (bar = trend strength), then the top-down reading.
function renderSmcTrendCard(st) {
  if (!st || !st.reliable) {
    return `<section class="card"><div class="card-title">🧭 SMC Trend (multi-timeframe)</div><div class="mtf-dim" style="font-size:12.5px;margin-top:6px;">Not enough usable timeframes for a trend read (needs 2 or more with live, closed candles).</div></section>`;
  }
  const cls = (d) => (d === 'Bullish' ? 'up' : (d === 'Bearish' ? 'down' : ''));
  const rows = st.rows.slice().sort((a, b) => tfMinutesOf(b.tf) - tfMinutesOf(a.tf)).map(r => {
    if (!r.valid) return `<div class="smct-row smct-off"><span class="smct-tf">${escapeHtml(r.tf)}</span><span class="smct-bar"></span><span class="smct-txt">Unavailable</span></div>`;
    const w = Math.round(Math.min(1, Math.abs(r.score)) * 100);
    const side = r.score >= 0 ? 'smct-up' : 'smct-dn';
    const inv = Number.isFinite(r.invalidation) ? ` · breaks if ${r.score >= 0 ? 'below' : 'above'} ${formatPrice(r.invalidation)}` : '';
    return `<div class="smct-row"><span class="smct-tf">${escapeHtml(r.tf)}</span><span class="smct-bar"><i class="${side}" style="width:${w}%"></i></span><span class="smct-txt"><b class="${cls(r.dir)}">${r.dir === 'Neutral' ? 'Range' : escapeHtml(r.dir)}</b> · ${escapeHtml(r.phase)}${r.zone ? ' · ' + escapeHtml(r.zone) : ''}${escapeHtml(inv)}</span></div>`;
  }).join('');
  return `
    <section class="card">
      <div class="card-title">🧭 SMC Trend (multi-timeframe)</div>
      <div class="kv-list" style="margin-top:8px;">
        <div class="kv-row"><span>Main trend (top-down)</span><b class="${cls(st.trend)}">${st.trend === 'Neutral' ? 'Range' : escapeHtml(st.trend)}</b></div>
        <div class="kv-row"><span>Higher TFs (${escapeHtml(st.htfTfs.join(' / '))})</span><b>${(st.htfNet * 100).toFixed(0)}</b></div>
        <div class="kv-row"><span>Lower TFs (${escapeHtml(st.ltfTfs.join(' / '))})</span><b>${(st.ltfNet * 100).toFixed(0)}</b></div>
        ${st.confidence != null ? `<div class="kv-row"><span>Agreement</span><b>${st.confidence}%</b></div>` : ''}
      </div>
      <div class="smct-list">${rows}</div>
      <div class="mtf-sugg mtf-sugg-${st.conflict ? 'amber' : (st.trend === 'Bullish' ? 'green' : (st.trend === 'Bearish' ? 'red' : 'amber'))}" style="margin-top:8px;"><div class="mtf-sugg-sub">${escapeHtml(st.scenario)}</div></div>
      <div class="mtf-dim" style="font-size:11px;margin-top:6px;">Scores run from -100 (strong bearish) to +100 (strong bullish). Agreement = share of timeframe weight on the same side. It is not a win probability. Educational analysis only.</div>
    </section>`;
}

function renderMTFSummaryAndSuggestion(summary, report, focusTf, cons = null) {
  const ms = buildMarketSummary(summary, cons);
  const riskCls = ms.risk === 'Low' ? 'up' : (ms.risk === 'High' ? 'down' : 'mtf-amber');
  const trendCls = ms.trend === 'Bullish' ? 'up' : (ms.trend === 'Bearish' ? 'down' : '');
  let sg = report && report.ok ? report.suggestion : null;
  // v2.34: the suggestion may not say "Look for Buy" while the methods, Smart Entry or Forecast say wait.
  const held = !!(sg && cons && cons.bias && cons.state !== 'clear');
  if (held) sg = { ...sg, headline: cons.state === 'wait' ? `${cons.bias} bias, but wait` : `${cons.bias} bias: trade small, with care`, sub: cons.issues.slice(0, 2).map(i => i.text).join(' '), tone: 'amber' };
  const lv = sg ? sg.levels : null;
  const fp = (n) => (Number.isFinite(n) ? formatPrice(n) : '—');
  return `
    ${renderSmcTrendCard(summary && summary.smcTrend)}
    <section class="card">
      <div class="card-title">Market Summary</div>
      <div class="kv-list" style="margin-top:8px;">
        <div class="kv-row"><span>Overall Trend</span><b class="${trendCls}">${escapeHtml(ms.trend)}</b></div>
        <div class="kv-row"><span>Dominant TF</span><b>${escapeHtml(ms.dominant)}</b></div>
        <div class="kv-row"><span>Counter Trend</span><b>${escapeHtml(ms.counter)}</b></div>
        <div class="kv-row"><span>Method agreement</span><b class="${ms.agreement === 'All methods agree' ? 'up' : 'mtf-amber'}">${escapeHtml(ms.agreement)}</b></div>
        <div class="kv-row"><span>Risk Level</span><b class="${riskCls}">${escapeHtml(ms.risk)}</b></div>
      </div>
      <div class="mtf-dim" style="font-size:11.5px;margin-top:6px;">Risk: ${escapeHtml(ms.riskWhy)}. Rule-based, from timeframe and method agreement.</div>
    </section>

    <section class="card">
      <div class="card-title">🚀 Trading Suggestion</div>
      ${sg ? `
        <div class="mtf-sugg mtf-sugg-${sg.tone}">
          <div class="mtf-sugg-head">${escapeHtml(sg.headline)}</div>
          ${sg.sub ? `<div class="mtf-sugg-sub">${escapeHtml(sg.sub)}</div>` : ''}
        </div>
        ${lv ? `
          <div style="margin-top:10px;"><span class="mtf-plan-tag ${lv.confirmed && !held ? 'mtf-plan-ok' : 'mtf-plan-warn'}">${lv.confirmed && !held ? `✔ Confirmed setup · ${escapeHtml(lv.tf.toUpperCase())}` : `⚠ ${held ? 'Watch only' : 'Unconfirmed plan'} · ${escapeHtml(lv.tf.toUpperCase())}`}</span></div>
          <div class="kv-list">
            <div class="kv-row"><span>Entry Zone</span><b>${fp(lv.entryLow)} – ${fp(lv.entryHigh)}</b></div>
            <div class="kv-row"><span>Stop Loss</span><b class="down">${fp(lv.stopLoss)}</b></div>
            <div class="kv-row"><span>Take Profit</span><b class="up">${lv.tp1 === lv.tp2 ? fp(lv.tp1) : `${fp(lv.tp1)} – ${fp(lv.tp2)}`}</b></div>
          </div>
          <div class="mtf-dim" style="font-size:11.5px;margin-top:6px;">SMC levels on ${escapeHtml(lv.tf.toUpperCase())}: ${escapeHtml(lv.status)} · ${escapeHtml(lv.entryType || '')} · RR ≈ 1:${lv.rr1} / 1:${lv.rr2} after fees. Check the Backtester grade on the SMC page before acting.</div>
          ${!lv.confirmed && lv.why && lv.why.length ? `<ul class="mtf-plan-why">${lv.why.map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul><div class="mtf-dim" style="font-size:11.5px;margin-top:4px;">Not a signal yet: wait until these conditions are met. Use a limit order at the zone, never chase.</div>` : ''}
          <div class="mtf-dim" style="font-size:11.5px;margin-top:6px;">Tap another timeframe row in the results to get the entry plan for that timeframe.</div>
        ` : `<div class="info-note" style="margin:10px 0 0;"><span class="info-ico">i</span><span>${escapeHtml(sg.levelsNote || 'No entry, stop-loss or targets: no valid setup right now.')} Levels are only shown when the SMC engine finds a valid setup that matches the bias.</span></div>`}
      ` : `<div class="mtf-dim" style="font-size:13px;">No suggestion: ${escapeHtml(report ? report.reason : 'no data')}.</div>`}
      <div class="mtf-dim" style="font-size:11px;margin-top:8px;">Educational analysis only. Not financial advice.</div>
    </section>`;
}

function renderMTFHistory(history, open) {
  const list = Array.isArray(history) ? history : [];
  const shown = open ? list : list.slice(0, 3);
  return `
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">🕘 Analysis History</div>
        ${list.length > 3 ? `<button type="button" class="tz-toggle-btn" data-action="mtf-history-toggle">${open ? 'Show less' : `View All (${list.length}) →`}</button>` : ''}
      </div>
      ${shown.length ? `
        <div class="methods-table-wrap">
          <table class="mtf-matrix mtf-data-table">
            <thead><tr><th>Date &amp; Time</th><th>Coin</th><th>Bias</th><th>Conf.</th></tr></thead>
            <tbody>
              ${shown.map(h => {
                const cls = MTF_TONE_CLS[h.dir] || 'na';
                return `<tr>
                  <td>${escapeHtml(mtfClock(h.t))}<div class="mtf-dim" style="font-size:10.5px;">${escapeHtml((h.tfs || []).join(' '))}</div></td>
                  <td><b>${escapeHtml(h.base || '')}</b></td>
                  <td class="mtf-t-${cls}" style="font-weight:700;">${MTF_ARROW[h.dir] || '–'} ${escapeHtml(h.dir || '')}</td>
                  <td>${h.conf != null ? `${h.conf}%` : '—'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div style="margin-top:8px;"><button type="button" class="mtf-rowbtn" data-action="mtf-history-clear">Clear history</button></div>
      ` : '<div class="mtf-dim" style="font-size:13px;">No analyses yet. Tap Analyze to start.</div>'}
    </section>`;
}

// Forecast card: plain-language outlook for the next candles + the forecast trade idea (built by forecast.js).
// Never a guarantee: probabilities are held between 35% and 65%.
function renderMTFForecastCard(fc, coin, focusTf, fcPlan, planMethod) {
  if (!fc) return '';
  const head = `
      <div class="card-title-row">
        <div class="card-title">🔮 Forecast · next ${fc.horizon || 6} candles</div>
        <span class="badge badge-gray">${escapeHtml(String(focusTf || '').toUpperCase())}</span>
      </div>`;
  if (!fc.ok) {
    return `
    <section class="card">
      ${head}
      <div class="info-note" style="margin:8px 0 0;"><span class="info-ico">!</span><span>${escapeHtml(fc.reason || 'Forecast unavailable')}</span></div>
    </section>`;
  }
  const o = fc.overall, f = fc.focus;
  const up = Math.round(o.upProb * 100), down = 100 - up;
  const fp = (v) => (Number.isFinite(v) ? formatPrice(v) : '—');
  const tone = o.lean === 'Bullish lean'
    ? { bg: 'var(--green-soft)', fg: 'var(--green-dark)', arrow: '▲', title: 'ඉහළ යන්න වැඩි ඉඩක් තියෙනවා', badge: 'badge-green' }
    : (o.lean === 'Bearish lean'
      ? { bg: 'var(--red-soft)', fg: 'var(--red)', arrow: '▼', title: 'පහළ යන්න වැඩි ඉඩක් තියෙනවා', badge: 'badge-red' }
      : { bg: 'var(--amber-soft)', fg: 'var(--amber)', arrow: '↔', title: 'පැහැදිලි දිශාවක් නෑ', badge: 'badge-amber' });
  const biasCls = (b) => (b === 'Bullish' ? 'mtf-t-bull' : (b === 'Bearish' ? 'mtf-t-bear' : 'mtf-dim'));
  const flat = Math.abs(o.upProb - 0.5) < 0.05;
  const confTxt = o.confidence === 'Medium' ? 'මධ්‍යමයි (timeframe වැඩි ගණනක් එකඟයි)' : 'අඩුයි (timeframe අතර එකඟතාව අඩුයි, නැත්නම් පරණ signals මදි)';
  const bull = f.bias === 'Bullish';
  const simple = [
    `${escapeHtml(coin.base)} දැන් <b>${fp(f.price)}</b>. ඊළඟ <b>${escapeHtml(f.horizonLabel)}</b> (${escapeHtml(f.tf)}) තුළ <b>${fp(f.range1.lo)} – ${fp(f.range1.hi)}</b> අතර තියෙන්න ~68% ඉඩක් තියෙනවා.`,
    f.invalidation != null
      ? `<b>${fp(f.invalidation)}</b> ${f.bias === 'Neutral' ? '' : (bull ? 'ට පහළට' : 'ට ඉහළට')} ${f.bias === 'Neutral' ? '' : 'ගියොත් මේ ඇස්තමේන්තුව වැරදියි. එතන trade එකේ ඉන්න එපා.'}`
      : 'දිශාව පැහැදිලි නැති නිසා "වැරදෙන තැනක්" කියන්න බෑ. බලා ඉන්න එක හොඳයි.',
    `විශ්වාසය: <b>${confTxt}</b>.`
  ];
  if (flat && o.lean !== 'Neutral / mixed') simple.push('සම්භාවිතාව 50% ආසන්නයි: දිශාව indicators වලින් එන්නේ, නමුත් මේ coin එකේ අතීත track record එකෙන් තවම ඔප්පු වී නැහැ. Trade කරනවා නම් කුඩා size එකක් සහ Stop Loss අනිවාර්යයි.');

  // trade idea from the forecast
  let idea = '';
  if (fcPlan && fcPlan.ok) {
    const isLong = fcPlan.direction === 'LONG';
    const tps = [['TP1', fcPlan.tp1, fcPlan.rr1], ['TP2', fcPlan.tp2, fcPlan.rr2], ['TP3', fcPlan.tp3, fcPlan.rr3]].filter(x => Number.isFinite(x[1]));
    const h = fcPlan.history;
    const live = Number.isFinite(coin && coin.price) ? coin.price : f.price;
    const st = planStatus(fcPlan, live);
    const stCls = st ? ({ good: 'plan-flag-ok', info: 'plan-flag-gray', warn: 'plan-flag-warn', bad: 'plan-flag-warn' }[st.tone] || 'plan-flag-gray') : '';
    const clock = (ms) => new Date(ms).toLocaleString('en-GB', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const eta = fcPlan.eta;
    const etaText = eta
      ? `TP1 වේලාව: ${clock(eta.from)} – ${clock(eta.to)} (TP1 වැදුණු පරණ setups ${eta.samples}න් මැද 50%). TP1 වදිනවා කියන සහතිකයක් නෙවෙයි.`
      : 'TP1 වේලාව: පරණ දත්ත මදි නිසා කියන්න බෑ.';
    const planText = [
      etaText,
      `${coin.base}/USDT · ${String(fcPlan.tf).toUpperCase()} · Forecast ${fcPlan.direction} (LIMIT)`,
      `Entry: ${fp(fcPlan.entryLow)} – ${fp(fcPlan.entryHigh)}`,
      `Stop Loss: ${fp(fcPlan.stopLoss)}`,
      ...tps.map(t => `${t[0]}: ${fp(t[1])} (RR 1:${Number.isFinite(t[2]) ? t[2] : '—'})`),
      `Forecast: Up ${Math.round(f.upProb * 100)}% / Down ${Math.round(f.downProb * 100)}% for the next ${f.horizonLabel}`,
      'Probability estimate, not a guarantee. Use a Stop Loss.'
    ].join('\n');
    const tag = fcPlan.highQuality ? '<span class="plan-tag plan-tag-info">⭐ High quality · use LIMIT</span>' : fcPlan.tier === 'detected' ? '<span class="plan-tag plan-tag-info">📍 Setup ready · use LIMIT</span>' : '<span class="plan-tag plan-tag-warn">⚠ Weak edge · watch only</span>';
    idea = `
      <div style="margin-top:12px;padding:10px 12px;border:1px solid var(--border-soft);border-radius:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <b>🎯 Forecast trade idea · ${escapeHtml(String(fcPlan.tf).toUpperCase())} <span class="${isLong ? 'up' : 'down'}">${isLong ? '▲ LONG' : '▼ SHORT'}</span></b>
          ${tag}
        </div>
        ${st ? `<div style="margin-top:6px;"><span class="plan-flag ${stCls}" style="white-space:normal;">${escapeHtml(st.label)}</span></div>` : ''}
        <div class="kv-list plan-kv" style="margin-top:6px;">
          <div class="kv-row"><span>Entry · LIMIT zone</span><b>${fp(fcPlan.entryLow)} – ${fp(fcPlan.entryHigh)}</b></div>
          <div class="kv-row"><span>Stop Loss${Number.isFinite(fcPlan.slPct) ? ` (${fcPlan.slPct}%)` : ''}</span><b class="down">${fp(fcPlan.stopLoss)}</b></div>
          ${tps.map(t => `<div class="kv-row"><span>${t[0]} · RR 1:${Number.isFinite(t[2]) ? t[2] : '—'}</span><b class="up">${fp(t[1])}</b></div>`).join('')}
        </div>
        <div style="font-size:12.5px;margin-top:6px;">⏱ ${escapeHtml(etaText)}</div>
        ${eventWarning() ? `<div style="margin-top:6px;"><span class="plan-flag plan-flag-warn" style="white-space:normal;">${escapeHtml(eventWarning())}</span></div>` : ''}
        ${h && h.timeouts ? `<div class="mtf-dim" style="font-size:11.5px;margin-top:6px;">තව setups ${h.timeouts}ක් කාලය ඇතුළත TP1 / SL දෙකටම වැදුණේ නැහැ (win % එකට නැහැ, සාමාන්‍ය R එකට ඇතුළත්).</div>` : ''}
        ${h && h.resolved ? `<div class="mtf-dim" style="font-size:11.5px;margin-top:6px;">මේ coin එකේ පරණ දත්ත වල සමාන setups ${h.resolved}ක් (limit fill + fees ඇතුළත්): ${Math.round(h.winRate * 100)}% වතාවක් TP1 පළමුව ඇවිත් (95% range ${Math.round(h.wilsonLow * 100)}–${Math.round(h.wilsonHigh * 100)}%, break-even ${Math.round(h.breakEven * 100)}%).${h.reliable ? '' : ' නියැදිය කුඩායි, විශ්වාස කරන්න එපා.'}${Number.isFinite(h.fillRate) ? ` Limit order එක fill වුණේ ${Math.round(h.fillRate * 100)}% වතාවක්.` : ''}</div>` : ''}
        ${fcPlan.why && fcPlan.why.length ? `<ul class="mtf-plan-why">${fcPlan.why.map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul>` : ''}
        <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="alert-btn" data-action="fc-tg-toggle">${fc.tgOn ? '🔕 Telegram alerts නවත්වන්න' : '🔔 Telegram alerts (high-quality only)'}</button>
          <button type="button" class="alert-btn" data-action="fc-copy-plan" data-plan-text="${escapeHtml(planText)}">📋 Plan එක copy කරන්න</button>
          ${planMethod === 'fc'
            ? '<span class="mtf-dim" style="font-size:12px;">✓ chart එකේ ප්‍රධාන plan එක ලෙස පෙන්නනවා.</span>'
            : '<span class="mtf-dim" style="font-size:12px;">Chart එකේ F·ENTRY / F·SL / F·TP ලෙස auto පෙනෙනවා.</span>'}
        </div>
      </div>
      <div id="fc-risk-box" style="margin-top:10px;padding:10px 12px;border:1px solid var(--border-soft);border-radius:12px;"
           data-entry="${fcPlan.entryPrice}" data-stop="${fcPlan.stopLoss}" data-tp1="${fcPlan.tp1 ?? ''}" data-tp2="${fcPlan.tp2 ?? ''}" data-tp3="${fcPlan.tp3 ?? ''}" data-base="${escapeHtml(coin.base)}">
        <b>🧮 Risk calculator</b>
        <div class="mtf-dim" style="font-size:11.5px;margin:2px 0 8px;">Stop Loss එකට වදින්න ඕන නම් ඔයාට නැති වෙන්නේ කොච්චරද කියලා තීරණය කරන්න. ඒකෙන් position size එක ගණන් වෙනවා.</div>
        <div class="calc-grid rc-grid">
          <div class="calc-field"><label for="fc-acct">Account (USDT)</label><input id="fc-acct" type="number" inputmode="decimal" min="0" step="any" value="1000" /></div>
          <div class="calc-field"><label for="fc-riskpct">Risk per trade (%)</label><input id="fc-riskpct" type="number" inputmode="decimal" min="0" max="100" step="any" value="1" /></div>
        </div>
        <div id="fc-risk-out" class="kv-list" style="margin-top:6px;"></div>
        <div class="mtf-dim" style="font-size:11px;margin-top:6px;">Fees සහ slippage ඇතුළත් නෑ. Risk % එක 1–2% ට යටින් තියාගන්න එක සාමාන්‍ය නීතියක්.</div>
      </div>`;
  } else if (fcPlan) {
    idea = `<div class="info-note" style="margin:12px 0 0;"><span class="info-ico">i</span><span>Forecast trade idea (${escapeHtml(String(fcPlan.tf).toUpperCase())}): ${escapeHtml(fcPlan.reason || 'No valid levels right now.')}</span></div>`;
  }

  const rows = fc.perTf.map(r => r.ok
    ? `<div class="mtf-ins-row"><span class="mtf-ins-label"><b>${escapeHtml(r.tf)}</b> · ${escapeHtml(r.horizonLabel)}</span><span class="${biasCls(r.bias)}">${escapeHtml(r.bias)} · Up ${Math.round(r.upProb * 100)}%</span></div>`
    : `<div class="mtf-ins-row"><span class="mtf-ins-label"><b>${escapeHtml(r.tf)}</b></span><span class="mtf-dim">${escapeHtml(r.reason)}</span></div>`
  ).join('');
  const pc = (v) => (Number.isFinite(v) ? `${Math.round(v * 100)}%` : '—');
  const track = f.samples
    ? `${pc(f.accuracy)} right in ${f.samples} separate past signals (95% range ${pc(f.wilsonLow)}–${pc(f.wilsonHigh)})${f.reliable ? '' : ' · not proven, pulled towards 50/50'}`
    : 'Not enough past signals';
  const wf = f.walkForward && f.walkForward.testSamples
    ? `Last 40% of data: ${pc(f.walkForward.testAccuracy)} right in ${f.walkForward.testSamples} signals${f.walkForward.decay ? ' · WORSE recently' : ''}`
    : 'Not enough recent signals to test';
  const cal = f.calibration && Number.isFinite(f.calibration.skill)
    ? `${f.calibration.skill > 0 ? 'Better' : 'Not better'} than a coin flip on unseen data (skill ${(f.calibration.skill * 100).toFixed(1)}%)`
    : 'Not enough data to check';
  const lv = fc.live && fc.live[f.tf] ? fc.live[f.tf] : null;
  const liveTxt = lv && lv.resolved
    ? `${pc(lv.hitRate)} right in ${lv.resolved} live forecasts (95% range ${pc(lv.wilsonLow)}–${pc(lv.wilsonHigh)})${lv.muted ? ' · MUTED' : ''}`
    : (lv && lv.open ? `${lv.open} forecasts waiting for the result` : 'Collecting: every forecast is saved and checked later');
  const st = o.strength || 'Weak';
  const stCol = st === 'Strong' ? 'var(--green)' : (st === 'Moderate' ? 'var(--amber)' : 'var(--text-muted)');
  const stLvl = st === 'Strong' ? 3 : (st === 'Moderate' ? 2 : 1);
  const stTxt = st === 'Strong' ? 'ශක්තිමත් signal' : (st === 'Moderate' ? 'මධ්‍යම signal' : 'දුර්වල signal');
  const stNote = st === 'Strong' ? 'checks වලින් වැඩි ගණනක් සමත්. ඒත් සහතිකයක් නෙවෙයි: Stop Loss අනිවාර්යයි.'
    : (st === 'Moderate' ? 'සමහර checks සමත්. කුඩා size එකකින් පමණක් සලකන්න.' : 'දිශාව ඔප්පු වී නෑ. බලා ඉන්න එක හොඳයි.');
  const strengthHtml = `
      <div style="margin:10px 0 0;padding:10px 12px;border:1px solid var(--border);border-radius:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <b style="font-size:13.5px;color:${stCol};">${stTxt}</b>
          <span style="display:flex;gap:3px;">${[1, 2, 3].map(n => `<i style="display:inline-block;width:22px;height:7px;border-radius:4px;background:${n <= stLvl ? stCol : 'var(--border)'};"></i>`).join('')}</span>
        </div>
        <div class="mtf-dim" style="font-size:12px;margin-top:4px;">${o.passes || 0}/${o.checksTotal || 0} checks සමත් · ${stNote}</div>
        <details style="margin-top:6px;"><summary style="cursor:pointer;font-size:12.5px;font-weight:600;">Checks බලන්න</summary>
          <ul style="list-style:none;margin:6px 0 0;padding:0;font-size:12.5px;line-height:1.7;">${(o.checks || []).map(c => `<li>${c.ok ? '✅' : '❌'} ${escapeHtml(c.label)}</li>`).join('')}</ul>
        </details>
      </div>`;
  // ---- BUY / SELL / WATCH / WAIT signal (strict gates, see buildSignal in forecast.js) ----
  const sg = o.signal;
  let signalHtml = '';
  if (sg) {
    const SG = {
      BUY: { bg: 'var(--green-soft)', fg: 'var(--green-dark)', ico: '▲', txt: 'BUY' },
      SELL: { bg: 'var(--red-soft)', fg: 'var(--red)', ico: '▼', txt: 'SELL' },
      WATCH: { bg: 'var(--amber-soft)', fg: 'var(--amber)', ico: '👀', txt: 'WATCH' },
      WAIT: { bg: 'var(--bg-soft, var(--border-soft))', fg: 'var(--text-muted)', ico: '⏸', txt: 'WAIT' }
    }[sg.action] || { bg: 'var(--border-soft)', fg: 'var(--text-muted)', ico: '⏸', txt: 'WAIT' };
    const gOk = sg.gates.filter(g => g.ok).length;
    const pl = sg.plan;
    const slv = pl && fc.live && fc.live[pl.tf] ? fc.live[pl.tf] : null;
    const sigLive = slv && slv.sigResolved
      ? `මේ tool එකේ live signals ${slv.sigResolved}ක්: ${Math.round(slv.sigWinRate * 100)}% වතාවක් TP1 පළමුව ඇවිත් (95% range ${Math.round(slv.sigWilsonLow * 100)}–${Math.round(slv.sigWilsonHigh * 100)}%)${slv.sigResolved < 20 ? ' · තවම කුඩා නියැදියක්' : ''}.`
      : 'මේ tool එකේ live signal record එක තවම හිස්: හැම signal එකක්ම save වෙලා පස්සේ result එක බලනවා.';
    const planPart = pl ? `
        <div class="kv-list plan-kv" style="margin-top:8px;color:var(--text);">
          <div class="kv-row"><span>${escapeHtml(String(pl.tf).toUpperCase())} · Entry (LIMIT zone)</span><b>${fp(pl.entryLow)} – ${fp(pl.entryHigh)}</b></div>
          <div class="kv-row"><span>Stop Loss (${pl.slPct}%)</span><b class="down">${fp(pl.stopLoss)}</b></div>
          <div class="kv-row"><span>TP1 · RR 1:${pl.rr1}</span><b class="up">${fp(pl.tp1)}</b></div>
          ${Number.isFinite(pl.tp2) ? `<div class="kv-row"><span>TP2</span><b class="up">${fp(pl.tp2)}</b></div>` : ''}
        </div>
        ${pl.status ? `<div style="font-size:12.5px;margin-top:6px;">${escapeHtml(pl.status)}</div>` : ''}` : '';
    const waitPart = !pl && sg.blockers.length ? `
        <div style="font-size:12.5px;margin-top:6px;">තවම මේවා සමත් නෑ:</div>
        <ul style="margin:4px 0 0 18px;padding:0;font-size:12.5px;line-height:1.5;">${sg.blockers.map(b => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : '';
    signalHtml = `
      <div style="background:${SG.bg};color:${SG.fg};border-radius:14px;padding:12px 14px;margin-top:6px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="font-size:19px;font-weight:800;">${SG.ico} ${SG.txt}${sg.grade ? ` · grade ${sg.grade}` : ''}</div>
          <span style="font-size:12px;font-weight:700;">forecast gates ${gOk}/${sg.gates.length}</span>
        </div>
        <div style="font-size:12.5px;font-weight:600;margin-top:2px;">${escapeHtml(sg.headline)}</div>
        ${planPart}${waitPart}
        <div style="font-size:12px;margin-top:8px;opacity:.9;">${escapeHtml(sigLive)}</div>
        <details style="margin-top:8px;"><summary style="cursor:pointer;font-size:12.5px;font-weight:700;">Forecast gates බලන්න</summary>
          <ul style="list-style:none;margin:6px 0 0;padding:0;font-size:12.5px;line-height:1.7;">${sg.gates.map(g => `<li>${g.ok ? '✅' : '❌'} ${escapeHtml(g.label)}</li>`).join('')}</ul>
          ${sg.bonus && sg.bonus.length ? `<div style="font-size:12px;font-weight:700;margin-top:6px;">අමතර තහවුරු කිරීම් (grade A සඳහා 3/4)</div><ul style="list-style:none;margin:4px 0 0;padding:0;font-size:12.5px;line-height:1.7;">${sg.bonus.map(b => `<li>${b.ok ? '✅' : '➖'} ${escapeHtml(b.label)}</li>`).join('')}</ul>` : ''}
        </details>
        <div style="font-size:11.5px;margin-top:8px;opacity:.85;">Signal එක gates සියල්ලම සමත් වුණාම පමණයි BUY / SELL වෙන්නේ. ඒත් ලාභයක් සහතික නෑ: Stop Loss අනිවාර්යයි, risk එක account එකෙන් 1% ට යටින් තියාගන්න.</div>
      </div>`;
  }
  const regimeTxt = f.regime === 'ranging' ? 'Ranging (trend signals off)' : 'Trending';
  const ovTxt = f.overlay && f.overlay.notes && f.overlay.notes.length ? f.overlay.notes.join('; ') : 'None (funding normal, no BTC filter)';

  return `
    <section class="card">
      ${head}
      ${signalHtml}
      <div style="background:${tone.bg};color:${tone.fg};border-radius:14px;padding:12px 14px;margin-top:8px;">
        <div style="font-size:17px;font-weight:800;">${tone.arrow} ${tone.title}</div>
        <div style="font-size:12.5px;font-weight:600;margin-top:2px;">Up ${up}% · Down ${down}% · timeframe ${o.total}ක් එකතුවෙන් (ලොකු timeframe එකට වැඩි බර)</div>
      </div>
      <div style="display:flex;height:10px;border-radius:6px;overflow:hidden;margin:8px 0 2px;">
        <div style="width:${up}%;background:var(--green);"></div>
        <div style="width:${down}%;background:var(--red);"></div>
      </div>
      ${strengthHtml}
      <ul style="font-size:13.5px;margin:10px 0 0 18px;padding:0;line-height:1.55;">
        ${simple.map(x => `<li>${x}</li>`).join('')}
      </ul>
      ${idea}
      <details style="margin-top:12px;">
        <summary style="cursor:pointer;font-weight:700;font-size:13.5px;">වැඩි විස්තර (${escapeHtml(f.tf)} + හැම timeframe එකක්ම)</summary>
        <div class="mtf-ins" style="margin-top:6px;">
          <div class="mtf-ins-row"><span class="mtf-ins-label">Bias</span><span class="${biasCls(f.bias)}">${escapeHtml(f.bias)} · Up ${Math.round(f.upProb * 100)}%</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Likely range (≈68%)</span><span>${fp(f.range1.lo)} – ${fp(f.range1.hi)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Wide range (≈95%)</span><span>${fp(f.range2.lo)} – ${fp(f.range2.hi)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Resistance above</span><span>${fp(f.resistance)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Support below</span><span>${fp(f.support)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Signal track record</span><span>${escapeHtml(track)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Walk-forward test</span><span>${escapeHtml(wf)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Calibration</span><span>${escapeHtml(cal)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Live record (this tool)</span><span>${escapeHtml(liveTxt)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Market regime</span><span>${escapeHtml(regimeTxt)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Funding / BTC filter</span><span>${escapeHtml(ovTxt)}</span></div>
        </div>
        <ul class="mtf-dim" style="font-size:12px;margin:8px 0 0 16px;padding:0;">${f.reasons.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
        ${f.data && f.indicators ? `
        <div style="font-size:13.5px;font-weight:700;margin:12px 0 4px;">📊 Chart data used (${escapeHtml(f.tf)})</div>
        <div class="mtf-ins">
          <div class="mtf-ins-row"><span class="mtf-ins-label">Source</span><span>${escapeHtml(String(f.data.source))} · ${f.data.live ? 'live' : 'NOT live'}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Closed candles used</span><span>${f.data.candles}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Last closed candle</span><span>${escapeHtml(mtfClock(f.data.lastClose))}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Price (last close)</span><span>${fp(f.price)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">EMA20 / EMA50</span><span>${fp(f.indicators.ema20)} / ${fp(f.indicators.ema50)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">RSI(14)</span><span>${Number.isFinite(f.indicators.rsi) ? f.indicators.rsi.toFixed(1) : '—'}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">ATR(14)</span><span>${fp(f.indicators.atr)}</span></div>
          <div class="mtf-ins-row"><span class="mtf-ins-label">Expected move (1σ)</span><span>±${Number.isFinite(f.sigmaPct) ? f.sigmaPct.toFixed(2) : '—'}% in ${escapeHtml(f.horizonLabel)}</span></div>
        </div>
        <div class="mtf-dim" style="font-size:11px;margin-top:4px;">මේ අගයන් ඔයාගේ chart එකේ (Binance / TradingView) එකම timeframe එකේ අගයන් එක්ක සසඳලා බලන්න.</div>` : ''}
        ${renderTheoryConsensus(f, fc)}
        <div style="font-size:13.5px;font-weight:700;margin:12px 0 4px;">Each timeframe</div>
        <div class="mtf-ins">${rows}</div>
        ${o.notes.length ? `<div class="info-note" style="margin:10px 0 0;"><span class="info-ico">!</span><span>${o.notes.map(escapeHtml).join(' ')}</span></div>` : ''}
      </details>
      <div class="mtf-dim" style="font-size:11.5px;margin-top:10px;">Chart එකේ <b>🔮 Forecast</b> layer එක on නම් ඉදිරි price cone එක පෙනෙනවා: අඳුරු කොටස ≈ 68%, ලා කොටස ≈ 95% ඉඩ.</div>
      <div class="mtf-dim" style="font-size:11px;margin-top:6px;">Probability estimate from past candles only, kept between 35% and 65% on purpose. It is not a guarantee and not financial advice: price can move against any forecast, so always use a Stop Loss.</div>
    </section>`;
}

// 11 market theories inside the forecast: each theory's vote and how often it was right on this coin and timeframe.
function renderTheoryConsensus(f, fc) {
  const on = fc.theoriesOn !== false;
  const btn = `<button type="button" class="alert-btn" data-action="fc-theory-toggle">${on ? '🧠 Theories 11 forecast එකට: ON (off කරන්න)' : '🧠 Theories 11 forecast එකට: OFF (on කරන්න)'}</button>`;
  const t = f.theories;
  if (!on || !t) {
    return `<div style="font-size:13.5px;font-weight:700;margin:12px 0 4px;">🧠 Market Theories (11)</div>
      <div class="mtf-dim" style="font-size:12px;margin-bottom:6px;">${on ? 'මේ timeframe එකට theory දත්ත මදි (candles 80+ ඕන).' : 'Theories forecast එකට භාවිතා වෙන්නේ නෑ.'}</div>${btn}`;
  }
  const pc = (v) => (Number.isFinite(v) ? `${Math.round(v * 100)}%` : '—');
  const cls = (d) => (d > 0 ? 'up' : (d < 0 ? 'down' : 'mtf-dim'));
  const rows = t.rows.map(r => `<div class="mtf-ins-row"><span class="mtf-ins-label">${escapeHtml(r.title)}</span><span><span class="${cls(r.dir)}">${r.dir > 0 ? '▲ Bullish' : (r.dir < 0 ? '▼ Bearish' : '– Neutral')}</span> <span class="mtf-dim">· ${r.samples ? `${pc(r.accuracy)} / ${r.samples}` : 'no record'}${r.decay ? ' · worse recently' : (r.edge > 0 ? ' · ✓ edge' : '')}</span></span></div>`).join('');
  const lean = t.score > 0.05 ? 'Bullish' : (t.score < -0.05 ? 'Bearish' : 'Mixed');
  return `<div style="font-size:13.5px;font-weight:700;margin:12px 0 4px;">🧠 Market Theories (11) · ${escapeHtml(f.tf)}</div>
    <div class="mtf-ins">
      <div class="mtf-ins-row"><span class="mtf-ins-label">Votes</span><span>${t.bull} ▲ · ${t.bear} ▼ · ${t.neutral} –</span></div>
      <div class="mtf-ins-row"><span class="mtf-ins-label">Consensus (weighted by proven edge)</span><span class="${lean === 'Bullish' ? 'up' : (lean === 'Bearish' ? 'down' : 'mtf-dim')}">${lean}</span></div>
      <div class="mtf-ins-row"><span class="mtf-ins-label">Trust / effect on score</span><span>${Math.round(t.trust * 100)}% · ${t.adj > 0 ? '+' : ''}${t.adj.toFixed(3)} (max ±${t.cap})${t.applied ? '' : ' · ranging: not applied'}</span></div>
      ${rows}
    </div>
    <div class="mtf-dim" style="font-size:11px;margin:4px 0 6px;">% / n = theory එක මේ coin එකේ අතීතයේ (overlap නැතුව, look-ahead නැතුව) හරි ගිය ප්‍රමාණය / signals ගණන. edge ඔප්පු වෙලා නැති theory එකකට බර ≈ 0.</div>
    ${btn}`;
}


// ===== v2.33 Smart Entry: staged pipeline card =====
const ST_TONE = { green: 'st-green', red: 'st-red', amber: 'st-amber', gray: 'st-gray' };
const ST_ARROW = { Bullish: '▲', Bearish: '▼', Neutral: '–', Unavailable: '×', None: '×' };
const ST_CLS = { Bullish: 'bull', Bearish: 'bear', Neutral: 'neutral', Unavailable: 'na', None: 'na' };

function renderEntryTfChips(tfs, entryTf) {
  const sorted = [...tfs].sort((a, b) => tfMinutesOf(a) - tfMinutesOf(b));
  return `
    <section class="card st-entry-pick" id="st-entry-pick">
      <div class="card-title-row"><div class="card-title">🎯 Entry timeframe</div><span class="badge badge-blue">${escapeHtml(String(entryTf).toUpperCase())}</span></div>
      <div class="mtf-dim" style="font-size:12px;">Which timeframe do you want to enter on? Higher timeframes decide direction and zones, this one gives the Entry / SL / TP.</div>
      <div class="mtf-tf-chips" role="group" aria-label="Entry timeframe">
        ${sorted.map(tf => `<button type="button" class="mtf-tf-chip ${tf === entryTf ? 'active' : ''}" data-mtf-entry="${escapeHtml(tf)}" aria-pressed="${tf === entryTf}">${escapeHtml(tf.toUpperCase())}</button>`).join('')}
      </div>
    </section>`;
}

function stDirBadge(dir) {
  return `<span class="st-dir st-dir-${ST_CLS[dir] || 'na'}">${ST_ARROW[dir] || '×'} ${dir === 'Unavailable' || dir === 'None' ? 'N/A' : escapeHtml(dir)}</span>`;
}

export function renderStagedCard(st, coin) {
  if (!st) return '';
  const fp = (n) => (Number.isFinite(n) ? formatPrice(n) : '—');
  const tone = ST_TONE[st.tone] || 'st-gray';
  const arrow = st.direction === 'LONG' ? '▲' : (st.direction === 'SHORT' ? '▼' : '◆');
  const stageRow = (id, n) => {
    const def = STAGE_ROLES[id];
    const s = st.stages[id];
    if (!s) {
      return `<div class="st-step st-step-off"><div class="st-num">${n}</div><div class="st-body"><div class="st-step-head"><b>${def.icon} ${def.label}</b><span class="mtf-dim">no separate timeframe selected</span></div></div></div>`;
    }
    const cls = ST_CLS[s.dir] || 'na';
    const methods = def.methods.map(methodLabel);
    const uniq = [...new Set(methods)];
    const srTxt = id === 'htf' && s.ok
      ? `<div class="st-sr">Resistance <b class="down">${fp(st.sr.resistance)}</b> · Support <b class="up">${fp(st.sr.support)}</b></div>` : '';
    const entryExtra = id === 'entry' && s.ok ? `<div class="st-sr">Nearest on ${escapeHtml(st.entryTf)}: R <b class="down">${fp(st.srEntry.resistance)}</b> · S <b class="up">${fp(st.srEntry.support)}</b></div>` : '';
    return `
      <div class="st-step st-step-${cls}">
        <div class="st-num">${n}</div>
        <div class="st-body">
          <div class="st-step-head"><b>${def.icon} ${def.label}</b><span class="st-tfs">${s.tfs.map(t => escapeHtml(t.toUpperCase())).join(' · ')}</span>${stDirBadge(s.dir)}</div>
          ${s.ok ? `
            <div class="st-bar"><span class="st-bar-fill st-fill-${cls}" style="width:${s.strength}%"></span></div>
            <div class="st-tally"><span class="up">${s.bull} ▲</span> <span class="down">${s.bear} ▼</span> <span class="mtf-dim">${s.neutral} –</span> <span class="mtf-dim">· ${s.strength}%</span></div>` : `<div class="mtf-dim" style="font-size:12px;">${escapeHtml(s.reason || 'No usable data')}</div>`}
          ${srTxt}${entryExtra}
          <div class="st-methods">${uniq.map(m => `<span>${escapeHtml(m)}</span>`).join('')}</div>
        </div>
      </div>`;
  };

  const pl = st.plan;
  const planHtml = pl ? `
    <div class="st-plan">
      <div class="st-plan-head">
        <b>${escapeHtml(st.entryTf.toUpperCase())} · ${pl.direction === 'LONG' ? '▲ LONG' : '▼ SHORT'}</b>
        <span class="mtf-plan-tag ${st.action.startsWith('ENTER') && pl.tier === 'confirmed' ? 'mtf-plan-ok' : 'mtf-plan-warn'}">${st.action.startsWith('ENTER') ? escapeHtml(pl.status || '') : `WATCH ONLY · ${escapeHtml(pl.status || '')}`}</span>
      </div>
      ${st.contested && st.contested.opposite > 0 ? `<div class="st-contest">⚠ Contested: ${st.contested.agree} of ${st.contested.total} entry-timeframe plans agree, ${st.contested.opposite} point the other way. Not a signal.</div>` : ''}
      <div class="kv-list plan-kv">
        <div class="kv-row"><span>Entry (${escapeHtml(pl.entryType || 'LIMIT')})</span><b>${pl.entryType === 'MARKET' ? fp(pl.entryPrice) : `${fp(pl.entryLow)} – ${fp(pl.entryHigh)}`}</b></div>
        <div class="kv-row"><span>Stop Loss${Number.isFinite(pl.slPct) ? ` (${pl.slPct}%)` : ''}</span><b class="down">${fp(pl.stopLoss)}</b></div>
        <div class="kv-row"><span>TP1 · RR 1:${pl.rr1}</span><b class="up">${fp(pl.tp1)}</b></div>
        ${Number.isFinite(pl.tp2) ? `<div class="kv-row"><span>TP2 · RR 1:${pl.rr2}</span><b class="up">${fp(pl.tp2)}</b></div>` : ''}
        ${Number.isFinite(pl.tp3) ? `<div class="kv-row"><span>TP3 · RR 1:${pl.rr3}</span><b class="up">${fp(pl.tp3)}</b></div>` : ''}
      </div>
      <div class="st-agree">Plan agreed by: ${st.agreeing.length ? st.agreeing.map(m => `<span class="st-pill">${escapeHtml({ smc: 'SMC', ict: 'ICT', fib: 'Fibonacci', fc: 'Forecast' }[m] || m)}</span>`).join('') : '—'}
        ${st.confluence ? `<div class="mtf-dim" style="font-size:12px;margin-top:4px;">Confluence zone (${st.confluence.count} methods overlap): <b>${fp(st.confluence.low)} – ${fp(st.confluence.high)}</b></div>` : ''}
        ${st.theories ? `<div class="mtf-dim" style="font-size:12px;margin-top:4px;">11 theory plans: ${st.theories.same} same way · ${st.theories.opposite} against · ${st.theories.wait} wait</div>` : ''}
      </div>
    </div>` : `<div class="mtf-dim" style="font-size:13px;margin-top:8px;">${escapeHtml(st.planNote || 'No levels: no direction yet.')}</div>`;

  const votes = (st.votes || []).map(v => `<span class="st-vote st-vote-${ST_CLS[v.dir] || 'na'}" title="${escapeHtml(v.note || v.dir)}">${ST_ARROW[v.dir] || '×'} ${escapeHtml(v.label)}</span>`).join('');
  const gates = st.gates.map(g => `<li>${g.ok ? '✅' : '❌'} ${escapeHtml(g.label)}</li>`).join('');

  return `
    <section class="card st-card ${tone}" id="staged-card">
      <div class="card-title-row"><div class="card-title">🎯 Smart Entry · ${escapeHtml(coin.base)}/USDT</div><span class="badge badge-gray">${escapeHtml(st.entryTf.toUpperCase())} entry</span></div>
      <div class="st-verdict">
        <div class="st-verdict-arrow">${arrow}</div>
        <div class="st-verdict-main">
          <div class="st-verdict-big">${escapeHtml(st.action)}${st.grade ? ` · ${st.grade}` : ''}</div>
          <div class="st-verdict-sub">${escapeHtml(st.headline)}</div>
        </div>
      </div>
      ${st.sub ? `<div class="st-verdict-note">${escapeHtml(st.sub)}</div>` : ''}
      <div class="st-meter" aria-hidden="true"><span class="st-meter-mark" style="left:${st.strength}%"></span></div>
      <div class="mtf-meter-labels"><span>Bearish</span><span>Entry gates ${st.passed}/${st.total_gates}</span><span>Bullish</span></div>
      ${st.forecastLean ? `<div class="st-fc ${((st.direction === 'LONG' && st.forecastLean === 'Bullish lean') || (st.direction === 'SHORT' && st.forecastLean === 'Bearish lean')) ? 'st-fc-ok' : (st.forecastLean === 'Neutral' || !st.direction ? '' : 'st-fc-bad')}">🔮 Forecast: ${escapeHtml(st.forecastLean)} ${st.direction ? (((st.direction === 'LONG' && st.forecastLean === 'Bullish lean') || (st.direction === 'SHORT' && st.forecastLean === 'Bearish lean')) ? '· agrees with this entry' : (st.forecastLean.includes('lean') ? '· points the other way' : '· no clear lean')) : ''}</div>` : ''}
      <div class="st-flow-title">How this was decided (high → low timeframe)</div>
      <div class="st-flow">
        ${stageRow('htf', 1)}${stageRow('setup', 2)}${stageRow('trigger', 3)}${stageRow('entry', 4)}
      </div>
      <div class="st-flow-title">Entry · Stop Loss · Take Profit</div>
      ${planHtml}
      <details class="st-details"><summary>All ${st.votes.length} methods on ${escapeHtml(st.entryTf.toUpperCase())} (colours)</summary>
        <div class="st-votes">${votes || '<span class="mtf-dim">No data</span>'}</div>
        <div class="mtf-dim" style="font-size:11.5px;margin-top:6px;">Green = bullish · Red = bearish · Grey = neutral. Tap-hold a chip to read why.</div>
      </details>
      <details class="st-details"><summary>Entry gates (${st.passed}/${st.total_gates} passed)</summary>
        <ul class="st-gates">${gates}</ul>
        <div class="mtf-dim" style="font-size:11.5px;">ENTER appears only when every gate passes. Otherwise it stays WAIT or NO TRADE.</div>
      </details>
      <div class="mtf-dim" style="font-size:11px;margin-top:8px;">Rule-based reading of closed candles. It lowers the chance of a bad entry, it cannot remove risk: always set the Stop Loss. Educational analysis only, not financial advice.</div>
    </section>`;
}

// Hot coin picks: the hottest coins on the exchange that match the person's timeframes, 5 at a time.
export function renderHotPicks(scan, coinsMeta = {}) {
  if (!scan) return '';
  const filter = scan.filter || 'all';
  const all = (scan.rows || []);
  const rows = all.filter(r => filter === 'all' || (filter === 'long' ? r.dir === 'LONG' : r.dir === 'SHORT'));
  const shown = rows.slice(0, scan.shown || 5);
  const dotTitle = { htf: 'Direction', setup: 'Setup', trigger: 'Trigger', entry: 'Entry' };
  const card = (r) => {
    const long = r.dir === 'LONG';
    const m = coinsMeta[r.pair] || {};
    const chg = Number.isFinite(m.change) ? m.change : r.change;
    const price = Number.isFinite(m.price) ? m.price : r.price;
    return `
      <button type="button" class="pick-card ${long ? 'pick-up' : 'pick-down'} ${r.matches === false ? 'pick-near' : ''}" data-action="align-pick" data-pair="${escapeHtml(r.pair)}">
        <div class="pick-top">${coinLogoHtml(r.base)}<b>${escapeHtml(r.base)}</b><span class="pick-dir">${long ? '▲ LONG' : '▼ SHORT'}</span></div>
        <div class="pick-price">${Number.isFinite(price) ? formatPrice(price) : '—'} <span class="${chg >= 0 ? 'up' : 'down'}">${Number.isFinite(chg) ? formatPct(chg) : ''}</span></div>
        <div class="pick-dots">${(r.roles || []).map(x => `<i class="pick-dot pick-dot-${ST_CLS[x.dir] || 'na'}" title="${dotTitle[x.role]}: ${x.dir}"></i>`).join('')}<span class="pick-score">${Number.isFinite(r.confidence) ? r.confidence : Math.round(Math.abs((r.upProb || 0.5) - 0.5) * 200)}%</span></div>
        <div class="pick-sub">${r.matches === false ? 'Almost: wait' : 'Stages agree'}${Number.isFinite(r.share) ? ` · ${Math.round(r.share * 100)}% methods` : ''}</div>
      </button>`;
  };
  const status = scan.loading
    ? `Scanning ${scan.done || 0}/${scan.total || '…'} coins… ${all.length} match so far`
    : `${Number(scan.done) || 0}/${Number(scan.total) || 0} scanned · ${Number(scan.failed) || 0} failed · ${rows.length} match(es)` + (rows.length ? '' : ` · No coin fits ${scan.key ? scan.key.split('|')[0].replaceAll(',', ' / ') : 'these timeframes'} right now`);
  const chip = (id, label) => `<button type="button" class="mtf-chip mtf-chip-sm ${filter === id ? 'active' : ''}" data-action="picks-filter" data-filter="${id}">${label}</button>`;
  const curPool = scan.pool || 40;
  const poolChips = [[40, 'Top 40'], [100, '100'], [250, '250'], [500, '500']]
    .map(([n, label]) => `<button type="button" class="mtf-chip mtf-chip-sm ${curPool === n ? 'active' : ''}" data-action="align-pool" data-pool="${n}" ${scan.loading ? 'disabled' : ''}>${label}</button>`).join('');
  return `
    <section class="card picks-card" aria-label="Hot coin picks">
      <div class="card-title-row">
        <div class="card-title">🔥 Hot coin picks</div>
        <button type="button" class="alert-btn" data-action="align-rescan" ${scan.loading ? 'disabled' : ''}>${scan.loading ? '…' : '↻ Rescan'}</button>
      </div>
      <div class="mtf-dim" style="font-size:12px;" data-align-status="1">${escapeHtml(status)}</div>
      <div class="mtf-chips" style="margin:8px 0 0;" aria-label="Coins to scan">${poolChips}</div>
      <div class="mtf-chips" style="margin:8px 0;">${chip('all', 'All')}${chip('long', '▲ Long')}${chip('short', '▼ Short')}</div>
      ${shown.length ? `<div class="pick-grid">${shown.map(card).join('')}</div>` : (scan.loading ? '<div class="spinner" style="margin:12px auto;"></div>' : '')}
      ${rows.length > shown.length ? `<button type="button" class="alert-btn" data-action="picks-more" style="width:100%;margin-top:8px;">Show 5 more (${rows.length - shown.length} left)</button>` : ''}
      <div class="mtf-dim" style="font-size:11px;margin-top:6px;">Taken from the live Binance + Bybit coin list (biggest movers first). Top 40 = 24h volume above 20M USDT; bigger pools include smaller coins, so they take longer and thin coins are less reliable. Dots = Direction · Setup · Trigger · Entry. % = how strongly the stages agree. Tap a coin to open its full Smart Entry.</div>
    </section>`;
}


// v2.34: one verdict that reconciles bias, method plans, Smart Entry and Forecast.
export function renderConsensusCard(cons) {
  if (!cons) return '';
  const icon = cons.state === 'clear' ? '✅' : (cons.state === 'caution' ? '⚠️' : '⏸️');
  const issues = cons.issues.slice(0, 5).map(i => `<li class="${i.level === 'hard' ? 'cs-hard' : 'cs-soft'}">${i.level === 'hard' ? '❌' : '⚠'} ${escapeHtml(i.text)}</li>`).join('');
  return `
    <section class="card cs-card cs-${cons.tone}" id="consensus-card">
      <div class="card-title" style="margin-bottom:4px;">⚖️ One verdict</div>
      <div class="cs-head">${icon} ${escapeHtml(cons.headline)}</div>
      ${issues ? `<ul class="cs-list">${issues}</ul>` : '<div class="mtf-dim" style="font-size:12.5px;margin-top:4px;">Bias, method plans, Smart Entry and Forecast do not contradict each other.</div>'}
      <div class="mtf-dim" style="font-size:11.5px;margin-top:6px;">Compares the cards below. When they disagree, the page says WAIT instead of showing one of them as the answer.</div>
    </section>`;
}

export function renderMTFPage({ coin, method = 'all', matrix = null, loading = false, loadedAt = null, tfs = null, pending = null, focusTf = null, report = null, tradePlans = null, planSets = null, planMethod = 'smc', chartLayers = null, history = [], historyOpen = false, forecast = null, aligned = null, staged = null, entryTf = null, coinsMeta = {}, chartFs = false }) {
  const sets = planSets || (tradePlans ? { smc: tradePlans } : null);
  const meth = MTF_METHODS.find(m => m.id === method) || MTF_METHODS[0];
  const applied = (matrix && Array.isArray(matrix.tfs)) ? matrix.tfs : (Array.isArray(tfs) && tfs.length ? tfs : MTF_TIMEFRAMES);
  const pend = Array.isArray(pending) ? pending : applied;
  const head = `${renderAnalysisHeader('Multi-Timeframe Bias', 'LIVE')}`;
  const live = `
    <div class="mtf-live">
      <span class="mtf-live-dot"></span>
      <div><b>Real-Time Analysis</b><div class="mtf-dim" style="font-size:11.5px;">${loadedAt ? `Last update: ${escapeHtml(mtfClock(loadedAt))}` : 'Loading live candles…'}</div></div>
    </div>`;
  // v2.33 page order: coin search → hot picks → timeframes + entry timeframe → Smart Entry → bias → forecast → chart → plans → details
  const controls = `
    ${renderCoinSearchBar(coin)}
    ${renderHotPicks(aligned, coinsMeta)}
    ${renderMTFTimeframeControls(applied, pend)}
  `;

  if (loading || !matrix) {
    return `
      ${head}
      ${live}
      ${controls}
      <section class="card">
        <div style="text-align:center;padding:24px;color:var(--text-muted);font-size:13px;">
          <div class="spinner" style="margin:0 auto 10px;"></div>
          ${escapeHtml(coin.base)}/USDT සඳහා timeframes ${applied.length}ක closed candles ලබාගනිමින්...
        </div>
      </section>
    `;
  }

  const summary = summarizeMTF(matrix, meth.id);
  const focus = (focusTf && summary.tfs.includes(focusTf)) ? focusTf : summary.tfs[Math.floor(summary.tfs.length / 2)];
  const n = summary.tfs.length;

  let detailCard = '';
  if (meth.id === 'all') {
    const consensus = summary.rows;
    detailCard = `
      <section class="card">
        <div class="card-title-row">
          <div class="card-title">Method × Timeframe matrix</div>
          <span class="badge badge-gray">Tap a method</span>
        </div>
        <div class="methods-table-wrap">
          <table class="mtf-matrix">
            <thead>
              <tr>
                <th>Method</th>
                ${summary.tfs.map(tf => `<th>${escapeHtml(tf)}</th>`).join('')}
                <th>Net</th>
              </tr>
            </thead>
            <tbody>
              ${MTF_METHOD_IDS.map(id => {
                const m = MTF_METHODS.find(x => x.id === id);
                const s = summarizeMTF(matrix, id);
                const netTxt = s.reliable ? mtfSigned(s.net) : '—';
                const netCls = !s.reliable ? '' : (s.net >= 35 ? 'up' : (s.net <= -35 ? 'down' : ''));
                return `
                  <tr>
                    <td><button type="button" class="mtf-rowbtn" data-mtf-method="${escapeHtml(id)}">${escapeHtml(m.label)}</button></td>
                    ${s.rows.map(r => `<td>${mtfCell(r.dir, r.note)}</td>`).join('')}
                    <td class="${netCls}" style="font-weight:700;white-space:nowrap;">${netTxt}</td>
                  </tr>`;
              }).join('')}
              <tr class="mtf-total-row">
                <td><b>Consensus</b></td>
                ${consensus.map(r => `<td>${mtfCell(r.dir, r.note)}</td>`).join('')}
                <td class="${!summary.reliable ? '' : (summary.net >= 35 ? 'up' : (summary.net <= -35 ? 'down' : ''))}" style="font-weight:800;white-space:nowrap;">${summary.reliable ? mtfSigned(summary.net) : '—'}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="mtf-legend"><span>${mtfCell('Bullish')} Bullish</span><span>${mtfCell('Bearish')} Bearish</span><span>${mtfCell('Neutral')} Neutral</span><span>${mtfCell('Unavailable')} Not usable</span></div>
        <div class="info-note" style="margin:10px 0 0;"><span class="info-ico">i</span><span>Many of these methods use the same price data (EMA, Ichimoku, MACD, Fibonacci all follow trend), so agreement is <b>not</b> independent confirmation. Consensus per timeframe is the average of the methods that could be computed.</span></div>
      </section>
      ${renderMTFTheoryMatrix(matrix, summary.tfs)}
    `;
  } else if (meth.id === 'theories') {
    detailCard = renderMTFTheoryMatrix(matrix, summary.tfs);
  } else {
    detailCard = `
      <section class="card">
        <div class="card-title-row">
          <div class="card-title">${escapeHtml(meth.label)} by timeframe</div>
          <button type="button" class="tz-toggle-btn" data-mtf-method="all">← All methods</button>
        </div>
        <div class="info-note"><span class="info-ico">i</span><span>${escapeHtml(meth.desc)}</span></div>
        <div class="kv-list">
          ${summary.rows.map(r => `
            <div class="mtf-row">
              <div class="mtf-row-tf">${escapeHtml(r.tf)}<span class="mtf-dim"> · w${weightOf(r.tf)}</span></div>
              <div class="mtf-row-main">
                ${mtfDirBadge(r.dir)}
                <div class="mtf-row-note">${escapeHtml(r.note)}</div>
              </div>
            </div>`).join('')}
        </div>
      </section>
    `;
  }

  const dataCard = `
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Data check (closed candles only)</div>
        <span class="badge badge-gray">${loadedAt ? `Loaded ${escapeHtml(mtfAge(Date.now() - loadedAt))}` : 'Live'}</span>
      </div>
      <div class="methods-table-wrap">
        <table class="mtf-matrix mtf-data-table">
          <thead><tr><th>TF</th><th>Status</th><th>Candles</th><th>Last close</th><th>Source</th></tr></thead>
          <tbody>
            ${summary.tfs.map(tf => {
              const st = matrix.tfStatus[tf];
              return `
                <tr>
                  <td><b>${escapeHtml(tf)}</b></td>
                  <td>${st.usable ? '<span class="badge badge-green">Used</span>' : `<span class="badge badge-red">Excluded</span>`}</td>
                  <td>${st.candles}</td>
                  <td>${st.source === 'simulated-fallback' ? '—' : escapeHtml(mtfAge(st.ageMs))}</td>
                  <td class="mtf-dim">${escapeHtml(String(st.source).replace('binance-', 'Binance '))}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  const guideCard = `
    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">How to read this</div>
      <ul class="mtf-guide">
        <li>Weights (higher timeframe = more weight): ${summary.tfs.slice().reverse().map(tf => `${escapeHtml(tf)} ${weightOf(tf)}`).join(' · ')}.</li>
        <li>The longer half of your selected timeframes is the "higher" group, the rest is the "lower" group. <b>Strong</b> needs a net of 70% or more and the higher group agreeing. 35% or more is a plain bias.</li>
        <li>A timeframe with simulated, stale or too little data is shown as × and is left out. It is never counted as a signal.</li>
        <li>Bias describes the current state of price. It is <b>not</b> a prediction and not a win probability. Use the SMC page and the Backtester before acting.</li>
      </ul>
    </section>
  `;

  let cons = null;
  try { cons = buildConsensus({ summary, planSets: sets, staged, forecast, focusTf: focus }); } catch (_) { cons = null; }
  return `
    ${head}
    ${live}
    ${renderMTFDataBanner(summary)}
    ${controls}
    ${renderEntryTfChips(summary.tfs, (staged && staged.entryTf) || entryTf || summary.tfs[0])}
    ${renderConsensusCard(cons)}
    ${renderStagedCard(staged, coin)}
    ${renderMTFFinalCard(summary, meth, coin, loadedAt, n)}
    ${renderMTFForecastCard(forecast, coin, focus, (sets && sets.fc && Array.isArray(sets.fc.plans)) ? sets.fc.plans.find(p => p.tf === focus) : null, planMethod)}
    ${renderMTFResultsTable(summary, focus)}
    ${renderMTFChartAndInsights(report, focus, coin, chartLayers, (PLAN_METHODS.find(m => m.id === planMethod) || PLAN_METHODS[0]).label, chartFs)}
    ${renderMTFTradePlans(sets, planMethod, focus, coin)}
    ${renderMTFSummaryAndSuggestion(summary, report, focus, cons)}
    ${renderMTFHistory(history, historyOpen)}
    <section class="card"><div class="card-title" style="margin-bottom:6px;">Method detail</div>${renderMTFMethodChips(meth.id)}</section>
    ${detailCard}
    ${dataCard}
    ${guideCard}
    <div class="page-footer-note">Live Binance closed candles · Educational analysis only — financial advice නොවෙයි</div>
  `;
}

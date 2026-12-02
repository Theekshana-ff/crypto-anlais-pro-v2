import { coinLogoHtml, formatPrice, formatPct, formatCompactVol, coinCatalog } from './coins.js';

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
  const hrsPer = tf === '15m' ? 0.25 : tf === '1H' ? 1 : tf === '4H' ? 4 : 24;
  const totalHrs = Math.max(1, Math.round(candlesAgo * hrsPer));
  if (totalHrs >= 24) {
    const days = Math.max(1, Math.round(totalHrs / 24));
    return `දින ${days}කට පෙර (${tf} candles ${candlesAgo}ක්)`;
  }
  return `පැය ${totalHrs}කට පෙර (${tf} candles ${candlesAgo}ක්)`;
}


export const MENU_ITEMS = [
  { id: 'home', num: '⌂', title: 'Home', short: 'Home Dashboard', cat: 'Overview' },
  { id: 'zones', num: '1', title: 'Crypto Zones', short: 'Support & Resistance + Supply/Demand', cat: 'Price Action' },
  { id: 'smc', num: '2', title: 'SMC / ICT', short: 'Smart Money Concepts (OB, FVG, Liquidity)', cat: 'Price Action' },
  { id: 'patterns', num: '3', title: 'Patterns', short: 'Candlestick & Chart Patterns', cat: 'Price Action' },
  { id: 'ma', num: '4', title: 'Moving Averages', short: 'EMA 20, 50 & 200', cat: 'Trend' },
  { id: 'ichimoku', num: '5', title: 'Ichimoku Cloud', short: 'Tenkan, Kijun, Cloud & Chikou', cat: 'Trend' },
  { id: 'rsi', num: '6', title: 'RSI (14)', short: 'Relative Strength Index & Divergence', cat: 'Momentum' },
  { id: 'macd', num: '7', title: 'MACD (12, 26, 9)', short: 'MACD, Signal & Histogram', cat: 'Momentum' },
  { id: 'bollinger', num: '8', title: 'Bollinger Bands (20, 2)', short: 'Volatility & Squeeze Breakout', cat: 'Volatility' },
  { id: 'vpvr', num: '9', title: 'Volume Profile and VWAP', short: 'VPVR, POC, VAH/VAL & VWAP', cat: 'Volume' },
  { id: 'fibonacci', num: '10', title: 'Fibonacci', short: 'Retracement (Golden Pocket) & Extension', cat: 'Math Levels' }
];

const HAMBURGER_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`;
const SEARCH_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b7280" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>`;
const LAYERS_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`;

export function formatHeaderDateTime() {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleString('en-US', { month: 'short' });
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${mon} · ${hh}:${mm}`;
}

function renderAnalysisHeader(title, rightText) {
  return `
    <header class="page-header-card">
      <div class="page-header-left">
        <button class="menu-btn menu-btn-inline" data-action="open-drawer" aria-label="Open menu">${HAMBURGER_SVG}</button>
        <div class="page-title">${title}</div>
      </div>
      <div class="page-header-right" data-live-clock="${rightText === 'LIVE' ? '1' : '0'}">${rightText === 'LIVE' ? formatHeaderDateTime() : rightText}</div>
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
            value="${coin.base}/USDT"
            placeholder="Search coin (BTC, ETH, SOL...)"
            autocomplete="off"
            spellcheck="false"
          />
        </div>
        <div class="coin-bar-right">
          <span class="live-price-val">${formatPrice(coin.price)}</span>
          <span class="live-pct-val ${chgCls}">${formatPct(coin.change)}</span>
        </div>
      </div>
      <div class="search-dropdown hidden" data-search-dropdown="1"></div>
    </div>
  `;
}

function renderTimeframes(activeTf, showLayersBtn = false) {
  const tfs = ['15m', '1H', '4H', '1D'];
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
        return `<button class="layer-pill ${isOn ? `active-${p.color}` : ''}" data-layer-key="${p.key}">${p.label}</button>`;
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

function pageFooter(isLive) {
  return `<div class="page-footer-note">${isLive ? 'Live Binance data' : 'Offline sample data'} · financial advice නොවෙයි</div>`;
}

// =========================================================================
// HOME PAGE (Exact Sketch: A Name, Z Search, B Date/Time, C Menu, D Top Coins, E Chart, F News)
// =========================================================================
export function renderHomePage({ coin, tf, candles, isLive, news }) {
  const topCoins = coinCatalog.slice(0, 12);
  const chgCls = coin.change >= 0 ? 'up' : 'down';
  const high24 = coin.high24h || Math.max(...candles.slice(-24).map(c => c.high));
  const low24 = coin.low24h || Math.min(...candles.slice(-24).map(c => c.low));

  return `
    <!-- ROW 1: A (Website Name) | Z (Auto-detect Coin Search Bar) | B (Date/Time) -->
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

      <div class="datetime-pill" data-live-clock="1">${formatHeaderDateTime()}</div>
    </header>

    <!-- ROW 2: C (Menu ≡) | D (Top Coins Today) -->
    <div class="home-subbar">
      <button class="menu-btn" data-action="open-drawer" aria-label="Open analysis menu">${HAMBURGER_SVG}</button>
      <div class="top-coins-strip" aria-label="Top coins today">
        ${topCoins.map(c => `
          <button class="top-coin-chip ${c.pair === coin.pair ? 'active' : ''}" data-select-coin="${c.pair}">
            ${coinLogoHtml(c.base, 'coin-logo-sm')}
            <span class="top-coin-sym">${c.base}</span>
            <span class="top-coin-price">${formatPrice(c.price)}</span>
            <span class="top-coin-chg ${c.change >= 0 ? 'up' : 'down'}">${formatPct(c.change)}</span>
          </button>
        `).join('')}
      </div>
    </div>

    <!-- MAIN CENTER: E (Live Crypto Chart) -->
    <section class="chart-card">
      <div class="card-title-row" style="margin-bottom:8px;">
        <div style="display:flex;align-items:center;gap:9px;">
          ${coinLogoHtml(coin.base, 'coin-logo-lg')}
          <div>
            <div style="font-size:16px;font-weight:800;line-height:1.15;">${coin.base}/USDT</div>
            <div style="font-size:11.5px;color:var(--text-muted);">${coin.name}</div>
          </div>
        </div>
        <div style="text-align:right;">
          <div class="live-price-val" style="font-size:18px;">$${formatPrice(coin.price)}</div>
          <div class="live-pct-val ${chgCls}">${formatPct(coin.change)} (24h)</div>
        </div>
      </div>

      ${renderTimeframes(tf, false)}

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
          <div class="home-mini-val">${formatCompactVol(coin.vol || 1250000000)}</div>
        </div>
      </div>
    </section>

    <!-- Quick Access to all 10 Technical Analysis Pages -->
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Technical Analysis Tools (10)</div>
        <span class="badge badge-blue">${coin.base}/USDT</span>
      </div>
      <div class="methods-grid">
        ${MENU_ITEMS.slice(1).map(m => `
          <button class="method-btn" data-route="${m.id}">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="method-num">${m.num}</span>
              <div style="min-width:0;">
                <div class="method-label">${m.title}</div>
                <div class="method-cat">${m.cat}</div>
              </div>
            </div>
            <span style="color:var(--text-muted);font-size:13px;">›</span>
          </button>
        `).join('')}
      </div>
    </section>

    <!-- Top Crypto Technical Analysis Methods Reference Table (Click any row to open) -->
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
              <tr data-route="${row.id}">
                <td class="mt-cat">${row.cat}</td>
                <td class="mt-name">${row.name}</td>
                <td>${row.best}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <!-- BOTTOM: F (Top Crypto News) -->
    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Top Crypto News</div>
        <span class="badge badge-gray">Live Feed</span>
      </div>
      <div class="news-list">
        ${news.slice(0, 6).map(n => {
          const tagSym = ((n.categories || 'BTC').split('|')[0] || 'BTC').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5) || 'BTC';
          return `
            <a class="news-card" href="${n.url || '#'}" target="_blank" rel="noopener noreferrer">
              <div class="news-meta">
                <span class="news-coin-tag">${coinLogoHtml(tagSym, 'coin-logo-sm')} ${tagSym}</span>
                <span>${n.source} · ${timeAgo(n.published_on)}</span>
              </div>
              <div class="news-title">${n.title}</div>
              ${n.body ? `<div class="news-body">${n.body}...</div>` : ''}
            </a>
          `;
        }).join('')}
      </div>
    </section>

    ${pageFooter(isLive)}
  `;
}

// =========================================================================
// PAGE 1: CRYPTO ZONES (Support & Resistance + Supply / Demand)
// =========================================================================
export function renderZonesPage({ coin, tf, data, layers, layersOpen, isLive }) {
  const nearestText = Math.abs(data.distRes) < Math.abs(data.distSup) ? 'රතු පෙදෙසයි (Supply)' : 'කොළ පෙදෙසයි (Demand)';
  const dots = (status, col) => {
    const filled = status === 'Fresh' ? 3 : (status === 'Tested' ? 2 : 1);
    return `<span class="strength-dots">${[0, 1, 2].map(i => `<span class="dot ${i < filled ? col : ''}"></span>`).join('')}</span>`;
  };

  return `
    ${renderAnalysisHeader('Crypto Zones', 'LIVE')}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, true)}
    ${renderLayerPills([
      { key: 'supply', label: 'Supply', color: 'red' },
      { key: 'demand', label: 'Demand', color: 'green' },
      { key: 'pivots', label: 'මිල හැරුණු තැන', color: 'blue' }
    ], layers, !layersOpen)}

    <section class="chart-card">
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
        <div class="kv-row">
          <div class="kv-left"><span class="badge badge-gray">Support</span><span class="kv-mid">${formatPrice(data.brokenSupport)}</span></div>
          <div class="kv-left">${dots('Broken', 'gray')}<span class="kv-right">Broken</span></div>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:10px;">මුල් වතාවද? මෙහෙම බලන්න</div>
      <div class="grid-2" style="margin-bottom:8px;">
        <div class="guide-box">
          <div class="guide-box-icon">👁</div>
          නිල් ඉර (මිල) කොහෙද බලන්න
        </div>
        <div class="guide-box">
          <div class="guide-box-icon">▢</div>
          ළඟම රතු/කොළ කොටුව සොයන්න
        </div>
      </div>
      <div class="guide-box">
        <div class="guide-box-icon">✓</div>
        Fresh කොටු ශක්තිමත්. Broken ඒවා නොසලකන්න
      </div>
    </section>

    ${pageFooter(isLive)}
  `;
}

// =========================================================================
// PAGE 2: SMC / ICT
// =========================================================================
export function renderSMCPage({ coin, tf, data, layers, layersOpen, isLive }) {
  const mtfStyle = (b) => b === 'Bullish' ? 'background:#dcfce7;color:#15803d;' : (b === 'Bearish' ? 'background:#fee2e2;color:#b91c1c;' : 'background:#fee2e2;color:#991b1b;');
  const kzPos = Math.max(0, Math.min(99, (data.utcHours / 24) * 100));
  const klPct = (lv) => formatPct(((lv - data.price) / data.price) * 100);

  return `
    ${renderAnalysisHeader('SMC / ICT', 'Closed candles only')}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, true)}
    ${renderLayerPills([
      { key: 'ob', label: 'Order Blocks', color: 'green' },
      { key: 'fvg', label: 'FVG', color: 'blue' },
      { key: 'sweep', label: 'Sweep', color: 'red' }
    ], layers, !layersOpen)}

    <section class="chart-card">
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
        <li><span class="insight-ico down">↘</span><span>රතු පෙදෙස (Bearish OB): මිල මෙතනින් බොහෝවිට පහළට හැරුණා</span></li>
        <li><span class="insight-ico up">↗</span><span>කොළ පෙදෙස (Bullish OB): මිල මෙතනින් බොහෝවිට ඉහළට හැරුණා</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">▢</span><span>නිල් පෙදෙස (FVG): මිල වේගයෙන් ගිය නිසා හිස් වුණු ඉඩක්. මිල ආපහු ඒක පුරවන්න එන්න පුළුවන්</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">◎</span><span>දැන් මිල range එකේ ${Math.round(data.pctInRange)}% මට්ටමේ පවතී</span></li>
      </ul>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Multi-timeframe bias</div>
      <div class="info-note"><span class="info-ico">i</span><span>ලොකු timeframe (1D, 4H) වල දිශාව බලලා, පොඩි timeframe එකෙන් entry හොයනවා. දෙකම එකම පැත්තට නම් setup එක ශක්තිමත්.</span></div>
      <div class="grid-3">
        <div class="mtf-box" style="${mtfStyle(data.bias.d1)}"><div class="mtf-tf">1D</div><div class="mtf-val">${data.bias.d1}</div></div>
        <div class="mtf-box" style="${mtfStyle(data.bias.h4)}"><div class="mtf-tf">4H</div><div class="mtf-val">${data.bias.h4}</div></div>
        <div class="mtf-box" style="${mtfStyle(data.bias.m15)}"><div class="mtf-tf">15m</div><div class="mtf-val">${data.bias.m15}</div></div>
      </div>
      <div class="stat-sub" style="margin-top:8px;">ලොකු දිශාව ${data.bias.d1}, පොඩි timeframe එකෙන් confirmation (CHoCH / BOS) බලන්න.</div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Market structure (${tf})</div>
      <div class="info-note"><span class="info-ico">i</span><span>BOS = දැන් තියෙන trend එක ඉදිරියට යනවා. CHoCH = trend එක මාරු වෙන්න පටන් ගත්තා කියන පළමු ඉඟිය. Swing high/low = ප්‍රධාන මුදුන් සහ පතුල්.</span></div>
      <div class="grid-2">
        <div class="stat-box-soft"><div class="stat-label">Last BOS</div><div class="stat-val-sm">${data.lastBOS.dir} · ${formatPrice(data.lastBOS.level)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Last CHoCH</div><div class="stat-val-sm">${data.lastCHoCH.dir} · ${formatPrice(data.lastCHoCH.level)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Swing high</div><div class="stat-val-sm">${formatPrice(data.swingHigh)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Swing low</div><div class="stat-val-sm">${formatPrice(data.swingLow)}</div></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Premium / discount</div>
      <div class="info-note"><span class="info-ico">i</span><span>Range එකේ 50% ට උඩ = Premium (මිල ඉහළයි, විකුණන්න හොඳයි). 50% ට පහළ = Discount (මිල අඩුයි, ගන්න හොඳයි). OTE = ගන්න හොඳම කලාපය.</span></div>
      <div class="pd-bar-wrap">
        <div class="pd-seg-disc"><div class="pd-seg-ote"></div></div>
        <div class="pd-seg-prem"></div>
        <div class="pd-eq-line"></div>
        <div class="pd-marker" style="left:${Math.max(4, Math.min(96, data.pctInRange))}%"></div>
      </div>
      <div class="pd-labels">
        <span>${formatPrice(data.swingLow)}</span>
        <span style="color:var(--green-dark);font-weight:700;">OTE</span>
        <span>EQ</span>
        <span>${formatPrice(data.swingHigh)}</span>
      </div>
      <div class="stat-sub">මිල ${Math.round(data.pctInRange)}% හි, equilibrium එකට ${data.pctInRange >= 50 ? 'උඩින්' : 'පහළින්'}. Buy OTE කලාපය: <b>${formatPrice(data.oteLow)} – ${formatPrice(data.oteHigh)}</b>.</div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Key levels</div>
      <div class="info-note"><span class="info-ico">i</span><span>කලින් දවසේ / සතියේ ඉහළම සහ පහළම මිල. මිල නිතරම මේවා ළඟට ගිහින් හැරෙනවා, ඒ නිසා target සහ reaction තැන් විදියට බලන්න.</span></div>
      <div class="kv-list">
        <div class="kv-row"><span>PWH (prev week high)</span><span class="kv-mid">${formatPrice(data.keyLevels.pwh)} <span class="${data.keyLevels.pwh >= data.price ? 'down' : 'up'}">${klPct(data.keyLevels.pwh)}</span></span></div>
        <div class="kv-row"><span>PDH (prev day high)</span><span class="kv-mid">${formatPrice(data.keyLevels.pdh)} <span class="${data.keyLevels.pdh >= data.price ? 'down' : 'up'}">${klPct(data.keyLevels.pdh)}</span></span></div>
        <div class="kv-row"><span>PDL (prev day low)</span><span class="kv-mid">${formatPrice(data.keyLevels.pdl)} <span class="${data.keyLevels.pdl < data.price ? 'up' : 'down'}">${klPct(data.keyLevels.pdl)}</span></span></div>
        <div class="kv-row"><span>PWL (prev week low)</span><span class="kv-mid">${formatPrice(data.keyLevels.pwl)} <span class="${data.keyLevels.pwl < data.price ? 'up' : 'down'}">${klPct(data.keyLevels.pwl)}</span></span></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Zones and liquidity</div>
      <div class="info-note"><span class="info-ico">i</span><span>OB = ලොකු ආයතන order දාපු තැන. FVG = මිල වේගයෙන් ගිහින් හිස් ඉඩක් ඉතුරු කරපු තැන. BSL/SSL = stop loss රැස්වෙලා තියෙන තැන්.</span></div>
      <div class="kv-list">
        <div class="kv-row"><div class="kv-left"><span class="badge badge-red">Bearish OB</span><span class="kv-mid">${formatPrice(data.bearishOB.low)} – ${formatPrice(data.bearishOB.high)}</span></div><span class="kv-right">${data.bearishOB.status}</span></div>
        <div class="kv-row"><div class="kv-left"><span class="badge badge-green">Bullish OB</span><span class="kv-mid">${formatPrice(data.bullishOB.low)} – ${formatPrice(data.bullishOB.high)}</span></div><span class="kv-right">${data.bullishOB.status}</span></div>
        <div class="kv-row"><div class="kv-left"><span class="badge badge-blue">${data.fvg.type}</span><span class="kv-mid">${formatPrice(data.fvg.low)} – ${formatPrice(data.fvg.high)}</span></div><span class="kv-right">${data.fvg.status}</span></div>
        <div class="kv-row"><div class="kv-left"><span class="badge badge-amber">BSL</span><span class="kv-mid">${formatPrice(data.swingHigh)} (equal highs)</span></div><span class="kv-right">Resting</span></div>
        <div class="kv-row"><div class="kv-left"><span class="badge badge-amber">SSL</span><span class="kv-mid">${formatPrice(data.swingLow)}</span></div><span class="kv-right">Swept</span></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Kill zones (UTC)</div>
      <div class="info-note"><span class="info-ico">i</span><span>ලොකු සල්ලි ගනුදෙනු වෙන වෙලාවන්. මේ වෙලාවල්වල move එක පැහැදිලියි, ඒ නිසා setup බලන්න හොඳම වෙලාව.</span></div>
      <div class="kz-bar">
        <div class="kz-seg kz-asia"></div>
        <div class="kz-seg kz-london"></div>
        <div class="kz-seg kz-ny"></div>
        <div class="kz-now" style="left:${kzPos}%"></div>
      </div>
      <div class="pd-labels"><span>Asia</span><span>London</span><span>New York</span><span>24h</span></div>
      <div class="stat-sub">දැන්: <b>${data.activeKZ}</b></div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">Long setup</div>
        <span class="badge badge-amber">${data.setup.checks.every(c => c.ok) ? 'Ready' : 'Waiting for entry'}</span>
      </div>
      <div class="info-note"><span class="info-ico">i</span><span>Entry = ගන්න කලාපය, SL = වැරදුණොත් අඩුම පාඩුවට නවත්තන තැන, TP = ලාභය ගන්න තැන්, RR = අවදානමට සාපේක්ෂව ලාභය.</span></div>
      <div class="grid-2">
        <div class="stat-box-soft"><div class="stat-label">Entry (OTE)</div><div class="stat-val-sm">${formatPrice(data.setup.entryLow)} – ${formatPrice(data.setup.entryHigh)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">Stop loss</div><div class="stat-val-sm down">${formatPrice(data.setup.stopLoss)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">TP1 / TP2</div><div class="stat-val-sm up">${formatPrice(data.setup.tp1)} / ${formatPrice(data.setup.tp2)}</div></div>
        <div class="stat-box-soft"><div class="stat-label">RR (to TP2)</div><div class="stat-val-sm">1 : ${data.setup.rr}</div></div>
      </div>
      <ul class="checklist">
        ${data.setup.checks.map(c => `<li>${c.ok ? '<span class="chk-ok">✓</span>' : '<span class="chk-no"></span>'}<span>${c.label}</span></li>`).join('')}
      </ul>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:6px;">Closed candle නීතිය</div>
      <div class="info-note" style="margin-bottom:0;"><span class="info-ico">i</span><span>මේ page එකේ සියලු zones, BOS, CHoCH සහ signals ගණනය කරන්නේ close වුණු candles වලින් විතරයි. Candle එක close වෙන්න කලින් signal එකක් පෙන්නන්නේ නෑ, ඒ නිසා repaint වෙන්නේ නෑ.</span></div>
    </section>

    ${pageFooter(isLive)}
  `;
}

// =========================================================================
// PAGE 3: PATTERNS (Candlestick & Chart Patterns + Full SVG Reference Guide)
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

export function renderPatternsPage({ coin, tf, data, layers, layersOpen, isLive }) {
  const cp = data.chartPattern;
  return `
    ${renderAnalysisHeader('Patterns', 'Closed candles only')}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, true)}
    ${renderLayerPills([
      { key: 'bottoms', label: 'Bottoms', color: 'green' },
      { key: 'candlePat', label: 'Candle pattern', color: 'blue' },
      { key: 'neckline', label: 'Neckline', color: 'gold' }
    ], layers, !layersOpen)}

    <section class="chart-card">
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
        <li><span class="insight-ico" style="color:var(--blue)">◎</span><span><b>${cp.name}:</b> මිල ${formatPrice(cp.baseLevel)} ළඟින් ආධාරකය අල්ලා හැරුණා. පහළට යන්න බලය අඩුයි කියන ඉඟියක්</span></li>
        <li><span class="insight-ico up">↗</span><span><b>${data.primaryCandle.name}:</b> ප්‍රබල candle එකක් ආවා. ගැනුම්කරුවන් පාලනය අරන්</span></li>
        <li><span class="insight-ico" style="color:var(--amber)">◯</span><span>Neckline ${formatPrice(cp.neckline)} ට උඩින් candle එකක් close වුණොත් විතරයි pattern එක confirm</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">▢</span><span>Confirm වුණොත් target <b>${formatPrice(cp.target)}</b> (pattern එකේ උස neckline එකට එකතු කරලා)</span></li>
      </ul>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Detected now</div>
      <div class="info-note"><span class="info-ico">i</span><span>Pattern එකක් Confirmed වෙන්නේ ඒක හදන candle එක close වුණාම විතරයි. Forming = තවම හැදෙමින් තියෙනවා. Failed = pattern එක කැඩුණා.</span></div>
      <div class="kv-list">
        ${data.detectedList.map(d => {
          const stCls = d.status === 'Confirmed' ? 'up' : (d.status === 'Failed' ? 'down' : '');
          const stCol = d.status === 'Forming' ? 'color:var(--amber);' : '';
          return `<div class="kv-row"><div class="kv-left"><span class="badge ${d.kind === 'Candle' ? 'badge-blue' : 'badge-gray'}">${d.kind}</span><span>${d.name} · ${d.tf}</span></div><span class="kv-right ${stCls}" style="${stCol}">${d.status}</span></div>`;
        }).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Candlestick patterns</div>
      <div class="info-note"><span class="info-ico">i</span><span>Candle එකකින් පෙන්නන්නේ කාලයක් ඇතුළත ගැනුම්කරුවන් සහ විකුණුම්කරුවන් අතර සටන. කොළ = මිල ඉහළට close, රතු = පහළට close.</span></div>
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
      <div class="info-note"><span class="info-ico">i</span><span>Candle ගොඩක් එකතු වෙලා හදන හැඩතල. Reversal = trend එක මාරු වෙනවා, Continuation = trend එක දිගටම යනවා.</span></div>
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

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">Pattern එකක් trade කරන්න කලින්</div>
      <div class="info-note"><span class="info-ico">i</span><span>Pattern එකක් තනියම signal එකක් නෙවෙයි. SMC zones (OB, FVG, liquidity) සහ HTF bias එකත් එක්ක බලන්න.</span></div>
      <ul class="checklist">
        <li><span class="chk-ok">✓</span><span>Pattern එක ඉන්නේ support, OB, FVG වගේ වැදගත් තැනක්ද</span></li>
        <li><span class="chk-ok">✓</span><span>HTF bias එක එකම පැත්තටද (1D + 4H)</span></li>
        <li><span class="chk-ok">✓</span><span>Pattern candle එකේ volume වැඩිද</span></li>
        <li><span class="chk-no"></span><span>Neckline ${formatPrice(cp.neckline)} ට උඩින් candle එකක් close වුණාද</span></li>
        <li><span class="chk-no"></span><span>SL එක pattern එකට පිටින් (${formatPrice(cp.baseLevel * 0.996)}), target (${formatPrice(cp.target)})</span></li>
      </ul>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:6px;">Closed candle නීතිය</div>
      <div class="info-note" style="margin-bottom:0;"><span class="info-ico">i</span><span>Candlestick සහ chart patterns හඳුනාගන්නේ close වුණු candles වලින් විතරයි. Repaint වෙන්නේ නෑ.</span></div>
    </section>

    ${pageFooter(isLive)}
  `;
}

// =========================================================================
// PAGE 4: MOVING AVERAGES (EMA 20, 50, 200)
// =========================================================================
export function renderMAPage({ coin, tf, data, layers, isLive }) {
  return `
    ${renderAnalysisHeader('Moving Averages', 'LIVE')}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'ema20', label: 'EMA 20', color: 'gold' },
      { key: 'ema50', label: 'EMA 50', color: 'blue' },
      { key: 'ema200', label: 'EMA 200', color: 'purple' }
    ], layers)}

    <section class="chart-card">
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-caption">○ ${data.lastCross.type} (EMA 20 ${data.lastCross.type === 'Golden Cross' ? 'ඉහළට' : 'පහළට'} cross වූ තැන)</div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.trendType}">${data.trendBadge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico ${data.price >= data.v200 ? 'up' : 'down'}">${data.price >= data.v200 ? '↗' : '↘'}</span><span>මිල EMA 200 ට ${data.price >= data.v200 ? 'ඉහළින් (දිගුකාලීන ප්‍රවණතාව ඉහළට)' : 'පහළින් (දිගුකාලීන ප්‍රවණතාව පහළට)'}</span></li>
        <li><span class="insight-ico ${data.v20 >= data.v50 ? 'up' : 'down'}">${data.v20 >= data.v50 ? '↗' : '↘'}</span><span>EMA 20 ${data.v20 >= data.v50 ? '>' : '<'} EMA 50 (කෙටිකාලීන ප්‍රවණතාව ${data.v20 >= data.v50 ? 'ඉහළට' : 'පහළට'})</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">◦</span><span>මිල EMA 20 ට ${Math.abs(data.pct20) < 2 ? 'ළඟයි (පසුබැමක් / bounce එකක් වෙන්න පුළුවන්)' : `${Math.abs(data.pct20).toFixed(1)}% දුරින් පවතී`}</span></li>
      </ul>
    </section>

    <div class="grid-2">
      <div class="stat-box">
        <div class="stat-label">ළඟම EMA · 20</div>
        <div class="stat-val up">${formatPrice(data.v20)}</div>
        <div class="stat-sub">${formatPct(data.pct20)} ${data.pct20 <= 0 ? 'පහළින්' : 'ඉහළින්'}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">ප්‍රධාන EMA · 200</div>
        <div class="stat-val up">${formatPrice(data.v200)}</div>
        <div class="stat-sub">${formatPct(data.pct200)} ${data.pct200 <= 0 ? 'පහළින්' : 'ඉහළින්'}</div>
      </div>
    </div>

    <section class="card">
      <div class="kv-list">
        <div class="kv-row"><span style="color:#a16207;font-weight:700;">EMA 20</span><span class="kv-mid">${formatPrice(data.v20)}</span><span class="kv-arrow">${data.price >= data.v20 ? '↗' : '↘'}</span><span class="kv-right">${data.price >= data.v20 ? 'ඉහළින්' : 'පහළින්'} · ${formatPct(data.pct20)}</span></div>
        <div class="kv-row"><span style="color:#1d4ed8;font-weight:700;">EMA 50</span><span class="kv-mid">${formatPrice(data.v50)}</span><span class="kv-arrow">${data.price >= data.v50 ? '↗' : '↘'}</span><span class="kv-right">${data.price >= data.v50 ? 'ඉහළින්' : 'පහළින්'} · ${formatPct(data.pct50)}</span></div>
        <div class="kv-row"><span style="color:#6d28d9;font-weight:700;">EMA 200</span><span class="kv-mid">${formatPrice(data.v200)}</span><span class="kv-arrow">→</span><span class="kv-right">${data.price >= data.v200 ? 'ඉහළින්' : 'පහළින්'} · ${formatPct(data.pct200)}</span></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:4px;">අන්තිම Cross එක</div>
      <div class="stat-sub" style="font-size:13px;">${data.lastCross.type} · ${formatCandlesAgoSi(data.lastCross.candlesAgo, tf)}</div>
    </section>

    ${pageFooter(isLive)}
  `;
}

// =========================================================================
// PAGE 5: ICHIMOKU CLOUD
// =========================================================================
export function renderIchimokuPage({ coin, tf, data, layers, isLive }) {
  const pctDiff = (v) => formatPct(((v - data.price) / data.price) * 100);
  return `
    ${renderAnalysisHeader('Ichimoku Cloud', 'LIVE')}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'tenkan', label: 'Tenkan', color: 'blue' },
      { key: 'kijun', label: 'Kijun', color: 'gold' },
      { key: 'cloud', label: 'Cloud', color: 'green' },
      { key: 'chikou', label: 'Chikou', color: 'purple' }
    ], layers)}

    <section class="chart-card">
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-caption">○ Tenkan, Kijun ${data.t >= data.k ? 'ඉහළට' : 'පහළට'} cross වූ තැන</div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.badgeType}">${data.badge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico">☁</span><span>මිල Cloud එකට ${data.aboveCloud ? 'ඉහළින් (ප්‍රවණතාව ඉහළට)' : (data.belowCloud ? 'පහළින් (ප්‍රවණතාව පහළට)' : 'ඇතුළත (තීරණාත්මක කලාපය)')}</span></li>
        <li><span class="insight-ico ${data.t >= data.k ? 'up' : 'down'}">${data.t >= data.k ? '↗' : '↘'}</span><span>Tenkan ${data.t >= data.k ? '>' : '<'} Kijun (momentum ${data.t >= data.k ? 'ඉහළට' : 'පහළට'})</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">◦</span><span>Cloud එක ${data.aboveCloud ? 'පහළින් support එකක්' : 'ඉහළින් resistance එකක්'} විදිහට තියෙනවා</span></li>
      </ul>
    </section>

    <div class="grid-2">
      <div class="stat-box">
        <div class="stat-label">ළඟම Support · Kijun</div>
        <div class="stat-val up">${formatPrice(data.k)}</div>
        <div class="stat-sub">${pctDiff(data.k)} ${data.k <= data.price ? 'පහළින්' : 'ඉහළින්'}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Cloud ඉහළ කෙළවර</div>
        <div class="stat-val up">${formatPrice(data.cloudTop)}</div>
        <div class="stat-sub">${pctDiff(data.cloudTop)} ${data.cloudTop <= data.price ? 'පහළින්' : 'ඉහළින්'}</div>
      </div>
    </div>

    <section class="card">
      <div class="kv-list">
        <div class="kv-row"><span style="color:#1d4ed8;font-weight:700;">Tenkan</span><span class="kv-mid">${formatPrice(data.t)}</span><span class="kv-arrow">${data.price >= data.t ? '↗' : '↘'}</span><span class="kv-right">${data.price >= data.t ? 'ඉහළින්' : 'පහළින්'} · ${pctDiff(data.t)}</span></div>
        <div class="kv-row"><span style="color:#a16207;font-weight:700;">Kijun</span><span class="kv-mid">${formatPrice(data.k)}</span><span class="kv-arrow">${data.price >= data.k ? '↗' : '↘'}</span><span class="kv-right">${data.price >= data.k ? 'ඉහළින්' : 'පහළින්'} · ${pctDiff(data.k)}</span></div>
        <div class="kv-row"><span style="color:#15803d;font-weight:700;">Senkou A</span><span class="kv-mid">${formatPrice(data.sA)}</span><span class="kv-arrow">→</span><span class="kv-right">${data.price >= data.sA ? 'ඉහළින්' : 'පහළින්'} · ${pctDiff(data.sA)}</span></div>
        <div class="kv-row"><span style="color:#15803d;font-weight:700;">Senkou B</span><span class="kv-mid">${formatPrice(data.sB)}</span><span class="kv-arrow">→</span><span class="kv-right">${data.price >= data.sB ? 'ඉහළින්' : 'පහළින්'} · ${pctDiff(data.sB)}</span></div>
        <div class="kv-row"><span style="color:#6d28d9;font-weight:700;">Chikou</span><span class="kv-mid">${data.chikouBull ? 'මිලට ඉහළින්' : 'මිලට පහළින්'}</span><span class="kv-arrow">${data.chikouBull ? '↗' : '↘'}</span><span class="kv-right ${data.chikouBull ? 'up' : 'down'}">${data.chikouBull ? 'Bullish' : 'Bearish'}</span></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:4px;">අන්තිම සංඥාව</div>
      <div class="stat-sub" style="font-size:13px;">${data.lastCross.type} · ${formatCandlesAgoSi(data.lastCross.candlesAgo, tf)}</div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">මුල් වතාවද? මෙහෙම බලන්න</div>
      <div class="guide-box" style="margin-bottom:7px;">මිල Cloud එකට ඉහළ නම් Long bias</div>
      <div class="guide-box">Cloud එක තද (thick) නම් support/resistance ශක්තිමත්</div>
    </section>

    ${pageFooter(isLive)}
  `;
}

// =========================================================================
// PAGE 6: RSI (14)
// =========================================================================
export function renderRSIPage({ coin, tf, data, layers, isLive }) {
  const r = Math.round(data.current);
  return `
    ${renderAnalysisHeader('RSI (14)', 'LIVE')}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'rsi', label: 'RSI', color: 'purple' },
      { key: 'levels', label: '70 / 30', color: 'red' },
      { key: 'divergence', label: 'Divergence', color: 'green' }
    ], layers)}

    <section class="chart-card">
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-caption">○ ${data.divergence.type === 'Bullish' ? 'Bullish divergence: මිල පහළ low එකක්, RSI ඉහළ low එකක්' : 'RSI 70 Overbought / 30 Oversold කලාප'}</div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.badgeType}">${data.badge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico" style="color:var(--blue)">◦</span><span>RSI ${r} (${r > 70 ? '70ට ඉහළින් — overbought' : (r < 30 ? '30ට පහළින් — oversold' : '30 සහ 70 අතර, overbought/oversold නෑ')})</span></li>
        <li><span class="insight-ico ${r >= 50 ? 'up' : 'down'}">${r >= 50 ? '↗' : '↘'}</span><span>RSI 50 ට ${r >= 50 ? 'ඉහළයි (momentum ඉහළට)' : 'පහළයි (momentum පහළට)'}</span></li>
        <li><span class="insight-ico">⇄</span><span>${data.divergence.type === 'Bullish' ? `${tf} candles ${data.divergence.candlesAgo}කට පෙර Bullish divergence එකක් ආවා` : 'දැන් ප්‍රබල divergence එකක් පෙන්වන්නේ නැත'}</span></li>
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

    <section class="card">
      <div class="card-title" style="margin-bottom:4px;">අන්තිම Divergence</div>
      <div class="stat-sub" style="font-size:13px;">${data.divergence.type === 'Bullish' ? 'Bullish · මිල පහළ low එකක් හැදුවා, RSI ඉහළ low එකක් හැදුවා.' : 'ප්‍රබල reversal divergence එකක් තවම confirm වී නැත.'}</div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">මුල් වතාවද? මෙහෙම බලන්න</div>
      <div class="guide-box">RSI &gt; 70 නම් overbought (මිල පහළට එන්න පුළුවන්), &lt; 30 නම් oversold (මිල ඉහළට එන්න පුළුවන්)</div>
    </section>

    ${pageFooter(isLive)}
  `;
}

// =========================================================================
// PAGE 7: MACD (12, 26, 9)
// =========================================================================
export function renderMACDPage({ coin, tf, data, layers, isLive }) {
  const fmtM = (v) => {
    const abs = Math.abs(v);
    if (abs >= 10) return v.toFixed(1);
    if (abs >= 0.1) return v.toFixed(3);
    return v.toFixed(6);
  };
  return `
    ${renderAnalysisHeader('MACD (12, 26, 9)', 'LIVE')}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'macd', label: 'MACD', color: 'blue' },
      { key: 'signal', label: 'Signal', color: 'gold' },
      { key: 'hist', label: 'Histogram', color: 'green' }
    ], layers)}

    <section class="chart-card">
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-caption">○ ${data.lastCross.type} crossover: MACD, Signal line එකට ${data.lastCross.type === 'Bullish' ? 'ඉහළට' : 'පහළට'} cross වූ තැන</div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.badgeType}">${data.badge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico ${data.bullish ? 'up' : 'down'}">${data.bullish ? '↗' : '↘'}</span><span>MACD, Signal line එකට ${data.bullish ? 'ඉහළින් (momentum ඉහළට)' : 'පහළින් (momentum පහළට)'}</span></li>
        <li><span class="insight-ico ${data.h >= 0 ? 'up' : 'down'}">▮</span><span>Histogram ${data.h >= 0 ? 'කොළ' : 'රතු'} පාටයි, ${data.histGrowing ? 'වැඩි වෙමින් පවතී' : 'අඩු වෙමින් පවතී'}</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">◦</span><span>MACD, zero line එකටත් ${data.aboveZero ? 'ඉහළින් (දිගුකාලීන bias ඉහළට)' : 'පහළින් (දිගුකාලීන bias පහළට)'}</span></li>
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

    <section class="card">
      <div class="kv-list">
        <div class="kv-row"><span style="color:#1d4ed8;font-weight:700;">MACD</span><span class="kv-mid">${fmtM(data.m)}</span><span class="kv-arrow">${data.bullish ? '↗' : '↘'}</span><span class="kv-right">${data.bullish ? 'ඉහළට' : 'පහළට'}</span></div>
        <div class="kv-row"><span style="color:#a16207;font-weight:700;">Signal</span><span class="kv-mid">${fmtM(data.s)}</span><span class="kv-arrow">${data.aboveZero ? '↗' : '↘'}</span><span class="kv-right">${data.aboveZero ? 'ඉහළට' : 'පහළට'}</span></div>
        <div class="kv-row"><span style="color:#15803d;font-weight:700;">Histogram</span><span class="kv-mid">${data.h >= 0 ? '+' : ''}${fmtM(data.h)}</span><span class="kv-arrow">→</span><span class="kv-right">${data.histGrowing ? 'වැඩි වෙනවා' : 'අඩු වෙනවා'}</span></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:4px;">අන්තිම Crossover එක</div>
      <div class="stat-sub" style="font-size:13px;">${data.lastCross.type} · ${formatCandlesAgoSi(data.lastCross.candlesAgo, tf)}</div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">මුල් වතාවද? මෙහෙම බලන්න</div>
      <div class="guide-box">MACD, Signal line එක ඉහළට කැපුවොත් Bullish සංඥාවක්. පහළට කැපුවොත් Bearish සංඥාවක්.</div>
    </section>

    ${pageFooter(isLive)}
  `;
}

// =========================================================================
// PAGE 8: BOLLINGER BANDS (20, 2)
// =========================================================================
export function renderBollingerPage({ coin, tf, data, layers, isLive }) {
  const pctU = ((data.u - data.price) / data.price) * 100;
  const pctL = ((data.l - data.price) / data.price) * 100;
  const pctM = ((data.m - data.price) / data.price) * 100;
  return `
    ${renderAnalysisHeader('Bollinger Bands (20, 2)', 'LIVE')}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'bands', label: 'Bands', color: 'blue' },
      { key: 'mid', label: 'Middle (SMA 20)', color: 'gold' },
      { key: 'squeeze', label: 'Squeeze', color: 'purple' }
    ], layers)}

    <section class="chart-card">
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-caption">○ ${data.expanding ? 'Breakout: Squeeze එකෙන් පස්සේ bands ඇරෙනවා' : 'Bands හැකිලෙමින් (Squeeze) පවතී'}</div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <div class="card-title">මේ චාර්ට් එක කියන්නේ</div>
        <span class="badge badge-${data.badgeType}">${data.badge}</span>
      </div>
      <ul class="insight-list">
        <li><span class="insight-ico">↔</span><span>${data.expanding ? 'Bands හැකිලිලා (Squeeze) තිබුණා, දැන් ආයෙත් ඇරෙනවා' : 'Bands හැකිලිලා (Squeeze) — ලොකු move එකක් ළඟයි'}</span></li>
        <li><span class="insight-ico ${data.price >= data.m ? 'up' : 'down'}">${data.price >= data.m ? '↗' : '↘'}</span><span>මිල Middle band එකට ${data.price >= data.m ? 'ඉහළින් (momentum ඉහළට)' : 'පහළින් (momentum පහළට)'}</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">◦</span><span>Volatility (Bandwidth ${data.bandwidth.toFixed(1)}%)</span></li>
      </ul>
    </section>

    <div class="grid-2">
      <div class="stat-box">
        <div class="stat-label">Upper band</div>
        <div class="stat-val down">${formatPrice(data.u)}</div>
        <div class="stat-sub">${formatPct(pctU)} ඉහළින්</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Lower band</div>
        <div class="stat-val up">${formatPrice(data.l)}</div>
        <div class="stat-sub">${formatPct(pctL)} පහළින්</div>
      </div>
    </div>

    <section class="card">
      <div class="kv-list">
        <div class="kv-row"><span style="color:#a16207;font-weight:700;">Middle (SMA 20)</span><span class="kv-mid">${formatPrice(data.m)}</span><span class="kv-right">${formatPct(pctM)}</span></div>
        <div class="kv-row"><span style="color:#1d4ed8;font-weight:700;">Bandwidth</span><span class="kv-mid">${data.bandwidth.toFixed(1)}%</span><span class="kv-right">${data.expanding ? 'ඉහළ යනවා' : 'හැකිලෙනවා'}</span></div>
        <div class="kv-row"><span style="color:#6d28d9;font-weight:700;">%B</span><span class="kv-mid">${data.pctB.toFixed(2)}</span><span class="kv-right">${data.pctB > 0.7 ? 'Upper එක ළඟයි' : (data.pctB < 0.3 ? 'Lower එක ළඟයි' : 'මැද')}</span></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:4px;">අන්තිම Squeeze එක</div>
      <div class="stat-sub" style="font-size:13px;">Bandwidth ${data.minBw.toFixed(1)}% (candles 35ක අඩුම අගය). ${formatCandlesAgoSi(data.squeezeAgo, tf)} අවසන් වුණා.</div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">මුල් වතාවද? මෙහෙම බලන්න</div>
      <div class="guide-box">Bands හැකිලුණාම ලොකු move එකක් එන්න පුළුවන්, දිශාව කලින් කියන්න බෑ — breakout candle එක close වෙනකම් ඉන්න.</div>
    </section>

    ${pageFooter(isLive)}
  `;
}

// =========================================================================
// PAGE 9: VOLUME PROFILE (VPVR) & VWAP
// =========================================================================
export function renderVPVRPage({ coin, tf, data, layers, isLive }) {
  const pct = (v) => formatPct(((v - data.price) / data.price) * 100);
  return `
    ${renderAnalysisHeader('Volume Profile and VWAP', 'LIVE')}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}
    ${renderLayerPills([
      { key: 'vpvr', label: 'VPVR', color: 'blue' },
      { key: 'vwap', label: 'VWAP', color: 'purple' },
      { key: 'poc', label: 'POC', color: 'gold' }
    ], layers)}

    <section class="chart-card">
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-line" style="background:#f59e0b"></span> POC (වැඩිම volume)</span>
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
        <li><span class="insight-ico ${data.price >= data.currentVwap ? 'up' : 'down'}">${data.price >= data.currentVwap ? '↗' : '↘'}</span><span>මිල VWAP එකට ${data.price >= data.currentVwap ? 'ඉහළින් (සාමාන්‍ය ගනුදෙනු මිලට වඩා ඉහළයි)' : 'පහළින් (සාමාන්‍ය ගනුදෙනු මිලට වඩා පහළයි)'}</span></li>
        <li><span class="insight-ico" style="color:var(--blue)">◦</span><span>Value Area: ${formatPrice(data.val)} සිට ${formatPrice(data.vah)} දක්වා</span></li>
      </ul>
    </section>

    <div class="grid-2">
      <div class="stat-box">
        <div class="stat-label">POC</div>
        <div class="stat-val" style="color:#a16207">${formatPrice(data.poc)}</div>
        <div class="stat-sub">${pct(data.poc)} ${data.poc <= data.price ? 'පහළින්' : 'ඉහළින්'}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">VWAP</div>
        <div class="stat-val" style="color:#6d28d9">${formatPrice(data.currentVwap)}</div>
        <div class="stat-sub">${pct(data.currentVwap)} ${data.currentVwap <= data.price ? 'පහළින්' : 'ඉහළින්'}</div>
      </div>
    </div>

    <section class="card">
      <div class="kv-list">
        <div class="kv-row"><span style="color:#1d4ed8;font-weight:700;">VAH</span><span class="kv-mid">${formatPrice(data.vah)}</span><span class="kv-right">${pct(data.vah)} ${data.vah >= data.price ? 'ඉහළින්' : 'පහළින්'}</span></div>
        <div class="kv-row"><span style="color:#a16207;font-weight:700;">POC</span><span class="kv-mid">${formatPrice(data.poc)}</span><span class="kv-right">${pct(data.poc)} ${data.poc >= data.price ? 'ඉහළින්' : 'පහළින්'}</span></div>
        <div class="kv-row"><span style="color:#1d4ed8;font-weight:700;">VAL</span><span class="kv-mid">${formatPrice(data.val)}</span><span class="kv-right">${pct(data.val)} ${data.val >= data.price ? 'ඉහළින්' : 'පහළින්'}</span></div>
        <div class="kv-row"><span style="color:#6d28d9;font-weight:700;">VWAP</span><span class="kv-mid">${formatPrice(data.currentVwap)}</span><span class="kv-right">${pct(data.currentVwap)} ${data.currentVwap >= data.price ? 'ඉහළින්' : 'පහළින්'}</span></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:4px;">Value Area (volume එකෙන් 70%)</div>
      <div class="stat-sub" style="font-size:13px;">${formatPrice(data.val)} සිට ${formatPrice(data.vah)} දක්වා. මිල VAH එක පැන්නොත් Value Area එකෙන් එළියට breakout එකක්.</div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:8px;">මුල් වතාවද? මෙහෙම බලන්න</div>
      <div class="guide-box">POC = වැඩිම volume එකක් trade වුණු මිල, support/resistance විදිහට වැඩ කරනවා.</div>
    </section>

    ${pageFooter(isLive)}
  `;
}

// =========================================================================
// PAGE 10: FIBONACCI RETRACEMENT & EXTENSION
// =========================================================================
export function renderFibPage({ coin, tf, data, isLive }) {
  return `
    ${renderAnalysisHeader('Fibonacci', 'Closed candles only')}
    ${renderCoinSearchBar(coin)}
    ${renderTimeframes(tf, false)}

    <section class="chart-card">
      <div class="chart-canvas-wrap"><div class="ohlc-bar" id="ohlc-bar"></div><canvas id="main-chart" class="chart-canvas"></canvas></div>
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-swatch" style="background:#f59e0b"></span> Golden Pocket</span>
        <span class="legend-item"><span class="legend-line" style="background:#15803d"></span> Target</span>
        <span class="legend-item"><span class="legend-line" style="background:#2563eb"></span> Current price</span>
      </div>
    </section>

    <section class="card">
      <div class="card-title" style="margin-bottom:4px;">Fibonacci retracement and extension</div>
      <div class="stat-sub" style="margin-bottom:12px;">Swing low to swing high Fib. 0.618 (Golden Pocket) is the best pullback buy zone. Extension = next target.</div>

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

      <div class="stat-sub" style="margin-top:10px;">Fib levels auto-update when swing high/low changes.</div>
    </section>

    ${pageFooter(isLive)}
  `;
}

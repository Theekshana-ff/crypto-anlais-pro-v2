// Shared page parts: icons, page header, bottom navigation, fold-out sections, coin sparklines.
import { onlineBadgeHtml } from './online.js';
import { formatHeaderDateTime } from './datetime.js';
import { coinLogoHtml, escapeHtml, formatPct, formatPrice } from './coins.js';

const PATHS = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  chart: '<path d="M7 4v3M7 15v4M5 7h4v8H5zM17 5v4M17 16v4M15 9h4v7h-4z"/>',
  scan: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>',
  flow: '<path d="M4 6h9M4 10h14M4 14h6M4 18h11"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  bell: '<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.5h4"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  star: '<path d="M12 4l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.6l-5.1 2.8L8 13.8 3.8 9.9l5.7-.7z"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>'
};
export const icon = (name, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;

// Coin on screen, set by app.js before each render (the header star belongs to it)
let ctx = { pair: 'BTCUSDT', starred: false };
export function setUiContext(next) { ctx = next; }

export const starBtnHtml = () => `<button type="button" class="ui-ic star-ic ${ctx.starred ? 'starred' : ''}" data-toggle-star="${escapeHtml(ctx.pair)}" aria-label="Watchlist">${icon('star')}</button>`;
export const bellBtnHtml = () => `<button type="button" class="ui-ic" data-action="open-alerts" aria-label="Price alerts">${icon('bell')}</button>`;

export function pageHeaderHtml(title, rightText = 'LIVE', rightHtml = '') {
  const right = rightHtml || `<div class="page-header-right" data-live-clock="${rightText === 'LIVE' ? '1' : '0'}">${rightText === 'LIVE' ? formatHeaderDateTime() : escapeHtml(rightText)}</div>`;
  return `
    <header class="page-header-card">
      <div class="page-header-left">
        <button class="menu-btn menu-btn-inline only-d" data-action="open-drawer" aria-label="Open menu">${icon('menu', 20)}</button>
        <button type="button" class="ui-ic only-m" data-route="home" aria-label="Home">${icon('back')}</button>
        <div class="page-title">${escapeHtml(title)}</div>
      </div>
      <div class="topbar-right"><span class="only-d ui-meta">${onlineBadgeHtml()}${right}</span>${starBtnHtml()}${bellBtnHtml()}</div>
    </header>
  `;
}

// Coin on the left (tap it to search another), live price on the right
export function coinBarHtml(coin, priceAttr = 'data-live-price="1"', priceText = formatPrice(coin.price)) {
  return `
    <div class="search-wrap" data-search-container="1">
      <div class="coin-bar-card">
        <div class="coin-bar-left">
          ${coinLogoHtml(coin.base)}
          <label class="coin-bar-name"><span class="coin-bar-pair"><input type="text" class="coin-bar-input" style="--len:${coin.base.length + 5}" data-coin-search="1" value="${escapeHtml(coin.base)}/USDT" placeholder="BTC, ETH, SOL..." autocomplete="off" spellcheck="false" aria-label="Search coin" />${icon('down', 15)}</span><small>${escapeHtml(coin.name || coin.base)}</small></label>
        </div>
        <div class="coin-bar-right">
          <span class="live-price-val" ${priceAttr}>${priceText}</span>
          <span class="live-pct-val ${coin.change >= 0 ? 'up' : 'down'}" data-live-pct="1">${formatPct(coin.change)}</span>
        </div>
      </div>
      <div class="search-dropdown hidden" data-search-dropdown="1"></div>
    </div>
  `;
}

// Fold-out section. Which ones are open survives the automatic page refresh.
const openAcc = new Set();
export function acc(id, title, sub, body) {
  return `<details class="acc" id="acc-${id}" data-acc="${id}" ${openAcc.has(id) ? 'open' : ''}><summary><b>${title}</b><span class="acc-sub">${sub || ''}</span>${icon('chev', 17)}</summary><div class="acc-body">${body}</div></details>`;
}
export const accIsOpen = (id) => openAcc.has(id);
export function openSection(id) { openAcc.add(id); }
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('toggle', (e) => {
    const id = e.target?.dataset?.acc;
    if (id) { if (e.target.open) openAcc.add(id); else openAcc.delete(id); }
  }, true);
}

export function sparkSvg(closes) {
  if (!Array.isArray(closes) || closes.length < 2) return '';
  const lo = Math.min(...closes), span = Math.max(...closes) - lo || 1;
  const pts = closes.map((v, i) => `${(i * 58 / (closes.length - 1)).toFixed(1)},${(22 - (v - lo) / span * 20).toFixed(1)}`).join(' ');
  return `<svg width="58" height="24" aria-hidden="true"><polyline fill="none" stroke="var(--${closes.at(-1) >= closes[0] ? 'green' : 'red'})" stroke-width="1.6" points="${pts}"/></svg>`;
}

const NAV = [['home', 'Home', 'home'], ['chart', 'Chart', 'chart'], ['scanner', 'Scanner', 'scan'], ['theory-orderflow', 'Order Flow', 'flow'], ['menu', 'Menu', 'menu']];
const tabOf = (route) => (['home', 'scanner', 'theory-orderflow'].includes(route) ? route : (['learn', 'mtf', 'ai', 'backtest', 'results'].includes(route) ? 'menu' : 'chart'));
export function mountNav(el, onPick) {
  if (!el) return;
  el.innerHTML = NAV.map(([id, label, ic]) => `<button type="button" data-nav="${id}">${icon(ic)}<span>${label}</span></button>`).join('');
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-nav]'); if (b) onPick(b.dataset.nav); });
}
export function paintNav(el, route) {
  if (!el) return;
  const tab = tabOf(route);
  el.querySelectorAll('[data-nav]').forEach(b => { const on = b.dataset.nav === tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
}

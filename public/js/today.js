// 🌅 The day at a glance, on top of Home: BTC, the biggest moves, the news days and the open 4H signals. Each line comes from what the site already knows.
import { formatPct, formatPrice, getCoinByPair, getTopCoins, hasLiveTickers } from './coins.js';
import { dayOf } from './charttools.js';
import { upcoming } from './deep.js';
import { runSetupScan, scan } from './tradeplan.js';

const SL = 5.5 * 36e5, slDay = t => Math.floor((t + SL) / 864e5), at = (t, o) => new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Colombo', ...o });
const WAIT = '<span class="td-dim">එනවා…</span>';
let open = true; try { open = localStorage.getItem('ca_today') !== '0'; } catch (_) { /* private mode */ }
const side = v => (v >= 0 ? 'up' : 'down');

export function newsLine(now = Date.now(), list = upcoming(now - 36e5, 6)) {
  const e = list.filter(x => slDay(x.t) === slDay(now)), n = list.find(x => slDay(x.t) > slDay(now)), left = n && slDay(n.t) - slDay(now);
  if (e.length) return `<b class="td-hot">⚠ ${e.map(x => `${x.name} ${at(x.t, { hour: 'numeric', minute: '2-digit', hour12: true })}`).join(', ')}</b>`;
  return `අද නැහැ${n ? ` <span class="td-dim">· ඊළඟ ${n.name}: ${left === 1 ? 'හෙට' : `${at(n.t, { day: 'numeric', month: 'short' })} (දින ${left}යි)`}</span>` : ''}`;
}
export function signalLine({ rows, loading, at: when }) {
  if (!rows.length) return loading || !when ? WAIT : '<span class="td-dim">data ආවේ නැහැ</span>';
  const l = rows.filter(r => r.state === 'open'); if (!l.length) return 'දැන් නැහැ. බලාගෙන ඉන්න.';
  return l.slice(0, 3).map(r => `<button type="button" data-td-coin="${r.pair}">${r.plan.strong ? '⭐' : ''}${r.pair.replace(/USDT$/, '')} <b class="${side(r.plan.d)}">${r.plan.d > 0 ? 'LONG' : 'SHORT'}</b></button>`).join(' ') + (l.length > 3 ? ` <span class="td-dim">+${l.length - 3}</span>` : '');
}
function rows(ready) {
  const live = hasLiveTickers(), b = getCoinByPair('BTCUSDT'), r = dayOf({ pair: 'BTCUSDT' }, ready), top = live ? getTopCoins('gainers', 1e4).sort((x, y) => Math.abs(y.change) - Math.abs(x.change)).slice(0, 3) : [];
  return [
    ['₿ BTC', live && b ? `<b>${formatPrice(b.price)}</b> <b class="${side(b.change)}">${formatPct(b.change)}</b>${r ? ` <span class="td-dim">· අද දුර ${Math.round(r.used * 100)}%</span>` : ''}` : WAIT],
    ['🚀 ලොකුම ගමන්', top.length ? top.map(c => `<button type="button" data-td-coin="${c.pair}">${c.base} <b class="${side(c.change)}">${formatPct(c.change)}</b></button>`).join(' ') : WAIT],
    ['📰 News', newsLine()],
    ['🎯 4H signal', signalLine(scan)]
  ];
}
const body = ready => rows(ready).map(([a, v]) => `<div class="td-row"><span>${a}</span><div>${v}</div></div>`).join('');
export const todayHtml = () => `<details class="td-card" data-today${open ? ' open' : ''}><summary>🌅 අද දවස <small>${at(Date.now(), { weekday: 'short', day: 'numeric', month: 'short' })}</small></summary><div data-today-body>${body()}</div></details>`;

let asked = 0;
export function mountToday(root, { onCoin }) {
  const el = root.querySelector('[data-today]'), box = el?.querySelector('[data-today-body]'); if (!box) return;
  const paint = () => { if (!el.isConnected || box.contains(document.activeElement)) return; const h = body(paint); if (h !== box.innerHTML) box.innerHTML = h; };
  const look = () => { if (el.open && !scan.loading && Date.now() - Math.max(scan.at, asked) > 6e5) { asked = Date.now(); runSetupScan(() => { document.querySelector('[data-today]')?.dispatchEvent(new Event('today')); }); } };
  el.addEventListener('today', paint);
  el.addEventListener('toggle', () => { open = el.open; try { localStorage.setItem('ca_today', open ? '1' : '0'); } catch (_) { /* private mode */ } look(); });
  box.addEventListener('click', e => { const b = e.target.closest('[data-td-coin]'); if (b) onCoin(b.dataset.tdCoin); });
  paint(); setTimeout(() => { if (el.isConnected) look(); }, 1500);
}

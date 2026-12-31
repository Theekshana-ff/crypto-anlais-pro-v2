// ⛶ one chart over the whole screen, with a clear way back: the Back button, the phone's own Back, or Esc.
// The page underneath may be built again while a chart is open (new prices, zoom), so what is open is kept by name, not by element.
import { toolsFor } from './charttools.js';

let open = null, layer = null;      // open: { id, box, host, redraw, get }
const WEB = typeof document !== 'undefined' && typeof document.addEventListener === 'function';
const route = () => location.hash.slice(1).split('?')[0] || 'home';

// The phone's Back closes what is on top instead of leaving the page. Returns what to call when it is closed another way.
export function onBack(close) {
  const y = window.scrollY, at = location.hash;      // the page gets shorter while its chart is away, so its place is kept here
  const again = () => { for (const ms of [0, 80]) setTimeout(() => { if (!layer && location.hash === at) window.scrollTo({ top: y, behavior: 'instant' }); }, ms); };
  const l = layer = { close: () => { close(); again(); } };
  history.pushState({ cfFull: 1 }, '');
  return () => { if (layer !== l) return; layer = null; if (history.state?.cfFull) { history.back(); again(); } };
}
export const isFull = box => !!box && open?.box === box;
// height for a canvas chart: what is left under the line with O H L C, or the usual height
export function fullHeight(canvas, h) {
  const box = canvas?.parentElement;
  return isFull(box) ? Math.max(160, box.clientHeight - (box.querySelector('.ohlc-bar')?.offsetHeight || 0) - 6) : h;
}
export const fullButton = () => '<button type="button" class="id-btn cf-btn" data-cf aria-label="Full screen" title="Full screen">⛶</button>';

const MOVES = [['◀', 'පරණ candles', '[data-chart-pan=left],[data-view-pan=left],[data-a=l]'], ['−', 'Zoom out', '[data-chart-zoom=out],[data-view-zoom=out],[data-a=o]'], ['+', 'Zoom in', '[data-chart-zoom=in],[data-view-zoom=in],[data-a=i]'], ['▶', 'අලුත් candles', '[data-chart-pan=right],[data-view-pan=right],[data-a=r]']];
const mover = i => (open.host.closest('.mp-card') || document.getElementById('app'))?.querySelector(MOVES[i][2]);
let top = null, foot = null, last = '';
function head() {
  const g = open.get?.(), s = open.title || (g?.pair ? `${g.pair.replace(/USDT$/, '/USDT')} · ${g.tf}` : '');
  if (s !== last) { last = s; top.querySelector('b').textContent = s; }
}
function put() {
  open.box.classList.add('cf-full'); open.host.classList.add('cf-host'); head();
}
function start(v) {
  if (open) return;
  open = v; last = '';
  top = document.createElement('div'); top.className = 'cf-top';
  top.innerHTML = `<button type="button" class="cf-back">← Back</button><b></b>${mover(1) ? MOVES.map(([s, name], i) => `<button type="button" class="cf-move" data-cf-move="${i}" aria-label="${name}">${s}</button>`).join('') : ''}`;
  const b = v.buttons?.() || '';
  foot = b ? document.createElement('div') : null; if (foot) { foot.className = 'cf-foot'; foot.innerHTML = b; }
  document.body.classList.add('cf-on'); document.body.classList.toggle('cf-bare', !foot);
  document.body.append(top); if (foot) document.body.append(foot);
  const done = onBack(stop); open.done = done;
  top.addEventListener('click', e => { if (e.target.closest('.cf-back')) stop(); const m = e.target.closest('[data-cf-move]'); if (m) mover(+m.dataset.cfMove)?.click(); });
  put(); top.firstChild.focus({ preventScroll: true }); v.redraw();
}
export function stop() {
  if (!open) return;
  const v = open; open = null;
  v.box.classList.remove('cf-full'); v.host.classList.remove('cf-host');
  document.body.classList.remove('cf-on', 'cf-bare'); top.remove(); foot?.remove(); top = foot = null;
  v.done();
  if (v.box.isConnected) { v.redraw(); v.host.querySelector('[data-cf]')?.focus({ preventScroll: true }); }
}
// host: where the ⛶ button stands; box: what fills the screen; n: which chart when a page has more than one
export function fullFor({ host, box, redraw, get = null, buttons = null, title = '', n = 0 }) {
  if (!box) return;
  const v = { id: `${route()}#${n}`, host, box, redraw, get, buttons, title };
  host.querySelector('[data-cf]')?.addEventListener('click', () => start(v));
  if (open?.id === v.id && open.box !== box) { v.done = open.done; open = v; put(); }      // the same chart, built again
}
// a chart without candles: only the ⛶ button under it
export function fullOnly(box, redraw = () => {}, title = '') {
  if (!box) return;
  const host = document.createElement('div'); host.className = 'id-host'; host.innerHTML = `<div class="id-row">${fullButton()}</div>`;
  box.after(host); fullFor({ host, box, redraw, title }); toolsFor(host, box, null, { title });
}
if (WEB) {
  if (history.state?.cfFull) history.replaceState(null, '');      // the page was loaded again while a chart was open
  window.addEventListener('popstate', () => { const l = layer; layer = null; l?.close(); });
  window.addEventListener('hashchange', () => { if (open && !open.id.startsWith(`${route()}#`)) stop(); });
  window.addEventListener('resize', () => { if (open) requestAnimationFrame(() => open?.redraw()); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) stop(); });
}

// 📤 A picture of any chart of the site, made on the device: the coin and the time on top, the chart as it stands, the name of the site below.
import { formatPct, formatPrice, getCoinByPair } from './coins.js';

const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
// an svg on its own does not know the colours and the font of the page
export function aloneSvg(el, css = getComputedStyle(el)) {
  const c = el.cloneNode(true); c.querySelectorAll('.m5-x,title').forEach(x => x.remove()); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  c.style.fontFamily = "Inter, 'Noto Sans Sinhala', sans-serif";
  return fillVars(new window.XMLSerializer().serializeToString(c), n => css.getPropertyValue(n).trim());
}
export const fillVars = (s, get) => { for (let i = 0; i < 4 && s.includes('var('); i++) s = s.replace(/var\((--[\w-]+)(?:,([^()]*))?\)/g, (_, n, other) => get(n) || other?.trim() || 'currentColor'); return s; };

export async function picture(box, { pair, tf, title } = {}) {
  await document.fonts?.ready;
  const css = getComputedStyle(document.body), v = n => css.getPropertyValue(n).trim(), all = box.matches('canvas') ? [box] : [...box.querySelectorAll('canvas,svg,.m5-sub')];
  const parts = all.filter(e => (e.matches('.m5-sub') ? e.offsetHeight : e.getBoundingClientRect().width >= 150 && e.getBoundingClientRect().height >= 60)).filter(e => !e.parentElement.closest('svg'));
  const big = parts.filter(e => !e.matches('.m5-sub')); if (!big.length) return null;
  const w = Math.max(...big.map(e => e.getBoundingClientRect().width)), P = 12, HEAD = 52, FOOT = 30, size = parts.map(e => (e.matches('.m5-sub') ? 26 : e.getBoundingClientRect().height + 4)), W = w + P * 2, H = HEAD + size.reduce((a, b) => a + b, 0) + FOOT;
  const u = Math.min(2, 4096 / W, 8192 / H), out = document.createElement('canvas'); out.width = Math.round(W * u); out.height = Math.round(H * u);
  const c = out.getContext('2d'), F = "Inter, 'Noto Sans Sinhala', sans-serif"; c.scale(u, u); c.fillStyle = v('--card') || '#fff'; c.fillRect(0, 0, W, H);
  const text = (s, x, y, font, col, a = 'left') => { c.font = `${font} ${F}`; c.fillStyle = col; c.textAlign = a; c.fillText(s, x, y); return c.measureText(s).width; };
  const ink = v('--text') || '#111', dim = v('--text-muted') || '#666', coin = pair && getCoinByPair(pair);
  text(title || `${pair.replace(/USDT$/, '/USDT')} · ${tf}`, P, 24, '700 17px', ink); text(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Colombo', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }), P, 42, '500 11.5px', dim);
  if (coin?.live) { text(formatPrice(coin.price), W - P, 24, '700 17px', ink, 'right'); text(formatPct(coin.change), W - P, 42, '700 12px', v(coin.change >= 0 ? '--green' : '--red') || ink, 'right'); }
  let y = HEAD;
  for (const [i, e] of parts.entries()) {
    if (e.matches('.m5-sub')) text(e.textContent, P, y + 18, '600 12px', dim);
    else { const r = e.getBoundingClientRect(); c.drawImage(e.matches('canvas') ? e : await load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(aloneSvg(e))}`), P, y, r.width, r.height); }
    y += size[i];
  }
  text('CryptoAnlais Pro', P, H - 11, '700 11.5px', dim); text('ඉගෙනගන්න විතරයි', W - P, H - 11, '500 11px', dim, 'right');
  return new Promise(ok => out.toBlob(ok, 'image/png'));
}
// the share sheet of the phone; where there is none, the picture is saved. Returns what to tell the reader
export async function send(box, info) {
  let blob = null; try { blob = await picture(box, info); } catch (_) { /* told below */ }
  if (!blob) return 'Photo එක හදන්න බැරි වුණා. Chart එක ආවම ආයේ ඔබන්න.';
  const name = `${(info.pair || info.title || 'chart').replace(/[^\w]+/g, '-')}${info.tf ? `_${info.tf}` : ''}.png`, file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return ''; } catch (e) { if (e?.name === 'AbortError') return ''; } }
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'Photo එක save වුණා (Downloads).';
}

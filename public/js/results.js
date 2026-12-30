// Results page: the 4H rule replayed on the last ~4 months of live candles for the twenty tested coins. Same code as the card and Telegram.
import { fullOnly } from './fullscreen.js';
import { escapeHtml, coinLogoHtml, formatPrice } from './coins.js';
import { history } from './of-trade.js';
import { ADDED, COINS, TESTED, testOf, STRONG_TEST } from './tested.js';

const MS = 4 * 3600e3;
export const STAR_SINCE = Date.UTC(2026, 11, 25, 12);      // the ⭐ went live here: only trades after this are a fair test of it
export const book = { rows: [], coins: 0, from: 0, at: 0, loading: false, error: false };

async function candles(coin) {
  try {
    const r = await fetch(`https://api.bybit.com/v5/market/kline?category=linear&symbol=${coin}USDT&interval=240&limit=1000`, { signal: AbortSignal.timeout(8000) });
    const list = (await r.json()).result.list;
    if (list.length >= 400) return [...list].reverse().map(x => ({ t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] }));
  } catch (_) {}
  // Binance, then the site's own server when this network blocks both exchanges
  for (const url of ['https://data-api.binance.vision/api/v3/klines', '/api/klines']) try {
    const r = await fetch(`${url}?symbol=${coin}USDT&interval=4h&limit=1000`, { signal: AbortSignal.timeout(10000) });
    if (r.ok) return (await r.json()).map(x => ({ t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] }));
  } catch (_) {}
  throw new Error('no data');
}

export async function loadResults(onUpdate) {
  if (book.loading) return;
  book.loading = true; onUpdate?.();
  const got = await Promise.all(COINS.map(async coin => {
    try {
      const k = await candles(coin);
      if (Date.now() - k.at(-1).t >= MS + 120e3) return null;      // old candles: rather no answer
      return { from: k[299]?.t, rows: history(k, MS).map(s => ({ ...s, coin })) };
    } catch (_) { return null; }
  }));
  const ok = got.filter(x => x?.from);
  if (ok.length) Object.assign(book, { rows: ok.flatMap(x => x.rows), coins: ok.length, from: Math.max(...ok.map(x => x.from)), at: Date.now() });
  book.error = !ok.length; book.loading = false;
  onUpdate?.();
}

export function tally(rows) {
  const done = rows.filter(s => s.r).sort((a, b) => a.end - b.end), net = done.reduce((a, s) => a + s.net, 0);
  let streak = 0, worst = 0, sum = 0, peak = 0, drop = 0;
  for (const s of done) { streak = s.net < 0 ? streak + 1 : 0; worst = Math.max(worst, streak); sum += s.net; peak = Math.max(peak, sum); drop = Math.max(drop, peak - sum); }
  return { n: done.length, win: done.filter(s => s.net > 0).length, net, worst, drop, done };
}

const r2 = v => `${v >= 0 ? '+' : ''}${v.toFixed(2)}R`;
const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const tile = (name, x) => `<div class="stat-box-soft"><div class="stat-label">${name}</div><div class="rs-big">${x.n ? `${Math.round(x.win / x.n * 100)}%` : '–'}<small> win</small></div>
  <div class="stat-sub">Trades ${x.n} · එකතුව <b>${r2(x.net)}</b></div><div class="stat-sub">දිගටම පාඩු වැඩිම ${x.worst} · ලොකුම බැස්ම ${x.drop ? '-' : ''}${x.drop.toFixed(1)}R</div></div>`;

// cumulative R by closing time, one step line each
const W = 340, H = 180, L = 34, R = 8, T = 10, B = 22;
export function curve(groups, from, to) {
  const lines = groups.map(g => { let y = 0; return { ...g, pts: [[from, 0], ...g.x.done.map(s => [Math.max(from, s.end), y += s.net])] }; });
  const all = lines.flatMap(l => l.pts.map(p => p[1])), step = [1, 2, 5, 10, 20, 50].find(s => (Math.max(...all) - Math.min(...all)) / s <= 4) || 100;
  const lo = Math.floor(Math.min(...all, -step) / step) * step, hi = Math.ceil(Math.max(...all, step) / step) * step;
  const x = t => L + (t - from) / (to - from || 1) * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  let grid = '';
  for (let v = lo; v <= hi; v += step) grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'rs-zero' : 'rs-grid'}"/><text x="${L - 5}" y="${y(v) + 3.5}" text-anchor="end">${v > 0 ? '+' : ''}${v}</text>`;
  const path = l => l.pts.map(([t, v], i) => (i ? `H${x(t).toFixed(1)}V${y(v).toFixed(1)}` : `M${x(t).toFixed(1)} ${y(v).toFixed(1)}`)).join('') + `H${W - R}`;
  const mid = (from + to) / 2;
  return `<div class="rs-legend">${groups.map(g => `<span><i class="${g.cls}"></i>${g.name}</span>`).join('')}</div>
    <div class="rs-plot" data-rs-plot><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="එකතු ලාභ පාඩු, R වලින්">${grid}
    <text x="${L}" y="${H - 6}">${day(from)}</text><text x="${x(mid)}" y="${H - 6}" text-anchor="middle">${day(mid)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${day(to)}</text>
    ${lines.map(l => `<path d="${path(l)}" class="${l.cls}"/>`).join('')}<line class="rs-cross" y1="${T}" y2="${H - B}" x1="-9" x2="-9"/></svg><div class="rs-tip" hidden></div></div>`;
}

export function resultsHtml(b = book, now = Date.now()) {
  if (!b.rows.length && !b.at) return `<p class="stat-sub">${b.error ? 'Live data ගන්න බැරි වුණා. ↻ ඔබලා ආයෙ බලන්න.' : 'Signals ගණනය කරනවා…'}</p>`;
  const st = tally(b.rows.filter(s => s.strong)), no = tally(b.rows.filter(s => !s.strong)), fresh = tally(b.rows.filter(s => s.strong && s.t >= STAR_SINCE && TESTED.includes(s.coin)));
  const list = [...b.rows].sort((x, y) => y.t - x.t).slice(0, 40), open = b.rows.filter(s => !s.r).length;
  const what = s => (!s.r ? '<b>යනවා</b>' : `<b class="${s.net > 0 ? 'up' : 'down'}">${{ win: '✅', loss: '❌', time: '⏱' }[s.r]} ${r2(s.net)}</b>`);
  return `<p class="stat-sub">${day(b.from)} සිට අද වෙනකල් · coins ${b.coins}/${COINS.length} · fees අඩු කරලා · දැන් යන trades ${open}${b.coins < COINS.length ? ' · ⚠ සමහර coins වල data ආවේ නැහැ' : ''}</p>
    <div class="grid-2 rs-tiles">${tile('⭐ Strong', st)}${tile('⭐ නැති', no)}</div>
    <h3 class="sc-h">එකතු ලාභ / පාඩු (R)</h3>
    ${curve([{ name: '⭐ Strong', cls: 'rs-a', x: st }, { name: '⭐ නැති', cls: 'rs-b', x: no }], b.from, now)}
    <p class="stat-sub">1R = එක trade එකකට risk කරන මුදල. Risk $1 නම් +5R = $5 ලාභයි.</p>
    <div class="tp-weak"><b>⭐ එකේ ඇත්ත පරීක්ෂණය: ${fresh.n}/100</b><br>${fresh.n ? `Win ${Math.round(fresh.win / fresh.n * 100)}% · ${r2(fresh.net)}. ` : ''}${day(STAR_SINCE)} දාට පස්සේ ආපු ⭐ trades විතරයි මෙතන ගණන් වෙන්නේ (මුල් coins 10). උඩ තියෙන පරණ trades වලින් කොටසක් rule එක තෝරන්නත් පාවිච්චි කළා, ඒ නිසා ඒවා ටිකක් හොඳට පේන්න පුළුවන්. අවුරුදු 4ක test එකේ ⭐ win ${STRONG_TEST.yes[1]}%.</div>
    <h3 class="sc-h">අන්තිම trades ${list.length}</h3>
    <div class="rs-scroll"><table class="scanner-table rs-table"><thead><tr><th>Coin</th><th>දවස</th><th>Entry</th><th>ප්‍රතිඵලය</th></tr></thead><tbody>${list.map(s => `<tr><td><span class="rs-coin">${coinLogoHtml(s.coin)}<span><b>${escapeHtml(s.coin)}</b>${s.strong ? ' ⭐' : ''}<br><small class="${s.d > 0 ? 'up' : 'down'}">${s.d > 0 ? 'LONG' : 'SHORT'}</small></span></span></td><td>${day(s.t)}</td><td>${formatPrice(s.entry)}</td><td>${what(s)}</td></tr>`).join('')}</tbody></table></div>
    <p class="stat-sub">${ADDED.join(', ')} අලුතෙන් එකතු කළ coins. පරණ test එකේ ඒවා දුර්වලයි: ⭐ win ${testOf(ADDED[0]).yes[1]}%, +${testOf(ADDED[0]).yes[2].toFixed(2)}R.</p>
    <p class="stat-sub">මේ page එක හැම පාරම live candles වලින් අලුතින් ගණනය කරනවා. Telegram එකේ ගණන් ටිකක් වෙනස් වෙන්න පුළුවන්: ඒක පටන් ගත්තේ පස්සේ, පරක්කු වුණු signals යවන්නෙත් නැහැ.</p>`;
}

export function renderResultsPage(head) {
  return `${head}<section class="setup-scan"><div class="card-title-row"><div class="card-title">4H signals වල ප්‍රතිඵල</div><button type="button" class="tz-toggle-btn" data-action="results-reload" ${book.loading ? 'disabled' : ''}>${book.loading ? 'බලනවා…' : '↻ අලුත් කරන්න'}</button></div>${resultsHtml()}</section>`;
}

// touch or mouse on the chart: the day and both totals at that moment
export function bindResults(root) {
  const box = root.querySelector('[data-rs-plot]'); if (!box) return;
  fullOnly(box, undefined, '4H signals වල ප්‍රතිඵල');
  const tip = box.querySelector('.rs-tip'), cross = box.querySelector('.rs-cross'), to = Date.now(), g = [true, false].map(s => tally(book.rows.filter(x => !!x.strong === s)).done);
  const move = e => {
    const q = box.getBoundingClientRect(), px = Math.min(W - R, Math.max(L, (e.clientX - q.left) / q.width * W)), t = book.from + (px - L) / (W - L - R) * (to - book.from);
    const at = g.map(d => d.reduce((a, s) => a + (s.end <= t ? s.net : 0), 0));
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); tip.hidden = false;
    tip.innerHTML = `${day(t)}<br>⭐ ${r2(at[0])}<br>⭐ නැති ${r2(at[1])}`;
    tip.style.left = `${Math.min(q.width - tip.offsetWidth - 4, Math.max(4, px / W * q.width + 8))}px`;
  };
  box.addEventListener('pointermove', move); box.addEventListener('pointerdown', move);
  box.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('x1', -9); cross.setAttribute('x2', -9); });
}

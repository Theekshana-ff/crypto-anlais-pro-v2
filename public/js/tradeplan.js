// One tested Entry / SL / TP plan for every page: the Order Flow 4H breakout rule (of-detect.js / of-trade.js) on the open coin,
// plus the scanner that looks for the same setup on many coins. Closed candles only; the running candle is used just to see SL / TP hits.
import { fetchCandles, within } from './api.js';
import { coinCatalog, coinLogoHtml, escapeHtml, formatPrice, getTopCoins } from './coins.js';
import { TRADE_TF } from './of-detect.js';
import { netR, replay, riskOf, savedOpen, strongAt, tooLate } from './of-trade.js';
import { sizing } from './of-adv.js';
import { acc, icon } from './ui.js';

const MS = 4 * 3600e3, TTL = 20e3;
// Coins of the 2023 - Nov 2026 test. Other coins follow the same rule but were never measured.
export const TESTED = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'DOGE', 'ADA', 'LINK', 'AVAX', 'LTC'];
// The same test split by the ⭐ label, as the site shows it (one trade per coin at a time): trades, wins %, average R after costs.
export const STRONG_TEST = { yes: [1144, 56.6, 0.10], no: [1159, 52.4, 0.01] };
// Same test for each theory page's own 4H plan: trades, wins %, average R after 0.15% costs. All of them lost.
export const METHOD_TEST = {
  'theory-dow': [9202, 35.5, -0.095], 'theory-wyckoff': [8793, 30.2, -0.095], 'theory-elliott': [13380, 38.8, -0.062],
  'theory-amt': [11918, 38.4, -0.039], 'theory-smc': [13647, 39.7, -0.032], 'theory-meanrev': [10264, 36.9, -0.102],
  'theory-reflexivity': [2714, 39.8, -0.024], 'theory-emh': [4237, 39.3, -0.034], 'theory-mpt': [8343, 38.1, -0.066], 'theory-msnr': [12804, 37.6, -0.077]
};

const get = (k, d) => { try { const v = parseFloat(localStorage.getItem(k)); return v > 0 ? v : d; } catch (_) { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };

// 300 candles, the last one still running. Bybit perpetual first (what the Order Flow page trades), Binance as the fallback.
async function load(pair) {
  for (const [sym, mult] of [[pair, 1], ['1000' + pair, 1000]]) {
    try {
      const r = await fetch(`https://api.bybit.com/v5/market/kline?category=linear&symbol=${sym}&interval=240&limit=300`, { signal: AbortSignal.timeout(6000) });
      const j = await r.json(), list = j.retCode === 0 && j.result?.list;
      if (list?.length >= 60) return { mult, src: 'Bybit', k: [...list].reverse().map(x => ({ t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] })) };
      if (j.retCode === 0) continue;
    } catch (_) { break; }
  }
  const r = await fetchCandles(pair, TRADE_TF, 300);
  if (!r.isLive || r.isStale || !r.liveCandle) return null;
  return { mult: 1, src: 'Binance', k: [...r.candles, r.liveCandle].map(x => ({ t: x.time, o: x.open, h: x.high, l: x.low, c: x.close, v: x.volume })) };
}

// raw candles -> what to show. state: 'open' (still near the entry), 'late' (running, too far to enter), 'wait', 'nodata'
export function planState(k, { now = Date.now(), saved = null } = {}) {
  const last = k?.at(-1);
  if (!last || k.length < 60 || now - last.t >= MS + 120e3) return { state: 'nodata' };
  const r = replay(k, MS), open = savedOpen(saved, k, MS) || r.open;
  if (open) return { state: tooLate(open, last, MS) ? 'late' : 'open', plan: { ...open, strong: strongAt(k, open) }, price: last.c, last: r.last };
  return { state: 'wait', price: last.c, hi: r.hi, lo: r.lo, last: r.last };
}

const cache = new Map(), busy = new Map();
export function getPlan(pair) {
  const c = cache.get(pair);
  if (c && Date.now() - c.at < TTL) return Promise.resolve(c);
  if (busy.has(pair)) return busy.get(pair);
  const p = (async () => {
    let out = { state: 'nodata' };
    try {
      const d = await load(pair);
      if (d) {
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem('of_signals') || '[]').filter(s => s.pair === pair && s.tf === TRADE_TF && !s.r).at(-1); } catch (_) {}
        out = planState(d.k, { saved });
        const f = v => (v == null ? v : v / d.mult);      // 1000PEPE prices back to the coin's own price
        for (const key of ['price', 'hi', 'lo']) out[key] = f(out[key]);
        for (const key of ['plan', 'last']) if (out[key]) out[key] = { ...out[key], entry: f(out[key].entry), sl: f(out[key].sl), tp: f(out[key].tp), exit: f(out[key].exit) };
        out.src = d.src;
      }
    } catch (_) {}
    out = { ...out, pair, at: Date.now() };
    cache.set(pair, out);
    return out;
  })().finally(() => busy.delete(pair));
  busy.set(pair, p);
  return p;
}
export const cachedPlan = pair => cache.get(pair) || null;

const pct = (p, e) => `${p >= e ? '+' : ''}${((p / e - 1) * 100).toFixed(2)}%`;
const since = t => { const h = Math.max(0, Math.round((Date.now() - t) / 3600e3)); return h < 1 ? 'දැන්' : h < 48 ? `පැය ${h}කට කලින්` : `දින ${Math.round(h / 24)}කට කලින්`; };

export function sizeHtml(plan, base) {
  const s = sizing(get('ca_plan_bal', 100), get('ca_plan_risk', 0.25), plan);
  if (!s) return '';
  const small = s.notional < 5 ? '<br>⚠ Order එක $5 ට අඩුයි. Exchange එක බාර නොගන්න පුළුවන්.' : '';
  const big = s.lev > 5 ? '<br>⚠ Leverage 5x ට වැඩියි. Risk % එක අඩු කරන්න.' : '';
  return `ගන්න ප්‍රමාණය <b>${+s.qty.toPrecision(3)} ${escapeHtml(base)}</b> (≈ $${s.notional.toFixed(2)}) · SL වැදුණොත් පාඩුව <b class="down">$${s.loss.toFixed(2)}</b> (fees එක්ක)${small}${big}`;
}

export function planCardHtml(st, pair) {
  const base = pair.replace(/USDT$/, '');
  const head = (badge, text, right = '') => `<div class="tp-head">${badge}<span>${text}</span><small>${right}</small></div>`;
  const foot = `<p class="tp-foot">${TESTED.includes(base) ? 'පරණ data test (2023–2026, coins 10): trades 2297, win 54%, trade එකකට +0.05R.' : `${escapeHtml(base)} මේ rule එකෙන් test කරලා නැහැ. Test කළේ BTC, ETH වගේ coins 10ක් විතරයි.`} ලාභයි කියලා තාම ඔප්පු වෙලා නැහැ. Trade එකකට 0.25% කට වඩා risk කරන්න එපා.</p>`;
  if (!st) return head('<b class="dir dir-none">…</b>', '4H setup එක බලනවා');
  if (st.state === 'nodata') return head('<b class="dir dir-none">NO DATA</b>', 'Live data නැහැ. Trade ගන්න එපා.');
  if (st.state === 'wait') {
    return `${head('<b class="dir dir-none">WAIT</b>', 'දැන් trade එකක් නැහැ', `${escapeHtml(base)} · 4H`)}
      <div class="tp-lv"><div><small>LONG වෙන්නේ</small><b class="up">&gt; ${formatPrice(st.hi)}</b><small>${pct(st.hi, st.price)}</small></div><div><small>SHORT වෙන්නේ</small><b class="down">&lt; ${formatPrice(st.lo)}</b><small>${pct(st.lo, st.price)}</small></div></div>
      <p>4H candle එකක් මේ මිලෙන් එහා <b>close</b> වෙලා volume එක 1.5x ට වැඩි වුණොත් Entry, SL, TP මෙතන එනවා.</p>${st.last ? `<p>කලින් trade: ${st.last.d > 0 ? 'LONG' : 'SHORT'} · ${{ win: '✅ TP', loss: '❌ SL', time: '⏱ කාලය ඉවරයි' }[st.last.r]} · ${st.last.net.toFixed(2)}R</p>` : ''}${foot}`;
  }
  const s = st.plan, now = (st.price - s.entry) * s.d / riskOf(s), late = st.state === 'late';
  const t = STRONG_TEST[s.strong ? 'yes' : 'no'], hist = TESTED.includes(base) ? ` පරණ test එකේ මේ වගේ trades ${t[0]}: win ${t[1]}%, +${t[2].toFixed(2)}R.` : '';
  const star = s.strong ? `<p class="tp-star"><b>⭐ STRONG</b> Volume 2x ට වැඩියි, 4H trend එකත් මේ පැත්තට.${hist}</p>` : `<p class="tp-weak">⭐ නැහැ: volume එක හරි trend එක හරි මදි.${hist}</p>`;
  return `${head(`<b class="dir dir-${s.d > 0 ? 'up' : 'down'}">${s.d > 0 ? 'LONG' : 'SHORT'}</b>`, late ? '<b class="tp-late">දැන් enter වෙන්න එපා, පරක්කුයි</b>' : '<b class="tp-go">Entry එක ළඟ</b>', `${escapeHtml(base)} · 4H`)}
    ${star}
    <div class="tp-lv"><div><small>Entry</small><b>${formatPrice(s.entry)}</b><small>${since(s.t)}</small></div><div><small>Stop Loss</small><b class="down">${formatPrice(s.sl)}</b><small>${pct(s.sl, s.entry)}</small></div><div><small>Take Profit</small><b class="up">${formatPrice(s.tp)}</b><small>${pct(s.tp, s.entry)}</small></div></div>
    <p>දැන් <b class="${now >= 0 ? 'up' : 'down'}">${now >= 0 ? '+' : ''}${now.toFixed(2)}R</b> · R:R 1:1 · fees එක්ක: TP ${netR(s, s.tp).toFixed(2)}R / SL ${netR(s, s.sl).toFixed(2)}R</p>
    ${late ? '' : `<div class="tp-size"><label>Balance $ <input type="number" inputmode="decimal" min="1" step="any" data-tp="bal" value="${get('ca_plan_bal', 100)}"></label><label>Risk % <input type="number" inputmode="decimal" min="0.05" max="5" step="0.05" data-tp="risk" value="${get('ca_plan_risk', 0.25)}"></label></div>
    <p data-tp="out">${sizeHtml(s, base)}</p>
    <button type="button" class="tp-copy" data-tp="copy">Order එක copy කරන්න</button>`}${foot}`;
}

// Puts the card under the chart of the page that was just rendered and keeps it fresh. Safe to call after every render.
let timer = null;
export function mountPlan(root, pair, onChange = null) {
  clearInterval(timer);
  const anchor = root.querySelector('[data-plan-here]') || root.querySelector('.chart-card') || root.querySelector('.ca-shell') || root.querySelector('.tf-row') || root.querySelector('.search-wrap');
  if (!anchor) return;
  const el = document.createElement('section');
  el.className = 'tp-card'; el.dataset.tpCard = pair;
  anchor.after(el);
  let shown = '';
  const paint = st => {
    if (!el.isConnected || el.contains(document.activeElement)) return;      // never wipe what is being typed
    const html = planCardHtml(st, pair);
    if (html !== shown) { el.innerHTML = shown = html; }
    const key = st?.plan ? `${st.plan.t}${st.plan.d}` : st?.state || '';
    if (el.dataset.key !== key) { el.dataset.key = key; onChange?.(st); }
  };
  el.addEventListener('input', e => {
    const k = e.target.dataset.tp, v = parseFloat(e.target.value);
    if (k && v > 0) put(k === 'bal' ? 'ca_plan_bal' : 'ca_plan_risk', v);
    const s = cache.get(pair)?.plan, out = el.querySelector('[data-tp="out"]');
    if (s && out) out.innerHTML = v > 0 ? sizeHtml(s, pair.replace(/USDT$/, '')) : 'Balance සහ Risk % දාන්න.';
  });
  el.addEventListener('click', async e => {
    if (e.target.dataset.tp !== 'copy') return;
    const s = cache.get(pair)?.plan; if (!s) return;
    const q = sizing(get('ca_plan_bal', 100), get('ca_plan_risk', 0.25), s);
    try { await navigator.clipboard.writeText(`${pair} ${s.d > 0 ? 'LONG' : 'SHORT'}${s.strong ? ' ⭐' : ''} (4H)\nEntry ${formatPrice(s.entry)}\nSL ${formatPrice(s.sl)}\nTP ${formatPrice(s.tp)}\nSize ${+q.qty.toPrecision(3)} ${pair.replace(/USDT$/, '')}`); e.target.textContent = 'Copy වුණා ✓'; }
    catch (_) { e.target.textContent = 'Copy වුණේ නැහැ'; }
  });
  const refresh = () => getPlan(pair).then(paint);
  paint(cache.get(pair)); refresh();
  timer = setInterval(() => { if (!el.isConnected) clearInterval(timer); else if (!document.hidden) refresh(); }, TTL + 1000);
}

// ---- Scanner: the same setup on the tested coins plus the biggest coins by volume
export const scan = { rows: [], loading: false, at: 0, total: 0, done: 0 };
const rank = { open: 0, wait: 1, late: 2 };
const gap = r => Math.min(Math.abs(r.hi / r.price - 1), Math.abs(r.lo / r.price - 1));
export const sortScan = rows => [...rows].sort((a, b) => rank[a.state] - rank[b.state] || (a.state === 'wait' ? gap(a) - gap(b) : !!b.plan.strong - !!a.plan.strong || b.plan.t - a.plan.t));

let seq = 0;
export async function runSetupScan(onUpdate) {
  const id = ++seq, t0 = Date.now(), list = [...new Set([...TESTED.map(b => b + 'USDT'), ...getTopCoins('volume', 24).map(c => c.pair)])].slice(0, 24), found = [];
  scan.loading = true; scan.done = 0; scan.total = list.length; onUpdate?.();
  await Promise.all([0, 1, 2, 3].map(async () => { while (list.length && id === seq) { 
    try { const st = await within(getPlan(list.shift()), 12000); if (st.state !== 'nodata') found.push(st); } catch (_) {}
    scan.done++; const el = document.querySelector('[data-scan-done]'); if (el && id === seq) el.textContent = `Coins ${scan.done}/${scan.total} බලනවා…`; } }));
  await new Promise(r => setTimeout(r, Math.max(0, 900 - Date.now() + t0)));      // answers from memory: still show that a scan ran
  if (id !== seq) return;
  // nothing arrived: keep the earlier list (its time is shown) and try again soon
  if (found.length || !scan.rows.length || Date.now() - scan.seen > 900000) { scan.rows = sortScan(found); scan.seen = Date.now(); }
  scan.loading = false; scan.at = Date.now() - (found.length ? 0 : 120000);
  onUpdate?.();
}

export function setupScanHtml() {
  const { rows, loading, seen, total, done } = scan;
  const by = s => rows.filter(r => r.state === s);
  const row = r => {
    const base = r.pair.replace(/USDT$/, ''), s = r.plan, up = r.hi != null && Math.abs(r.hi / r.price - 1) < Math.abs(r.lo / r.price - 1);
    const name = coinCatalog.find(c => c.pair === r.pair)?.name || base;
    return `<button type="button" class="sc-row" data-setup-pick="${escapeHtml(r.pair)}">
      <span class="sc-top">${coinLogoHtml(base)}<span class="coin-row-name"><b>${escapeHtml(base)}</b><small>${TESTED.includes(base) ? escapeHtml(name) : 'test කරලා නැහැ'}</small></span>
      ${s ? `${s.strong ? '<b class="sc-star" title="Strong">⭐</b>' : ''}<b class="dir dir-${s.d > 0 ? 'up' : 'down'}">${s.d > 0 ? 'LONG' : 'SHORT'}</b>` : `<span class="coin-row-price"><b>${formatPrice(r.price)}</b><small>${up ? `<span class="up">LONG &gt; ${formatPrice(r.hi)} (${pct(r.hi, r.price)})</span>` : `<span class="down">SHORT &lt; ${formatPrice(r.lo)} (${pct(r.lo, r.price)})</span>`}</small></span>`}${icon('chev', 17)}</span>
      ${s ? `<span class="tp-lv"><span><small>Entry</small><b>${formatPrice(s.entry)}</b></span><span><small>Stop Loss</small><b class="down">${formatPrice(s.sl)}</b></span><span><small>Take Profit</small><b class="up">${formatPrice(s.tp)}</b></span></span>` : ''}
    </button>`;
  };
  const open = by('open'), late = by('late'), wait = by('wait');
  return `<section class="setup-scan">
    <div class="card-title-row"><div class="card-title">4H Entry setups</div><button type="button" class="tz-toggle-btn" data-route="results" style="margin-left:auto">📊 ප්‍රතිඵල</button><button type="button" class="tz-toggle-btn" data-action="run-setup-scan" ${loading ? 'disabled' : ''}>${loading ? 'Scan වෙනවා…' : '↻ Scan'}</button></div>
    ${!rows.length ? `<p class="stat-sub"${loading ? ' data-scan-done' : ''}>${loading ? `Coins ${done}/${total} බලනවා…` : 'Live data ගන්න බැරි වුණා. ↻ Scan ආයෙ ඔබන්න.'}</p>` : `
      ${loading ? `<p class="stat-sub" data-scan-done>Coins ${done}/${total} බලනවා…</p>` : ''}<p class="stat-sub">Coins ${rows.length}ක් බැලුවා · ${new Date(seen).toLocaleTimeString('en-GB')}</p>
      <h3 class="sc-h">දැන් enter වෙන්න පුළුවන් (${open.length})</h3>${open.length ? '<p class="stat-sub">⭐ = volume 2x ට වැඩියි + 4H trend එකත් ඒ පැත්තට. පරණ test: ⭐ win 56.6%, ⭐ නැති ඒවා 52.4%.</p>' : ''}
      ${open.length ? open.map(row).join('') + (open.length > 1 ? '<p class="stat-sub">Coins ගොඩක් එකට උඩ පහළ යනවා. එකම පැත්තට trades කිහිපයක් ගන්න එක, එක ලොකු risk එකක් ගන්නවා වගේ.</p>' : '') : '<p class="stat-sub">දැන් කිසිම coin එකක setup එකක් නැහැ. බලාගෙන ඉන්න.</p>'}
      <h3 class="sc-h">Breakout එකට ළඟම coins</h3>${wait.slice(0, 8).map(row).join('') || '<p class="stat-sub">නැහැ</p>'}
      ${late.length ? acc('scan-late', 'දැන් යන trades (පරක්කුයි)', String(late.length), late.map(row).join('')) : ''}`}
  </section>`;
}

// Order Flow page: Bybit USDT perpetual, live
import { formatPrice } from './coins.js';
import { acc, coinBarHtml, pageHeaderHtml } from './ui.js';
import { detect, perpNames, planSetup, TRADE_TF } from './of-detect.js';
import { createBook, replay, netR, readiness, riskOf, strongAt, tooLate } from './of-trade.js';
import { loadMarket, MARKET_TEST, strengthAt } from './methods5.js';
import { binanceName, loadTaker, stepsAt, STEPS_TEST } from './of-setup.js';
import { ideaButton, ideaFor } from './ideaview.js';
import { learnButtons } from './levelsview.js';
import { onBack } from './fullscreen.js';
import { createChart, dp, rowOf, short } from './of-chart.js';
import { mountPro, proShell, notify } from './of-pro.js';
import { mergeZones, packZones } from './of-store.js';
import { mountAdvanced, sizing } from './of-adv.js';
import { EXTRA, mountExtra } from './of-extra.js';
const THOUSAND = /^(PEPE|SHIB|BONK|FLOKI|LUNC|XEC|SATS)USDT$/;      // Bybit trades these as 1000 coins

export const OF_TFS = ['1m', '5m', '15m', '1H', '4H', '12H', '1D'];
const IV = { '1m': '1', '5m': '5', '15m': '15', '1H': '60', '4H': '240', '12H': '720', '1D': 'D' };
const LAYERS = { labels: 'Labels', imb: 'Imbalance', vwap: 'VWAP', pd: 'PDH/PDL', sr: 'S/R', structure: 'BOS/CHoCH', zones: 'OB/FVG/Liq', profile: 'Profile', bubbles: 'Big trades', signals: 'Signals', dom: 'Order book', plan: 'Entry/TP/SL', ...Object.fromEntries(EXTRA.map(e => [e[0], e[1]])) };
let stored = {};
try { stored = JSON.parse(localStorage.getItem('of_layers_v3')) || {}; } catch (_) {}
const on = Object.fromEntries(Object.keys(LAYERS).map(k => [k, stored[k] ?? ['vwap', 'plan', 'dom', 'profile', 'bubbles'].includes(k)]));
const BASE = {'Delta': [], 'Profile': ['profile'], 'VWAP': ['vwap'], 'Tape': ['bubbles', 'imb'], 'Book': ['dom'], 'Futures': [], 'Levels': ['pd', 'sr', 'structure', 'zones', 'labels'], 'Trade': ['signals', 'plan']};
const GROUPS = Object.entries(BASE).map(([g, keys]) => [g, [...keys, ...EXTRA.filter(e => e[2] === g).map(e => e[0])]]);
let session = null, full = false, alertAt = null, alertPair = '';

const ACTS = '<button data-act="out" aria-label="Zoom out">−</button><button data-act="in" aria-label="Zoom in">+</button><button data-act="live">⏩ Live</button><button data-act="alert">🔔 Alert</button><button data-act="shot">📷 Save</button>';
// full screen: a row of indicators under the chart, the ones that are on come first
const FIRST = ['vwap', 'profile', 'bubbles', 'dom', 'plan', 'sr', 'structure', 'zones', 'signals', 'labels', 'imb', 'pd'];
const stripHtml = () => [...new Set([...FIRST, ...GROUPS.flatMap(g => g[1])])].sort((a, b) => on[b] - on[a]).map(k => `<button type="button" data-layer="${k}" aria-pressed="${on[k]}">${LAYERS[k]}</button>`).join('');
let fullDone = null, fullSet = null;
const countOn = () => { const el = document.getElementById('of-on'); if (el) el.textContent = Object.values(on).filter(Boolean).length; };

export function renderOrderFlowShell({ coin, ofTf }) {
  return `${pageHeaderHtml('Order Flow', '', '<div class="page-header-right" id="of-clock"></div>')}
  ${coinBarHtml(coin, 'id="of-price"', '…')}
  <div class="tf-row"><div class="tf-pills of-tf-pills">${OF_TFS.map(t => `<button class="tf-btn ${t === ofTf ? 'active' : ''}" data-of-tf="${t}">${t}</button>`).join('')}</div></div>
  <div class="ofx">
    <div class="ofx-chart ${full ? 'full' : ''}"><div class="ofx-tools"><button data-act="full" class="cf-back">← Back</button><button data-act="ind" aria-expanded="false">Indicators · <span id="of-on"></span></button>${ideaButton()}${learnButtons()}<button data-act="full" aria-label="Full screen">⛶</button>${ACTS}</div><div class="ofx-menu" id="of-menu" hidden><div class="ofx-acts">${ACTS}</div><input id="of-search" placeholder="🔍 Search"><div>${['Scalp', 'Intraday', 'Clean'].map(p => `<button data-preset="${p}">⭐ ${p}</button>`).join('')}<button data-tool="mine">My set</button><button data-tool="keep">💾 Save set</button><button data-tool="off">All off</button></div><div><button data-tool="anchor">⚓ Anchor</button><button data-tool="land">⟳ Landscape</button><button data-tool="test">🧪 Test</button><span>Confluence <b id="of-conf">—</b></span></div><p id="of-out2"></p>${GROUPS.map(([g, keys]) => `<p>${g}</p><div>${keys.map(k => `<span class="ofx-item"><button data-layer="${k}" aria-pressed="${on[k]}">${LAYERS[k]}</button><button data-help="${k}">ⓘ</button><button data-bell="${k}">🔔</button></span>`).join('')}</div>`).join('')}<p>Settings</p><div>${[['big', 'Big trade $ (0=auto)'], ['ratio', 'Imbalance x'], ['z', 'Spike σ'], ['size', 'Filter $'], ['pane', 'Panel උස']].map(([k, v]) => `<label>${v} <input type="number" data-cfg="${k}"></label>`).join('')}</div></div><div class="ofx-tip" id="of-tip" hidden></div><div class="ofx-status" id="of-status">Bybit වෙත සම්බන්ධ වෙමින්…</div><canvas id="of-cv"></canvas><canvas id="of-panes"></canvas><div class="of-strip"><button data-act="ind" aria-expanded="false">☰ සියල්ල</button>${stripHtml()}</div><div class="ofx-rp" id="of-rp" hidden><button data-rp="pause">⏸</button><button data-rp="step">⏭</button><button data-rp="speed">1×</button></div></div>
    <div id="of-trade"></div>
    <div class="ofx-stats" id="of-stats"></div>
    <div class="acc-group">${acc('of-info', 'විශ්ලේෂණ වාර්තාව', 'Score · Tape · Order book', '<div id="of-info"></div>')}
    ${acc('of-tools', 'Tools', 'Heatmap · Replay · Journal', proShell())}
    ${acc('of-adv', 'Signals', 'Levels · Backtest · Alerts', '<div id="of-adv"></div>')}
    ${acc('of-risk', 'Risk calculator', 'Position size', `<section><label>Balance $ <input id="of-bal" type="number" value="10" min="0"></label> <label>Risk % <input id="of-risk" type="number" value="0.25" step="0.05" min="0"></label><p id="of-size"></p></section>`)}</div></div>`;
}

export function destroyOrderFlow(leaving = false) {
  if (leaving) { full = false; fullDone?.(); fullDone = null; }
  if (!session) return;
  session.dead = true;
  session.timers.forEach(t => { clearInterval(t); clearTimeout(t); });
  session.ws?.close(); session.cleanup?.();
  session = null;
}

export function mountOrderFlow({ pair, tf }) {
  destroyOrderFlow();
  const $ = id => document.getElementById(id);
  const ms = tf === '1D' ? 86400e3 : +IV[tf] * 60e3;
  const S = session = { k: [], a: null, plan: null, on, ms, timers: [], big: new Map(), fp: new Map(), bids: [], asks: [], bigMin: 50000, realBars: new Set(), dead: false };
  const bm = new Map(), am = new Map();
  let sym = pair, dirty = true, seen = new Set();
  S.isReal = t => t >= S.from || S.realBars.has(t);
  // tape share x candle volume, so Binance back-fill and Bybit bars are on one scale; a bar with only part of its tape uses the estimate
  S.delta = x => { const f = S.fp.get(x.t), n = f ? f.buy + f.sell : 0; return n > 0 && S.isReal(x.t) ? { v: (f.buy - f.sell) / n * x.v, real: true } : { v: x.v * (x.c - x.o) / ((x.h - x.l) || 1), real: false }; };
  const chart = createChart($('of-cv'), S);
  const closed = () => { const k = S.k, n = k.length; return n && k[n - 1].t + ms > Date.now() ? k.slice(0, -1) : k; };
  S.idea = ideaFor(document.querySelector('.ofx-chart'), () => ({ pair, tf, k: S.k.length ? closed() : null, mul: +(/10{3,}/.exec(sym.replace(pair.replace(/USDT$/, ''), ''))?.[0] || 1) }), () => { if (!S.dead) chart.draw(); }, { button: false });
  document.body.classList.toggle('of-full', full);
  if (alertPair !== pair) { alertAt = null; alertPair = pair; }
  S.alert = alertAt; S.hits = []; S.tape = []; S.liq = []; S.tk = {}; S.from = Infinity;
  S.canTrade = tf === TRADE_TF;
  let arming = false;
  const tip = html => { const t = $('of-tip'); t.hidden = !html; t.innerHTML = html || ''; };
  S.tap = (hit, price) => {
    if (arming && price) { arming = false; S.alert = alertAt = price; return tip('🔔 Alert: ' + price.toFixed(dp(price)) + '<br>page එක open තියෙනකම් විතරයි'); }
    tip(hit?.html);
  };
  const menu = open => { $('of-menu').hidden = !open; document.querySelectorAll('[data-act="ind"]').forEach(b => b.setAttribute('aria-expanded', open)); if (full) setTimeout(chart.draw, 50); };
  $('of-cv').addEventListener('pointerdown', () => menu(false));
  const acts = {
    ind: () => menu($('of-menu').hidden),
    full: () => {
      full = !full; if (full) fullDone = onBack(() => { fullDone = null; if (full) fullSet?.(); }); else { fullDone?.(); fullDone = null; }
      menu(false); if (!full && document.fullscreenElement) document.exitFullscreen().catch(() => {}); document.querySelector('.ofx-chart').classList.toggle('full', full); document.body.classList.toggle('of-full', full); setTimeout(chart.draw, 50);
    },
    in: () => chart.zoom(0.8), out: () => chart.zoom(1.25), live: () => { tip(); chart.live(); },
    alert: () => { menu(false); arming = true; tip('Alert එක ඕන price එක chart එකේ tap කරන්න'); },
    shot: () => { const a = document.createElement('a'); a.href = $('of-cv').toDataURL(); a.download = `${pair}-${tf}.png`; a.click(); },
  };
  fullSet = acts.full;
  const onKey = e => { if (e.key === 'Escape' && full) acts.full(); }; document.addEventListener('keydown', onKey);
  document.querySelectorAll('[data-act]').forEach(b => b.onclick = acts[b.dataset.act]);
  countOn();
  const onResize = () => setTimeout(chart.draw, 120);
  window.addEventListener('resize', onResize); window.addEventListener('orientationchange', onResize); S.cleanup = () => { window.removeEventListener('resize', onResize); window.removeEventListener('orientationchange', onResize); document.body.classList.remove('of-full'); document.removeEventListener('keydown', onKey); };

  document.querySelectorAll('[data-layer]').forEach(b => b.onclick = () => { on[b.dataset.layer] = !on[b.dataset.layer]; document.querySelectorAll(`[data-layer="${b.dataset.layer}"]`).forEach(x => x.setAttribute('aria-pressed', on[b.dataset.layer])); try { localStorage.setItem('of_layers_v3', JSON.stringify(on)); } catch (_) {} countOn(); chart.draw(); });

  const api = async path => {
    const j = await (await fetch('https://api.bybit.com/v5/market/' + path, { signal: AbortSignal.timeout(10000) })).json();
    if (j.retCode !== 0 || !j.result.list?.length) throw Object.assign(new Error(j.retMsg || 'no data'), { answered: true });
    return j.result.list;
  };
  const fp_ = p => p.toFixed(dp(p));
  const name = s => `${pair} ${tf} ${s.d > 0 ? 'LONG' : 'SHORT'}`;
  const book = createBook({ pair, tf, ms,
    onOpen: s => notify(`${name(s)} entry ${fp_(s.entry)} SL ${fp_(s.sl)} TP ${fp_(s.tp)}`),
    onClose: s => notify(`${name(s)} ${{ win: 'TP hit', loss: 'SL hit', time: 'time-out' }[s.r]} @ ${fp_(s.exit)} (${s.net.toFixed(2)}R)`) });
  const syncTrade = () => { if (S.replaying || !S.setup) return; S.book = book.sync(S.k, S.setup.plan); const seen = S.canTrade ? replay(S.k, ms) : null; S.plan = S.book.open || seen?.open || null; S.lastTrade = S.book.last || seen?.last || null; };

  const ready = () => {
    if (!S.canTrade) return '';
    const r = readiness(S.book?.all || { n: 0, net: 0 });
    return `<p><small>${r.ok ? `Paper record එක හොඳයි: trades ${r.n}, ${r.net.toFixed(1)}R. මේක ලාභ සහතිකයක් නොවේ.` : `<b>🧪 PAPER TRADE විතරයි.</b> Record: trades ${r.n}/${r.need} · ${r.net.toFixed(1)}R. මේ rule එක ලාභයි කියලා තාම ඔප්පු වෙලා නැහැ. Risk 0.25% කට වඩා දාන්න එපා.`}</small></p>`;
  };
  // Buy / sell volume per 4H candle for the three steps: read again after each candle close, once a minute while it is missing
  let taker = null, takerAt = 0, read = { key: '', st: null };
  const steps = s => {
    const at = S.k.at(-1).t;
    if ((!taker || taker.k.at(-1).t < at - ms) && Date.now() - takerAt > 60e3) { takerAt = Date.now(); loadTaker(sym).then(r => { if (r) taker = r; }); }
    const key = `${taker?.k.at(-1).t}|${s?.t}|${s?.d}`;
    const k = !taker ? [] : s ? taker.k.filter(x => x.t < s.t) : taker.k, ready = !s || k.at(-1)?.t === s.t - ms;      // the signal candle itself has to be there
    if (taker && read.key !== key) read = { key, st: ready ? stepsAt(k, s?.d) : null, strong: !!s && strongAt(S.k, s) };
    return taker ? read : null;
  };
  // Is the whole market on the trade's side? A warning, not a filter: only 39 of the best trades were against it.
  let market = null, marketAt = 0;
  function marketHtml(s) {
    const t = (s ? s.t : S.k.at(-1).t) - ms;
    if ((!market || market.t < t) && Date.now() - marketAt > 60e3) { marketAt = Date.now(); loadMarket().then(r => { if (r) market = r; }).catch(() => {}); }
    const x = market && strengthAt(market.m, t);
    if (!x) return '';
    const n = `coins ${x.of}න් ${x.n}ක් EMA200 උඩින්, BTC ${x.btc > 0 ? 'උඩින්' : 'යටින්'}`, best = s && read.st?.count === 3 && read.strong;
    if (!s) return `<li><b>🌍 Market එක</b><span>${x.side > 0 ? 'LONG පැත්තට' : x.side < 0 ? 'SHORT පැත්තට' : 'පැහැදිලි නැහැ'}: ${n}</span></li>`;
    const same = x.side === s.d, r = MARKET_TEST[same ? 'same' : 'other'];
    return `<li class="${same ? 'ok' : 'warn'}"><b>${same ? '✅ Market එකත් මේ පැත්තට' : '⚠ Market එක මේ පැත්තට නැහැ, පරිස්සම් වෙන්න'}</b><span>${n}${best ? ` · පරණ test: win ${r[1]}% (trades ${r[0]})` : ''}</span></li>`;
  }
  function stepsHtml(s) {
    if (!S.canTrade) return '';
    const got = steps(s), x = got?.st;
    if (!x) return `<p><small>${taker ? 'මේ trade එකට පියවර 3 බලන්න data මදි.' : 'පියවර 3 බලන්න buy / sell data ගන්නවා…'}</small></p>`;
    const up = x.side > 0, way = up ? 'ඉහළට' : 'පහළට', d = `${x.delta >= 0 ? '+' : ''}${(x.delta * 100).toFixed(1)}%`;
    const row = (ok, n, name, text) => `<li class="${ok ? 'ok' : 'no'}"><b>${ok ? '✅' : '❌'} ${n}. ${name}</b><span>${text}</span></li>`;
    const where = x.price > x.vah ? 'value area එකට උඩින්' : x.price < x.val ? 'value area එකට පහළින්' : 'value area එක ඇතුළේ';
    const best = s && x.count === 3 && got.strong, t = STEPS_TEST[best ? 'best' : 'rest'], old = `පරණ test: trades ${t[0]}, win ${t[1]}%, ${t[2] >= 0 ? '+' : ''}${t[2].toFixed(2)}R`;
    return `${s ? `<div class="ofx-grade ${best ? 'best' : 'weak'}"><b>${best ? '🏆 හොඳම setup එක: පියවර 3/3 + ⭐' : `⚠ දුර්වලයි: පියවර ${x.count}/3 · ⭐ ${got.strong ? 'තියෙනවා' : 'නැහැ'}. මේක අතහරින්න`}</b><small>${old}</small></div>` : ''}
      <ol class="ofx-steps">
      ${row(x.context, 1, 'දිශාව', x.market ? `Market එක range එකෙන් ${x.market > 0 ? 'උඩට' : 'පහළට'} ගිහින්${s && !x.context ? ', trade එක අනිත් පැත්තට' : ''}` : x.balance ? 'Market එක තාම range එකක් ඇතුළේ (balance)' : 'පැහැදිලි දිශාවක් නැහැ')}
      ${row(x.location, 2, 'Key level', `මිල ${where} · VAH ${fp_(x.vah)} · POC ${fp_(x.poc)} · VAL ${fp_(x.val)}`)}
      ${row(x.confirm, 3, 'Delta', `${s ? 'Signal' : 'අන්තිම'} candle එකේ delta ${d}${x.side ? (x.confirm ? ` (${way} යන අය ඉදිරියෙන්)` : ` (${way} යන අය මදි)`) : ''}`)}
      ${marketHtml(s)}
      </ol><p><small>${s ? 'Signal එක ආපු වෙලාවේ තත්වය' : 'අන්තිමට වැහුණු 4H candle එකේ තත්වය. මේ පියවර 3 විතරක් entry එකක් නෙවෙයි, breakout එකත් ඕන'} · ${taker.src}</small></p>`;
  }
  function tradeCard() {
    const s = S.plan, price = S.k.at(-1).c, last = S.lastTrade, el = $('of-trade'); if (!el) return;
    const pct = p => `${p >= s.entry ? '+' : ''}${((p / s.entry - 1) * 100).toFixed(2)}%`;
    const was = last ? `<p>කලින් trade: ${last.d > 0 ? 'LONG' : 'SHORT'} ${fp_(last.entry)} → ${fp_(last.exit)} · ${{ win: '✅ TP', loss: '❌ SL', time: '⏱ කාලය ඉවරයි' }[last.r]} · ${last.net.toFixed(2)}R</p>` : '';
    if (!s) { el.innerHTML = `<section class="ofx-trade"><h3>WAIT · trade එකක් නැහැ</h3><p>${!S.canTrade ? `${tf} එකට entry දෙන්නේ නැහැ. පරණ data test එකේ ප්ලස් වුණේ ${TRADE_TF} විතරයි. <button type="button" class="tp-copy" data-go="4H">4H setup එක බලන්න</button>` : S.setup?.hi ? `Volume 1.5x එකක් එක්ක ${tf} candle එකක් <b class="up">${fp_(S.setup.hi)}</b> ට උඩින් close වුණොත් LONG, <b class="dn">${fp_(S.setup.lo)}</b> ට යටින් close වුණොත් SHORT.` : 'Data මදි.'}</p>${stepsHtml(null)}${was}${ready()}</section>`; return; }
    const now = (price - s.entry) * s.d / riskOf(s);
    el.innerHTML = `<section class="ofx-trade"><div class="ofx-th"><b class="dir dir-${s.d > 0 ? 'up' : 'down'}">${s.d > 0 ? 'LONG' : 'SHORT'}</b><span>${tf} candle එක close වුණා</span><small>R:R 1:${s.rr.toFixed(1)}</small></div>
      ${stepsHtml(s)}
      <div class="ofx-lv"><div><small>Entry</small><b>${fp_(s.entry)}</b></div><div><small>Stop Loss</small><b class="dn">${fp_(s.sl)}</b><small>${pct(s.sl)}</small></div><div><small>Take Profit</small><b class="up">${fp_(s.tp)}</b><small>${pct(s.tp)}</small></div></div>
      <p>දැන් <b class="${now >= 0 ? 'up' : 'dn'}">${now >= 0 ? '+' : ''}${now.toFixed(2)}R</b> · fees එක්ක: TP ${netR(s, s.tp).toFixed(2)}R / SL ${netR(s, s.sl).toFixed(2)}R</p>
      <p>${tooLate(s, S.k.at(-1), ms) ? '<b>⚠ දැන් අලුතෙන් enter වෙන්න එපා:</b> පරක්කුයි.' : '✅ Price එක තාම entry එක ළඟ.'}</p>${was}${ready()}</section>`;
  }
  const zoneKey = 'of_zones_' + pair + '_' + tf;
  const analyse = () => {
    if (S.replaying) return;
    const k = S.k.slice(0, -1); S.a = detect(k); if (!S.a) return;
    S.setup = planSetup(k, S.a.atr);      // closed candles only
    if (!S.canTrade) S.setup.plan = null;
    S.a.price = S.k.at(-1).c;
    let saved = null; try { saved = JSON.parse(localStorage.getItem(zoneKey)); } catch (_) {}
    S.a.z = mergeZones(saved, S.a.z, k, ms);
    try { localStorage.setItem(zoneKey, JSON.stringify(packZones(S.a.z, k))); } catch (_) {}
    syncTrade();
  };

  S.analyse = analyse;

  function trade(t) {
    if (!t.hist) {
      if (seen.has(t.id)) return;
      seen.add(t.id); if (seen.size > 20000) seen.delete(seen.values().next().value);
    }
    if (!t.hist) S.from = Math.min(S.from, t.time);
    if (!t.hist && +t.qty * +t.price >= S.bigMin / 4) { S.tape.unshift(t); S.tape.length = Math.min(S.tape.length, 6); }
    S.onTrade?.(t, Math.floor(t.time / ms) * ms);
    const bar = Math.floor(t.time / ms) * ms, d = t.side === 'Buy' ? 1 : -1, q = +t.qty, p = +t.price;
    const f = S.fp.get(bar) || { buy: 0, sell: 0, rows: new Map() };
    f[d > 0 ? 'buy' : 'sell'] += q;
    const key = rowOf(p), row = f.rows.get(key) || [0, 0];
    row[d > 0 ? 1 : 0] += q; f.rows.set(key, row); S.fp.set(bar, f);
    if (q * p >= S.bigMin) { const l = S.big.get(bar) || []; l.push({ p, q, d }); l.sort((a, b) => b.q - a.q); S.big.set(bar, l.slice(0, 3)); }
  }

  async function load() {
    S.gen = (S.gen || 0) + 1; S.realBars = new Set(); seen.clear(); S.fp.clear(); S.big.clear(); S.ex?.clear(); S.from = Infinity;
    let list;
    const klines = s => api(`kline?category=linear&symbol=${s}&interval=${IV[tf]}&limit=300`);
    for (const [name] of perpNames(pair)) {
      try { list = await klines(name); sym = name; break; }
      catch (e) { if (!e.answered) return loadBackup(); }      // Bybit cannot be reached from this network
    }
    if (!list) throw new Error('not on Bybit');
    if (S.dead) return;
    S.k = list.reverse().map(r => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }));
    S.bigMin = /^(BTC|ETH)/.test(pair) ? 100000 : 20000;
    try { (await api(`recent-trade?category=linear&symbol=${sym}&limit=1000`)).reverse().forEach(t => trade({ id: t.execId, time: +t.time, side: t.side, qty: t.size, price: t.price })); } catch (_) {}
    if (S.dead) return;
    backfill().catch(() => {});
    try { const d = await api(`kline?category=linear&symbol=${sym}&interval=D&limit=2`); S.pd = d[1] && { h: +d[1][2], l: +d[1][3] }; } catch (_) {}
    if (S.dead) return;
    analyse(); dirty = true; connect();
  }

  // Bybit blocked: candles from the site's own server, asked again every 15 s; Bybit itself is tried once a minute.
  const siteCandles = async m => {
    const r = await fetch(`/api/klines?symbol=${pair}&interval=${tf.toLowerCase()}&limit=300`, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error('no data');
    const up = p => +(p * m).toPrecision(12);
    return (await r.json()).map(x => ({ t: +x[0], o: up(x[1]), h: up(x[2]), l: up(x[3]), c: up(x[4]), v: x[5] / m }));
  };
  async function loadBackup() {
    const m = THOUSAND.test(pair) ? 1000 : 1, k = await siteCandles(m);      // same price scale as Bybit's 1000PEPE, so saved trades still fit
    if (S.dead) return;
    sym = pair === 'SHIBUSDT' ? 'SHIB1000USDT' : (m > 1 ? '1000' : '') + pair; S.k = k; S.bids = []; S.asks = [];
    $('of-status').textContent = '● Candles විතරයි · මේ network එකෙන් Bybit එන්නේ නැහැ. Tape, order book නැහැ.';
    analyse(); dirty = true;
    let n = 0;
    const poll = async () => {
      if (S.dead) return;
      if (++n % 4 === 0) { try { await api(`kline?category=linear&symbol=${sym}&interval=${IV[tf]}&limit=2`); return retry(); } catch (_) {} }
      try { const next = await siteCandles(m), fresh = next.at(-1).t !== S.k.at(-1).t; if (S.dead) return; S.k = next; if (fresh) analyse(); dirty = true; } catch (_) {}
      if (!S.dead) S.timers.push(setTimeout(poll, 15000));
    };
    S.timers.push(setTimeout(poll, 15000));
  }

  // Back-fill closed bars with Binance trades, newest first. A bar is applied and marked real only when its whole window arrived.
  async function backfill() {
    if (ms > 3600e3 || S.from === Infinity) return;
    const gen = S.gen, liveFrom = S.from, first = Math.floor(liveFrom / ms) * ms;
    let calls = 0;
    for (let bar = first; bar >= first - ms * 12 && bar >= first - 3 * 3600e3; bar -= ms) {
      const end = Math.min(bar + ms, liveFrom), rows = [];
      let fromId = null, src = '', done = end <= bar;
      while (!done && calls++ < 30) {
        const q = new URLSearchParams({ symbol: binanceName(sym), startTime: bar, endTime: end });
        if (fromId !== null) q.set('fromId', fromId); if (src) q.set('src', src);
        let j; try { j = await (await fetch('/api/trades-history?' + q, { signal: AbortSignal.timeout(15000) })).json(); } catch (_) { return; }
        if (S.dead || gen !== S.gen || !j.ok) return;
        src = j.source || src; for (const r of j.trades) rows.push(r);
        done = j.done; if (!done) { if (j.nextFromId == null) return; fromId = j.nextFromId; }
      }
      if (!done) return;
      rows.forEach(([t, p, v, buy]) => trade({ time: t, side: buy ? 'Buy' : 'Sell', qty: v, price: p, hist: true }));
      if (rows.length) S.realBars.add(bar);
      dirty = true;
    }
  }

  function connect() {
    bm.clear(); am.clear(); S.bids = []; S.asks = [];
    S.heard = Date.now();
    const ws = S.ws = new WebSocket('wss://stream.bybit.com/v5/public/linear');
    ws.onopen = () => { ws.send(JSON.stringify({ op: 'subscribe', args: [`kline.${IV[tf]}.${sym}`, `publicTrade.${sym}`, `orderbook.200.${sym}`, `tickers.${sym}`, `allLiquidation.${sym}`] })); $('of-status').textContent = `● Live · Bybit ${sym} perpetual`; };
    ws.onmessage = e => {
      if (S.dead) return;
      S.heard = Date.now();
      let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      const topic = m.topic || '';
      if (!m.data) return;
      if (topic.startsWith('kline')) for (const r of m.data) {
        const x = { t: +r.start, o: +r.open, h: +r.high, l: +r.low, c: +r.close, v: +r.volume }, last = S.k.at(-1);
        if (x.t === last.t) S.k[S.k.length - 1] = x; else if (x.t > last.t) { S.k.push(x); if (S.k.length > 400) S.k.shift(); for (const map of [S.fp, S.big, S.ex]) for (const t of map?.keys() || []) if (t < S.k[0].t) map.delete(t); analyse(); }
      } else if (topic.startsWith('publicTrade')) m.data.forEach(t => trade({ id: t.i, time: t.T, side: t.S, qty: t.v, price: t.p }));
      else if (topic.startsWith('tickers')) Object.assign(S.tk, m.data);
      else if (topic.startsWith('allLiquidation')) { const arr = Array.isArray(m.data) ? m.data : [m.data]; S.liqAll = (S.liqAll || []); for (const x of arr) { const o = { S: x.S, v: +x.v, p: +x.p, T: +x.T || Date.now() }; S.liq.unshift(o); S.liqAll.push(o); } S.liq.length = Math.min(S.liq.length, 6); if (S.liqAll.length > 500) S.liqAll.splice(0, S.liqAll.length - 500); }
      else if (topic.startsWith('orderbook')) {
        for (const [map, rows] of [[bm, m.data.b], [am, m.data.a]]) { if (m.type === 'snapshot') map.clear(); for (const [p, q] of rows) +q ? map.set(p, +q) : map.delete(p); }
        S.bids = [...bm].sort((a, b) => b[0] - a[0]); S.asks = [...am].sort((a, b) => a[0] - b[0]);
      }
      dirty = true;
    };
    ws.onclose = () => { if (S.dead) return; $('of-status').textContent = 'සම්බන්ධතාව බිඳුණා. නැවත සම්බන්ධ වෙමින්…'; S.timers.push(setTimeout(retry, 3000)); };
  }
  const retry = () => !S.dead && load().catch(() => { fail(); setTimeout(retry, 10000); });
  const fail = () => { if (!S.dead) $('of-status').textContent = 'Bybit data ගන්න බැරි වුණා. Internet එක බලන්න, නැත්නම් වෙන coin එකක් තෝරන්න.'; };

  function info() {
    const a = S.a; if (!a) return;
    const recent = S.k.slice(-20).map(S.delta), delta = recent.reduce((s, d) => s + d.v, 0);
    a.price = S.k.at(-1).c; syncTrade(); tradeCard();
    const f = p => p.toFixed(dp(p)), list = l => l.map(v => f(v.p)).join(', ') || '—';
    const side = v => v > 0 ? '<b class="up">ගැනුම්කරුවන්</b>' : '<b class="dn">විකුණුම්කරුවන්</b>';
    const cur = S.fp.get(S.k.at(-1).t);
    const rows = cur ? [...cur.rows].sort((x, y) => y[0] - x[0]).sort((x, y) => (y[1][0] + y[1][1]) - (x[1][0] + x[1][1])).slice(0, 8).sort((x, y) => y[0] - x[0]) : [];
    const bq = S.bids.reduce((s, x) => s + x[1], 0), aq = S.asks.reduce((s, x) => s + x[1], 0), bidPct = bq + aq ? bq / (bq + aq) * 100 : 50;
    const abs = a.marks.filter(m => m.text === 'ABS').at(-1);
    const p = S.plan;
    const dir = p?.d || a.trend || Math.sign(delta) || 1, t = S.tk;
    const checks = [['Trend', a.trend === dir], ['Delta', Math.sign(delta) === dir], ['Momentum', Math.sign(a.mom) === dir], ['VWAP', S.vwap && Math.sign(a.price - S.vwap) === dir], ['Order book', Math.sign(bidPct - 50) === dir]];
    const score = checks.filter(x => x[1]).length;
    $('of-stats').innerHTML = [['Side', p ? (p.d > 0 ? 'LONG' : 'SHORT') : 'WAIT'], ['එකඟතාව', `${score}/5 ${dir > 0 ? '▲' : '▼'}`], ['Funding', t.fundingRate !== undefined && t.fundingRate !== '' ? (+t.fundingRate * 100).toFixed(4) + '%' : '—'], ['Open interest', t.openInterestValue ? '$' + short(+t.openInterestValue) : '—']].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('');
    const sz = sizing(+$('of-bal').value, +$('of-risk').value, p);
    $('of-size').textContent = sz ? `SL වැදුණොත් පාඩුව $${sz.loss.toFixed(2)} · size ${sz.qty.toPrecision(3)} ${sym.replace('USDT', '')} (fees සහිතව)` : 'Setup එකක් නැති නිසා size ගණනය කරන්නේ නැහැ.';
    $('of-info').innerHTML = `
    <section><h3>Score එකට අහුවුණු දේ</h3><p>${checks.map(([n, ok]) => `${ok ? '✅' : '❌'} ${n}`).join(' · ')}</p></section>
    <section><h3>Trade tape</h3>${S.tape.map(x => `<p class="${x.side === 'Buy' ? 'up' : 'dn'}">${x.side} ${short(+x.qty)} @ ${+x.price}</p>`).join('') || '—'}<h3>Liquidations</h3>${S.liq.map(x => `<p class="${x.S === 'Buy' ? 'dn' : 'up'}">${x.S === 'Buy' ? 'Long' : 'Short'} $${short(x.v * x.p)} @ ${+x.p}</p>`).join('') || 'තාම නැහැ'}</section>
    <section><small>Entry / SL / TP ස්වයංක්‍රීය අනුමානයක් පමණයි. මූල්‍ය උපදෙසක් නොවේ.</small></section>
    <section><h3>විශ්ලේෂණ වාර්තාව</h3><ol>
      <li>දත්ත: candles ${S.k.length}, footprint candles ${S.fp.size}</li>
      <li>Support: ${list(a.sup)}<br>Resistance: ${list(a.res)}<br>POC ${f(a.profile.poc)} · VAH ${f(a.profile.vah)} · VAL ${f(a.profile.val)}</li>
      <li>Absorption: ${abs ? f(abs.p) + ' අසල' : 'පේන්නේ නැහැ'} · Exhaustion: ${a.exhaust ? 'volume අඩුවෙමින්' : 'නැහැ'}</li>
      <li>අවසන් candles 20: ${side(delta)} ඉදිරියෙන් (Δ ${short(delta)})${recent.every(d => d.real) ? '' : ' · කොටසක් අනුමානයි'}</li>
      <li>Trend: ${a.trend > 0 ? '<b class="up">Bullish</b>' : a.trend < 0 ? '<b class="dn">Bearish</b>' : 'පැහැදිලි නැහැ'} · Momentum ${a.mom.toFixed(1)} ATR</li></ol></section>
    <section><h3>Footprint · දැන් candle එක</h3><table><tr><th>Sell</th><th>Price</th><th>Buy</th></tr>${rows.map(([pr, [s, b]]) => `<tr><td class="dn ${s > b * 3 ? 'imb' : ''}">${short(s)}</td><td>${pr}</td><td class="up ${b > s * 3 ? 'imb' : ''}">${short(b)}</td></tr>`).join('')}</table><small>කොටු කළේ 3x imbalance. පෙන්වන්නේ volume වැඩිම prices 8.</small></section>
    <section><h3>Order book</h3><div class="ofx-bar"><i style="width:${bidPct}%"></i></div><p><span class="up">Bid ${bidPct.toFixed(0)}% (${short(bq)})</span> · <span class="dn">Ask ${(100 - bidPct).toFixed(0)}% (${short(aq)})</span></p></section>`;
  }

  const pro = mountPro(S, { pair, tf, api, sym: () => sym, chart });
  const adv = mountAdvanced(S, { pair, tf, notify, chart });
  const apply = keys => { for (const k in on) on[k] = keys.includes(k); document.querySelectorAll('[data-layer]').forEach(x => x.setAttribute('aria-pressed', on[x.dataset.layer])); try { localStorage.setItem('of_layers_v3', JSON.stringify(on)); } catch (_) {} countOn(); chart.draw(); };
  const extra = mountExtra(S, { api, sym: () => sym, pair, tf, notify, chart, apply });
  let tick = 0;
  S.timers.push(setInterval(() => {
    $('of-clock').textContent = new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (!S.k.length) return;
    pro(); adv(); extra();
    const last = S.k.at(-1);
    $('of-price').textContent = formatPrice(last.c);
    if (alertAt && S.prev && (S.prev - alertAt) * (last.c - alertAt) <= 0) { navigator.vibrate?.(500); notify(`${pair} price alert ${alertAt}`); tip('🔔 Price එක ' + alertAt.toFixed(dp(alertAt)) + ' වෙත ආවා'); S.alert = alertAt = null; }
    S.prev = last.c;
    if (++tick % 4 === 1 && !S.replaying) info();
    if (dirty || tick % 4 === 1) { chart.draw(); dirty = false; }
  }, 500), setInterval(() => {
    const ws = S.ws; if (!ws || ws.readyState > 1) return;
    if (Date.now() - S.heard > 45000) { ws.onclose = ws.onmessage = null; ws.close(); S.ws = null; retry(); }      // the phone slept or the line died without a close
    else if (ws.readyState === 1) ws.send('{"op":"ping"}');
  }, 20000));
  load().catch(() => { fail(); S.timers.push(setTimeout(retry, 10000)); });
}

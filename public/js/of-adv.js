// Order Flow advanced tools: key levels, liquidation map, session stats, backtest, auto alerts
import { dp, short } from './of-chart.js';
import { mergePOCs } from './of-store.js';
import { detect, makePlan } from './of-detect.js';
import { stackedImbalance, deltaDivergence, cvdState, absorptionTrack, unfinishedAuctions, nakedPOCs, makeWallTracker, cascade } from './of-flow.js';

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };

// ---- Key levels: volume + wick absorption on every loaded candle, plus real tape imbalance
export function keyLevels(k, fp, atr) {
  if (!k || k.length < 20) return [];
  const avg = k.reduce((s, x) => s + x.v, 0) / k.length, out = [];
  for (let i = 8; i < k.length; i++) {
    const x = k[i], range = x.h - x.l || 1, body = Math.abs(x.c - x.o);
    const up = x.h - Math.max(x.o, x.c), dn = Math.min(x.o, x.c) - x.l;
    if (x.v > avg * 1.5 && Math.max(up, dn) / range > 0.45) {
      const d = dn > up ? 1 : -1;
      out.push({ i, t: x.t, d, p: d > 0 ? x.l + dn * 0.3 : x.h - up * 0.3, w: x.v / avg, kind: 'Absorption' });
    } else if (x.v > avg * 2 && body > atr * 1.2) {
      const d = x.c > x.o ? 1 : -1;
      out.push({ i, t: x.t, d, p: d > 0 ? x.o : x.o, w: x.v / avg, kind: 'Imbalance' });
    }
    const f = fp && fp.get(x.t);
    if (f) for (const [p, [s, b]] of f.rows) {
      const tot = s + b; if (tot * +p < 1) continue;
      if (Math.max(s, b) >= 3 * Math.min(s, b) && tot > 0) out.push({ i, t: x.t, d: b > s ? 1 : -1, p: +p, w: 1, kind: 'Tape stack', real: true });
    }
  }
  // merge near levels and drop ones that price has already closed through
  const price = k.at(-1).c, merged = [];
  for (const l of out.sort((a, b) => a.p - b.p)) {
    const m = merged.find(v => v.d === l.d && Math.abs(v.p - l.p) < atr * 0.35);
    if (m) { m.w += l.w; m.n++; m.i = Math.max(m.i, l.i); m.real = m.real || l.real; } else merged.push({ ...l, n: 1 });
  }
  return merged
    .filter(l => !k.slice(l.i + 1).some(x => l.d > 0 ? x.c < l.p - atr * 0.3 : x.c > l.p + atr * 0.3))
    .map(l => ({ ...l, score: l.w * (1 + l.n * 0.3) * (l.real ? 1.3 : 1) / (1 + Math.abs(l.p - price) / atr * 0.15) }))
    .sort((a, b) => b.score - a.score).slice(0, 6);
}

// ---- Liquidation map: realised liquidations bucketed by price + estimated leverage clusters from swing points
export function liqBuckets(liqAll, price, atr) {
  const step = atr * 0.5 || price * 0.001, map = new Map();
  for (const l of liqAll || []) {
    const key = Math.round(l.p / step) * step, e = map.get(key) || { p: key, long: 0, short: 0 };
    l.S === 'Buy' ? e.long += l.v * l.p : e.short += l.v * l.p; map.set(key, e);
  }
  return [...map.values()].sort((a, b) => b.long + b.short - a.long - a.short).slice(0, 8);
}
export function estLiqClusters(k, price) {
  // Where leveraged late entries would be liquidated: swing high/low x common leverage (10x, 25x, 50x). Estimate, not exchange data.
  const hi = Math.max(...k.slice(-80).map(x => x.h)), lo = Math.min(...k.slice(-80).map(x => x.l)), out = [];
  for (const lev of [10, 25, 50]) {
    out.push({ p: hi * (1 - 0.9 / lev * 0.1 + 0.9 / lev), lev, side: 'long', note: `Long ${lev}x (hi)` });
    out.push({ p: lo * (1 + 0.9 / lev * 0.1 - 0.9 / lev), lev, side: 'short', note: `Short ${lev}x (lo)` });
  }
  return out.filter(o => o.side === 'long' ? o.p < price : o.p > price);
}

// ---- Footprint session stats: total delta, buy/sell ratio, POC from the live tape, absorption count
export function sessionStats(S) {
  let buy = 0, sell = 0; const px = new Map();
  for (const [, f] of S.fp) { buy += f.buy; sell += f.sell; for (const [p, [s, b]] of f.rows) px.set(p, (px.get(p) || 0) + s + b); }
  const top = [...px].sort((a, b) => b[1] - a[1])[0];
  return { buy, sell, delta: buy - sell, ratio: buy + sell ? buy / (buy + sell) * 100 : 50, poc: top ? +top[0] : null, bars: S.fp.size };
}

// ---- Backtest of makePlan on the loaded candles (walk forward, closed candles only, same-bar touch of both = loss)
export function backtest(k, step = 1) {
  const res = []; let busy = -1;
  for (let i = 60; i < k.length - 1; i += step) {
    if (i <= busy) continue;
    const a = detect(k.slice(0, i)); if (!a) continue;
    a.price = k[i - 1].c;
    const recent = k.slice(i - 20, i).reduce((s, x) => s + (x.c - x.o) * x.v / ((x.h - x.l) || 1), 0);
    const p = makePlan(a, recent); if (!p) continue;
    let r = null, j = i;
    for (; j < Math.min(k.length, i + 60); j++) {
      const x = k[j];
      if (p.d > 0 ? x.l <= p.sl : x.h >= p.sl) { r = 'loss'; break; }
      if (p.d > 0 ? x.h >= p.tp : x.l <= p.tp) { r = 'win'; break; }
    }
    if (!r) continue;
    busy = j; res.push({ t: k[i].t, d: p.d, r, rr: r === 'win' ? p.rr : -1 });
  }
  const w = res.filter(x => x.r === 'win').length, l = res.length - w, net = res.reduce((s, x) => s + x.rr, 0);
  let peak = 0, run = 0, dd = 0; for (const x of res) { run += x.rr; peak = Math.max(peak, run); dd = Math.max(dd, peak - run); }
  return { n: res.length, w, l, rate: res.length ? w / res.length * 100 : 0, net, dd, exp: res.length ? net / res.length : 0 };
}

// ---- Position sizing with fees / leverage guard
export function sizing(bal, riskPct, plan, feePct = 0.055) {
  if (!plan) return null;
  const risk = bal * riskPct / 100, dist = Math.abs(plan.entry - plan.sl);
  if (!(dist > 0)) return null;
  const fee = plan.entry * feePct / 100 * 2, qty = risk / (dist + fee), notional = qty * plan.entry;
  return { qty, notional, lev: bal > 0 ? notional / bal : 0, loss: risk, fee: qty * fee };
}

// ---- Alert rules (stored on this device, fire while the page is open)
export function mountAdvanced(S, { pair, tf, notify, chart }) {
  const rules = load('of_rules', { delta: true, absorb: true, liq: true, keyTouch: true });
  const fired = new Set();
  let keys = [], n = 0, bt = null, btBusy = false, flow = { stack: [], div: null, cvd: null, abs: [], unf: [], npoc: [], walls: [], casc: null };
  const wt = makeWallTracker(), saved = load('of_flow_' + pair + '_' + tf, null);
  let pocStore = saved;
  const once = (id, text) => { if (fired.has(id)) return; fired.add(id); if (fired.size > 300) fired.delete(fired.values().next().value); notify(`${pair} ${tf} ${text}`); };

  S.overlayAdv = (c, { X, Y, pw, ph, start, end, bw }) => {
    if (!S.on.signals) return;
    for (const l of keys) {
      const y = Y(l.p); if (y < 0 || y > ph) continue;
      const col = l.d > 0 ? '#1fc7a0' : '#f23f68', x = Math.max(0, X(l.i));
      c.fillStyle = col + (l.real ? '30' : '18'); c.fillRect(x, y - 3, pw - x, 6);
      c.strokeStyle = col; c.setLineDash(l.real ? [] : [5, 4]); c.beginPath(); c.moveTo(x, y); c.lineTo(pw, y); c.stroke(); c.setLineDash([]);
      c.fillStyle = col; c.fillText(`${l.kind}${l.real ? '' : ' (est)'} ×${l.n}`, pw - 118, y - 4);
    }
    const tAt = i => S.k[i] && S.k[i].t;
    for (const s of flow.stack) {                                   // stacked imbalance zones on the bar they formed
      if (s.i < start || s.i >= end) continue;
      const col = s.d > 0 ? '#1fc7a0' : '#f23f68';
      c.fillStyle = col + '55'; c.fillRect(X(s.i) - bw / 2, Y(s.hi), bw, Math.max(2, Y(s.lo) - Y(s.hi)));
      c.fillStyle = col; c.fillText(`${s.n}x`, X(s.i) - 6, Y(s.hi) - 3);
    }
    for (const a of flow.abs) { const y = Y(a.p); if (y < 0 || y > ph || a.i < start - 40) continue; const col = a.d > 0 ? '#1fc7a0' : '#f23f68'; c.strokeStyle = '#f5b642'; c.beginPath(); c.arc(X(a.i), y, 7, 0, 7); c.stroke(); c.fillStyle = '#f5b642'; c.fillText(a.state === 'confirmed' ? 'ABS ✓' : 'ABS ?', X(a.i) - 12, y + (a.d > 0 ? 20 : -10)); }
    for (const u of flow.unf) { const y = Y(u.p); if (y < 0 || y > ph) continue; c.strokeStyle = '#c58bff'; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(X(u.i), y); c.lineTo(pw, y); c.stroke(); c.setLineDash([]); c.fillStyle = '#c58bff'; c.fillText(u.text, pw - 80, y - 3); }
    for (const q of flow.npoc) { const y = Y(q.p), i = S.k.findIndex(x => x.t === q.t), x0 = i < 0 ? 0 : Math.max(0, X(i)); if (y < 0 || y > ph) continue; c.strokeStyle = '#f5b642'; c.beginPath(); c.moveTo(x0, y); c.lineTo(pw, y); c.stroke(); c.fillStyle = '#f5b642'; c.fillText('nPOC', pw - 36, y - 3); }
    if (flow.div && flow.div.i >= start && flow.div.i < end) { const d = flow.div; c.fillStyle = '#f5b642'; c.fillText(d.text, X(d.i) - 24, Y(d.p) + (d.d > 0 ? 24 : -14)); }
    for (const w of flow.walls) { const y = Y(w.p); if (y < 0 || y > ph) continue; c.fillStyle = w.spoof ? '#9aa7bd55' : w.real ? '#7fd4ffaa' : '#7fd4ff44'; c.fillRect(pw - 10, y - 2, 10, 4); }
    const lq = S.liqAll || [];
    for (const l of lq) {
      const y = Y(l.p); if (y < 0 || y > ph || l.T < S.k[start]?.t) continue;
      const i = S.k.findIndex(x => x.t > l.T), xi = X(i < 0 ? S.k.length - 1 : Math.max(0, i - 1)), r = 3 + Math.min(9, Math.sqrt(l.v * l.p / (S.bigMin || 20000)) * 2);
      c.fillStyle = l.S === 'Buy' ? '#f23f68cc' : '#1fc7a0cc'; c.beginPath(); c.moveTo(xi, y - r); c.lineTo(xi + r, y); c.lineTo(xi, y + r); c.lineTo(xi - r, y); c.closePath(); c.fill();
    }
  };

  function rulesCheck() {
    const k = S.k, a = S.a; if (!k.length || !a || S.replaying) return;
    const t = k.at(-1).t, price = k.at(-1).c, st = sessionStats(S);
    const d3 = k.slice(-3).map(x => S.delta(x));
    if (rules.delta && d3.every(d => d.real) && d3.every(d => d.v > 0) && d3[2].v < d3[1].v && d3[1].v < d3[0].v && a.exhaust) once(`dx${t}`, 'Buy delta weakening (exhaustion)');
    if (rules.delta && d3.every(d => d.real) && d3.every(d => d.v < 0) && Math.abs(d3[2].v) < Math.abs(d3[1].v) && Math.abs(d3[1].v) < Math.abs(d3[0].v) && a.exhaust) once(`dy${t}`, 'Sell delta weakening (exhaustion)');
    const ab = a.marks.filter(m => m.text === 'ABS').at(-1);
    if (rules.absorb && ab && Math.abs(ab.p - price) < a.atr * 0.4 && k.length - 1 - ab.i < 3) once(`ab${ab.i}`, `Absorption ${ab.d > 0 ? 'support' : 'resistance'} near ${ab.p.toFixed(dp(ab.p))}`);
    const lq = S.liqAll || [], recent = lq.filter(l => Date.now() - l.T < 60e3).reduce((s, l) => s + l.v * l.p, 0);
    if (rules.liq && recent > (S.bigMin || 20000) * 10) once(`lq${Math.floor(Date.now() / 60e3)}`, `Liquidation burst $${short(recent)} in 1 min`);
    if (rules.keyTouch) for (const l of keys.slice(0, 3)) if (Math.abs(l.p - price) < a.atr * 0.15) once(`kt${Math.round(l.p)}${t}`, `Price at ${l.kind} ${l.p.toFixed(dp(l.p))}`);
  }

  async function runBacktest() {
    if (btBusy) return; btBusy = true; bt = null; paint();
    await new Promise(r => setTimeout(r, 30));
    try { bt = backtest(S.k.slice(0, -1)); } catch (_) { bt = { n: 0, err: true }; }
    btBusy = false; paint();
  }

  const host = () => document.getElementById('of-adv');
  function paint() {
    const el = host(); if (!el || !S.a) return;
    const a = S.a, st = sessionStats(S), f = p => p.toFixed(dp(p)), lb = liqBuckets(S.liqAll, a.price, a.atr), est = estLiqClusters(S.k, a.price).slice(0, 4);
    const bal = +document.getElementById('of-bal')?.value || 0, rk = +document.getElementById('of-risk')?.value || 0, sz = sizing(bal, rk, S.plan);
    el.innerHTML = `
    <section><h3>Order flow signals</h3>
      <p>${flow.cvd ? `<b class="${flow.cvd.agree ? (flow.cvd.cvd > 0 ? 'up' : 'dn') : ''}">${flow.cvd.text}</b>${flow.cvd.accel ? ' · accelerating' : ''}` : 'CVD: data මදි'}</p>
      <p>Stacked imbalance (අවසන් 40 candles): ${flow.stack.length ? flow.stack.slice(-3).map(s => `<span class="${s.d > 0 ? 'up' : 'dn'}">${s.n}x ${s.d > 0 ? 'buy' : 'sell'} ${f(s.lo)}–${f(s.hi)}</span>`).join(' · ') : '—'}</p>
      <p>Delta divergence: ${flow.div ? `<b>${flow.div.text}</b> @ ${f(flow.div.p)}` : '—'}</p>
      <p>Absorption: ${flow.abs.length ? flow.abs.map(x => `${x.d > 0 ? 'support' : 'resistance'} ${f(x.p)} (${x.state})`).join(' · ') : '—'}</p>
      <p>Unfinished auction: ${flow.unf.length ? flow.unf.map(u => `${u.text} ${f(u.p)}`).join(' · ') : '—'}</p>
      <p>Naked POC: ${flow.npoc.length ? flow.npoc.map(q => f(q.p)).join(' · ') : '—'}</p>
      <p>Order book walls: ${flow.walls.filter(w => w.real).length} real · ${flow.walls.filter(w => w.spoof).length} spoof-like</p>
      <p>${flow.casc ? `<b class="dn">⚠ Liquidation cascade ${flow.casc.side} · ${flow.casc.n} · $${short(flow.casc.usd)}</b>` : 'Liquidation cascade: නැහැ'}</p>
      <small>Tape තියෙන්නේ page එක open තියෙන වෙලාවේ + Bybit recent trades 1000 ක් පමණයි. nPOC ඒ candles වලට පමණයි.</small></section>
    <section><h3>Key levels</h3>${keys.length ? keys.map(l => `<p class="${l.d > 0 ? 'up' : 'dn'}">${l.d > 0 ? '▲ Support' : '▼ Resistance'} ${f(l.p)} · ${l.kind}${l.real ? '' : ' (est)'} · ×${l.n}</p>`).join('') : '<p>තාම පැහැදිලි level නැහැ.</p>'}</section>
    <section><h3>Session tape (page open කළ දා සිට)</h3><p>Buy ${short(st.buy)} · Sell ${short(st.sell)} · Δ <b class="${st.delta >= 0 ? 'up' : 'dn'}">${short(st.delta)}</b></p><div class="ofx-bar"><i style="width:${st.ratio}%"></i></div><p>${st.poc ? 'Tape POC ' + f(st.poc) + ' · ' : ''}candles ${st.bars}</p></section>
    <section><h3>Liquidation map</h3>${lb.length ? lb.map(b => `<p>${f(b.p)} · <span class="dn">Long $${short(b.long)}</span> · <span class="up">Short $${short(b.short)}</span></p>`).join('') : '<p>Realised liquidation තාම නැහැ.</p>'}<p><small>Estimated leverage clusters (swing x 10/25/50x, exchange data නොවේ): ${est.map(e => `${e.note} ${f(e.p)}`).join(' · ') || '—'}</small></p></section>
    <section><h3>Backtest (මේ chart එකේ candles ${S.k.length})</h3><p><button data-adv="bt">${btBusy ? 'ගණනය වෙමින්…' : 'Run backtest'}</button></p>${bt ? (bt.err ? '<p>Backtest එක අසාර්ථකයි.</p>' : bt.n ? `<p>Trades ${bt.n} · ජය ${bt.w} · පරාජය ${bt.l} · win ${bt.rate.toFixed(0)}% · Net ${bt.net.toFixed(1)}R · Max DD ${bt.dd.toFixed(1)}R · Expectancy ${bt.exp.toFixed(2)}R</p>` : '<p>Trades හමු වුණේ නැහැ.</p>') : ''}<small>Fees, slippage ගණන් ගෙන නැහැ. අතීතය අනාගතය ඒකාන්ත නැහැ.</small></section>
    <section><h3>Position size (fees සහිතව)</h3><p>${sz ? `Qty ${sz.qty.toPrecision(3)} · Notional $${sz.notional.toFixed(2)} · Leverage ~${sz.lev.toFixed(1)}x · Fees ~$${sz.fee.toFixed(2)}${sz.lev > 20 ? ' <b class="dn">⚠ අධික leverage</b>' : ''}` : 'Setup නැහැ.'}</p></section>
    <section><h3>Alert rules</h3><div class="ofx-chips">${[['delta', 'Delta exhaustion'], ['absorb', 'Absorption'], ['liq', 'Liquidation burst'], ['keyTouch', 'Key level touch']].map(([k, v]) => `<button data-rule="${k}" aria-pressed="${!!rules[k]}">${v}</button>`).join('')}</div></section>`;
  }

  const onClick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.adv === 'bt') runBacktest();
    if (b.dataset.rule) { rules[b.dataset.rule] = !rules[b.dataset.rule]; save('of_rules', rules); b.setAttribute('aria-pressed', rules[b.dataset.rule]); }
  };
  host()?.addEventListener('click', onClick);

  return () => {
    if (!S.a || !S.k.length) return;
    n++;
    if (n % 4 === 1) {
      keys = keyLevels(S.k.slice(0, -1), S.fp, S.a.atr); S.keys = keys;
      const full = new Map([...S.fp].filter(([t]) => S.isReal(t))), closed = S.k.slice(0, -1), real = S.k.filter(x => S.fp.has(x.t)), avgV = S.k.reduce((s, x) => s + x.v, 0) / S.k.length;
      flow.stack = []; closed.forEach((x, i) => { if (i < closed.length - 40) return; for (const s of stackedImbalance(full.get(x.t))) flow.stack.push({ ...s, i }); });
      flow.div = deltaDivergence(S.k, S.delta); flow.cvd = cvdState(S.k, S.delta);
      flow.abs = absorptionTrack(S.k, S.delta, avgV, S.a.atr); flow.unf = unfinishedAuctions(S.k, full, S.a.atr);
      const fresh = nakedPOCs(S.k, full, S.a.atr).map(q => ({ ...q, t: S.k[q.i].t }));
      flow.npoc = mergePOCs(pocStore, fresh, S.k, S.ms); pocStore = { npoc: flow.npoc, seen: S.k.at(-1).t }; save('of_flow_' + pair + '_' + tf, pocStore);
      flow.walls = wt.update([...S.bids, ...S.asks].map(([p, q]) => [+p, q]), Date.now(), S.a.price, S.a.atr);
      flow.casc = cascade(S.liqAll, Date.now(), (S.bigMin || 20000) * 8);
      S.flow = flow; rulesCheck();
      if (flow.casc) once(`cs${Math.floor(Date.now() / 30e3)}`, `Liquidation cascade: ${flow.casc.n} ${flow.casc.side}s, $${short(flow.casc.usd)} in 30s`);
      if (flow.div) once(`dv${flow.div.i}${S.k[flow.div.i]?.t}`, flow.div.text + ' at ' + flow.div.p.toFixed(dp(flow.div.p)));
    }
    if (n % 8 === 1) paint();
  };
}

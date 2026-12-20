// Independent verification of an AI trade plan (v2.51.0).
// The model writes the plan AND says which evidence groups agree with it. A model can be over-confident, so the grade must not rest on
// its own claims. This file re-reads the SAME market data the model received and computes, with plain rules, what each evidence group
// really says (structure, location, liquidity, order flow, derivatives) and whether the plan's stop / targets sit in sensible places.
// It never changes Entry / SL / TP. It caps the grade, adds warnings, and shows the person a ✓ / ✗ list that code produced.
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const sgn = (x, th) => (finite(x) && Math.abs(x) >= th ? Math.sign(x) : 0);
const ORDER = { A: 0, B: 1, C: 2 };
const worse = (a, b) => (ORDER[a] > ORDER[b] ? a : b);
const STANCE = { 1: 'bull', '-1': 'bear', 0: 'neutral' };

const GROUP_LABEL = {
  structure: 'Trend structure', levels: 'Price location', liquidity: 'Liquidity sweep', orderflow: 'Order flow', derivatives: 'Futures crowd'
};

function structureGroup(f) {
  const tfs = f.tfs || [];
  const w = [1.5, 1, 0.5];
  let score = 0, have = 0;
  const notes = [];
  tfs.forEach((tf, i) => {
    const t = f.trend && f.trend[tf];
    if (!t) return;
    have++;
    const st = /^uptrend/.test(t.structure) ? 1 : (/^downtrend/.test(t.structure) ? -1 : 0);
    const ema = t.emaStack === 'bullish' ? 1 : (t.emaStack === 'bearish' ? -1 : 0);
    score += (w[i] || 0.5) * (st + ema) / 2;
    if (i < 2) notes.push(`${tf} ${t.structure}, EMA ${t.emaStack}`);
  });
  if (!have) return { id: 'structure', stance: null, note: 'trend data unavailable' };
  return { id: 'structure', stance: sgn(score, 1), note: notes.join(' · ') };
}

function locationGroup(f) {
  const tf = (f.tfs || [])[1];
  const t = f.trend && f.trend[tf];
  if (!t || !finite(t.rangePosPct)) return { id: 'levels', stance: null, note: 'range position unavailable' };
  const pos = t.rangePosPct;
  const stance = pos <= 30 ? 1 : (pos >= 70 ? -1 : 0);
  return { id: 'levels', stance, note: `price at ${pos}% of the ${tf} 50-candle range (${pos <= 30 ? 'discount' : (pos >= 70 ? 'premium' : 'middle')})` };
}

function liquidityGroup(f) {
  const best = [];
  for (const tf of (f.tfs || []).slice(0, 2)) {
    for (const s of (f.sweeps && f.sweeps[tf]) || []) if (finite(s.age) && s.age <= 8) best.push({ tf, ...s });
  }
  if (!best.length) return { id: 'liquidity', stance: 0, note: 'no sweep in the last 8 candles' };
  best.sort((a, b) => a.age - b.age);
  const s = best[0];
  const bull = /^lows swept/.test(s.side);
  return { id: 'liquidity', stance: bull ? 1 : -1, note: `${s.tf}: ${bull ? 'sell-side' : 'buy-side'} liquidity swept ${s.age} candle(s) ago` };
}

function flowGroup(f) {
  let score = 0, any = false;
  const notes = [];
  const tfs = f.tfs || [];
  [[tfs[1], 1], [tfs[2], 0.5]].forEach(([tf, w]) => {
    const x = f.flow && f.flow[tf];
    if (!x) return;
    any = true;
    score += w * sgn(x.deltaPct5, 8);
    score += w * (x.cvdTrend === 'rising' ? 0.5 : (x.cvdTrend === 'falling' ? -0.5 : 0));
    if (/^bullish/.test(x.divergence || '')) score += w * 1;
    else if (/^bearish/.test(x.divergence || '')) score -= w * 1;
    if (w === 1) notes.push(`${tf} delta ${x.deltaPct5}% · CVD ${x.cvdTrend}${x.divergence && x.divergence !== 'none' ? ' · ' + x.divergence.split(' ')[0] + ' divergence' : ''}`);
  });
  const lf = f.liveFlow;
  if (lf) {
    any = true;
    score += sgn(lf.deltaPctWindow, 6) + 0.5 * sgn(lf.deltaPctLast60s, 10);
    score += lf.bigPrintsRead === 'big buyers' ? 0.5 : (lf.bigPrintsRead === 'big sellers' ? -0.5 : 0);
    notes.push(`live prints delta ${lf.deltaPctWindow}%`);
  }
  if (!any) return { id: 'orderflow', stance: null, note: 'order-flow data unavailable' };
  return { id: 'orderflow', stance: sgn(score, 1.2), note: notes.join(' · ') };
}

function derivGroup(f) {
  const d = f.derivs;
  if (!d) return { id: 'derivatives', stance: null, note: 'futures data unavailable' };
  let score = 0;
  const notes = [];
  if (finite(d.fundingPct)) { score += d.fundingPct > 0.05 ? -1 : (d.fundingPct < -0.05 ? 1 : 0); notes.push(`funding ${d.fundingPct}%`); }
  if (d.oiRead4h) { score += /new longs/.test(d.oiRead4h) ? 0.5 : (/new shorts/.test(d.oiRead4h) ? -0.5 : 0); notes.push(d.oiRead4h); }
  if (finite(d.accountsLongShortRatio)) { score += d.accountsLongShortRatio >= 2.2 ? -0.75 : (d.accountsLongShortRatio <= 0.8 ? 0.75 : 0); notes.push(`L/S ${d.accountsLongShortRatio}`); }
  if (finite(d.takerBuySellRatio6h)) score += d.takerBuySellRatio6h > 1.08 ? 0.5 : (d.takerBuySellRatio6h < 0.92 ? -0.5 : 0);
  return { id: 'derivatives', stance: sgn(score, 0.75), note: notes.join(' · ') || 'no clear reading' };
}

const STRONG_LEVEL = /POC|VAH|VAL|VWAP|wall/i;

function levelChecks(d, level, levels, atrM, price) {
  const warnings = [], flags = { slPool: null, tpBlock: null };
  if (!atrM || !Array.isArray(levels)) return { warnings, flags };
  const { entry, sl, tp1 } = level;
  const pools = levels.filter((l) => l.liq && (d > 0 ? l.price < entry : l.price > entry));
  for (const p of pools) {
    const beyond = d > 0 ? sl - p.price : p.price - sl;            // > 0: the pool is further out than the stop
    const inside = d > 0 ? p.price - sl : sl - p.price;            // > 0: the stop is further out than the pool
    if (inside > 0 && inside < 0.08 * atrM && !flags.slPool) {
      flags.slPool = { id: p.id, kind: p.kind, type: 'tight' };
      warnings.push(`Stop is only ${(inside / atrM).toFixed(2)} ATR beyond liquidity ${p.id} (${p.kind}); a stop hunt can reach it.`);
    } else if (beyond > 0 && beyond <= 0.6 * atrM && !flags.slPool) {
      flags.slPool = { id: p.id, kind: p.kind, type: 'beyond' };
      warnings.push(`Liquidity ${p.id} (${p.kind}) lies ${(beyond / atrM).toFixed(2)} ATR beyond the stop: a sweep of it would hit the stop first.`);
    }
  }
  const block = levels
    // only levels the move still has to get through: beyond BOTH the entry and the current price (a support level under the price is not in the way of a long)
    .filter((l) => (l.liq || STRONG_LEVEL.test(l.kind)) && (d > 0
      ? (l.price > Math.max(entry, finite(price) ? price : entry) + 0.1 * atrM && l.price < tp1 - 0.1 * atrM)
      : (l.price < Math.min(entry, finite(price) ? price : entry) - 0.1 * atrM && l.price > tp1 + 0.1 * atrM)))
    .sort((a, b) => Math.abs(a.price - entry) - Math.abs(b.price - entry))[0];
  if (block) {
    flags.tpBlock = { id: block.id, kind: block.kind };
    warnings.push(`Level ${block.id} (${block.kind}) sits between the entry and TP1; price may stall there.`);
  }
  return { warnings, flags };
}

// event: { name, minutes } minutes = event time - now (negative after the event) or null.
function eventCap(event) {
  if (!event || !event.name || !finite(event.minutes)) return null;
  if (event.minutes >= -120 && event.minutes <= 120) return { cap: 'C', text: `${event.name} is within 2 hours: price can jump either way. Skip or size very small.` };
  if (event.minutes > 120 && event.minutes <= 720) return { cap: 'B', text: `${event.name} in about ${Math.round(event.minutes / 60)} h: close the trade before it or reduce size.` };
  return null;
}

// claimed: the model's own factors [{group, stance}] -> list of disagreements with the computed stance
function disagreements(claimed, groups) {
  const out = [];
  for (const c of claimed || []) {
    const g = groups.find((x) => x.id === c.group);
    if (!g || g.stance == null || c.stance === 'neutral' || g.stance === 'neutral') continue;
    if (c.stance !== g.stance) out.push(`The AI called ${GROUP_LABEL[c.group] || c.group} "${c.stance}", the data reads "${g.stance}".`);
  }
  return out;
}

// d: +1 long / -1 short. level: validated { entry, sl, tp1, ... }. facts: see buildDossier. quality: { futures, liveFlow, orderBook }.
function verifyPlan({ action, level, facts, levels, atrM, price = null, event = null, quality = {}, claimed = [] }) {
  const d = action === 'LONG' ? 1 : (action === 'SHORT' ? -1 : 0);
  const raw = [structureGroup(facts), locationGroup(facts), liquidityGroup(facts), flowGroup(facts), derivGroup(facts)];
  const groups = raw.map((g) => {
    const stanceTxt = g.stance == null ? 'na' : STANCE[g.stance];
    const state = g.stance == null ? 'na' : (g.stance === 0 || !d ? 'neutral' : (g.stance === d ? 'ok' : 'against'));
    return { id: g.id, label: GROUP_LABEL[g.id], stance: stanceTxt, state, note: g.note };
  });
  const aligned = groups.filter((g) => g.state === 'ok').length;
  const against = groups.filter((g) => g.state === 'against').length;
  const available = groups.filter((g) => g.state !== 'na').length;
  const warnings = [];
  let cap = 'C';
  if (aligned >= 4 && against === 0) cap = 'A'; else if (aligned >= 3 && against <= 1) cap = 'B';
  if (available < 3) { cap = worse(cap, 'B'); warnings.push('Less than 3 evidence groups could be checked (data missing).'); }
  const byId = (id) => groups.find((g) => g.id === id);
  const structureAgainst = byId('structure').state === 'against';
  const counterTrend = structureAgainst;
  if (counterTrend) {
    const confirmed = byId('liquidity').state === 'ok' || byId('orderflow').state === 'ok';
    cap = worse(cap, confirmed ? 'B' : 'C');
    warnings.push(confirmed ? 'Counter-trend plan: it has a sweep or order-flow confirmation, but it fights the higher-timeframe structure.' : 'Counter-trend plan with no sweep or order-flow confirmation.');
  }
  let lc = { warnings: [], flags: { slPool: null, tpBlock: null } };
  if (d && level) lc = levelChecks(d, level, levels, atrM, price);
  if (lc.warnings.length) { cap = worse(cap, 'B'); warnings.push(...lc.warnings); }
  const ev = d ? eventCap(event) : null;
  if (ev) { cap = worse(cap, ev.cap); warnings.push(ev.text); }
  const missing = ['futures', 'liveFlow', 'orderBook'].filter((k) => quality[k] === false);
  if (missing.length >= 2) { cap = worse(cap, 'B'); warnings.push(`Data not reachable: ${missing.join(', ')}. The plan rests on candles and levels only.`); }
  const mismatch = disagreements(claimed, groups);
  if (mismatch.length) warnings.push(...mismatch);
  return { groups, aligned, against, available, cap, counterTrend, flags: { ...lc.flags, event: !!ev, dataThin: missing.length >= 2 }, warnings };
}

module.exports = { verifyPlan, structureGroup, locationGroup, liquidityGroup, flowGroup, derivGroup, levelChecks, eventCap, disagreements, GROUP_LABEL, worse };

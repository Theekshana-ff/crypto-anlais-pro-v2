// AI trade plan helpers for the AI Analyst page (v2.47.0).
// The AI itself writes Entry / SL / TP1-3 on the server from raw market data (key levels, liquidity, order flow,
// futures data, order book, news). This file only holds the style presets and the text helpers; no analysis engine runs here.
export const PLAN_PRESETS = {
  Scalp: ['1H', '15m', '5m'],
  Day: ['4H', '1H', '15m'],
  Swing: ['1D', '4H', '1H']
};

export function fmtPrice(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1000) return v.toFixed(2);
  if (a >= 1) return v.toFixed(4);
  if (a > 0 && a < 1e-6) return v.toFixed(12).replace(/0+$/, '');      // never 4.2e-7
  return Number(v.toPrecision(5)).toString();
}

const ORDER_LABEL = { market: 'market order', limit: 'limit order', stop: 'stop (breakout) order' };
export const orderLabel = (t) => ORDER_LABEL[t] || '';

// The 10,000 replays, in words. "even" = the share of finished trades that must be TP1 just to pay the losses and the fees.
export function replayVerdict(s) {
  if (!s) return null;
  if (!s.filled || s.fillPct < 5) return { cls: 'down', text: 'Entry එකට price එක එන්නේ කලාතුරකින්. මේ order එක fill නොවී යන්න ඉඩ වැඩියි.' };
  const closed = s.tp1Pct + s.slPct;
  if (closed < 50) return { cls: '', text: 'Replay වලින් වැඩි හරියක TP1 හරි SL හරි වැදුණේ නැහැ. මේ කාලයට targets දුර වැඩියි.' };
  const gap = s.tp1Pct / closed * 100 - s.needPct;
  if (gap < -5) return { cls: 'down', skip: true, text: 'Fees එක්ක බැලුවම replay වල පාඩුයි. මේ trade එක අතහරින එක හොඳයි.' };
  if (gap <= 5) return { cls: '', text: 'කාසියක් උඩ දානවා වගේ: ලාභයත් පාඩුවත් ළඟින් ළඟ. වාසියක් පේන්නේ නැහැ.' };
  return { cls: 'up', text: 'Replay වල TP1 පැත්තට ටිකක් බරයි. ඒත් මේක ලාභ සහතිකයක් නෙවෙයි.' };
}

export function planText(pair, tfs, r) {
  const p = r && r.plan;
  if (!p) return `${pair}: no plan.`;
  const lines = [`${pair} · ${(tfs || []).join('/')} · ${p.action}${p.grade && p.grade !== '-' ? ' · Grade ' + p.grade : ''}`];
  if (p.action !== 'WAIT' && p.entry != null) {
    lines.push(`${p.direction === 'long' ? 'Long' : 'Short'}${p.orderType ? ' (' + orderLabel(p.orderType) + ')' : ''}`);
    lines.push(`Entry: ${fmtPrice(p.entry)}`);
    lines.push(`SL: ${fmtPrice(p.sl)}`);
    lines.push(`TP1: ${fmtPrice(p.tp1)}`);
    if (p.tp2 != null) lines.push(`TP2: ${fmtPrice(p.tp2)}`);
    if (p.tp3 != null) lines.push(`TP3: ${fmtPrice(p.tp3)}`);
    if (typeof p.netRR === 'number') lines.push(`R:R after fees: 1:${p.netRR.toFixed(1)}`);
    if ((replayVerdict(r.replay) || {}).skip) lines.push('⛔ Do not take this trade: it loses in the replays after fees.');
    if (r.replay && r.replay.filled) lines.push(`10,000 replays: TP1 first ${r.replay.tp1Pct}% · SL first ${r.replay.slPct}% · neither ${r.replay.openPct}%`);
    if (p.invalidation) lines.push(`Cancels: ${p.invalidation}`);
  } else {
    lines.push('WAIT: no valid Entry/SL/TP right now.');
    if (p.watch) lines.push(`Wait for: ${p.watch}`);
  }
  lines.push('AI-generated plan from CryptoAnlais Pro. Not financial advice.');
  return lines.join('\n');
}

// Whole-card age helper: a plan is a snapshot, so the page tells the user when it is old.
export function planAgeMin(r, now = Date.now()) {
  return r && Number.isFinite(r.at) ? Math.max(0, Math.round((now - r.at) / 60000)) : 0;
}

// ---------------------------------------------------------------- v2.51.0: live status, history and outcome check of AI plans
const dirSign = (p) => (p && (p.direction === 'long' || p.action === 'LONG') ? 1 : -1);

// Where the live price stands against a plan that was calculated earlier. Pure: price in, text out.
export function planStatus(plan, price, { ageMin = 0, validForMin = null } = {}) {
  if (!plan || plan.action === 'WAIT' || !(plan.entry > 0) || !(plan.sl > 0)) return null;
  if (!Number.isFinite(price) || !(price > 0)) return { id: 'noprice', cls: '', text: 'Live price නෑ.' };
  const d = dirSign(plan), risk = Math.abs(plan.entry - plan.sl) || 1e-12;
  const pr = ((price - plan.entry) * d) / risk;                    // distance from the entry in R, + = profit side
  if (validForMin && ageMin >= validForMin) return { id: 'expired', cls: 'down', text: `Plan කල් ඉකුත් වුණා (විනාඩි ${ageMin}ක් පරණයි). නැවත calculate කරන්න.`, pr };
  if ((price - plan.sl) * d <= 0) return { id: 'invalid', cls: 'down', text: 'Price එක SL එක පසු කළා — plan එක අවලංගුයි. ඇතුල් වෙන්න එපා.', pr };
  if ((price - plan.tp1) * d >= 0) return { id: 'done', cls: 'down', text: 'Price දැනටමත් TP1 ළඟ — plan එකේ move එක ඉවරයි. දැන් ඇතුල් වෙන්න එපා.', pr };
  const t = plan.orderType || 'market';
  if (t === 'limit') {
    if (pr > 0.5) return { id: 'away', cls: 'down', text: `Price එක Entry එකෙන් ${pr.toFixed(1)}R ඈතට ගියා. Limit එක fill වෙන්නේ නෑ — chase කරන්න එපා.`, pr };
    if (pr > 0) return { id: 'wait', cls: '', text: `Limit Entry එකට බලාපොරොත්තුවෙන් (price තව ${(pr).toFixed(2)}R දුරින්).`, pr };
    return { id: 'zone', cls: 'up', text: 'Price Entry level එක ළඟ / පසු කළා. SL එකට ඉහළින් (long) / පහළින් (short) තියෙන තාක් plan එක වලංගුයි.', pr };
  }
  if (t === 'stop') {
    if (pr < 0) return { id: 'wait', cls: '', text: `Breakout Entry එකට බලාපොරොත්තුවෙන් (${(-pr).toFixed(2)}R දුරින්).`, pr };
    if (pr <= 0.5) return { id: 'zone', cls: 'up', text: 'Breakout trigger වුණා — Entry zone එකේ.', pr };
    return { id: 'away', cls: 'down', text: `Trigger වී ${pr.toFixed(1)}R ඈතට ගියා — chase කරන්න එපා.`, pr };
  }
  if (pr > 0.5) return { id: 'away', cls: 'down', text: `Price එක Entry එකෙන් ${pr.toFixed(1)}R ඈතට ගියා — late, chase කරන්න එපා.`, pr };
  if (pr < -0.25) return { id: 'wait', cls: '', text: `Price එක Entry එකෙන් SL පැත්තට ${(-pr).toFixed(2)}R ගිහින් — නැවත පරීක්ෂා කරන්න.`, pr };
  return { id: 'zone', cls: 'up', text: 'Price Entry එක ළඟයි.', pr };
}

const LS_HIST = 'ca_ai_hist_v1';
export function loadPlanHistory() {
  try {
    const j = JSON.parse(localStorage.getItem(LS_HIST) || '[]');
    return Array.isArray(j) ? j.filter((x) => x && typeof x.id === 'string' && Number.isFinite(x.entry) && Number.isFinite(x.sl) && Number.isFinite(x.tp1) && Number.isFinite(x.at)).slice(-30) : [];
  } catch (_) { return []; }
}
export function savePlanHistory(list) { try { localStorage.setItem(LS_HIST, JSON.stringify(list.slice(-30))); } catch (_) { /* storage blocked */ } }
export function planRecord(pair, preset, r) {
  const p = r && r.plan;
  if (!p || (p.action !== 'LONG' && p.action !== 'SHORT') || !Number.isFinite(p.entry)) return null;
  return { id: `${pair}-${r.at}`, pair, preset, at: r.at, action: p.action, orderType: p.orderType || 'market', entry: p.entry, sl: p.sl, tp1: p.tp1, tp2: p.tp2 ?? null, tp3: p.tp3 ?? null, grade: p.grade, validForMin: p.validForMin || 180, result: null };
}

// Replay the candles that came AFTER the plan. Conservative rules: SL and a target in the same candle = SL; the candle that
// fills a limit / stop order cannot also score a target. candles: [{ time (open ms), high, low }] ascending.
// Returns { state: pending | missed | open | SL | TP1 | TP2 | TP3, r (gross R) }.
export function evaluatePlanOutcome(rec, candles, now = Date.now()) {
  const d = rec.action === 'LONG' ? 1 : -1, risk = Math.abs(rec.entry - rec.sl) || 1e-12;
  const expiry = rec.at + (rec.validForMin || 180) * 60000;
  const R = (t) => Math.abs(t - rec.entry) / risk;
  const hi = (c) => (d > 0 ? c.high : -c.low);          // work in "long" terms
  const lo = (c) => (d > 0 ? c.low : -c.high);
  const E = d * rec.entry, S = d * rec.sl, T1 = d * rec.tp1, T2 = rec.tp2 != null ? d * rec.tp2 : null, T3 = rec.tp3 != null ? d * rec.tp3 : null;
  const list = (candles || []).filter((c) => c && Number.isFinite(c.time) && Number.isFinite(c.high) && Number.isFinite(c.low) && c.time >= rec.at).sort((a, b) => a.time - b.time);
  let filled = rec.orderType === 'market';
  let reached = 0;                                                  // 0 none, 1 TP1, 2 TP2
  const fin = (state, r) => ({ state, r: Number(r.toFixed(2)) });
  for (const c of list) {
    const H = hi(c), L = lo(c);
    if (!filled) {
      if (c.time >= expiry) break;
      if (H >= T1) return fin('missed', 0);                          // the move happened without the entry
      const hit = rec.orderType === 'limit' ? L <= E : H >= E;
      if (!hit) continue;
      filled = true;
      if (L <= S) return fin('SL', -1);                              // the filling candle also reached the stop
      continue;
    }
    if (reached === 0) {
      if (L <= S) return fin('SL', -1);
      if (H >= T1) { reached = 1; if (T2 != null && H >= T2) { reached = 2; if (T3 != null && H >= T3) return fin('TP3', R(rec.tp3)); } }
    } else {
      if (reached === 1 && T2 != null && H >= T2) { reached = 2; if (T3 != null && H >= T3) return fin('TP3', R(rec.tp3)); }
      else if (reached === 2 && T3 != null && H >= T3) return fin('TP3', R(rec.tp3));
      if (L <= E) return fin(reached === 2 ? 'TP2' : 'TP1', R(reached === 2 ? rec.tp2 : rec.tp1));   // back to the entry after a target: stop moved to break-even
    }
  }
  if (!filled) return now >= expiry ? fin('missed', 0) : fin('pending', 0);
  if (reached) return { state: 'open', r: Number(R(reached === 2 ? rec.tp2 : rec.tp1).toFixed(2)), reached };
  return { state: 'open', r: 0 };
}

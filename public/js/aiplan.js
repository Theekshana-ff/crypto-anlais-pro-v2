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
  return Number(v.toPrecision(5)).toString();
}

const ORDER_LABEL = { market: 'market order', limit: 'limit order', stop: 'stop (breakout) order' };
export const orderLabel = (t) => ORDER_LABEL[t] || '';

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

// Position-size / risk calculator (v2.51.0). Pure math + a tiny card that is rendered ONCE (the inputs never lose focus
// while a live page repaints around them). Used by the Order Flow page and the AI Analyst page.
// Nothing here is advice: it only turns "I risk X% of my account" into a position size for the Entry / SL on screen.
import { formatPrice } from './coins.js';

const LS_KEY = 'ca_risk_prefs_v1';
const FEE_RT = 0.0011;          // round-trip taker fees, same number the plans use
const MAINT = 0.005;            // rough maintenance margin used for the liquidation estimate

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function positionSize({ balance, riskPct, entry, sl, leverage = 10, feeRt = FEE_RT } = {}) {
  const bal = Number(balance), rp = Number(riskPct), e = Number(entry), s = Number(sl), lev = Number(leverage);
  if (!(bal > 0)) return { ok: false, error: 'Account balance දාන්න.' };
  if (!(rp > 0) || rp > 100) return { ok: false, error: 'Risk % වැරදියි (0 - 100).' };
  if (!(e > 0) || !(s > 0) || e === s) return { ok: false, error: 'Entry / SL නැහැ.' };
  if (!(lev >= 1) || lev > 125) return { ok: false, error: 'Leverage 1 - 125.' };
  const long = s < e;
  const stopDist = Math.abs(e - s);
  const lossPerUnit = stopDist + e * feeRt;                  // price loss + round-trip fees per 1 unit
  const wantRisk = bal * rp / 100;
  let qty = wantRisk / lossPerUnit;
  let notional = qty * e, margin = notional / lev;
  let capped = false;
  if (margin > bal * 0.95) {                                   // the account cannot carry that size at this leverage
    qty = (bal * 0.95 * lev) / e; notional = qty * e; margin = notional / lev; capped = true;
  }
  const riskUsd = qty * lossPerUnit;
  const liqPrice = long ? e * (1 - 1 / lev + MAINT) : e * (1 + 1 / lev - MAINT);
  const liqBeforeStop = long ? liqPrice >= s : liqPrice <= s;  // you would be liquidated before the stop triggers
  const warnings = [];
  if (rp > 2) warnings.push('Risk > 2% — ඉහළයි. බොහෝ traders 0.5 - 1% පාවිච්චි කරයි.');
  if (capped) warnings.push('Account එකට මේ leverage එකෙන් size එක ප්‍රමාණවත් නෑ — size එක අඩු කළා, risk ඉලක්කයට වඩා අඩුයි.');
  if (liqBeforeStop) warnings.push('⚠ Liquidation price එක SL එකට කලින් — leverage අඩු කරන්න.');
  return {
    ok: true, long, qty, notional, margin, riskUsd, riskPctReal: riskUsd / bal * 100, feeUsd: notional * feeRt,
    stopPct: stopDist / e * 100, liqPrice, liqBeforeStop, capped, warnings
  };
}

export function loadRiskPrefs() {
  const d = { balance: 1000, riskPct: 1, leverage: 10 };
  try {
    const j = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (j && typeof j === 'object') {
      if (fin(j.balance) && j.balance > 0) d.balance = j.balance;
      if (fin(j.riskPct) && j.riskPct > 0 && j.riskPct <= 100) d.riskPct = j.riskPct;
      if (fin(j.leverage) && j.leverage >= 1 && j.leverage <= 125) d.leverage = j.leverage;
    }
  } catch (_) { /* storage blocked: defaults */ }
  return d;
}
export function saveRiskPrefs(p) {
  try { localStorage.setItem(LS_KEY, JSON.stringify({ balance: p.balance, riskPct: p.riskPct, leverage: p.leverage })); } catch (_) { /* ignore */ }
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (v) => (v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : v.toFixed(2));
const qtyTxt = (v) => (v >= 100 ? v.toFixed(1) : (v >= 1 ? v.toFixed(3) : v.toPrecision(3)));

export function riskResultHtml(r, plan) {
  if (!plan) return '<div class="stat-sub">Plan එකක් ආවම මෙතන position size පෙන්නනවා.</div>';
  if (!r.ok) return `<div class="stat-sub">${esc(r.error)}</div>`;
  const rows = [
    ['Position size', `${qtyTxt(r.qty)} units · $${money(r.notional)}`],
    ['Margin (leverage)', `$${money(r.margin)}`],
    ['Loss at SL (fees incl.)', `-$${money(r.riskUsd)} (${r.riskPctReal.toFixed(2)}%)`],
    ['SL distance', `${r.stopPct.toFixed(2)}%`],
    ['Liquidation (est.)', formatPrice(r.liqPrice)]
  ].map(([k, v]) => `<div class="of-kv"><span>${k}</span><b>${esc(v)}</b></div>`).join('');
  return rows + (r.warnings.length ? `<div class="ai-help">${r.warnings.map(esc).join('<br>')}</div>` : '');
}

// root: an empty element. getPlan(): { entry, sl } or null. Returns { refresh }.
export function mountRiskCalc(root, getPlan) {
  if (!root) return { refresh() {} };
  const p = loadRiskPrefs();
  root.innerHTML = `
    <div class="card-title-row"><div class="card-title">🧮 Risk calculator</div><span class="stat-sub">position size</span></div>
    <div class="risk-in">
      <label>Balance $<input type="number" inputmode="decimal" min="1" step="any" data-rk="balance" value="${p.balance}"></label>
      <label>Risk %<input type="number" inputmode="decimal" min="0.1" max="100" step="0.1" data-rk="riskPct" value="${p.riskPct}"></label>
      <label>Leverage x<input type="number" inputmode="numeric" min="1" max="125" step="1" data-rk="leverage" value="${p.leverage}"></label>
    </div>
    <div data-rk-out="1"></div>`;
  const out = root.querySelector('[data-rk-out]');
  let last = null;
  const refresh = () => {
    if (!root.isConnected) return;
    const plan = getPlan();
    const prefs = { balance: Number(root.querySelector('[data-rk="balance"]').value), riskPct: Number(root.querySelector('[data-rk="riskPct"]').value), leverage: clamp(Number(root.querySelector('[data-rk="leverage"]').value) || 1, 1, 125) };
    const html = riskResultHtml(plan ? positionSize({ ...prefs, entry: plan.entry, sl: plan.sl }) : { ok: false, error: '' }, plan);
    if (html !== last) { last = html; out.innerHTML = html; }
  };
  if (typeof root.addEventListener === 'function') root.addEventListener('input', (e) => {
    const t = e.target;
    if (!t || !t.dataset || !t.dataset.rk) return;
    const prefs = { balance: Number(root.querySelector('[data-rk="balance"]').value), riskPct: Number(root.querySelector('[data-rk="riskPct"]').value), leverage: Number(root.querySelector('[data-rk="leverage"]').value) };
    if (prefs.balance > 0 && prefs.riskPct > 0 && prefs.leverage >= 1) saveRiskPrefs(prefs);
    refresh();
  });
  refresh();
  return { refresh };
}

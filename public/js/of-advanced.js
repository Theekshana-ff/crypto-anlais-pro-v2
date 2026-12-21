// Advanced order flow (information only - does not change the signal engine). Executed trades + live book only.
const WINDOWS = [1, 5, 15];

export function computeAdvanced(store, price, now = Date.now()) {
  const tr = store.trades.filter((t) => t.t >= now - 15 * 60000 && t.t <= now + 5000);
  if (tr.length < 30 || !(price > 0)) return { ok: false, n: tr.length };
  const coverMin = Math.min(15, (now - tr[0].t) / 60000);
  const flow = WINDOWS.map((m) => {
    let buy = 0, sell = 0, first = null, last = null;
    for (const t of tr) {
      if (t.t < now - m * 60000) continue;
      if (first === null) first = t.p;
      last = t.p;
      if (t.side === 'buy') buy += t.v; else sell += t.v;
    }
    const tot = buy + sell;
    return { m, buy, sell, delta: buy - sell, ratio: tot ? (buy - sell) / tot : 0, move: first ? (last - first) / first * 100 : 0, full: coverMin >= m - 0.2 };
  });
  const sizes = tr.map((t) => t.v).sort((a, b) => a - b);
  const cut = sizes[Math.floor(sizes.length * 0.98)];
  let bigBuy = 0, bigSell = 0, pv = 0, v = 0;
  for (const t of tr) {
    pv += t.p * t.v; v += t.v;
    if (t.v >= cut) { if (t.side === 'buy') bigBuy += t.v; else bigSell += t.v; }
  }
  const vwap = pv / v;
  const sd = Math.sqrt(tr.reduce((s, t) => s + t.v * (t.p - vwap) ** 2, 0) / v);
  const wall = (levels) => {
    if (!levels || levels.length < 5) return null;
    const med = levels.map((l) => l[1]).sort((a, b) => a - b)[Math.floor(levels.length / 2)];
    const top = levels.reduce((a, b) => (b[1] > a[1] ? b : a));
    return top[1] >= med * 3 ? { price: top[0], size: top[1], x: top[1] / med } : null;
  };
  let longLiq = 0, shortLiq = 0;
  for (const l of store.liqs) if (l.t >= now - 15 * 60000) { if (l.longLiquidated) longLiq += l.v * l.p; else shortLiq += l.v * l.p; }
  const f5 = flow[1];
  const divergence = f5.move > 0.1 && f5.ratio < -0.08 ? 'bear' : (f5.move < -0.1 && f5.ratio > 0.08 ? 'bull' : null);
  const clamp = (x) => Math.max(-1, Math.min(1, x));
  const big = bigBuy + bigSell ? (bigBuy - bigSell) / (bigBuy + bigSell) : 0;
  // weights: 1m 20, 5m 35, large trades 30, VWAP side 15
  const score = Math.round(20 * clamp(flow[0].ratio * 3) + 35 * clamp(f5.ratio * 4) + 30 * clamp(big * 2) + 15 * clamp(sd ? (price - vwap) / sd : 0));
  return { ok: true, n: tr.length, coverMin, flow, big, bigBuy, bigSell, vwap, sd, bidWall: wall(store.book?.bids), askWall: wall(store.book?.asks), longLiq, shortLiq, divergence, score };
}

const num = (x) => Number(x).toLocaleString('en-US', { maximumSignificantDigits: 6 });
const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;

export function advancedHtml(a) {
  const head = '<div class="card-title">Advanced Order Flow</div>';
  if (!a.ok) return `${head}<div class="stat-sub">Data එකතු වෙමින්… (trades ${a.n}/30)</div>`;
  const side = a.score >= 30 ? 'Buyers ශක්තිමත්' : (a.score <= -30 ? 'Sellers ශක්තිමත්' : 'පැහැදිලි පැත්තක් නෑ');
  const wall = (w) => (w ? `${num(w.price)} (${w.x.toFixed(1)}x)` : 'නෑ');
  const line = (k, val) => `<div style="display:flex;justify-content:space-between;gap:8px;padding:3px 0"><span>${k}</span><b style="text-align:right">${val}</b></div>`;
  return head
    + line('Pressure score', `${a.score > 0 ? '+' : ''}${a.score} / 100 · ${side}`)
    + a.flow.map((f) => line(`${f.m}m delta${f.full ? '' : ' (අසම්පූර්ණ)'}`, pct(f.ratio))).join('')
    + line('ලොකු trades (top 2%)', pct(a.big))
    + line('VWAP (±1σ)', `${num(a.vwap)} (±${num(a.sd)})`)
    + line('Bid wall', wall(a.bidWall)) + line('Ask wall', wall(a.askWall))
    + line('Liquidations Long / Short', `$${num(Math.round(a.longLiq))} / $${num(Math.round(a.shortLiq))}`)
    + (a.divergence ? `<div class="data-banner data-banner-stale">⚠ ${a.divergence === 'bear' ? 'Bearish' : 'Bullish'} divergence (5m): price සහ delta එකිනෙකට විරුද්ධයි.</div>` : '')
    + `<div class="stat-sub">Data: විනාඩි ${a.coverMin.toFixed(1)}. Wall orders ඕනෑම වෙලාවක අයින් වෙන්න පුළුවන්. මේක signal එකක් හෝ ලාභ සහතිකයක් නෙවෙයි.</div>`;
}

// Bitcoin and Ethereum options, all expiries: open interest, volume, max pain, gamma. Deribit first (the biggest options exchange), then OKX.
// Every option becomes { e: expiry ms, k: strike, c: is a call, oi and v (24 h volume) in coins, iv as a fraction, f: forward price }.
const DERIBIT = 'https://www.deribit.com/api/v2/public', OKX = 'https://www.okx.com/api/v5', DAY = 864e5;
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const num = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

function deribitName(s) {
  const m = /^(BTC|ETH)-(\d{1,2})([A-Z]{3})(\d\d)-(\d+)-([CP])$/.exec(s || '');
  return m && MON.includes(m[3]) ? { e: Date.UTC(2000 + +m[4], MON.indexOf(m[3]), +m[2], 8), k: +m[5], c: m[6] === 'C' } : null;
}
function okxName(s) {
  const m = /^(BTC|ETH)-USD-(\d\d)(\d\d)(\d\d)-(\d+)-([CP])$/.exec(s || '');
  return m ? { e: Date.UTC(2000 + +m[2], +m[3] - 1, +m[4], 8), k: +m[5], c: m[6] === 'C' } : null;
}

async function fromDeribit(get, coin, now) {
  const [book, trades, dvol] = await Promise.all([
    get(`${DERIBIT}/get_book_summary_by_currency?currency=${coin}&kind=option`),
    get(`${DERIBIT}/get_last_trades_by_currency?currency=${coin}&kind=option&count=1000`),
    get(`${DERIBIT}/get_volatility_index_data?currency=${coin}&start_timestamp=${now - 30 * DAY}&end_timestamp=${now}&resolution=43200`)
  ]);
  const list = Array.isArray(book?.result) ? book.result : [];
  const rows = list.flatMap((x) => { const n = deribitName(x.instrument_name); return n ? [{ ...n, oi: num(x.open_interest) || 0, v: num(x.volume) || 0, iv: (num(x.mark_iv) || 0) / 100, f: num(x.underlying_price) }] : []; });
  const spot = num(list.find((x) => num(x.estimated_delivery_price))?.estimated_delivery_price);
  if (rows.length < 50 || !spot) return null;
  const vol = (dvol?.result?.data || []).map((x) => num(x[4])).filter((x) => x != null);
  return {
    source: 'Deribit', spot, rows, dvol: vol.length ? { now: vol.at(-1), lo: Math.min(...vol), hi: Math.max(...vol) } : null,
    trades: (trades?.result?.trades || []).flatMap((x) => { const n = deribitName(x.instrument_name); return n ? [{ ...n, t: x.timestamp, buy: x.direction === 'buy', q: num(x.amount) || 0, usd: (num(x.amount) || 0) * (num(x.price) || 0) * (num(x.index_price) || spot) }] : []; })
  };
}

async function fromOkx(get, coin) {
  const data = (j) => (String(j?.code) === '0' && Array.isArray(j.data) ? j.data : []), q = `instFamily=${coin}-USD`;
  const [sum, oi, tick, trades, index] = (await Promise.all([
    get(`${OKX}/public/opt-summary?${q}`), get(`${OKX}/public/open-interest?instType=OPTION&${q}`), get(`${OKX}/market/tickers?instType=OPTION&${q}`),
    get(`${OKX}/public/option-trades?${q}`), get(`${OKX}/market/index-tickers?instId=${coin}-USD`)
  ])).map(data);
  const O = new Map(oi.map((x) => [x.instId, num(x.oiCcy) || 0])), V = new Map(tick.map((x) => [x.instId, num(x.volCcy24h) || 0])), spot = num(index[0]?.idxPx), lot = coin === 'BTC' ? 0.01 : 0.1;
  const rows = sum.flatMap((x) => { const n = okxName(x.instId); return n ? [{ ...n, oi: O.get(x.instId) || 0, v: V.get(x.instId) || 0, iv: num(x.markVol) || 0, f: num(x.fwdPx) }] : []; });
  if (rows.length < 50 || !oi.length || !spot) return null;
  return { source: 'OKX', spot, rows, dvol: null, trades: trades.flatMap((x) => { const n = okxName(x.instId), c = (num(x.sz) || 0) * lot; return n ? [{ ...n, t: Number(x.ts), buy: x.side === 'buy', q: c, usd: c * (num(x.px) || 0) * (num(x.idxPx) || spot) }] : []; }) };
}

// Black-Scholes gamma, per coin
function gamma(s, k, iv, T) {
  if (!(iv > 0) || !(T > 0)) return 0;
  const q = iv * Math.sqrt(T), d = Math.log(s / k) / q + q / 2;
  return Math.exp(-d * d / 2) / Math.sqrt(2 * Math.PI) / (s * q);
}
const years = (e, now) => Math.max(e - now, 36e5) / (365 * DAY);
// What the market makers must trade when price moves 1%, in USD. The usual guess: they hold the calls (+) and sold the puts (-).
const gexOf = (r, s, now) => (r.c ? 1 : -1) * gamma(s, r.k, r.iv, years(r.e, now)) * r.oi * s * s * 0.01;
const total = (rows, s, now) => rows.reduce((a, r) => a + gexOf(r, s, now), 0);
// the price nearest to now where the total changes its sign, within 30%
function flipOf(rows, spot, now) {
  let best = null, p0 = spot * 0.7, g0 = total(rows, p0, now);
  for (let i = 1; i <= 120; i++) {
    const p = spot * (0.7 + i * 0.005), g = total(rows, p, now);
    if (g0 * g < 0) { const x = p0 + (p - p0) * g0 / (g0 - g); if (best == null || Math.abs(x - spot) < Math.abs(best - spot)) best = x; }
    p0 = p; g0 = g;
  }
  return best;
}
// the price at which the buyers of the options get the least
function maxPain(rows) {
  let best = null, low = Infinity;
  for (const p of new Set(rows.map((r) => r.k))) {
    const pay = rows.reduce((a, r) => a + r.oi * Math.max(0, r.c ? p - r.k : r.k - p), 0);
    if (pay < low) { low = pay; best = p; }
  }
  return rows.some((r) => r.oi) ? best : null;
}
const add = (rows, c, key) => rows.reduce((a, r) => a + (r.c === c ? r[key] : 0), 0);
const r2 = (v) => (v == null ? null : Number(v.toPrecision(6)));

function summary(d, now) {
  const rows = d.rows.filter((r) => r.e > now && r.k > 0), spot = d.spot;
  const strikes = (l) => { const m = new Map(); for (const r of l) { const q = m.get(r.k) || [r.k, 0, 0, 0]; q[r.c ? 1 : 2] += r.oi; q[3] += gexOf(r, spot, now); m.set(r.k, q); } return [...m.values()].filter((q) => q[1] || q[2]).sort((a, b) => a[0] - b[0]).map((q) => q.map(r2)); };
  const part = (l) => ({ call: r2(add(l, true, 'oi')), put: r2(add(l, false, 'oi')), cv: r2(add(l, true, 'v')), pv: r2(add(l, false, 'v')), gex: r2(total(l, spot, now)), flip: r2(flipOf(l, spot, now)), k: strikes(l) });
  const exp = [...new Set(rows.map((r) => r.e))].sort((a, b) => a - b).map((e) => {
    const l = rows.filter((r) => r.e === e), f = l.find((r) => r.f)?.f || spot, atm = l.filter((r) => r.iv > 0).sort((a, b) => Math.abs(a.k - f) - Math.abs(b.k - f))[0], iv = atm?.iv || null;
    return { e, ...part(l), pain: maxPain(l), iv: r2(iv), move: iv && r2(iv * Math.sqrt(years(e, now))) };
  }).filter((x) => x.call + x.put > 0);
  // more traded today than was open: new positions. The last day of an option is always like that, so it is left out.
  const hot = rows.filter((r) => r.e - now > 1.5 * DAY && r.v > r.oi * 0.5 && r.v * spot > (spot > 1e4 ? 1e6 : 2e5)).sort((a, b) => b.v - a.v).slice(0, 6).map((r) => ({ e: r.e, k: r.k, c: r.c, v: r2(r.v), oi: r2(r.oi) }));
  const big = d.trades.filter((x) => x.usd > 0).sort((a, b) => b.usd - a.usd).slice(0, 6).map((x) => ({ ...x, q: r2(x.q), usd: Math.round(x.usd) }));
  return { source: d.source, at: now, spot, dvol: d.dvol, all: part(rows), exp, hot, big, since: d.trades.length ? Math.min(...d.trades.map((x) => x.t)) : null };
}

module.exports = {
  options: async (get, coin, now = Date.now()) => { const d = (await fromDeribit(get, coin, now)) || (await fromOkx(get, coin)); return d && summary(d, now); },
  deribitName, okxName, gamma, maxPain, flipOf, summary
};

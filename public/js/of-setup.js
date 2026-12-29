// Three steps around the tested 4H breakout: context (auction market theory) -> location (volume profile) -> confirmation (delta).
// Pure functions on closed candles { t, o, h, l, c, v, b }: b = volume bought at market, which Binance sends with every candle.
export const NEED = 260;                  // candles one reading uses
const LOOK = 240, FRESH = 12, ACCEPT = 8; // value is measured on LOOK candles; ACCEPT closes out of the FRESH ones after them = price left it

// The same breakout trades split by the steps: 20 coins, 2023 to Nov 2026, after 0.15% costs: [trades, win %, average R]. See README.
// best = 3 of 3 with the star, rest = every other breakout
export const STEPS_TEST = { best: [605, 57.7, 0.13], rest: [2851, 51.9, 0.00] };

// Volume and delta of each candle spread over the prices it covered; value area = 70% of the volume around the POC
export function profileOf(k, rows = 48) {
  if (!k.length) return null;
  let lo = Infinity, hi = -Infinity;
  for (const x of k) { if (x.l < lo) lo = x.l; if (x.h > hi) hi = x.h; }
  const step = (hi - lo) / rows || 1, vol = Array(rows).fill(0), delta = Array(rows).fill(0);
  const row = p => Math.min(rows - 1, Math.floor((p - lo) / step));
  for (const x of k) {
    const a = row(x.l), z = row(x.h), n = z - a + 1;
    for (let j = a; j <= z; j++) { vol[j] += x.v / n; delta[j] += (2 * x.b - x.v) / n; }
  }
  let poc = 0, up = 0, dn = 0, total = 0;
  for (let j = 0; j < rows; j++) { total += vol[j]; if (vol[j] > vol[poc]) poc = j; if (delta[j] > delta[up]) up = j; if (delta[j] < delta[dn]) dn = j; }
  let a = poc, z = poc, s = vol[poc];
  while (s < total * 0.7 && (a > 0 || z < rows - 1)) (z === rows - 1 || (a > 0 && vol[a - 1] >= vol[z + 1])) ? s += vol[--a] : s += vol[++z];
  const mid = j => lo + (j + 0.5) * step;
  return { vol, delta, poc: mid(poc), val: lo + a * step, vah: lo + (z + 1) * step, buy: delta[up] > 0 ? mid(up) : null, sell: delta[dn] < 0 ? mid(dn) : null };
}

// The three steps at the close of k.at(-1). d = side of the trade; without one, the side price left value to (0 = none).
export function stepsAt(k, d = 0) {
  if (k.length < NEED || !k.every(x => x.b >= 0 && x.v >= x.b)) return null;
  k = k.slice(-NEED);
  const old = profileOf(k.slice(-LOOK - FRESH, -FRESH)), last = k.slice(-FRESH), x = k.at(-1), now = profileOf(k);
  const up = last.filter(y => y.c > old.vah).length, down = last.filter(y => y.c < old.val).length;
  const market = up >= ACCEPT ? 1 : down >= ACCEPT ? -1 : 0, balance = FRESH - up - down >= 7;
  const side = d || market, delta = x.v ? (2 * x.b - x.v) / x.v : 0;
  const context = !!side && market === side, location = !!side && (side > 0 ? x.c > now.vah : x.c < now.val), confirm = !!side && delta * side > 0;
  return { side, market, balance, context, location, confirm, count: context + location + confirm, delta, price: x.c, vah: now.vah, val: now.val, poc: now.poc, buy: now.buy, sell: now.sell };
}

const parse = (rows, m) => rows.map(r => ({ t: +r[0], o: r[1] * m, h: r[2] * m, l: r[3] * m, c: r[4] * m, v: +r[5], b: +r[9] }));
// 4H candles with real buy / sell volume, closed ones only. Futures first (what the test used), spot when that host is not reachable.
export const binanceName = sym => sym.replace(/^(\D+)1000USDT$/, '1000$1USDT');      // Bybit's SHIB1000USDT is 1000SHIBUSDT there
export async function loadTaker(sym, now = Date.now()) {
  sym = binanceName(sym);
  const spot = sym.replace(/^1000/, ''), m = spot === sym ? 1 : 1000;
  for (const [src, url, mult] of [['Binance futures', `https://fapi.binance.com/fapi/v1/klines?symbol=${sym}`, 1], ['Binance spot', `https://data-api.binance.vision/api/v3/klines?symbol=${spot}`, m], ['Binance spot', `/api/klines?symbol=${spot}`, m]]) {
    try {
      const r = await fetch(`${url}&interval=4h&limit=400`, { signal: AbortSignal.timeout(8000) });
      const k = r.ok ? parse(await r.json(), mult).filter(x => x.t + 144e5 <= now) : [];
      if (k.length >= NEED && Number.isFinite(k.at(-1).b) && now - k.at(-1).t < 2 * 144e5 + 120e3) return { src, k };
    } catch (_) {}
  }
  return null;
}

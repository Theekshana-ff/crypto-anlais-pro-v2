// Ten days of funding, open interest and the long / short account ratio, plus the present funding of the tested coins. Bybit first, then OKX.
// Every list: [time, value], oldest first. Funding is in % per 8 hours, open interest in coins.
const BYBIT = 'https://api.bybit.com/v5/market', OKX = 'https://www.okx.com/api/v5', H = 3600e3;
const COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'DOGE', 'ADA', 'LINK', 'AVAX', 'LTC', 'ZEC', 'NEAR', 'UNI', 'BCH', 'FIL', 'AAVE', 'DOT', 'CRV', 'INJ', 'ZIL'];
const clean = (rows) => rows.map(([t, v]) => [Number(t), v == null || v === '' ? NaN : Number(v)]).filter((x) => x[0] > 1.5e12 && Number.isFinite(x[1])).sort((a, b) => a[0] - b[0]);
// some coins pay every 1, 2 or 4 hours: the same scale for all of them
function per8h(rows) {
  const a = clean(rows), gaps = a.slice(1).map((x, i) => x[0] - a[i][0]).sort((x, y) => x - y), every = Math.min(8, Math.max(1, Math.round((gaps[gaps.length >> 1] || 8 * H) / H)));
  return a.map(([t, v]) => [t, v * 100 * 8 / every]);
}

async function fromBybit(get, pair) {
  const list = (j) => (j && j.retCode === 0 && j.result && Array.isArray(j.result.list) ? j.result.list : []);
  const all = list(await get(`${BYBIT}/tickers?category=linear`));
  if (!all.length) return null;
  const now = new Map(all.filter((x) => x.fundingRate !== '' && x.fundingRate != null).map((x) => [x.symbol, Number(x.fundingRate) * 100 * 8 / (Number(x.fundingIntervalHour) || 8)]));
  const sym = [pair, `1000${pair}`, pair.replace(/USDT$/, '1000USDT')].find((s) => now.has(s));
  if (!sym) return null;
  const q = `category=linear&symbol=${sym}`, m = sym === pair ? 1 : 1000;
  const [fund, oi, ls] = (await Promise.all([get(`${BYBIT}/funding/history?${q}&limit=200`), get(`${BYBIT}/open-interest?${q}&intervalTime=4h&limit=66`), get(`${BYBIT}/account-ratio?${q}&period=4h&limit=66`)])).map(list);
  return {
    source: 'bybit', now: now.get(sym), fund: per8h(fund.map((x) => [x.fundingRateTimestamp, x.fundingRate])), oi: clean(oi.map((x) => [x.timestamp, x.openInterest * m])),
    ls: clean(ls.filter((x) => Number(x.sellRatio) > 0).map((x) => [x.timestamp, x.buyRatio / x.sellRatio])), all: COINS.filter((c) => now.has(`${c}USDT`)).map((c) => [c, now.get(`${c}USDT`)])
  };
}

async function fromOkx(get, pair) {
  const data = (j) => (j && String(j.code) === '0' && Array.isArray(j.data) ? j.data : []);
  const id = `${pair.replace(/USDT$/, '')}-USDT-SWAP`, stat = `${OKX}/rubik/stat/contracts`;
  const [all, fund, oi, ls] = (await Promise.all([
    get(`${OKX}/public/funding-rate?instId=ANY`), get(`${OKX}/public/funding-rate-history?instId=${id}&limit=100`),
    get(`${stat}/open-interest-history?instId=${id}&period=4H&limit=66`), get(`${stat}/long-short-account-ratio-contract?instId=${id}&period=4H&limit=66`)
  ])).map(data);
  const now = new Map(all.filter((x) => x.fundingRate !== '').map((x) => { const h = (x.nextFundingTime - x.fundingTime) / H; return [x.instId, Number(x.fundingRate) * 100 * 8 / (h >= 1 && h <= 8 ? h : 8)]; }));
  if (!fund.length && !oi.length) return null;
  return {
    source: 'okx', now: now.get(id) ?? null, fund: per8h(fund.map((x) => [x.fundingTime, x.realizedRate || x.fundingRate])), oi: clean(oi.map((x) => [x[0], x[2]])), ls: clean(ls),
    all: COINS.filter((c) => now.has(`${c}-USDT-SWAP`)).map((c) => [c, now.get(`${c}-USDT-SWAP`)])
  };
}

module.exports = { history: async (get, pair) => (await fromBybit(get, pair)) || fromOkx(get, pair), per8h };

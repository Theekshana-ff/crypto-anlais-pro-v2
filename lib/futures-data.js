// Futures data when Binance refuses the server (HTTP 451 from US data centres): Bybit first, then OKX.
// Answers have the shape of the Binance endpoints, so the readers in ai-market.js do not care where they came from.
const BYBIT = 'https://api.bybit.com/v5/market', OKX = 'https://www.okx.com/api/v5';
const has = (v) => v != null && v !== '' && Number.isFinite(Number(v));

// get(url) -> parsed JSON or null, never throws
async function fromBybit(get, pair) {
  const q = `category=linear&symbol=${pair}`;
  const list = (j) => (j && j.retCode === 0 && j.result && Array.isArray(j.result.list) ? j.result.list : []);
  const [tk, fund, oi, ls] = (await Promise.all([
    get(`${BYBIT}/tickers?${q}`), get(`${BYBIT}/funding/history?${q}&limit=8`),
    get(`${BYBIT}/open-interest?${q}&intervalTime=1h&limit=25`), get(`${BYBIT}/account-ratio?${q}&period=1h&limit=1`)
  ])).map(list);
  const t = tk[0], r = ls[0];
  if (!t || !has(t.fundingRate)) return null;
  return {
    source: 'bybit', prem: { lastFundingRate: t.fundingRate, markPrice: t.markPrice }, fund: fund.slice().reverse(), oiNow: { openInterest: t.openInterest },
    oiHist: oi.slice().reverse().map((x) => ({ sumOpenInterestValue: x.openInterest })),      // in coins: the change in % is what is used
    ls: r && Number(r.sellRatio) > 0 ? [{ longShortRatio: Number(r.buyRatio) / Number(r.sellRatio) }] : null, top: null, taker: null
  };
}

async function fromOkx(get, pair) {
  const ccy = pair.replace(/USDT$/, ''), id = `${ccy}-USDT-SWAP`, stat = `${OKX}/rubik/stat`;
  const data = (j) => (j && String(j.code) === '0' && Array.isArray(j.data) ? j.data : []);
  const [fr, fund, mark, oi, hist, ls, taker] = (await Promise.all([
    get(`${OKX}/public/funding-rate?instId=${id}`), get(`${OKX}/public/funding-rate-history?instId=${id}&limit=8`),
    get(`${OKX}/public/mark-price?instType=SWAP&instId=${id}`), get(`${OKX}/public/open-interest?instType=SWAP&instId=${id}`),
    get(`${stat}/contracts/open-interest-history?instId=${id}&period=1H&limit=25`), get(`${stat}/contracts/long-short-account-ratio?ccy=${ccy}&period=1H`),
    get(`${stat}/taker-volume?ccy=${ccy}&instType=CONTRACTS&period=1H`)
  ])).map(data);
  if (!fr[0] || !has(fr[0].fundingRate)) return null;
  const byTime = (a) => a.slice().sort((x, y) => x[0] - y[0]);
  return {
    source: 'okx', prem: { lastFundingRate: fr[0].fundingRate, markPrice: mark[0] && mark[0].markPx }, fund: fund.slice().reverse(), oiNow: { openInterest: oi[0] && oi[0].oiCcy },
    oiHist: byTime(hist).slice(-25).map((x) => ({ sumOpenInterestValue: x[2] })),              // [time, contracts, coins, usd]
    ls: ls.length ? [{ longShortRatio: byTime(ls).at(-1)[1] }] : null, top: null,
    taker: byTime(taker).slice(-6).filter((x) => Number(x[1]) > 0).map((x) => ({ buySellRatio: Number(x[2]) / Number(x[1]) }))      // [time, sell, buy]
  };
}

module.exports = { other: async (get, pair) => (await fromBybit(get, pair)) || fromOkx(get, pair) };

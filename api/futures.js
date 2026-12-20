const globalLimits = require('../lib/global-limits');
// Binance Futures metrics proxy: Funding Rate, Open Interest, Long/Short Ratio
async function fetchJson(url, timeoutMs = 4500) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

// Bybit v5 fallback (funding, mark price, open interest, long/short ratio) in the same shape as the Binance answer.
async function bybitFutures(symbol) {
  const base = 'https://api.bybit.com/v5/market';
  const [tk, ls] = await Promise.allSettled([
    fetchJson(`${base}/tickers?category=linear&symbol=${symbol}`),
    fetchJson(`${base}/account-ratio?category=linear&symbol=${symbol}&period=1h&limit=1`)
  ]);
  const t = tk.status === 'fulfilled' && tk.value && tk.value.retCode === 0 && tk.value.result && Array.isArray(tk.value.result.list) ? tk.value.result.list[0] : null;
  const r = ls.status === 'fulfilled' && ls.value && ls.value.retCode === 0 && ls.value.result && Array.isArray(ls.value.result.list) ? ls.value.result.list[0] : null;
  if (!t && !r) return null;
  const num = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  const buy = r ? num(r.buyRatio) : null;
  const sell = r ? num(r.sellRatio) : null;
  return {
    ok: true, symbol, source: 'bybit',
    fundingRate: t ? num(t.fundingRate) : null,
    markPrice: t ? num(t.markPrice) : null,
    nextFundingTime: t ? num(t.nextFundingTime) : null,
    openInterest: t ? num(t.openInterest) : null,
    longShortRatio: buy != null && sell != null && sell > 0 ? buy / sell : null,
    longAccount: buy,
    shortAccount: sell
  };
}

module.exports = async function handler(req, res) {
  if (!await globalLimits.enforce(req, res, { scope: 'api', limit: Number(process.env.API_RATE_LIMIT) || 140, windowSec: 60 })) return;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }
  const symbol = String(req.query.symbol || 'BTCUSDT').toUpperCase().trim();
  if (!/^[A-Z0-9]{2,20}USDT$/.test(symbol)) {
    return res.status(400).json({ ok: false, error: 'Invalid symbol' });
  }
  try {
    const [prem, oi, ls] = await Promise.allSettled([
      fetchJson(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${symbol}`),
      fetchJson(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${symbol}`),
      fetchJson(`https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=${symbol}&period=1h&limit=1`)
    ]);
    const pData = prem.status === 'fulfilled' ? prem.value : null;
    const oData = oi.status === 'fulfilled' ? oi.value : null;
    const lData = ls.status === 'fulfilled' && Array.isArray(ls.value) && ls.value[0] ? ls.value[0] : null;
    if (!pData && !oData && !lData) {
      // Binance futures is blocked from some server regions (HTTP 451 / 403), e.g. US data centres: use Bybit's linear perpetual instead.
      const by = await bybitFutures(symbol);
      if (by) {
        res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
        res.setHeader('X-Futures-Source', 'bybit');
        return res.status(200).json(by);
      }
      return res.status(502).json({ ok: false, error: 'Futures metrics unavailable' });
    }
    res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
    return res.status(200).json({
      ok: true,
      symbol,
      fundingRate: pData && pData.lastFundingRate != null ? Number(pData.lastFundingRate) : null,
      markPrice: pData && pData.markPrice != null ? Number(pData.markPrice) : null,
      nextFundingTime: pData && pData.nextFundingTime != null ? Number(pData.nextFundingTime) : null,
      openInterest: oData && oData.openInterest != null ? Number(oData.openInterest) : null,
      longShortRatio: lData && lData.longShortRatio != null ? Number(lData.longShortRatio) : null,
      longAccount: lData && lData.longAccount != null ? Number(lData.longAccount) : null,
      shortAccount: lData && lData.shortAccount != null ? Number(lData.shortAccount) : null
    });
  } catch (err) {
    return res.status(502).json({ ok: false, error: err.message || 'Futures error' });
  }
};

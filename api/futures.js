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

module.exports = async function handler(req, res) {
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

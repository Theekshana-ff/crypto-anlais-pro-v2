'use strict';
const globalLimits = require('../lib/global-limits');
// Bybit public recent executed trades. This endpoint does NOT pretend to provide full archive history.
module.exports = async function handler(req, res) {
  if (!await globalLimits.enforce(req, res, { scope: 'api', limit: Number(process.env.API_RATE_LIMIT) || 140, windowSec: 60 })) return;
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  const symbol = String(req.query.symbol || 'BTCUSDT').toUpperCase();
  const category = String(req.query.category || 'linear').toLowerCase();
  if (!/^[A-Z0-9]{2,30}$/.test(symbol) || !['linear','spot','inverse'].includes(category)) return res.status(400).json({ ok:false, error:'Invalid symbol or category.' });
  // Bybit caps recent-trade at 1000 for derivatives but only 60 for spot; a bigger spot limit is rejected by Bybit.
  const limit = Math.min(category === 'spot' ? 60 : 1000, Math.max(1, Number(req.query.limit) || (category === 'spot' ? 60 : 1000)));
  const url = `https://api.bybit.com/v5/market/recent-trade?category=${category}&symbol=${symbol}&limit=${limit}`;
  try {
    const r = await fetch(url, { headers: { Accept:'application/json' }, signal: AbortSignal.timeout(7000) });
    if (!r.ok) return res.status(502).json({ ok:false, error:`Bybit trade history HTTP ${r.status}` });
    const j = await r.json();
    if (j.retCode !== 0 || !Array.isArray(j.result?.list)) return res.status(502).json({ ok:false, error:j.retMsg || 'Bybit trade history unavailable' });
    const trades = j.result.list.filter(x => x && (x.side === 'Buy' || x.side === 'Sell')).map(x => ({ t:Number(x.time), p:Number(x.price), v:Number(x.size), side:x.side === 'Buy' ? 'buy' : 'sell', source:'bybit-recent-executed-trades' })).filter(x => Number.isFinite(x.t) && Number.isFinite(x.p) && Number.isFinite(x.v) && x.t > 0 && x.p > 0 && x.v > 0).sort((a,b)=>a.t-b.t);
    res.setHeader('X-Trade-Source','bybit-recent-executed-trades');
    return res.status(200).json({ ok:true, symbol, category, trades, count:trades.length, coverage:'exchange-recent-trades-only', completeHistoricalArchive:false, note:'Bybit public recent-trade endpoint is capped and does not provide a complete historical archive. Missing older trades are not synthesized.' });
  } catch (e) { return res.status(502).json({ ok:false, error:'Bybit recent trade request failed.' }); }
};

const globalLimits = require('../lib/global-limits');
// Crypto Fear & Greed Index, last 60 days, oldest first. Source: alternative.me (free; the page names it, as they ask).
let kept = null;

function clean(j) {
  return (Array.isArray(j?.data) ? j.data : [])
    .map(x => ({ t: Number(x.timestamp) * 1000, v: Number(x.value) }))
    .filter(x => x.t > 1.5e12 && Number.isFinite(x.v) && x.v >= 0 && x.v <= 100)
    .sort((a, b) => a.t - b.t);
}

async function handler(req, res) {
  if (!await globalLimits.enforce(req, res, { scope: 'api', limit: Number(process.env.API_RATE_LIMIT) || 140, windowSec: 60 })) return;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Cache-Control', 'no-store'); return res.status(405).json({ ok: false, error: 'Method Not Allowed' }); }
  try {
    if (!kept || Date.now() - kept.at > 30 * 60e3) {
      const r = await fetch('https://api.alternative.me/fng/?limit=60', { signal: AbortSignal.timeout(7000), headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const items = clean(await r.json());
      if (items.length < 10) throw new Error('empty');
      kept = { at: Date.now(), items };
    }
  } catch (_) { /* yesterday's list is still right for the past days */ }
  if (!kept) { res.setHeader('Cache-Control', 'no-store'); return res.status(502).json({ ok: false, error: 'Fear & Greed source unavailable' }); }
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
  return res.status(200).json({ ok: true, source: 'alternative.me', items: kept.items });
}

module.exports = handler;
module.exports.clean = clean;

const globalLimits = require('../lib/global-limits');
const { options } = require('../lib/options-data');
const { macro } = require('../lib/macro-data');
// ?kind=options&coin=BTC|ETH and ?kind=macro. One function for both: the plan allows twelve.
const kept = new Map(), busy = new Map();

async function ask(url, as) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { Accept: '*/*', 'User-Agent': 'Mozilla/5.0 (compatible; CryptoAnlaisPro/2)' } });
    return r.ok ? await r[as]() : null;
  } catch (_) { return null; }
}
const KINDS = {
  options: { fresh: 60e3, old: 30 * 60e3, load: (coin) => options((u) => ask(u, 'json'), coin), cache: 's-maxage=60, stale-while-revalidate=120' },
  macro: { fresh: 30 * 60e3, old: 7 * 864e5, load: () => macro((u) => ask(u, 'text')), cache: 's-maxage=1800, stale-while-revalidate=21600' }
};

module.exports = async function handler(req, res) {
  if (!await globalLimits.enforce(req, res, { scope: 'api', limit: Number(process.env.API_RATE_LIMIT) || 140, windowSec: 60 })) return;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  const kind = Object.hasOwn(KINDS, String(req.query.kind)) ? String(req.query.kind) : '', coin = kind === 'options' ? String(req.query.coin || 'BTC').toUpperCase() : '';
  if (!kind || (coin && !/^(BTC|ETH)$/.test(coin))) return res.status(400).json({ ok: false, error: 'Bad request' });
  const K = KINDS[kind], id = kind + coin, was = kept.get(id);
  if (!was || Date.now() - was.at > K.fresh) {
    if (!busy.has(id)) busy.set(id, K.load(coin).catch(() => null).finally(() => busy.delete(id)));
    const d = await busy.get(id);
    if (d) kept.set(id, { at: Date.now(), d });
  }
  const now = kept.get(id);
  if (!now || Date.now() - now.at > K.old) return res.status(502).json({ ok: false, error: 'Source unavailable' });
  res.setHeader('Cache-Control', K.cache);
  return res.status(200).json({ ok: true, ...now.d });
};

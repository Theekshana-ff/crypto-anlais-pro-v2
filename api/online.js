const globalLimits = require('../lib/global-limits');
// Online visitors counter. Each browser sends a heartbeat (GET /api/online?id=...) every ~30s.
// A visitor counts as online while their last heartbeat is newer than WINDOW_MS.
// Vercel is stateless, so the shared state lives in Upstash Redis (REST API, no extra package).
// Env vars (either pair works): UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN, or KV_REST_API_URL + KV_REST_API_TOKEN.
// Without them (local / Termux) it falls back to an in-memory Map, which is fine for a single process.
const WINDOW_MS = 60 * 1000;
const ID_REGEX = /^[a-z0-9]{8,40}$/;
const KEY = 'cryptoanlais:online';
const memory = new Map();

function redisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

async function countWithRedis(cfg, id, now) {
  const commands = [];
  if (id) commands.push(['ZADD', KEY, String(now), id]);
  commands.push(['ZREMRANGEBYSCORE', KEY, '-inf', String(now - WINDOW_MS)]);
  commands.push(['ZCARD', KEY]);
  commands.push(['EXPIRE', KEY, '300']);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands)
    });
    if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
    const out = await res.json();
    const card = out[id ? 2 : 1];
    const n = Number(card && card.result);
    if (!Number.isFinite(n)) throw new Error('Bad Redis reply');
    return n;
  } finally {
    clearTimeout(timer);
  }
}

function countInMemory(id, now) {
  if (id && (memory.size < 5000 || memory.has(id))) memory.set(id, now);
  for (const [k, t] of memory.entries()) {
    if (now - t > WINDOW_MS) memory.delete(k);
  }
  return memory.size;
}

module.exports = async function handler(req, res) {
  if (!await globalLimits.enforce(req, res, { scope: 'api', limit: Number(process.env.API_RATE_LIMIT) || 140, windowSec: 60 })) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }
  const rawId = String((req.query && req.query.id) || '').toLowerCase();
  const id = ID_REGEX.test(rawId) ? rawId : '';
  const now = Date.now();
  try {
    const cfg = redisConfig();
    const online = cfg ? await countWithRedis(cfg, id, now) : countInMemory(id, now);
    return res.status(200).json({ ok: true, online: Math.max(1, online), windowSec: WINDOW_MS / 1000 });
  } catch (_) {
    return res.status(502).json({ ok: false, error: 'Online counter unavailable' });
  }
};

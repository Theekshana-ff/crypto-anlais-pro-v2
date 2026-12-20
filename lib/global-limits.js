'use strict';
// Shared Vercel-safe limiter. Uses Upstash Redis REST when it is configured (UPSTASH_REDIS_REST_* or the
// KV_REST_API_* names that the Vercel Upstash integration creates).
//   - Redis configured and working        -> one shared counter for every serverless instance.
//   - Redis configured but failing        -> fail closed (HTTP 503) unless REDIS_FAIL_OPEN=1.
//   - Redis NOT configured (any platform) -> per-instance in-memory limiter, so the app still works.
//                                            Set REDIS_REQUIRED=1 on Vercel to block requests instead.
const crypto = require('crypto');
const localBuckets = new Map();
const localDaily = new Map();
const env = (k) => String(process.env[k] || '').trim();
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 32);
let warnedNoRedis = false;

function redisConfig() {
  const url = env('UPSTASH_REDIS_REST_URL') || env('KV_REST_API_URL');
  const token = env('UPSTASH_REDIS_REST_TOKEN') || env('KV_REST_API_TOKEN');
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}
// May the in-memory limiter answer instead of Redis? Always off Vercel; on Vercel only while Redis is not configured
// (a configured-but-broken Redis still fails closed) and REDIS_REQUIRED is not set.
function localAllowed() {
  if (!env('VERCEL')) return true;
  if (redisConfig() || env('REDIS_REQUIRED') === '1') return false;
  if (!warnedNoRedis) { warnedNoRedis = true; console.warn('[limits] Redis is not configured: using per-instance in-memory rate limits. Add UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN for shared limits.'); }
  return true;
}

async function redis(command) {
  const cfg = redisConfig();
  if (!cfg) throw new Error('Upstash Redis is not configured');
  const r = await fetch(cfg.url, { method: 'POST', headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(command), signal: AbortSignal.timeout(2500) });
  if (!r.ok) throw new Error(`Redis HTTP ${r.status}`);
  const j = await r.json(); if (j.error) throw new Error(j.error); return j.result;
}
async function check({ key, limit, windowSec }) {
  const now = Date.now(); const bucket = Math.floor(now / (windowSec * 1000));
  const k = `ca:v255:rl:${key}:${bucket}`;
  // Lua keeps increment + expiry atomic across all serverless instances.
  const count = await redis(['EVAL', "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n", '1', k, String(windowSec + 2)]);
  return { allowed: Number(count) <= limit, count: Number(count), limit, retryAfter: windowSec - Math.floor((now / 1000) % windowSec) };
}
function localCheck(key, limit, windowSec) {
  const now = Date.now();
  const b = localBuckets.get(key);
  const bucket = (!b || now - b.start >= windowSec * 1000) ? { start: now, count: 0 } : b;
  bucket.count++; localBuckets.set(key, bucket);
  if (localBuckets.size > 5000) for (const [k, v] of localBuckets) if (now - v.start >= windowSec * 1000) localBuckets.delete(k);
  return { allowed: bucket.count <= limit, count: bucket.count, limit, retryAfter: windowSec };
}
function answer(res, out) {
  res.setHeader('X-RateLimit-Limit', String(out.limit));
  res.setHeader('X-RateLimit-Remaining', String(Math.max(0, out.limit - out.count)));
  if (!out.allowed) { res.setHeader('Retry-After', String(out.retryAfter)); res.status(429).json({ ok: false, error: 'Rate limit exceeded. Please retry later.' }); return false; }
  return true;
}
async function enforce(req, res, { scope = 'api', limit = Number(env('API_RATE_LIMIT')) || 140, windowSec = 60 } = {}) {
  // Forwarded headers are trusted only on Vercel, where the platform supplies them.
  // Local/self-hosted clients can otherwise spoof these headers to rotate rate-limit keys.
  const forwarded = env('VERCEL') === '1'
    ? String(req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'] || '').split(',')[0].trim()
    : '';
  const ip = String(forwarded || req.socket?.remoteAddress || 'unknown').slice(0, 64);
  const key = `${scope}:${sha(ip)}`;
  try {
    if (!redisConfig() && localAllowed()) return answer(res, localCheck(key, limit, windowSec));
    return answer(res, await check({ key, limit, windowSec }));
  } catch (e) {
    if (localAllowed()) return answer(res, localCheck(key, limit, windowSec));
    console.error(JSON.stringify({ type: 'rate_limit_error', scope, message: String(e.message || e), at: new Date().toISOString() }));
    if (env('REDIS_FAIL_OPEN') === '1') return true;
    res.status(503).json({ ok: false, error: 'Shared rate limiter unavailable; request blocked safely.' }); return false;
  }
}
function localDailyCount(scope, limit) {
  const day = new Date().toISOString().slice(0, 10);
  const k = `${scope}:${day}`; const count = (localDaily.get(k) || 0) + 1; localDaily.set(k, count);
  for (const old of localDaily.keys()) if (!old.endsWith(`:${day}`)) localDaily.delete(old);
  return { allowed: count <= limit, count, limit };
}
async function daily({ scope = 'ai', limit = Number(env('AI_DAILY_LIMIT')) || 300 }) {
  const day = new Date().toISOString().slice(0, 10);
  if (!redisConfig() && localAllowed()) return localDailyCount(scope, limit);
  try {
    const key = `ca:v255:daily:${scope}:${day}`;
    // INCR and EXPIRE in one atomic script, so a crash between two calls can never leave a counter without an expiry.
    const count = await redis(['EVAL', "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n", '1', key, '90000']);
    return { allowed: Number(count) <= limit, count: Number(count), limit };
  } catch (e) {
    if (localAllowed()) return localDailyCount(scope, limit);
    throw e;
  }
}
function resetLocal() { localBuckets.clear(); localDaily.clear(); warnedNoRedis = false; }
module.exports = { enforce, daily, resetLocal };

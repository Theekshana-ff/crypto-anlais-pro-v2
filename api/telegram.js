const globalLimits = require('../lib/global-limits');
// Telegram Bot Alert Proxy
//   POST /api/telegram { text, token?, chatId? }
//     - If token + chatId are sent they are used (per-browser credentials).
//     - Otherwise the server uses the Vercel env vars TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.
//   GET  /api/telegram?status=1  -> { ok, envConfigured }  (never returns the token or chat id)
const crypto = require('crypto');
const sha = (v) => crypto.createHash('sha256').update(String(v || '')).digest();
const TOKEN_RE = /^[0-9]{6,15}:[A-Za-z0-9_-]{20,60}$/;
const CHAT_RE = /^-?[0-9]{4,20}$/;

// Best-effort limiter (per warm instance) so the env-backed route can't be used to spam your chat.
const hits = new Map();
function limited(req) {
  const trusted = process.env.VERCEL || process.env.TRUST_PROXY;
  const fwd = String((trusted && req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim();
  const ip = fwd || (req.socket && req.socket.remoteAddress) || 'unknown';
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (arr.length >= 20) { hits.set(ip, arr); return true; }
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 500) for (const [k, v] of hits) if (!v.some((t) => now - t < 60000)) hits.delete(k);
  return false;
}

// Server (env) credentials: refuse other websites, and cap the total per instance.
// This is not authentication: a script can still forge the Origin header.
let envSends = [];
function foreignOrigin(req) {
  const h = req.headers || {};
  if (!h.origin) return false;
  try { return new URL(h.origin).host !== (h['x-forwarded-host'] || h.host); } catch (_) { return true; }
}

function envCreds() {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  return TOKEN_RE.test(token) && CHAT_RE.test(chatId) ? { token, chatId } : null;
}

module.exports = async function handler(req, res) {
  if (!await globalLimits.enforce(req, res, { scope: 'api', limit: Number(process.env.API_RATE_LIMIT) || 140, windowSec: 60 })) return;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET' && req.query && req.query.status) {
    return res.status(200).json({ ok: true, envConfigured: !!envCreds() });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const body = req.body || {};
  let token = String(body.token || '').trim();
  let chatId = String(body.chatId || '').trim();
  let text = String(body.text || '').trim();
  if (text.length > 3800) {
    // Telegram allows 4096 characters. Cut on a line break when possible and never leave half an entity or tag (parse_mode HTML would reject it).
    text = text.slice(0, 3800);
    const nl = text.lastIndexOf('\n');
    if (nl > 2500) text = text.slice(0, nl);
    text = text.replace(/&[a-zA-Z0-9#]{0,8}$/, '').replace(/<[^>]*$/, '').trim();
  }

  let rateCounted = false;
  if (!token && !chatId) {
    const env = envCreds();
    if (!env) {
      return res.status(400).json({ ok: false, error: 'No Telegram credentials: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Vercel, or save them in the app' });
    }
    if (foreignOrigin(req)) return res.status(403).json({ ok: false, error: 'Origin not allowed' });
    // Env credentials need the owner's secret. Wrong guesses count against the per-minute limit.
    if (limited(req)) return res.status(429).json({ ok: false, error: 'Too many alerts, try again in a minute' });
    rateCounted = true;
    const secret = String(process.env.TELEGRAM_ALERT_KEY || '').trim();
    if (!secret) return res.status(403).json({ ok: false, error: 'Set TELEGRAM_ALERT_KEY on the server to use its Telegram credentials' });
    if (!crypto.timingSafeEqual(sha(String(body.key || '').trim()), sha(secret))) return res.status(403).json({ ok: false, error: 'Wrong or missing Alert Key' });
    envSends = envSends.filter((ts) => Date.now() - ts < 3600000);
    if (envSends.length >= 60) return res.status(429).json({ ok: false, error: 'Hourly alert limit reached' });
    envSends.push(Date.now());
    token = env.token;
    chatId = env.chatId;
  }
  if (!TOKEN_RE.test(token) || !CHAT_RE.test(chatId) || !text) {
    return res.status(400).json({ ok: false, error: 'Invalid Telegram token, chatId, or text' });
  }
  // The env-credentials branch above already counted this request; do not count it twice.
  if (!rateCounted && limited(req)) {
    return res.status(429).json({ ok: false, error: 'Too many alerts, try again in a minute' });
  }

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.ok) {
      return res.status(502).json({ ok: false, error: data.description || `Telegram HTTP ${r.status}` });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(502).json({ ok: false, error: err.message || 'Telegram unreachable' });
  } finally {
    clearTimeout(t);
  }
};

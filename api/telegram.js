// Telegram Bot Alert Proxy (POST /api/telegram { token, chatId, text })
module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  const body = req.body || {};
  const token = String(body.token || '').trim();
  const chatId = String(body.chatId || '').trim();
  const text = String(body.text || '').trim().slice(0, 1000);
  if (!/^[0-9]{6,15}:[A-Za-z0-9_-]{20,60}$/.test(token) || !/^-?[0-9]{4,20}$/.test(chatId) || !text) {
    return res.status(400).json({ ok: false, error: 'Invalid Telegram token, chatId, or text' });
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

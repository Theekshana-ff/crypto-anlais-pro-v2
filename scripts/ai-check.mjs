// Is the AI any good? Every day one plan each for BTC, ETH and SOL is asked from the live site and followed to its TP1 or SL. LONG and SHORT plans and their results are sent to Telegram.
// SITE_URL (repository secret, so the public logs hide it) is the site; SITE_AI_CODE (secret) only when the site asks for an access code. The AI key itself stays on the site.
import { replayVerdict } from '../public/js/aiplan.js';

export const AI_COINS = ['BTC', 'ETH', 'SOL'];
const FROM_HOUR = 6, TRIES = 3, OPEN_MS = 48 * 3600e3, FEE = 0.001, M5 = 300e3;      // Day plans stay open 2 days, as in the 10,000 replays
export const price = v => v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : v >= 1e-6 ? String(+v.toPrecision(5)) : v.toFixed(12).replace(/0+$/, '');
const pct = (p, e) => `${p >= e ? '+' : ''}${((p / e - 1) * 100).toFixed(2)}%`;
const zero = () => ({ n: 0, win: 0, loss: 0, time: 0, net: 0 });
export const newAi = () => ({ day: '', done: [], tries: 0, open: [], stats: zero(), skipped: zero(), wait: 0, nofill: 0, said: 0, saidN: 0 });

// the coin to ask about now, or null
export function due(ai, now) {
  const d = new Date(now), day = d.toISOString().slice(0, 10);
  if (ai.day !== day) Object.assign(ai, { day, done: [], tries: 0 });
  return d.getUTCHours() < FROM_HOUR || ai.tries >= TRIES ? null : AI_COINS.find(c => !ai.done.includes(c)) || null;
}

const ok = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
export function addPlan(ai, coin, answer, now) {
  const p = answer?.plan;
  if (!answer?.ok || !p) throw new Error('no plan in the answer');
  if (p.action === 'WAIT') { ai.done.push(coin); ai.wait++; return 'WAIT'; }
  const d = p.action === 'LONG' ? 1 : p.action === 'SHORT' ? -1 : 0;
  if (!d || ![p.entry, p.sl, p.tp1].every(ok) || (p.entry - p.sl) * d <= 0 || (p.tp1 - p.entry) * d <= 0) throw new Error('plan without usable levels');
  const r = answer.replay, closed = r ? r.tp1Pct + r.slPct : 0;
  ai.done.push(coin);
  ai.open.push({ coin, d, type: p.orderType || 'market', entry: p.entry, sl: p.sl, tp: p.tp1, at: now, validMs: (p.validForMin || 180) * 60e3, skip: !!replayVerdict(r)?.skip, said: closed > 0 ? r.tp1Pct / closed : null, odds: r?.filled ? [r.tp1Pct, r.slPct] : null, sent: false });
  return p.action;
}

// k: 5m candles {t,h,l,c} from the time of the plan, last one running. null = not decided yet.
// Same rules as the replays: stop first when one candle has both, no target inside the candle that fills the order.
export function outcome(s, k, now) {
  const x = k.filter(y => y.t >= s.at);
  if (!k.length || k[0].t > s.at + M5) return k.length ? { r: 'unknown' } : null;
  const risk = Math.abs(s.entry - s.sl), end = (r, exit) => ({ r, net: ((exit - s.entry) * s.d - s.entry * FEE) / risk });
  let from = s.type === 'market' ? s.at : null;
  for (const y of x) {
    const stop = s.d > 0 ? y.l <= s.sl : y.h >= s.sl, target = s.d > 0 ? y.h >= s.tp : y.l <= s.tp;
    if (from == null) {
      if (y.t >= s.at + s.validMs || target) return { r: 'nofill' };
      if (!((s.type === 'limit') === (s.d > 0) ? y.l <= s.entry : y.h >= s.entry)) continue;
      from = y.t;
      if (stop) return end('loss', s.sl);
      continue;
    }
    if (stop) return end('loss', s.sl);
    if (target) return end('win', s.tp);
    if (y.t + M5 >= from + OPEN_MS && y.t + M5 <= now) return end('time', y.c);
  }
  return null;
}

export function settle(ai, s, o) {
  ai.open = ai.open.filter(x => x !== s);
  if (o.r === 'unknown') return;
  if (o.r === 'nofill') { ai.nofill++; return; }
  const add = x => { x.n++; x[o.r]++; x.net += o.net; };
  add(s.skip ? ai.skipped : ai.stats);
  if (s.said != null && o.r !== 'time') { ai.said += s.said; ai.saidN++; ai.hit = (ai.hit || 0) + (o.r === 'win' ? 1 : 0); }
}

const HEAD = '🧪 AI පරීක්ෂණයක් විතරයි (ලාභද කියලා තාම දන්නේ නැහැ)';
const side = s => `${s.d > 0 ? '🟢 LONG' : '🔴 SHORT'} ${s.coin}/USDT · Day`;
const clock = t => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Colombo', hour: '2-digit', minute: '2-digit' });
export function planMessage(s) {
  const how = { market: 'දැන් මිලට (market)', limit: 'limit order: මිල Entry එකට ආවොත් විතරයි', stop: 'stop order: මිල Entry එක පහු කළොත් විතරයි' }[s.type];
  return `${HEAD}
${side(s)}
${s.skip ? '\n⛔ 10,000 replay එකෙන් මේක පාඩුයි. ගන්න එපා.\n' : ''}
Entry: ${price(s.entry)} · ${how}
Stop Loss: ${price(s.sl)} (${pct(s.sl, s.entry)})
Take Profit 1: ${price(s.tp)} (${pct(s.tp, s.entry)})
${s.odds ? `\n10,000 replay: TP ${s.odds[0]}% · SL ${s.odds[1]}%` : ''}
Entry එක වලංගු ${clock(s.at + s.validMs)} වෙනකල් (ලංකාවේ වෙලාව).
ඇත්ත සල්ලි දාන්න එපා, paper trade විතරයි. ⭐ signals මේකෙන් වෙනස්.`;
}
export const planResult = (s, o) => `${HEAD}
${{ win: '✅ TP වැදුණා', loss: '❌ SL වැදුණා', time: '⏱ දින 2ක් ගියා, close කරන්න', nofill: '➖ Entry එකට ආවේ නැහැ, order එක අයින් කරන්න' }[o.r]} · ${side(s)}
Entry ${price(s.entry)}${o.net == null ? '' : ` · ${o.net >= 0 ? '+' : ''}${o.net.toFixed(2)}R (fees එක්ක)`}`;

export function aiText(ai) {
  const line = (name, x) => `${name}: ${x.n}${x.n ? ` · ✅ ${x.win} · ❌ ${x.loss} · ⏱ ${x.time} · ${x.net >= 0 ? '+' : ''}${x.net.toFixed(2)}R` : ''}`;
  if (!ai.stats.n && !ai.skipped.n && !ai.open.length && !ai.wait && !ai.nofill) return '';
  return `🤖 AI plans පරීක්ෂණය (දවසට ${AI_COINS.length}යි, ඇත්ත trades නෙවෙයි)
${line('ගන්න පුළුවන් කිව්ව', ai.stats)}
${line('⛔ අතහරින්න කිව්ව', ai.skipped)}
WAIT ${ai.wait} · fill නොවුණු ${ai.nofill} · දැන් යන ${ai.open.length}${ai.saidN >= 10 ? `\n10,000 replay එක TP ${Math.round(ai.said / ai.saidN * 100)}% කිව්වා, ඇත්තට ${Math.round(ai.hit / ai.saidN * 100)}%` : ''}
Trades 100ක් යනකල් තීරණයක් ගන්න එපා.`;
}

export async function runAi(ai, { site, code, json, send, now = Date.now(), log = console.log }) {
  for (const s of [...ai.open]) try {
    const list = await json(`https://data-api.binance.vision/api/v3/klines?symbol=${s.coin}USDT&interval=5m&startTime=${Math.ceil(s.at / M5) * M5}&limit=1000`);
    const o = outcome(s, list.map(x => ({ t: +x[0], h: +x[2], l: +x[3], c: +x[4] })), now);
    if (!o) continue;
    if (s.sent && o.r !== 'unknown') await send(planResult(s, o));      // a failed message leaves the plan open: tried again on the next run
    settle(ai, s, o); log('AI plan', s.coin, o.r);
  } catch (e) { log('AI plan', s.coin, 'not settled:', /^Telegram/.test(e.message) ? e.message : 'no candles'); }
  const tell = async () => { for (const s of ai.open) if (s.sent === false && Date.now() < s.at + s.validMs) try { await send(planMessage(s)); s.sent = true; } catch (_) { log('AI plan', s.coin, 'message not sent'); } };
  await tell();
  const coin = due(ai, now);
  if (!coin) return;
  ai.tries++;
  try {
    const u = new URL('/api/ai', site);
    if (u.protocol !== 'https:') throw new Error('SITE_URL must start with https://');
    const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(code ? { 'x-ai-code': code } : {}) }, body: JSON.stringify({ task: 'tradeplan', pair: `${coin}USDT`, tf: '4H', preset: 'Day', lang: 'en' }), signal: AbortSignal.timeout(65000), redirect: 'error' });
    if (!r.ok) throw new Error(`HTTP ${r.status}${r.status === 401 ? ' (access code)' : ''}`);
    log('AI plan', coin, addPlan(ai, coin, await r.json(), Date.now()));
    ai.tries = 0;
    await tell();
  } catch (e) { log('AI plan', coin, 'failed:', /^(HTTP|SITE_URL|no plan|plan without)/.test(e.message) ? e.message : 'site not reachable'); }
}

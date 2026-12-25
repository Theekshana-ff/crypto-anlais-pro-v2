// 24h Telegram signals. Run every 15 minutes by .github/workflows/telegram-signals.yml, no browser needed.
// Same rule and code as the trade card on the site (4H breakout, closed candles), only for the ten coins that were tested.
// The logs of a public repository are public: never print the token, the chat id or a request URL.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { advance, netR, replay, tooLate } from '../public/js/of-trade.js';

const MS = 4 * 3600e3, FEE = 0.0011;
export const COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'DOGE', 'ADA', 'LINK', 'AVAX', 'LTC'];
const NOTE = 'මේ rule එක ලාභයි කියලා තාම ඔප්පු වෙලා නැහැ (පරණ test: win 54%, +0.05R). මුලින් paper trade කරන්න.';

export const price = v => v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 1 }) : String(+v.toPrecision(5));
const pct = (p, e) => `${p >= e ? '+' : ''}${((p / e - 1) * 100).toFixed(2)}%`;
const r2 = v => `${v >= 0 ? '+' : ''}${v.toFixed(2)}R`;
const side = d => d > 0 ? '🟢 LONG' : '🔴 SHORT';
const record = s => s.stats.n ? `මෙතෙක් signals ${s.stats.n}: ✅ ${s.stats.win} · ❌ ${s.stats.loss} · ⏱ ${s.stats.time} · එකතුව ${r2(s.stats.net)}` : 'තාම ඉවර වුණු signals නැහැ.';

export const newState = () => ({ open: {}, seen: {}, stats: { n: 0, win: 0, loss: 0, time: 0, net: 0 }, week: '' });

// k: 4H candles {t,o,h,l,c,v}, the last one still running
export const usable = (k, now) => Array.isArray(k) && k.length >= 60 && now >= k.at(-1).t && now - k.at(-1).t < MS;

export function entryText(coin, s, now, src, sameSide) {
  const lossPct = Math.abs(s.sl / s.entry - 1) + FEE;
  return `${side(s.d)} ${coin}/USDT · 4H

Entry: ${price(s.entry)} (දැන් ${price(now)})
Stop Loss: ${price(s.sl)} (${pct(s.sl, s.entry)})
Take Profit: ${price(s.tp)} (${pct(s.tp, s.entry)})

R:R 1:1 · fees එක්ක TP ${r2(netR(s, s.tp))} / SL ${r2(netR(s, s.sl))}
Balance $100 නම් ගන්න ප්‍රමාණය ≈ $${(0.25 / lossPct).toFixed(2)} (පාඩුව $0.25)
Enter වෙන්න පුළුවන් ${price(s.entry - Math.abs(s.entry - s.sl) * 0.25)} – ${price(s.entry + Math.abs(s.entry - s.sl) * 0.25)} අතර විතරයි. ඊට එහා ගියොත් අතාරින්න.
${sameSide ? `⚠ එකම පැත්තට තව signals ${sameSide}ක් දැන් යනවා. Coins එකට යන නිසා risk එක ලොකු වෙනවා.\n` : ''}
${NOTE}
Data: ${src}. Site එකේ card එකත් බලන්න.`;
}

export function resultText(coin, s, state) {
  const what = { win: '✅ TP වැදුණා', loss: '❌ SL වැදුණා', time: '⏱ දින 10ක් ගියා, close කරන්න' }[s.r];
  return `${what} · ${coin}/USDT ${s.d > 0 ? 'LONG' : 'SHORT'}
Entry ${price(s.entry)} → ${price(s.exit)} · ${r2(s.net)} (fees එක්ක)

${record(state)}`;
}

// One coin: closes the announced trade when it is over, announces a new one while it can still be entered.
// The state changes only after send() succeeded, so a failed message is tried again on the next run.
export async function step(state, coin, k, src, now, send) {
  if (!usable(k, now)) return false;
  const cur = state.open[coin];
  if (cur) {
    const s = advance(cur, k, MS);
    if (!s.r) return true;
    if (s.r !== 'unknown') {
      const st = state.stats, stats = { ...st, n: st.n + 1, [s.r]: st[s.r] + 1, net: st.net + s.net };
      await send(resultText(coin, s, { stats }));
      state.stats = stats;
    }
    delete state.open[coin];
  }
  const s = replay(k, MS).open, last = k.at(-1);
  if (!s || tooLate(s, last, MS) || state.seen[coin] >= s.t) return true;
  const same = Object.values(state.open).filter(o => o.d === s.d).length;
  await send(entryText(coin, s, last.c, src, same));
  state.open[coin] = s; state.seen[coin] = s.t;
  return true;
}

export function statusText(state, ok, manual) {
  const open = Object.entries(state.open).map(([c, s]) => `• ${c} ${s.d > 0 ? 'LONG' : 'SHORT'} · Entry ${price(s.entry)} · SL ${price(s.sl)} · TP ${price(s.tp)}`);
  return `${manual ? '✅ Telegram signals වැඩ කරනවා' : '📊 සතියේ වාර්තාව'}
Coins ${ok}/${COINS.length} data හරි · 4H

${open.length ? 'දැන් යන signals:\n' + open.join('\n') : 'දැන් signals නැහැ. Setup එකක් ආවම message එකක් එනවා.'}

${record(state)}
${NOTE}`;
}

async function json(url, opt = {}) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
let bybit = true;      // refused in some countries: after one refusal the rest of the run uses Binance
async function candles(coin) {
  if (bybit) try {
    const list = (await json(`https://api.bybit.com/v5/market/kline?category=linear&symbol=${coin}USDT&interval=240&limit=300`)).result.list;
    if (list.length >= 60) return { src: 'Bybit', k: [...list].reverse().map(x => ({ t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] })) };
  } catch (_) { bybit = false; }
  const list = await json(`https://data-api.binance.vision/api/v3/klines?symbol=${coin}USDT&interval=4h&limit=300`);
  return { src: 'Binance', k: list.map(x => ({ t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] })) };
}

async function main() {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim(), chat = (process.env.TELEGRAM_CHAT_ID || '').trim();
  const file = process.env.STATE_FILE || 'signals-state.json', manual = process.env.MANUAL === '1';
  if (!token || !chat) {
    console.log('TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID are not set in the repository secrets: nothing sent.');
    process.exitCode = manual ? 1 : 0;      // no failure e-mail every 15 minutes before the setup is done
    return;
  }
  const send = async text => {
    let j;
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text }), signal: AbortSignal.timeout(10000) });
      j = await r.json();
    } catch (_) { throw new Error('Telegram unreachable'); }
    if (!j.ok) throw new Error(`Telegram refused the message (${j.error_code})`);
  };
  let state = newState();
  try { state = { ...state, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (_) {}

  const data = await Promise.all(COINS.map(c => candles(c).catch(e => ({ err: e.message }))));
  let ok = 0, failed = false;
  for (const [i, c] of COINS.entries()) {
    try {
      const good = !data[i].err && await step(state, c, data[i].k, data[i].src, Date.now(), send);
      if (good) ok++;
      console.log(c, good ? data[i].src : `no usable data ${data[i].err || ''}`, state.open[c] ? 'open' : '-');
    } catch (e) { failed = true; console.log(c, e.message); }
  }
  // Monday 02:00 UTC = 07:30 in Sri Lanka. It also shows that the service is still alive.
  const d = new Date(), week = d.toISOString().slice(0, 10);
  const weekly = d.getUTCDay() === 1 && d.getUTCHours() >= 2 && state.week !== week;
  if (manual || weekly) try { await send(statusText(state, ok, manual)); if (weekly) state.week = week; } catch (e) { failed = true; console.log(e.message); }
  fs.writeFileSync(file, JSON.stringify(state));
  if (failed || !ok) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

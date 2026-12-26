// 24h Telegram signals. Run every 15 minutes by .github/workflows/telegram-signals.yml, no browser needed.
// Same rule and code as the trade card on the site (4H breakout, closed candles), only for the twenty coins that were tested.
// The logs of a public repository are public: never print the token, the chat id or a request URL.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { advance, netR, replay, strongAt, tooLate } from '../public/js/of-trade.js';
import { ALL_TEST, COINS, testOf } from '../public/js/tested.js';
import { stepsAt, STEPS_TEST } from '../public/js/of-setup.js';
import { lastClosed, marketOf, strengthAt } from '../public/js/methods5.js';
import { chartPng } from './signal-chart.mjs';
import { aiText, newAi, price, runAi } from './ai-check.mjs';

const MS = 4 * 3600e3, FEE = 0.0011;
const note = t => `මේ rule එක ලාභයි කියලා තාම ඔප්පු වෙලා නැහැ (පරණ test: win ${t.win}%, +${t.r.toFixed(2)}R). මුලින් paper trade කරන්න.`;

const pct = (p, e) => `${p >= e ? '+' : ''}${((p / e - 1) * 100).toFixed(2)}%`;
const r2 = v => `${v >= 0 ? '+' : ''}${v.toFixed(2)}R`;
const side = d => d > 0 ? '🟢 LONG' : '🔴 SHORT';
const line = (name, x) => x.n ? `\n${name} ${x.n}: ✅ ${x.win} · ❌ ${x.loss} · ⏱ ${x.time} · ${r2(x.net)}` : '';
const record = s => s.stats.n ? `මෙතෙක් signals ${s.stats.n}: ✅ ${s.stats.win} · ❌ ${s.stats.loss} · ⏱ ${s.stats.time} · එකතුව ${r2(s.stats.net)}${line('⭐ Strong', s.strong)}${line('⭐ නැති', s.weak)}` : 'තාම ඉවර වුණු signals නැහැ.';

const zero = () => ({ n: 0, win: 0, loss: 0, time: 0, net: 0 });
const count = (x, s) => ({ ...x, n: x.n + 1, [s.r]: x[s.r] + 1, net: x.net + s.net });
export const newState = () => ({ open: {}, seen: {}, stats: zero(), strong: zero(), weak: zero(), week: '', ai: newAi() });

// k: 4H candles {t,o,h,l,c,v}, the last one still running
export const usable = (k, now) => Array.isArray(k) && k.length >= 60 && now >= k.at(-1).t && now - k.at(-1).t < MS;

// the three steps of the Order Flow page; no line when the buy / sell volume is missing
const stepsLine = s => s.steps == null ? '' : s.steps === 3 && s.strong ? `\n🏆 හොඳම setup එක: පියවර 3/3 + ⭐ (win ${STEPS_TEST.best[1]}%)` : `\n⚠ පියවර ${s.steps}/3. දුර්වලයි, අතහරින්න (win ${STEPS_TEST.rest[1]}%)`;

const marketLine = s => !s.market ? '' : s.market.side === s.d ? `\n✅ Market එකත් මේ පැත්තට (coins ${s.market.of}න් ${s.market.n}ක් EMA200 උඩින්)`
  : `\n⚠ Market එක මේ පැත්තට නැහැ (coins ${s.market.of}න් ${s.market.n}ක් EMA200 උඩින්), පරිස්සම් වෙන්න`;

export function entryText(coin, s, now, src, sameSide) {
  const test = testOf(coin), [, win, avg] = test[s.strong ? 'yes' : 'no'], old = `පරණ test: win ${win}%, +${avg.toFixed(2)}R`;
  const lossPct = Math.abs(s.sl / s.entry - 1) + FEE;
  return `${s.strong ? '⭐ STRONG ' : ''}${side(s.d)} ${coin}/USDT · 4H
${s.strong ? `Volume 2x ට වැඩියි + 4H trend එකත් මේ පැත්තට (${old})` : `⭐ නැහැ: volume හරි trend හරි මදි (${old})`}${stepsLine(s)}${marketLine(s)}

Entry: ${price(s.entry)} (දැන් ${price(now)})
Stop Loss: ${price(s.sl)} (${pct(s.sl, s.entry)})
Take Profit: ${price(s.tp)} (${pct(s.tp, s.entry)})

R:R 1:1 · fees එක්ක TP ${r2(netR(s, s.tp))} / SL ${r2(netR(s, s.sl))}
Balance $100 නම් ගන්න ප්‍රමාණය ≈ $${(0.25 / lossPct).toFixed(2)} (පාඩුව $0.25)
Enter වෙන්න පුළුවන් ${price(s.entry - Math.abs(s.entry - s.sl) * 0.25)} – ${price(s.entry + Math.abs(s.entry - s.sl) * 0.25)} අතර විතරයි. ඊට එහා ගියොත් අතාරින්න.
${sameSide ? `⚠ එකම පැත්තට තව signals ${sameSide}ක් දැන් යනවා. Coins එකට යන නිසා risk එක ලොකු වෙනවා.\n` : ''}
${note(test)}
Data: ${src}. Site එකේ card එකත් බලන්න.`;
}

export function resultText(coin, s, state) {
  const what = { win: '✅ TP වැදුණා', loss: '❌ SL වැදුණා', time: '⏱ දින 10ක් ගියා, close කරන්න' }[s.r];
  return `${what}${s.strong ? ' ⭐' : ''} · ${coin}/USDT ${s.d > 0 ? 'LONG' : 'SHORT'}
Entry ${price(s.entry)} → ${price(s.exit)} · ${r2(s.net)} (fees එක්ක)

${record(state)}`;
}

// One coin: closes the announced trade when it is over, announces a new one while it can still be entered.
// The state changes only after send() succeeded, so a failed message is tried again on the next run.
export async function step(state, coin, k, src, now, send, market = null) {
  if (!usable(k, now)) return false;
  const cur = state.open[coin];
  if (cur) {
    const s = advance(cur, k, MS);
    if (!s.r) return true;
    if (s.r !== 'unknown') {
      const kind = s.strong === true ? 'strong' : s.strong === false ? 'weak' : null;      // trades announced before the ⭐ existed count only in the total
      const next = { strong: state.strong, weak: state.weak, stats: count(state.stats, s) };
      if (kind) next[kind] = count(state[kind], s);
      await send(resultText(coin, s, next));
      Object.assign(state, next);
    }
    delete state.open[coin];
  }
  const o = replay(k, MS).open, s = o && { ...o, strong: strongAt(k, o) }, read = o && stepsAt(k.filter(x => x.t < o.t), o.d), last = k.at(-1);
  if (read) s.steps = read.count;
  const whole = s && market && strengthAt(market, s.t - MS);
  if (whole) s.market = { side: whole.side, n: whole.n, of: whole.of };
  if (!s || tooLate(s, last, MS) || state.seen[coin] >= s.t) return true;
  const same = Object.values(state.open).filter(o => o.d === s.d).length;
  await send(entryText(coin, s, last.c, src, same), { coin, k, s });
  state.open[coin] = s; state.seen[coin] = s.t;
  return true;
}

export function statusText(state, ok, manual) {
  const open = Object.entries(state.open).map(([c, s]) => `• ${s.strong ? '⭐ ' : ''}${c} ${s.d > 0 ? 'LONG' : 'SHORT'} · Entry ${price(s.entry)} · SL ${price(s.sl)} · TP ${price(s.tp)}`);
  return `${manual ? '✅ Telegram signals වැඩ කරනවා' : '📊 සතියේ වාර්තාව'}
Coins ${ok}/${COINS.length} data හරි · 4H

${open.length ? 'දැන් යන signals:\n' + open.join('\n') : 'දැන් signals නැහැ. Setup එකක් ආවම message එකක් එනවා.'}

${record(state)}
${aiText(state.ai) ? `\n${aiText(state.ai)}\n` : ''}${note(ALL_TEST)}`;
}

async function json(url, opt = {}) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
let bybit = true;      // refused in some countries: after one refusal the rest of the run uses Binance
async function candles(coin) {
  if (bybit) try {
    const list = (await json(`https://api.bybit.com/v5/market/kline?category=linear&symbol=${coin}USDT&interval=240&limit=500`)).result.list;
    if (list.length >= 60) return { src: 'Bybit', k: [...list].reverse().map(x => ({ t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] })) };
  } catch (_) { bybit = false; }
  const list = await json(`https://data-api.binance.vision/api/v3/klines?symbol=${coin}USDT&interval=4h&limit=500`);
  return { src: 'Binance', k: list.map(x => ({ t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5], b: +x[9] })) };
}

async function main() {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim(), chat = (process.env.TELEGRAM_CHAT_ID || '').trim();
  const file = process.env.STATE_FILE || 'signals-state.json', manual = process.env.MANUAL === '1';
  if (!token || !chat) {
    console.log('TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID are not set in the repository secrets: nothing sent.');
    process.exitCode = manual ? 1 : 0;      // no failure e-mail every 15 minutes before the setup is done
    return;
  }
  const call = async (method, opt) => {
    let j;
    try { j = await (await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', signal: AbortSignal.timeout(15000), ...opt })).json(); } catch (_) { throw new Error('Telegram unreachable'); }
    if (!j.ok) throw new Error(`Telegram refused the message (${j.error_code})`);
  };
  // chart: { coin, k, s } adds the picture. Without one, or when Telegram does not take it, the same text goes out alone.
  const send = async (text, chart) => {
    const png = chart && text.length <= 1024 ? await chartPng(chart.coin, chart.k, chart.s) : null;      // 1024 = Telegram's caption limit
    if (png) try {
      const body = new FormData();
      body.append('chat_id', chat); body.append('caption', text); body.append('photo', new Blob([png], { type: 'image/png' }), 'chart.png');
      return await call('sendPhoto', { body });
    } catch (e) { console.log('picture not sent:', e.message); }
    await call('sendMessage', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text }) });
  };
  let state = newState();
  try { state = { ...state, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (_) {}

  const data = await Promise.all(COINS.map(c => candles(c).catch(e => ({ err: e.message }))));
  // 500 candles only for the EMA 200 of the whole market; every signal is still read on the last 300
  const market = marketOf(Object.fromEntries(COINS.map((c, i) => [c, data[i].k?.filter(x => x.t <= lastClosed(Date.now()))])));
  for (const d of data) if (d.k) d.k = d.k.slice(-300);
  let ok = 0, failed = false;
  for (const [i, c] of COINS.entries()) {
    try {
      const good = !data[i].err && await step(state, c, data[i].k, data[i].src, Date.now(), send, market);
      if (good) ok++;
      console.log(c, good ? data[i].src : `no usable data ${data[i].err || ''}`, state.open[c] ? 'open' : '-');
    } catch (e) { failed = true; console.log(c, e.message); }
  }
  fs.writeFileSync(file, JSON.stringify(state));      // signals are safe before the slower AI part starts
  if (process.env.SITE_URL) try { await runAi(state.ai, { site: process.env.SITE_URL.trim(), code: (process.env.SITE_AI_CODE || '').trim(), json, send }); } catch (_) { console.log('AI check failed'); }
  // Monday 02:00 UTC = 07:30 in Sri Lanka. It also shows that the service is still alive.
  const d = new Date(), week = d.toISOString().slice(0, 10);
  const weekly = d.getUTCDay() === 1 && d.getUTCHours() >= 2 && state.week !== week;
  if (manual || weekly) try { await send(statusText(state, ok, manual), manual && data[0].k ? { coin: COINS[0], k: data[0].k, s: state.open[COINS[0]] || null } : undefined); if (weekly) state.week = week; } catch (e) { failed = true; console.log(e.message); }
  fs.writeFileSync(file, JSON.stringify(state));
  if (failed || !ok) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

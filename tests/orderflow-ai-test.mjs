// v2.49.0: AI analysis gets REAL taker flow (Bybit recent prints) in its dossier; junk requests no longer burn the daily AI quota.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const mk = require('../lib/ai-market.js');
const T0 = 1_800_000_000_000;
const trades = Array.from({ length: 400 }, (_, i) => ({ t: T0 + i * 500, p: 100 + i * 0.001, v: i % 50 === 0 ? 20 : 0.5, buy: i % 4 !== 0 }));
const lf = mk.liveFlowOf(trades);
ok(lf && lf.deltaPctWindow > 20 && lf.deltaPctWindow < 40 && Number.isFinite(lf.deltaPctLast60s) && lf.windowSec === 200 && lf.bigPrints >= 2, 'liveFlowOf buy-heavy stream: ' + JSON.stringify(lf));
ok(mk.liveFlowOf(null) === null && mk.liveFlowOf(trades.slice(0, 10)) === null, 'too few prints => null (never guessed)');

// collect(): Bybit prints are parsed, and an unreachable Bybit just leaves them out
const deps = require('../lib/ai-deps.js');
const realFetch = deps.fetch;
const kl = (n, step) => Array.from({ length: n }, (_, i) => [T0 - (n - i) * step, '100', '101', '99', '100', '10', T0 - (n - i) * step + step - 1, '1000', 5, '6', '600', '0']);
const router = (bybit) => async (url) => {
  const u = String(url);
  const json = (b) => ({ ok: true, json: async () => b });
  if (u.includes('api.bybit.com')) return bybit ? json({ result: { list: trades.map((x) => ({ time: String(x.t), price: String(x.p), size: String(x.v), side: x.buy ? 'Buy' : 'Sell' })) } }) : { ok: false, json: async () => ({}) };
  if (u.includes('/klines')) { const m = /interval=(\w+)/.exec(u)[1]; return json(kl(300, { '5m': 300e3, '15m': 900e3, '1h': 3600e3, '4h': 14400e3, '1d': 86400e3 }[m])); }
  if (u.includes('ticker/price')) return json({ price: '100' });
  return { ok: false, json: async () => ({}) };
};
deps.fetch = router(true);
let d = await mk.collect('BTCUSDT', ['4H', '1H', '15m'], T0 + 1e6);
ok(Array.isArray(d.liveTrades) && d.liveTrades.length === 400 && d.liveTrades[0].buy !== undefined, 'collect keeps Bybit prints');
deps.fetch = router(false);
d = await mk.collect('BTCUSDT', ['4H', '1H', '15m'], T0 + 1e6);
ok(d.liveTrades === null && d.candles['1H'] && d.candles['1H'].length > 100, 'Bybit unreachable => no live flow, rest of the data intact');
deps.fetch = realFetch;

// daily quota is not burnt by malformed requests
process.env.AI_API_KEY = 'sk-test-0000000000000000000000'; process.env.AI_DAILY_LIMIT = '2';
const handler = require('../api/ai.js'); handler._resetLimits();
const call = async (body, ip) => { let out = {}; const res = { setHeader() {}, status(c) { out.code = c; return this; }, json(b) { out.body = b; return this; } }; await handler({ method: 'POST', headers: { 'x-real-ip': ip }, socket: { remoteAddress: ip }, body }, res); return out; };
for (let i = 0; i < 6; i++) await call({ task: 'nope' }, '10.0.0.' + i);
for (let i = 0; i < 4; i++) await call('{bad json', '10.0.1.' + i);
const r = await call({ task: 'ask', pair: 'BTCUSDT', tf: '1H' }, '10.0.2.1');
ok(r.code === 400 && /question/i.test(r.body.error), 'after junk, a real request still reaches validation instead of "daily limit": ' + JSON.stringify(r));
if (fails) { console.log(fails + ' failure(s)'); process.exit(1); }
console.log('orderflow-ai-test OK');

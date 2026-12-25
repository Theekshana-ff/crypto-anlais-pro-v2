// 10,000 replays of an AI plan, and the Claude request that leaves room for thinking.
import { createRequire } from 'module';
import { replayVerdict, planText } from '../public/js/aiplan.js';
const require = createRequire(import.meta.url);
const { replayPlan } = require('../lib/ai-sim.js');
const deps = require('../lib/ai-deps.js');
const engine = require('../lib/ai-engine.js');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };

// candles with a strong up drift: the odds must not lean to the long side because of it
let p = 100, s = 5;
const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const k = Array.from({ length: 300 }, () => { const o = p; p *= 1 + (rnd() - 0.5) * 0.01 + 0.002; return { h: Math.max(o, p) * 1.001, l: Math.min(o, p) * 0.999, c: p }; });
const at = (d, orderType, e, r, rr) => ({ d, orderType, entry: e, sl: e - d * r, tp1: e + d * r * rr, tp2: e + d * r * rr * 1.5 });
const o = { price: 100, bars: 192, fee: 0 };
const L = replayPlan(k, at(1, 'market', 100, 1.5, 1), o), S = replayPlan(k, at(-1, 'market', 100, 1.5, 1), o);
ok(L.replays === 10000 && L.filled === 10000 && L.fillPct === 100, 'market order: 10,000 replays, all filled');
ok(Math.abs(L.tp1Pct + L.slPct + L.openPct - 100) < 0.2, 'the three outcomes add up to 100%');
// The same candles with the drift put back would give the long almost every time: play them forward without the correction.
let up = 0; for (let r = 0; r < 2000; r++) { let q = 100; while (q > 98.5 && q < 101.5) q *= 1 + (rnd() - 0.5) * 0.01 + 0.002; if (q >= 101.5) up++; }
ok(up / 20 > 75 && Math.abs(L.tp1Pct - 50) < 10 && Math.abs(S.tp1Pct - 50) < 10, `1:1 stays near 50/50 both ways, drift removed: ${L.tp1Pct} ${S.tp1Pct}, with drift ${up / 20}`);
ok(JSON.stringify(L) === JSON.stringify(replayPlan(k, at(1, 'market', 100, 1.5, 1), o)), 'same plan, same candles, same numbers');
const far = replayPlan(k, at(1, 'market', 100, 1.5, 3), o);
ok(far.tp1Pct < L.tp1Pct && far.needPct === 25 && L.needPct === 50, 'a further target is hit less often and needs fewer wins');
ok(L.tp2Pct < L.tp1Pct, 'TP2 less often than TP1');
for (const [d, t, e] of [[1, 'limit', 99], [-1, 'limit', 101], [1, 'stop', 101], [-1, 'stop', 99]]) {
  const near = replayPlan(k, at(d, t, e, 1.5, 2), { ...o, fillBars: 12 }), off = replayPlan(k, at(d, t, 100 + (e - 100) * 4, 1.5, 2), { ...o, fillBars: 12 });
  ok(near.fillPct > 20 && near.fillPct < 100 && off.fillPct < near.fillPct, `${d} ${t}: a waiting order fills sometimes, a far one less: ${near.fillPct} ${off.fillPct}`);
}
const fee = replayPlan(k, at(1, 'market', 100, 1.5, 1), { ...o, fee: 0.001 });
ok(fee.avgR < L.avgR && fee.needPct > 50, 'fees lower the average and raise the needed share');
ok(replayPlan(k.slice(0, 50), at(1, 'market', 100, 1, 1), o) === null && replayPlan(null, at(1, 'market', 100, 1, 1), o) === null, 'too few candles: no numbers');

ok(replayVerdict(null) === null && replayVerdict({ filled: 0, fillPct: 0 }).cls === 'down', 'verdict: never filled');
const v = (a, b, n) => replayVerdict({ filled: 9000, fillPct: 90, tp1Pct: a, slPct: b, openPct: 100 - a - b, needPct: n }).cls;
ok(v(20, 75, 40) === 'down' && v(40, 55, 42) === '' && v(60, 35, 42) === 'up' && v(20, 10, 40) === '', 'verdict follows the needed share');
const badPlan = { plan: { action: 'LONG', direction: 'long', entry: 1, sl: 0.9, tp1: 1.2 }, replay: { filled: 8550, fillPct: 85.5, tp1Pct: 25, slPct: 75, openPct: 0, needPct: 31.1 } };
ok(replayVerdict(badPlan.replay).skip && /Do not take/.test(planText('BTCUSDT', [], badPlan)) && !replayVerdict({ filled: 1, fillPct: 1 }).skip && !replayVerdict(L).skip, 'only a plan that loses in the replays is marked: do not take');
ok(/10,000 replays: TP1 first/.test(planText('BTCUSDT', [], { plan: { action: 'LONG', direction: 'long', entry: 1, sl: 0.9, tp1: 1.2 }, replay: L })), 'copied plan carries the odds');

const seen = [];
const say = (j) => { deps.fetch = async (u, q) => { seen.push(JSON.parse(q.body)); return { ok: true, status: 200, json: async () => j }; }; };
const prov = (model) => ({ style: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', key: 'k', model });
say({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"a":1}' }] });
const r = await engine.complete(prov('claude-haiku-5-5'), { system: 's', user: 'u', json: true, maxTokens: 1300, effort: 'medium' });
ok(r.data.a === 1 && seen[0].max_tokens > 5000 && seen[0].output_config.effort === 'medium', 'Claude 5: room for thinking, effort set');
await engine.complete(prov('claude-haiku-4-5'), { system: 's', user: 'u', maxTokens: 700 });
ok(seen[1].max_tokens === 700 && !seen[1].output_config, 'older Claude models: request unchanged');
say({ choices: [{ message: { content: 'hi' } }] });
const oa = (model) => ({ style: 'openai', baseUrl: 'https://x.example/v1', key: 'k', model });
for (const m of ['gemini-3.6-flash', 'openai/gpt-oss-120b', 'gpt-4o-mini']) await engine.complete(oa(m), { system: 's', user: 'u', maxTokens: 1300 });
ok(seen[2].max_tokens === 7300 && seen[2].reasoning_effort === 'low' && seen[3].max_tokens === 2800 && seen[4].max_tokens === 1300 && !seen[4].reasoning_effort, 'free Gemini / Groq models: room for thinking; others unchanged');
say({ stop_reason: 'refusal', content: [] });
let msg = ''; try { await engine.complete(prov('claude-haiku-5-5'), { system: 's', user: 'u' }); } catch (e) { msg = e.message; }
ok(/declined/.test(msg), 'a refusal is named');

const failWith = async (status, text) => { deps.fetch = async () => ({ ok: false, status, text: async () => text }); try { await engine.complete(oa('gemini-3.6-flash'), { system: 's', user: 'u' }); } catch (e) { return e.message; } };
ok(/rejected the API key/.test(await failWith(400, 'API key not valid. Please pass a valid API key.')) && /HTTP 400/.test(await failWith(400, 'bad field')) && /busy/.test(await failWith(503, '')), 'Gemini: wrong key and busy are named');

if (fails) process.exit(1);
console.log('AI REPLAY TESTS PASSED');
process.exit(0);

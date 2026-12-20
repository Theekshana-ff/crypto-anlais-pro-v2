// v2.51.0: independent verification of the AI trade plan (grade capped by data, stop / target placement, macro event, data gaps).
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const v = require(path.join(root, 'lib/ai-verify.js'));
const tp = require(path.join(root, 'lib/ai-tradeplan.js'));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };

const tfs = ['4H', '1H', '15m'];
const up = { structure: 'uptrend (HH+HL)', emaStack: 'bullish', rangePosPct: 20 };
const dn = { structure: 'downtrend (LH+LL)', emaStack: 'bearish', rangePosPct: 85 };
const bullFacts = () => ({
  tfs, trend: { '4H': up, '1H': up, '15m': up },
  sweeps: { '4H': [], '1H': [{ side: 'lows swept (sell-side liquidity taken)', level: 99, age: 2 }] },
  flow: { '1H': { deltaPct5: 14, cvdTrend: 'rising', divergence: 'bullish (price at the low, CVD rising)' }, '15m': { deltaPct5: 9, cvdTrend: 'rising', divergence: 'none' } },
  liveFlow: { deltaPctWindow: 12, deltaPctLast60s: 15, bigPrintsRead: 'big buyers' },
  derivs: { fundingPct: -0.06, oiRead4h: 'OI up + price up: new longs', accountsLongShortRatio: 0.7, takerBuySellRatio6h: 1.1 }
});
const bearFacts = () => ({
  tfs, trend: { '4H': dn, '1H': dn, '15m': dn },
  sweeps: { '4H': [], '1H': [{ side: 'highs swept (buy-side liquidity taken)', level: 101, age: 1 }] },
  flow: { '1H': { deltaPct5: -14, cvdTrend: 'falling', divergence: 'bearish (price at the high, CVD fading)' }, '15m': { deltaPct5: -9, cvdTrend: 'falling', divergence: 'none' } },
  liveFlow: { deltaPctWindow: -12, deltaPctLast60s: -15, bigPrintsRead: 'big sellers' },
  derivs: { fundingPct: 0.08, oiRead4h: 'OI up + price down: new shorts', accountsLongShortRatio: 2.5, takerBuySellRatio6h: 0.9 }
});
const level = { entry: 100, sl: 98.8, tp1: 102.2, tp2: 104 };
const levels = [{ id: 'U1', price: 105, kind: 'PDH', liq: true }, { id: 'D1', price: 97, kind: 'PDL', liq: true }];
const base = { action: 'LONG', level, levels, atrM: 1, price: 100, quality: { futures: true, liveFlow: true, orderBook: true } };

// all groups agree => A is allowed; everything against => C
{
  const r = v.verifyPlan({ ...base, facts: bullFacts() });
  ok(r.aligned === 5 && r.against === 0 && r.cap === 'A' && r.groups.every((g) => g.state === 'ok'), 'all five groups confirm a long: ' + JSON.stringify(r.groups.map((g) => g.state)));
  const s = v.verifyPlan({ ...base, action: 'SHORT', level: { entry: 100, sl: 101.2, tp1: 97.8, tp2: 96 }, facts: bearFacts() });
  ok(s.aligned === 5 && s.cap === 'A', 'all five groups confirm a short');
  const bad = v.verifyPlan({ ...base, facts: bearFacts() });
  ok(bad.against >= 4 && bad.cap === 'C' && bad.counterTrend, 'a long into a clear downtrend with bearish data is grade C: ' + bad.cap);
}
// counter-trend: structure against but a sweep / order-flow confirms => B at best, warning present
{
  const f = bullFacts(); f.trend = { '4H': dn, '1H': dn, '15m': dn };
  const r = v.verifyPlan({ ...base, facts: f });
  ok(r.counterTrend && r.cap !== 'A' && r.warnings.some((w) => /Counter-trend/.test(w)), 'counter-trend with confirmation: ' + r.cap);
  const f2 = bullFacts(); f2.trend = { '4H': dn, '1H': dn, '15m': dn }; f2.sweeps = {}; f2.flow = {}; f2.liveFlow = null;
  const r2 = v.verifyPlan({ ...base, facts: f2 });
  ok(r2.cap === 'C' && r2.warnings.some((w) => /no sweep or order-flow/.test(w)), 'counter-trend without confirmation is C');
}
// missing data
{
  const f = bullFacts(); f.derivs = null; f.liveFlow = null;
  const r = v.verifyPlan({ ...base, facts: f, quality: { futures: false, liveFlow: false, orderBook: false } });
  ok(r.cap !== 'A' && r.flags.dataThin && r.warnings.some((w) => /not reachable/.test(w)) && r.groups.find((g) => g.id === 'derivatives').state === 'na', 'missing data caps at B and says so');
  const none = v.verifyPlan({ ...base, facts: { tfs, trend: {}, sweeps: {}, flow: {}, liveFlow: null, derivs: null } });
  ok(none.available <= 2 && none.cap !== 'A' && none.groups.filter((g) => g.state === 'na').length >= 3, 'no data at all => never A');
}
// stop placement
{
  const tight = v.verifyPlan({ ...base, facts: bullFacts(), level: { entry: 100, sl: 98.5, tp1: 102.2 }, levels: [{ id: 'D2', price: 98.55, kind: 'EQL 1H', liq: true }] });
  ok(tight.flags.slPool && tight.flags.slPool.type === 'tight' && tight.cap !== 'A', 'stop barely beyond a liquidity pool is flagged');
  const beyond = v.verifyPlan({ ...base, facts: bullFacts(), level: { entry: 100, sl: 98.8, tp1: 102.2 }, levels: [{ id: 'D1', price: 98.5, kind: 'PDL', liq: true }] });
  ok(beyond.flags.slPool && beyond.flags.slPool.type === 'beyond' && /hit the stop first/.test(beyond.warnings.join(' ')), 'pool just beyond the stop: the sweep takes the stop first');
  const fine = v.verifyPlan({ ...base, facts: bullFacts(), level: { entry: 100, sl: 98.8, tp1: 102.2 }, levels: [{ id: 'D1', price: 97, kind: 'PDL', liq: true }] });
  ok(!fine.flags.slPool && fine.cap === 'A', 'a stop with a proper buffer and a far pool is clean');
  const shortTight = v.verifyPlan({ ...base, action: 'SHORT', facts: bearFacts(), level: { entry: 100, sl: 101.5, tp1: 97.8 }, levels: [{ id: 'U2', price: 101.45, kind: 'PDH', liq: true }] });
  ok(shortTight.flags.slPool && shortTight.flags.slPool.type === 'tight', 'short: stop barely above the high pool is flagged');
}
// TP blocked by a level on the way
{
  const blocked = v.verifyPlan({ ...base, facts: bullFacts(), levels: [{ id: 'U1', price: 101.2, kind: 'POC 7d', liq: false }, { id: 'U2', price: 103, kind: 'round', liq: false }] });
  ok(blocked.flags.tpBlock && blocked.flags.tpBlock.id === 'U1', 'POC between the entry and TP1 is flagged');
  const support = v.verifyPlan({ ...base, price: 100.4, facts: bullFacts(), level: { entry: 99.5, sl: 98.5, tp1: 102.2 }, levels: [{ id: 'D1', price: 100, kind: 'PDL', liq: true }] });
  ok(!support.flags.tpBlock, 'a support level under the price is not "in the way" of a long');
  const sBlock = v.verifyPlan({ ...base, action: 'SHORT', facts: bearFacts(), level: { entry: 100, sl: 101.2, tp1: 97.8 }, levels: [{ id: 'D1', price: 99, kind: 'VAL 7d', liq: false }] });
  ok(sBlock.flags.tpBlock && sBlock.flags.tpBlock.id === 'D1', 'short: VAL between entry and TP1 is flagged');
}
// macro event
{
  ok(v.eventCap({ name: 'FOMC', minutes: 60 }).cap === 'C' && v.eventCap({ name: 'FOMC', minutes: -90 }).cap === 'C', 'event within 2 h (before or after) => C');
  ok(v.eventCap({ name: 'US CPI', minutes: 300 }).cap === 'B' && v.eventCap({ name: 'US CPI', minutes: 1200 }) === null && v.eventCap(null) === null, 'event 5 h away => B, 20 h away => nothing');
  const r = v.verifyPlan({ ...base, facts: bullFacts(), event: { name: 'US CPI', minutes: 45 } });
  ok(r.cap === 'C' && r.flags.event && r.warnings.some((w) => /US CPI/.test(w)), 'plan 45 min before CPI is capped at C');
  const w = v.verifyPlan({ ...base, action: 'WAIT', level: null, facts: bullFacts(), event: { name: 'US CPI', minutes: 45 } });
  ok(!w.flags.event, 'WAIT plans are not capped');
}
// claims vs data
{
  const d = v.disagreements([{ group: 'orderflow', stance: 'bull' }, { group: 'liquidity', stance: 'neutral' }, { group: 'news', stance: 'bull' }], [{ id: 'orderflow', stance: 'bear' }, { id: 'liquidity', stance: 'bear' }]);
  ok(d.length === 1 && /Order flow/.test(d[0]), 'only a real contradiction is reported (neutral claims and unverifiable news are not)');
}
// cleanEvent (browser input is untrusted)
{
  const now = Date.parse('2026-12-20T12:00:00Z');
  ok(tp.cleanEvent({ name: 'US CPI', at: '2026-12-20T13:30:00Z' }, now).minutes === 90, 'cleanEvent minutes');
  ok(tp.cleanEvent({ name: 'US CPI', at: '2026-12-19T01:00:00Z' }, now) === null && tp.cleanEvent({ name: 'X', at: '2027-02-01T00:00:00Z' }, now) === null, 'too old / too far events ignored');
  ok(tp.cleanEvent({ name: '', at: '2026-12-20T13:00:00Z' }, now) === null && tp.cleanEvent('x', now) === null && tp.cleanEvent({ name: 'A', at: 'nope' }, now) === null && tp.cleanEvent(null, now) === null, 'garbage ignored');
  ok(!/<|>/.test(tp.cleanEvent({ name: '<b>FOMC</b>', at: '2026-12-20T13:00:00Z' }, now).name), 'event name is stripped of markup');
}
if (fails) { console.log(fails + ' failure(s)'); process.exit(1); }
console.log('ai-verify-test OK');

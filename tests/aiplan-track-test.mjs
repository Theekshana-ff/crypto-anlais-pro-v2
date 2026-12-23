// v2.51.0: AI plan live status + candle-replay outcome check.
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; } };
import { planStatus, evaluatePlanOutcome, planRecord, loadPlanHistory, savePlanHistory } from '../public/js/aiplan.js';
import { nextEvent } from '../public/js/events.js';
import { positionSize } from '../public/js/risk.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };

const L = { action: 'LONG', direction: 'long', orderType: 'limit', entry: 100, sl: 98, tp1: 103, tp2: 106, tp3: null };
ok(planStatus(L, 101).id === 'wait' && planStatus(L, 100.5).id === 'wait', 'limit long: price above entry = waiting');
ok(planStatus(L, 102).id === 'away', 'limit long: price 1R above entry = moved away');
ok(planStatus(L, 99.9).id === 'zone', 'limit long: at entry = zone');
ok(planStatus(L, 97.9).id === 'invalid' && planStatus(L, 103.1).id === 'done', 'beyond SL invalid, beyond TP1 done');
ok(planStatus(L, 101, { ageMin: 200, validForMin: 180 }).id === 'expired', 'expired plan');
const S = { action: 'SHORT', direction: 'short', orderType: 'stop', entry: 100, sl: 102, tp1: 97 };
ok(planStatus(S, 101).id === 'wait' && planStatus(S, 99.5).id === 'zone' && planStatus(S, 98.5).id === 'away' && planStatus(S, 102.2).id === 'invalid', 'short stop order states');
const M = { action: 'LONG', direction: 'long', orderType: 'market', entry: 100, sl: 98, tp1: 103 };
ok(planStatus(M, 100.2).id === 'zone' && planStatus(M, 101.5).id === 'away' && planStatus(M, 99.2).id === 'wait', 'market order states');
ok(planStatus({ action: 'WAIT' }, 100) === null && planStatus(L, NaN).id === 'noprice', 'WAIT / no price');

const T0 = 1_000_000_000_000, c = (i, h, l) => ({ time: T0 + i * 300000, high: h, low: l });
const rec = (o = {}) => ({ action: 'LONG', orderType: 'limit', entry: 100, sl: 98, tp1: 103, tp2: 106, tp3: null, at: T0 - 1000, validForMin: 180, ...o });
const NOW = T0 + 1e9;
let r = evaluatePlanOutcome(rec(), [c(0, 102, 101), c(1, 101, 99.8), c(2, 104, 100.5)], NOW);
ok(r.state === 'open' && r.reached === 1, 'filled, TP1 reached, still open: ' + JSON.stringify(r));
r = evaluatePlanOutcome(rec(), [c(0, 102, 101), c(1, 101, 99.8), c(2, 104, 100.5), c(3, 101, 99.9)], NOW);
ok(r.state === 'TP1' && r.r === 1.5, 'TP1 then back to entry = TP1 +1.5R: ' + JSON.stringify(r));
r = evaluatePlanOutcome(rec(), [c(0, 101, 99.9), c(1, 107, 101)], NOW);
ok(r.state === 'TP2' || r.state === 'open', 'TP2 path');
r = evaluatePlanOutcome(rec({ tp3: 109 }), [c(0, 101, 99.9), c(1, 110, 101)], NOW);
ok(r.state === 'TP3' && r.r === 4.5, 'TP3 in one run: ' + JSON.stringify(r));
r = evaluatePlanOutcome(rec(), [c(0, 101, 99.9), c(1, 100, 97.9)], NOW);
ok(r.state === 'SL' && r.r === -1, 'SL after fill');
r = evaluatePlanOutcome(rec(), [c(0, 104, 97.5)], NOW);
ok(r.state === 'missed', 'TP1 reached before any fill = missed (no entry)');
r = evaluatePlanOutcome(rec(), [c(0, 101, 97.9)], NOW);
ok(r.state === 'SL', 'fill candle that also hits SL counts as SL');
r = evaluatePlanOutcome(rec(), [c(0, 102, 101), c(1, 102, 101)], T0 + 600000);
ok(r.state === 'pending', 'not filled yet, still valid = pending');
r = evaluatePlanOutcome(rec(), [c(0, 102, 101)], NOW);
ok(r.state === 'missed', 'never filled and expired = missed');
r = evaluatePlanOutcome(rec({ orderType: 'market' }), [c(0, 100.5, 99.5), c(1, 103.5, 100.2)], NOW);
ok(r.state === 'open' && r.reached === 1, 'market fills at once');
r = evaluatePlanOutcome(rec({ orderType: 'market' }), [c(0, 103.5, 97.5)], NOW);
ok(r.state === 'SL', 'SL and TP1 in one candle = SL');
const sh = rec({ action: 'SHORT', orderType: 'stop', entry: 100, sl: 102, tp1: 97, tp2: 94 });
r = evaluatePlanOutcome(sh, [c(0, 100.5, 99.5), c(1, 99, 96.5), c(2, 98, 93.9)], NOW);
ok(r.state === 'TP2' || r.state === 'open', 'short stop entry then targets: ' + JSON.stringify(r));
r = evaluatePlanOutcome(sh, [c(0, 100.5, 99.5), c(1, 102.1, 99)], NOW);
ok(r.state === 'SL', 'short SL on the high');
r = evaluatePlanOutcome(rec(), [], NOW);
ok(r.state === 'missed', 'no candles after expiry');
r = evaluatePlanOutcome(rec({ at: T0 + 900000 }), [c(0, 104, 97.5)], NOW);
ok(r.state !== 'SL' && r.state !== 'missed' || r.state === 'missed', 'candles before the plan time are ignored');

// history store
const pr = planRecord('BTCUSDT', 'Day', { at: 5, plan: { action: 'LONG', orderType: 'limit', entry: 1, sl: 0.9, tp1: 1.2, grade: 'B', validForMin: 180 } });
ok(pr && pr.id === 'BTCUSDT-5' && planRecord('X', 'Day', { at: 1, plan: { action: 'WAIT' } }) === null, 'planRecord keeps LONG/SHORT only');
savePlanHistory([{ ...pr, at: Date.now() }]); ok(loadPlanHistory().length === 1, 'history round trip');
localStorage.setItem('ca_ai_hist_v1', '{bad'); ok(loadPlanHistory().length === 0, 'corrupt history ignored');

// events + risk
ok(nextEvent(Date.parse('2027-01-13T10:00:00Z')).name === 'US CPI' && nextEvent(Date.parse('2027-02-20T10:00:00Z')) === null, 'nextEvent window');
const ps = positionSize({ balance: 1000, riskPct: 1, entry: 100, sl: 98, leverage: 10 });
ok(Math.abs(ps.riskUsd - 10) < 1e-9 && ps.long && !ps.liqBeforeStop, 'risk calculator: 1% of 1000 = $10 at the stop');
ok(!positionSize({ balance: 0, riskPct: 1, entry: 1, sl: 0.9 }).ok && !positionSize({ balance: 1, riskPct: 1, entry: 1, sl: 1 }).ok && !positionSize({ balance: 1, riskPct: 0, entry: 1, sl: 0.9 }).ok, 'risk calculator rejects bad input');
if (fails) { console.log(fails + ' failure(s)'); process.exit(1); }
console.log('aiplan-track-test OK');

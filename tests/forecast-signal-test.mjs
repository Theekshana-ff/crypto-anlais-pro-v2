// Tests for the BUY / SELL / WATCH / WAIT signal: it may only say BUY / SELL when EVERY gate passes.
import assert from 'node:assert/strict';
import { buildSignal, buildMTFForecast, SIGNAL_MIN_RR } from '../public/js/forecast.js';
import { eventNear } from '../public/js/events.js';
import { makeLogEntry, summarizeLog } from '../public/js/forecastlog.js';

const longPlan = (o = {}) => ({ ok: true, tier: 'detected', direction: 'LONG', entryLow: 99, entryHigh: 100, entryPrice: 99.5, stopLoss: 97, slPct: 2.5, tp1: 104, tp2: 108, tp3: null, rr1: 1.8, ...o });
const row = (tf, o = {}) => ({ tf, ok: true, price: 100, muted: false, indicators: { rsi: 60 }, calibration: { skill: 0.05 }, overlay: { adj: 0, notes: [] }, plan: longPlan(), ...o });
const base = (o = {}) => ({ okRows: [row('1H'), row('4H')], lean: 'Bullish lean', strength: 'Strong', passes: 7, skipped: 0, ctx: {}, ...o });

// 1: everything passes -> BUY, with a plan, a grade and no blockers
{
  const s = buildSignal(base());
  assert.equal(s.action, 'BUY'); assert.equal(s.dir, 'LONG'); assert.equal(s.tf, '4H', 'the highest timeframe plan is used');
  assert.ok(s.plan && s.plan.entryLow === 99 && s.plan.stopLoss === 97);
  assert.equal(s.blockers.length, 0); assert.ok(s.gates.every(g => g.ok)); assert.ok(['A', 'B'].includes(s.grade));
  assert.equal(s.gates.length, 8);
  // mirror: a SHORT lean with a SHORT plan gives SELL
  const sh = (o = {}) => row('4H', { price: 100, plan: { ...longPlan(), direction: 'SHORT', entryLow: 100, entryHigh: 101, stopLoss: 103, tp1: 96, ...o } });
  const t = buildSignal(base({ lean: 'Bearish lean', okRows: [sh(), { ...sh(), tf: '1H' }] }));
  assert.equal(t.action, 'SELL'); assert.equal(t.dir, 'SHORT');
}

// 2: every single gate, when it fails alone, removes BUY / SELL and names itself as a blocker
{
  const cases = {
    strong: base({ strength: 'Moderate', passes: 5 }),
    plan: base({ okRows: [row('1H', { plan: longPlan({ tier: 'plan' }) }), row('4H', { plan: longPlan({ tier: 'plan' }) })] }),
    rr: base({ okRows: [row('1H', { plan: longPlan({ rr1: SIGNAL_MIN_RR - 0.1 }) }), row('4H', { plan: longPlan({ rr1: SIGNAL_MIN_RR - 0.1 }) })] }),
    stop: base({ okRows: [row('1H', { plan: longPlan({ slPct: 0.1 }) }), row('4H', { plan: longPlan({ slPct: 0.1 }) })] }),
    price: base({ ctx: { livePrice: 105 } }),                  // TP1 already reached = chasing
    exhaust: base({ okRows: [row('1H', { indicators: { rsi: 82 } }), row('4H', { indicators: { rsi: 82 } })] }),
    data: base({ skipped: 1 }),
    event: base({ ctx: { eventNear: { name: 'FOMC', at: '2026-12-09T19:00Z' } } })
  };
  for (const [key, input] of Object.entries(cases)) {
    const s = buildSignal(input);
    assert.ok(s.action !== 'BUY' && s.action !== 'SELL', `gate ${key} must block (${s.action})`);
    assert.equal(s.plan, null);
    assert.ok(s.gates.find(g => g.key === key && !g.ok), `gate ${key} reported as failed`);
    assert.ok(['WATCH', 'WAIT'].includes(s.action));
  }
  // price below the stop / through the zone also blocks
  assert.notEqual(buildSignal(base({ ctx: { livePrice: 96 } })).action, 'BUY');
  assert.notEqual(buildSignal(base({ ctx: { livePrice: 98 } })).action, 'BUY');
  // a muted timeframe is never picked
  assert.notEqual(buildSignal(base({ okRows: [row('1H', { muted: true }), row('4H', { muted: true })] })).action, 'BUY');
}

// 3: no direction = WAIT; direction + most checks but a failed gate = WATCH; direction with few checks = WAIT
{
  const none = buildSignal(base({ lean: 'Neutral / mixed', strength: 'Weak', passes: 0 }));
  assert.equal(none.action, 'WAIT'); assert.ok(none.gates.filter(g => !['event', 'data'].includes(g.key)).every(g => !g.ok));
  assert.match(none.blockers[0], /දිශාවක් නෑ/);
  assert.equal(buildSignal(base({ strength: 'Moderate', passes: 5 })).action, 'WATCH');
  assert.equal(buildSignal(base({ strength: 'Weak', passes: 2 })).action, 'WAIT');
}

// 4: a plan against the lean is not used (a LONG plan under a Bearish lean cannot give BUY or SELL)
{
  const s = buildSignal(base({ lean: 'Bearish lean' }));
  assert.ok(s.action !== 'BUY' && s.action !== 'SELL');
}

// 5: grade A needs 3 of 4 extra confirmations
{
  const live = { '4H': { resolved: 30, wilsonLow: 0.55 } };
  const a = buildSignal(base({ ctx: { logStats: live } }));
  assert.equal(a.action, 'BUY'); assert.equal(a.grade, 'A', 'multi + skill + live + overlay');
  const b = buildSignal(base({ okRows: [row('4H', { calibration: { skill: -0.1 }, overlay: { adj: -0.1, notes: [] } })] }));
  assert.equal(b.action, 'BUY'); assert.equal(b.grade, 'B');
}

// 6: invariant on real engine output: whenever the engine says BUY / SELL, all gates pass and the plan matches the lean;
//    and on data with no edge the signal stays quiet.
{
  const rng = (seed) => { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; };
  const STEP = 36e5;
  const walk = (n, drift, noise, seed) => {
    const r = rng(seed); const end = Date.now(); let p = 100; const out = [];
    for (let i = 0; i < n; i++) {
      const open = p, close = p * (1 + drift + (r() - 0.5) * noise);
      const high = Math.max(open, close) * (1 + r() * 0.006), low = Math.min(open, close) * (1 - r() * 0.006);
      const time = end - (n - i) * STEP;
      out.push({ time, closeTime: time + STEP - 1, open, high, low, close, volume: 1000 + (close > open ? 400 : 0) + r() * 300 });
      p = close;
    }
    return out;
  };
  const tfs = ['15m', '1H', '4H'];
  let noEdgeRuns = 0, noEdgeFired = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const drift = seed % 3 === 0 ? 0.003 : (seed % 3 === 1 ? 0 : -0.003);
    const tfData = {};
    for (const tf of tfs) tfData[tf] = { candles: walk(500, drift, 0.02, seed * 7 + tf.length), isLive: true, isStale: false, dataSource: 'test', dataQuality: {} };
    const fc = buildMTFForecast(tfData, tfs, '1H');
    if (!fc.ok) continue;
    const sg = fc.overall.signal;
    assert.ok(['BUY', 'SELL', 'WATCH', 'WAIT'].includes(sg.action));
    assert.equal(sg.gates.length, 8);
    if (sg.action === 'BUY' || sg.action === 'SELL') {
      assert.ok(sg.gates.every(g => g.ok), 'BUY / SELL only with every gate passing');
      assert.equal(fc.overall.strength, 'Strong');
      assert.equal(sg.plan.direction, sg.action === 'BUY' ? 'LONG' : 'SHORT');
      assert.equal(fc.overall.lean, sg.action === 'BUY' ? 'Bullish lean' : 'Bearish lean');
      assert.ok(sg.plan.rr1 >= SIGNAL_MIN_RR);
      assert.equal(fc.perTf.filter(r => r.signalTf).length, 1, 'exactly one timeframe is marked as the signal');
    } else assert.equal(fc.perTf.filter(r => r.signalTf).length, 0);
    if (drift === 0) { noEdgeRuns++; if (sg.action === 'BUY' || sg.action === 'SELL') noEdgeFired++; }
  }
  assert.ok(noEdgeFired <= Math.ceil(noEdgeRuns * 0.15), `no-edge data fired ${noEdgeFired}/${noEdgeRuns} signals`);
}

// 7: events: signals are held from 12 h before until 2 h after a listed event
{
  assert.ok(eventNear(Date.parse('2026-12-09T10:00Z')));           // 9 h before FOMC
  assert.equal(eventNear(Date.parse('2026-12-08T12:00Z')), null);  // 31 h before
  assert.ok(eventNear(Date.parse('2026-12-09T20:30Z')));           // 1.5 h after
  assert.equal(eventNear(Date.parse('2026-12-09T23:00Z')), null);  // 4 h after
}

// 8: forward-test log: BUY / SELL entries are tagged and counted separately from ordinary forecasts
{
  const fcRow = (o = {}) => ({ ok: true, price: 100, horizon: 6, bias: 'Bullish', upProb: 0.56, data: { lastClose: 1000 }, plan: longPlan(), signalTf: true, ...o });
  const e1 = makeLogEntry({ pair: 'BTCUSDT', tf: '1H', row: fcRow() });
  assert.equal(e1.sig, 'LONG');
  assert.equal(makeLogEntry({ pair: 'BTCUSDT', tf: '1H', row: fcRow({ signalTf: false, data: { lastClose: 2000 } }) }).sig, null);
  const done = (id, sig, planResult) => ({ id, pair: 'BTCUSDT', tf: '1H', done: true, dirHit: true, planResult, sig });
  const s = summarizeLog([done(1, 'LONG', 'tp1'), done(2, 'LONG', 'sl'), done(3, 'LONG', 'tp1'), done(4, null, 'tp1'), done(5, 'LONG', 'nofill')], 'BTCUSDT', '1H');
  assert.equal(s.sigResolved, 3); assert.equal(s.sigWins, 2);
  assert.ok(Math.abs(s.sigWinRate - 2 / 3) < 1e-9);
}
// 10: stabilizeSignal: no WAIT <-> WATCH flicker, but BUY / SELL (and leaving them) show at once; WATCH needs 5 of 8 gates
{
  const { stabilizeSignal } = await import('../public/js/forecast.js');
  const mk = (action) => ({ action, headline: action, gates: [], blockers: [], plan: null });
  let t = 1_000_000, r = stabilizeSignal(mk('WAIT'), null, t);
  assert.equal(r.sig.action, 'WAIT');
  // WATCH shows up once, then WAIT again: still WAIT (not held long enough)
  for (const [a, dt] of [['WATCH', 30e3], ['WAIT', 30e3], ['WATCH', 30e3], ['WATCH', 30e3]]) { t += dt; r = stabilizeSignal(mk(a), r.memo, t); assert.equal(r.sig.action, 'WAIT', 'flicker is hidden'); }
  // WATCH held for 3 checks over 3+ minutes: now it shows
  for (const dt of [60e3, 60e3, 60e3]) { t += dt; r = stabilizeSignal(mk('WATCH'), r.memo, t); }
  assert.equal(r.sig.action, 'WATCH');
  // BUY shows immediately, and dropping out of BUY shows immediately too
  r = stabilizeSignal(mk('BUY'), r.memo, t += 1000); assert.equal(r.sig.action, 'BUY');
  r = stabilizeSignal(mk('WAIT'), r.memo, t += 1000); assert.equal(r.sig.action, 'WAIT'); assert.ok(!r.sig.held);
  // WATCH needs 5 of 8 gates: direction + moderate checks but only 2 gates passing is WAIT
  const few = buildSignal({ okRows: [row('4H', { plan: longPlan({ tier: 'plan' }) })], lean: 'Bullish lean', strength: 'Moderate', passes: 5, skipped: 0, ctx: {} });
  assert.equal(few.action, 'WAIT');
}

// 9: "almost aligned": nothing against, highest timeframe agrees, >= 60 % agree; fully aligned or opposed coins are not "near"
{
  const { evaluateNearAlignment } = await import('../public/js/alignscan.js');
  const mk = (biases) => ({ ok: true, perTf: ['5m', '15m', '1H', '4H', '1D'].slice(0, biases.length).map((tf, i) => ({ tf, ok: true, bias: biases[i], upProb: biases[i] === 'Bullish' ? 0.55 : 0.5 })) });
  assert.equal(evaluateNearAlignment(mk(['Neutral', 'Bullish', 'Bullish', 'Bullish', 'Bullish'])).dir, 'LONG');
  assert.equal(evaluateNearAlignment(mk(['Bullish', 'Bullish', 'Bullish', 'Bullish', 'Bullish'])), null, 'fully aligned is not near');
  assert.equal(evaluateNearAlignment(mk(['Bearish', 'Bullish', 'Bullish', 'Bullish', 'Bullish'])), null, 'one against = not near');
  assert.equal(evaluateNearAlignment(mk(['Bullish', 'Bullish', 'Bullish', 'Bullish', 'Neutral'])), null, 'highest timeframe must agree');
  assert.equal(evaluateNearAlignment(mk(['Neutral', 'Neutral', 'Neutral', 'Bullish', 'Bullish'])), null, 'under 60 % agree');
}
console.log('FORECAST SIGNAL TESTS PASSED');

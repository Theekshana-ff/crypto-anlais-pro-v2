// Tests for forecast updates 1-10 (non-overlapping track record, walk-forward, calibration, Wilson, regime, independent
// inputs, fat-tailed ranges, limit-fill plan history, strict "good plan" rule, forward-test log).
import assert from 'node:assert/strict';
import { forecastTimeframe, buildMTFForecast, btcTrendOf, FORECAST_HORIZON } from '../public/js/forecast.js';
import { makeLogEntry, upsertLog, resolveEntry, resolveAll, summarizeLog, logStatsByTf, formatForecastAlert, LOG_MAX } from '../public/js/forecastlog.js';

const rng = (seed) => { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; };
const STEP = 36e5;
function walk(n, { drift = 0, noise = 0.02, seed = 1, vol = true, start = 100 } = {}) {
  const r = rng(seed); const end = Date.now(); let p = start; const out = [];
  for (let i = 0; i < n; i++) {
    const open = p; const close = p * (1 + drift + (r() - 0.5) * noise);
    const high = Math.max(open, close) * (1 + r() * 0.006); const low = Math.min(open, close) * (1 - r() * 0.006);
    const time = end - (n - i) * STEP;
    out.push({ time, closeTime: time + STEP - 1, open, high, low, close, volume: vol ? 1000 + (close > open ? 400 : 0) + r() * 300 : 1000 });
    p = close;
  }
  return out;
}
const entryOf = (candles) => ({ candles, isLive: true, isStale: false, dataSource: 'test', dataQuality: {} });

// 1 + 2 + 3 + 4: non-overlapping signals, walk-forward, calibration, Wilson interval
{
  const n = 500;
  const f = forecastTimeframe('1H', entryOf(walk(n, { drift: 0.004, seed: 5 })));
  assert.equal(f.ok, true);
  assert.ok(f.samples <= Math.floor(n / FORECAST_HORIZON), 'signals never overlap: at most one per horizon');
  assert.ok(f.wilsonLow >= 0 && f.wilsonHigh <= 1 && f.wilsonLow <= f.wilsonHigh, 'Wilson interval is present and ordered');
  assert.ok(f.walkForward && 'testSamples' in f.walkForward && 'decay' in f.walkForward, 'walk-forward result is reported');
  assert.ok(f.calibration && Array.isArray(f.calibration.bins) && f.calibration.bins.length >= 5, 'calibration bins are reported');
  if (f.reliable) assert.ok(f.wilsonLow > 0.5, 'reliable only when even the pessimistic end beats a coin flip');
  assert.ok(f.upProb >= 0.35 && f.upProb <= 0.65);
}

// 5: a ranging market switches trend signals off, and no plan is given
{
  const n = 300; const end = Date.now(); const c = [];
  for (let i = 0; i < n; i++) {
    const close = 100 + Math.sin(i / 1.5) * 1.2; const open = i ? c[i - 1].close : 100;
    const time = end - (n - i) * STEP;
    c.push({ time, closeTime: time + STEP - 1, open, high: Math.max(open, close) + 0.2, low: Math.min(open, close) - 0.2, close, volume: 1000 + (i % 7) * 50 });
  }
  const f = forecastTimeframe('1H', entryOf(c));
  assert.equal(f.ok, true);
  assert.equal(f.regime, 'ranging');
  assert.equal(f.bias, 'Neutral');
  assert.ok(Math.abs(f.upProb - 0.5) < 1e-9, 'ranging = 50 / 50');
  assert.equal(f.plan.ok, false);
  assert.match(f.plan.reason, /ranging/i);
}

// 6: independent inputs: volume flow, funding rate, BTC trend
{
  const c = walk(400, { drift: 0.004, seed: 9 });
  const base = forecastTimeframe('1H', entryOf(c));
  assert.ok(base.reasons.some(r => /Volume flow/.test(r)), 'volume flow is used when volume varies');
  const flat = forecastTimeframe('1H', entryOf(walk(400, { drift: 0.004, seed: 9, vol: false })));
  assert.ok(!flat.reasons.some(r => /Volume flow/.test(r)), 'no volume signal when volume is constant');
  const crowded = forecastTimeframe('1H', entryOf(c), FORECAST_HORIZON, { futures: { fundingRate: 0.001 } });
  assert.ok(crowded.upProb <= base.upProb, 'crowded longs (high funding) never raise the up probability');
  assert.ok(base.upProb - crowded.upProb <= 0.0801, 'the overlay is capped, it only nudges');
  const btcDown = forecastTimeframe('1H', entryOf(c), FORECAST_HORIZON, { btcDir: -1, isAlt: true });
  assert.ok(btcDown.upProb <= base.upProb, 'BTC down does not help an altcoin long');
  assert.equal(btcTrendOf(walk(300, { drift: 0.004, seed: 3 })), 1);
  assert.equal(btcTrendOf(walk(300, { drift: -0.004, seed: 3 })), -1);
  assert.equal(btcTrendOf([]), 0);
}

// 7: fat-tailed, nested ranges
{
  const f = forecastTimeframe('1H', entryOf(walk(400, { drift: 0, seed: 21 })));
  assert.ok(f.tailX >= 1.96, 'the wide range is never narrower than a normal 95% range');
  assert.ok(f.range2.lo < f.range1.lo && f.range1.lo < f.price && f.price < f.range1.hi && f.range1.hi < f.range2.hi);
}

// 8 + 9: plan history replays the limit fill; a plan is only "good" with enough trades and a clear edge
{
  let planned = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const f = forecastTimeframe('1H', entryOf(walk(500, { drift: 0.004, seed })));
    if (!f.ok || !f.plan.ok) continue;
    planned++;
    const h = f.plan.history;
    assert.ok(h.fillRate == null || (h.fillRate >= 0 && h.fillRate <= 1), 'fill rate is a share');
    assert.ok(h.filled <= h.signals);
    assert.ok(h.resolved <= h.filled, 'only filled orders can win or lose');
    assert.ok('wilsonLow' in h && 'breakEven' in h);
    if (f.plan.tier === 'detected') assert.ok(h.reliable && h.expR > 0.1 && h.wilsonLow > h.breakEven, 'a good plan clears every bar');
    if (f.plan.highQuality) assert.ok(f.reliable && f.plan.tier === 'detected');
    if (h.resolved < 30) assert.equal(f.plan.tier, 'plan', 'fewer than 30 resolved setups is never "good"');
  }
  assert.ok(planned > 0, 'at least one test series produced a plan');
}

// 10: forward-test log
{
  const t0 = 1_700_000_000_000;
  const row = { ok: true, price: 100, bias: 'Bullish', upProb: 0.6, horizon: 3, horizonLabel: '3 h', tf: '1H', data: { lastClose: t0 },
    plan: { ok: true, direction: 'LONG', entryPrice: 99, entryLow: 98, entryHigh: 100, stopLoss: 95, tp1: 105, tp2: null, highQuality: true } };
  const e = makeLogEntry({ pair: 'BTCUSDT', tf: '1H', row });
  assert.equal(e.id, `BTCUSDT|1H|${t0}`);
  assert.equal(makeLogEntry({ pair: 'X', tf: '1H', row: { ok: false } }), null);
  const mk = (i, o, h, l, c) => ({ time: t0 + 1 + i * STEP, closeTime: t0 + (i + 1) * STEP, open: o, high: h, low: l, close: c, volume: 1 });
  // too early: not enough candles after the forecast
  assert.equal(resolveEntry(e, [mk(0, 100, 101, 99.5, 100.5)]).done, false);
  // fill, then TP1 -> direction hit + plan tp1
  const up = [mk(0, 100, 100.5, 98.5, 99.5), mk(1, 99.5, 103, 99, 102), mk(2, 102, 106, 101, 105), mk(3, 105, 106, 104, 105.5)];
  const r1 = resolveEntry(e, up);
  assert.equal(r1.done, true); assert.equal(r1.dirHit, true); assert.equal(r1.planResult, 'tp1');
  // fill, then stop
  const dn = [mk(0, 100, 100, 98.5, 99), mk(1, 99, 99.5, 94, 95), mk(2, 95, 96, 93, 94)];
  const r2 = resolveEntry(e, dn);
  assert.equal(r2.dirHit, false); assert.equal(r2.planResult, 'sl');
  // never filled
  const nf = [mk(0, 102, 104, 101, 103), mk(1, 103, 105, 102, 104), mk(2, 104, 106, 103, 105)];
  assert.equal(resolveEntry(e, nf).planResult, 'nofill');
  // a candle that touches both stop and target counts as a loss
  const both = [mk(0, 100, 100, 98.5, 99), mk(1, 99, 106, 94, 100), mk(2, 100, 101, 99, 100)];
  assert.equal(resolveEntry(e, both).planResult, 'sl');
  // candles BEFORE the forecast are never used (no look-ahead / look-behind)
  const old = { time: t0 - STEP, closeTime: t0 - 1, open: 100, high: 200, low: 1, close: 150, volume: 1 };
  assert.equal(resolveEntry(e, [old, ...up]).planResult, 'tp1');
  // upsert de-duplicates and caps
  let list = upsertLog([], [e, e]);
  assert.equal(list.length, 1);
  list = upsertLog(list, Array.from({ length: LOG_MAX + 50 }, (_, i) => ({ ...e, id: `x${i}` })));
  assert.equal(list.length, LOG_MAX);
  // muting: 25 resolved forecasts, 5 right -> muted; and the muted plan is hidden by the forecast engine
  const bad = Array.from({ length: 25 }, (_, i) => ({ ...e, id: `b${i}`, done: true, dirHit: i < 5, planResult: 'sl' }));
  const s = summarizeLog(bad, 'BTCUSDT', '1H');
  assert.equal(s.resolved, 25); assert.equal(s.muted, true);
  assert.equal(summarizeLog(bad.slice(0, 10), 'BTCUSDT', '1H').muted, false, 'too few resolved forecasts never mute');
  const good = Array.from({ length: 25 }, (_, i) => ({ ...e, id: `g${i}`, done: true, dirHit: i < 17 }));
  assert.equal(summarizeLog(good, 'BTCUSDT', '1H').muted, false);
  assert.equal(summarizeLog(bad, 'ETHUSDT', '1H').resolved, 0, 'records are per coin');
  const stats = logStatsByTf(bad, 'BTCUSDT', ['1H', '4H']);
  const f = forecastTimeframe('1H', entryOf(walk(400, { drift: 0.004, seed: 5 })), FORECAST_HORIZON, { logStats: stats });
  assert.equal(f.muted, true); assert.equal(f.reliable, false); assert.equal(f.plan.ok, false); assert.equal(f.plan.muted, true);
  // resolveAll only touches the right pair
  const open = [{ ...e }, { ...e, id: 'o2', pair: 'ETHUSDT' }];
  const out = resolveAll(open, 'BTCUSDT', { '1H': { candles: up } });
  assert.equal(out[0].done, true); assert.equal(out[1].done, false);
  // alerts only for high-quality plans
  assert.ok(formatForecastAlert('BTCUSDT', { ...row, tf: '1H', plan: { ...row.plan } }).includes('Stop Loss'));
  assert.equal(formatForecastAlert('BTCUSDT', { ...row, plan: { ...row.plan, highQuality: false } }), null);
  assert.equal(formatForecastAlert('BTCUSDT', { ...row, plan: null }), null);
}

// whole-forecast sanity with a context object
{
  const tfData = {};
  ['1H', '4H', '1D'].forEach((tf, i) => { tfData[tf] = entryOf(walk(400, { drift: 0.003, seed: 30 + i })); });
  const fc = buildMTFForecast(tfData, ['1H', '4H', '1D'], '1H', undefined, { futures: { fundingRate: 0 }, btcDir: 1, isAlt: true, logStats: {} });
  assert.equal(fc.ok, true);
  assert.ok(fc.overall.upProb >= 0.35 && fc.overall.upProb <= 0.65);
  assert.equal(buildMTFForecast(tfData, ['1H', '4H', '1D'], '1H').ok, true, 'works with no context at all');
}

// Aligned-coins scan: only coins where EVERY usable timeframe agrees are returned
{
  const { evaluateAlignment, rankAligned, scanAligned } = await import('../public/js/alignscan.js');
  const tfs = ['1H', '4H', '1D'];
  const mkFeed = (drift, seed) => (pair, tf) => Promise.resolve(entryOf(walk(300, { drift, seed: seed + tf.length })));
  const up = await scanAligned({ coins: [{ pair: 'UPUSDT', base: 'UP' }], tfs, fetchFn: mkFeed(0.004, 3) });
  assert.equal(up.rows.length, 1); assert.equal(up.rows[0].dir, 'LONG'); assert.equal(up.rows[0].total, 3);
  const dn = await scanAligned({ coins: [{ pair: 'DNUSDT', base: 'DN' }], tfs, fetchFn: mkFeed(-0.004, 3) });
  assert.equal(dn.rows[0].dir, 'SHORT');
  // mixed: 1H up-trend but 1D down-trend = not aligned
  const mixed = (pair, tf) => Promise.resolve(entryOf(walk(300, { drift: tf === '1D' ? -0.004 : 0.004, seed: 8 })));
  const mx = await scanAligned({ coins: [{ pair: 'MXUSDT', base: 'MX' }], tfs, fetchFn: mixed });
  assert.equal(mx.rows.length, 0, 'one disagreeing timeframe = not aligned');
  // data failure never throws, and too few usable timeframes is never "aligned"
  const bad = await scanAligned({ coins: [{ pair: 'BADUSDT', base: 'BAD' }, { pair: 'UPUSDT', base: 'UP' }], tfs, fetchFn: (p, tf) => (p === 'BADUSDT' ? Promise.reject(new Error('x')) : mkFeed(0.004, 3)(p, tf)) });
  assert.equal(bad.failed, 1); assert.equal(bad.rows.length, 1);
  assert.equal(evaluateAlignment({ ok: true, perTf: [{ ok: true, tf: '1H', bias: 'Bullish', upProb: 0.6 }, { ok: true, tf: '4H', bias: 'Bullish', upProb: 0.6 }] }), null, 'needs at least 3 timeframes');
  assert.equal(evaluateAlignment(null), null);
  const ranked = rankAligned([{ reliableCount: 0, total: 3, edge: 0.1 }, { reliableCount: 2, total: 3, edge: 0.01 }, { reliableCount: 2, total: 5, edge: 0.01 }]);
  assert.deepEqual(ranked.map(r => r.total), [5, 3, 3]); assert.equal(ranked[1].reliableCount, 2);
  // the strip is on the page above the search bar
  const { renderMTFPage } = await import('../public/js/pages.js');
  const html = renderMTFPage({ coin: { base: 'BTC', pair: 'BTCUSDT', name: 'Bitcoin', price: 1, change: 0 }, method: 'all', loading: true,
    aligned: { loading: false, rows: [{ pair: 'UPUSDT', base: 'UP', dir: 'LONG', total: 3, upProb: 0.6, reliableCount: 1 }] } });
  assert.ok(html.includes('data-action="align-pick"') && html.includes('data-pair="UPUSDT"'));
  assert.ok(html.indexOf('align-strip') < html.indexOf('data-coin-search'), 'strip sits above the search bar');
}
console.log('FORECAST UPDATE 1-10 TESTS PASSED');

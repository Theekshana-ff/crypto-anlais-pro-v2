// v2.32.0: Entry / SL / TP levels of all methods are sane (targets ahead of price, stop on the loss side, TP2 beyond TP1).
import assert from 'node:assert/strict';
import { buildMTFMatrix, summarizeMTF, buildAllMethodPlans } from '../public/js/mtf.js';
import { buildMTFForecast, buildForecastPlanSet } from '../public/js/forecast.js';
import { THEORY_METHODS, analyzeTheory } from '../public/js/theories.js';
import { TF_MS } from '../public/js/api.js';

let seed = 11; const rnd = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
const end = Math.floor(Date.now() / 86400000) * 86400000;
const series = (tf, n, drift, vol) => { const st = TF_MS[tf]; let p = 47000; const o = [];
  for (let i = 0; i < n; i++) { const a = p, c = a * (1 + (rnd() - .5) * vol + drift);
    o.push({ time: end - (n - i) * st, closeTime: end - (n - i - 1) * st - 1, open: a, high: Math.max(a, c) * (1 + rnd() * vol / 2), low: Math.min(a, c) * (1 - rnd() * vol / 2), close: c, volume: 100 + rnd() * 100 }); p = c; }
  return o; };
const tfs = ['1D', '4H', '1H', '15m', '5m'];
let checked = 0;
for (let run = 0; run < 25; run++) {
  const drift = (rnd() - .5) * .002, vol = .004 + rnd() * .012;
  const tfData = {}; for (const tf of tfs) tfData[tf] = { candles: series(tf, 320, drift, vol), isLive: true, isStale: false, dataSource: 'x', dataQuality: { missingCount: 0, hasGaps: false } };
  const summary = summarizeMTF(buildMTFMatrix(tfData, Date.now(), tfs), tfs);
  const sets = buildAllMethodPlans(tfData, summary);
  sets.fc = buildForecastPlanSet(buildMTFForecast(tfData, tfs, '1H'), sets.smc.biasUsable, sets.smc.wantDir, tfs);
  for (const m of Object.keys(sets)) for (const p of sets[m].plans) {
    if (!p.ok) continue; checked++;
    const last = tfData[p.tf].candles.at(-1), L = p.direction === 'LONG';
    for (const t of [p.tp1, p.tp2, p.tp3].filter(Number.isFinite)) assert.ok(L ? t > last.close : t < last.close, `${m} ${p.tf}: target behind price`);
    assert.ok(L ? p.stopLoss < last.close : p.stopLoss > last.close, `${m} ${p.tf}: stop past price`);
    if (p.entryType === 'LIMIT' && p.tier !== 'plan') assert.ok(L ? p.entryPrice <= last.close + 1e-9 : p.entryPrice >= last.close - 1e-9, `${m} ${p.tf}: limit on the wrong side`);
  }
  const c = tfData['1H'].candles;
  for (const t of THEORY_METHODS) {
    const a = analyzeTheory(t.id, c); if (!a.ok || a.plan.signal === 'WAIT') continue;
    const p = a.plan, L = p.signal === 'LONG', risk = Math.abs(p.entry - p.sl);
    assert.ok(L ? p.sl < p.entry && p.entry < p.tp1 && p.tp1 < p.tp2 : p.sl > p.entry && p.entry > p.tp1 && p.tp1 > p.tp2, `${t.id}: level order`);
    assert.ok(risk / p.entry * 100 < 6 && p.rr1 >= 1, `${t.id}: stop / RR ${JSON.stringify(p)}`);
    checked++;
  }
}
assert.ok(checked > 100, 'too few plans checked');
console.log('PLAN LEVELS TEST PASSED (' + checked + ' plans)');

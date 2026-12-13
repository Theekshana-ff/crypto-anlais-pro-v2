// v2.38.0: MSNR engine + chart overlay. Fuzz: no throw, no NaN, plan invariants hold.
import { msnrTD, msnrLevels, MSNR_RR } from '../public/js/msnrtd.js';
import { draw, analyzeForTest } from '../public/js/mtfpro.js';
import { extras } from '../public/js/mtfx.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
globalThis.localStorage = { getItem: () => null, setItem() {} };
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function mk(n, step, drift, vol) {
  let p = 100, t0 = Date.UTC(2026, 0, 1); const c = [];
  for (let i = 0; i < n; i++) { const o = p, cl = o + drift + (rnd() - .5) * vol + Math.sin(i / 9) * vol * .8;
    c.push({ time: t0 + i * step, closeTime: t0 + (i + 1) * step - 1, open: o, close: cl, high: Math.max(o, cl) + rnd() * vol * .4, low: Math.min(o, cl) - rnd() * vol * .4, volume: 100 }); p = cl; }
  return c;
}
let valid = 0, runs = 0, reached = {}, bad = 0;
const ctx = new Proxy({}, { get: (t, k) => k === 'canvas' ? {} : (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad++; }, set: () => true });
const cv = { clientWidth: 360, width: 0, height: 0, getContext: () => ctx };
// freshness: no later CLOSE beyond the level
const h0 = mk(300, 14400000, .05, 3);
msnrLevels(h0, 3).forEach(l => { const after = h0.slice(l.i + 1); ok(l.side === 'A' ? !after.some(y => y.close > l.p + 1e-9) : !after.some(y => y.close < l.p - 1e-9), 'level is fresh by close ' + l.t); });
for (let k = 0; k < 500; k++) {
  const dr = (rnd() - .5) * .3, vol = .6 + rnd() * 1.5;
  const data = [mk(300, 14400000, dr, vol * 3), mk(300, 3600000, dr / 3, vol * 1.6), mk(300, 900000, dr / 8, vol)];
  const two = rnd() < .3, sets = two ? [[data[0], data[2]], ['4H', '15m']] : [data, ['4H', '1H', '15m']];
  let T; try { T = msnrTD(sets[0], sets[1]); } catch (e) { ok(false, 'throws: ' + e.message); continue; }
  runs++; const n = T.steps.filter(s => s.ok).length; reached[n] = (reached[n] || 0) + 1;
  const p = T.plan;
  if (p) {
    const d = p.d;
    ok([p.e, p.sl, p.tp1, p.tp2, p.rr2].every(Number.isFinite), 'plan finite');
    ok((p.e - p.sl) * d > 0, 'SL on the loss side'); ok((p.tp1 - p.e) * d > 0, 'TP1 beyond entry');
    ok(Math.abs(Math.abs(p.tp1 - p.e) / Math.abs(p.e - p.sl) - 2) < 1e-6, 'TP1 is 1:2');
    if (p.valid) { valid++; ok((p.tp2 - p.tp1) * d >= -1e-9, 'TP2 not before TP1'); ok(p.rr2 >= MSNR_RR - 1e-9, 'RR to TP2 >= 1:2'); ok(T.ok, 'ok flag'); } else ok(!T.ok, 'invalid not ok');
  }
  const a = analyzeForTest(sets[0].at(-1)); a.x = extras(a);
  for (const role of ['htf', 'mtf', 'ltf']) draw(cv, a, { n: 80, off: 0 }, p && p.valid ? { up: p.d > 0 ? p : null, down: p.d < 0 ? p : null, m: 'smc', tag: 'MSNR ' } : null, sets[0].at(-1).at(-1).close, { ob: 1, fvg: 1, lq: 1, bos: 1, msnr: 1, sd: 1, ma: 1, ch: 1 }, null, null, { M: T, role });
}
ok(bad === 0, 'no NaN reaches the canvas (' + bad + ')');
ok(valid > 0, 'engine can reach a valid plan (' + valid + '/' + runs + ')');
console.log('steps reached:', JSON.stringify(reached), 'valid:', valid);
console.log(fails ? 'msnrtd-test FAILED' : `msnrtd-test OK (${runs} runs)`);
process.exit(fails ? 1 : 0);

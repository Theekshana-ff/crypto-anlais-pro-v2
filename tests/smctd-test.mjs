// v2.37.0: SMC top-down engine + chart overlay. Fuzz: no throw, no NaN, plan invariants hold.
import { smcTopDown, MIN_RR } from '../public/js/smctd.js';
import { draw, analyzeForTest } from '../public/js/mtfpro.js';
import { extras } from '../public/js/mtfx.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
globalThis.localStorage = { getItem: () => null, setItem() {} };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function mk(n, step, drift, vol) {
  let p = 100, t0 = Date.UTC(2026, 0, 1); const c = [];
  for (let i = 0; i < n; i++) { const o = p, cl = o + drift + (rnd() - .5) * vol + Math.sin(i / 9) * vol * .6;
    c.push({ time: t0 + i * step, closeTime: t0 + (i + 1) * step - 1, open: o, close: cl, high: Math.max(o, cl) + rnd() * vol * .4, low: Math.min(o, cl) - rnd() * vol * .4, volume: 100 + rnd() * 50 }); p = cl; }
  return c;
}
let valid = 0, runs = 0, reached = {}, bad = 0;
const ctx = new Proxy({}, { get: (t, k) => k === 'canvas' ? {} : (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad++; } , set: () => true });
const cv = { clientWidth: 360, width: 0, height: 0, getContext: () => ctx };
for (let k = 0; k < 400; k++) {
  const dr = (rnd() - .5) * .3, vol = .6 + rnd() * 1.5;
  const data = [mk(300, 14400000, dr, vol * 3), mk(300, 3600000, dr / 3, vol * 1.6), mk(300, 900000, dr / 8, vol)];
  const tfs = ['4H', '1H', '15m'];
  const sets = rnd() < .3 ? [[data[0], data[2]], ['4H', '15m']] : [data, tfs];
  let T; try { T = smcTopDown(sets[0], sets[1]); } catch (e) { ok(false, 'throws: ' + e.message); continue; }
  runs++; const n = T.steps.filter(s => s.ok).length; reached[n] = (reached[n] || 0) + 1;
  ok(Array.isArray(T.steps) && typeof T.reason === 'string', 'shape');
  const p = T.plan;
  if (p) {
    const d = p.d;
    ok([p.e, p.sl, p.tp1, p.rr1, p.rr2].every(Number.isFinite), 'plan finite');
    ok((p.e - p.sl) * d > 0, 'SL on the loss side of entry');
    ok((p.tp1 - p.e) * d > 0, 'TP1 beyond entry');
    if (p.tp2 != null) ok((p.tp2 - p.tp1) * d > 0, 'TP2 beyond TP1');
    if (p.valid) { valid++; ok(p.rr2 >= MIN_RR - 1e-9, 'valid plan has RR >= 1:3'); ok(T.quality && T.quality.grade, 'quality present'); ok(T.ok === (T.quality.grade !== 'C'), 'ok = valid plan + grade A/B'); ok(T.quality.score >= 0 && T.quality.score <= 100, 'score 0..100'); if (T.ok) { ok(T.ltf.choch && T.ltf.sweep, 'ok has sweep + CHoCH'); const sw = T.ltf.sweep.p, d = p.d; ok((p.sl - sw) * d < 0, 'SL beyond the sweep extreme'); } }
    else ok(!T.ok, 'invalid plan is not ok');
    ok(Math.abs(p.e - p.sl) > 0, 'risk > 0');
  }
  // draw every role with the overlay
  const a = analyzeForTest(sets[0].at(-1)); a.x = extras(a);
  for (const role of ['htf', 'mtf', 'ltf']) draw(cv, a, { n: 80, off: 0 }, p && p.valid ? { up: p.d > 0 ? p : null, down: p.d < 0 ? p : null, m: 'smc', tag: 'SMC ' } : null, sets[0].at(-1).at(-1).close, { ob: 1, fvg: 1, lq: 1, bos: 1, msnr: 1, sd: 1, ma: 1, ch: 1 }, null, { T, role, two: sets[0].length === 2 });
}
ok(bad === 0, 'no NaN reaches the canvas (' + bad + ')');
ok(valid > 0, 'engine can reach a full valid plan (' + valid + ' of ' + runs + ')');
console.log('steps reached:', JSON.stringify(reached), 'valid plans:', valid);
console.log(fails ? 'smctd-test FAILED' : `smctd-test OK (${runs} runs)`);
process.exit(fails ? 1 : 0);

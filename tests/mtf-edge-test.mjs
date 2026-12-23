// v2.40.0: edge-case stress for every Multi-Timeframe engine: flat, tiny/huge prices, zero volume,
// straight trends, spikes and short history must never throw or put NaN/Infinity into plans or the canvas.
import { smcTopDown } from '../public/js/smctd.js';
import { msnrTD } from '../public/js/msnrtd.js';
import { fibTD } from '../public/js/fibtd.js';
import { draw, analyzeForTest } from '../public/js/mtfpro.js';
import { extras, ahead, channel } from '../public/js/mtfx.js';
import { buildMTFForecast } from '../public/js/forecast.js';
globalThis.localStorage = { getItem: () => null, setItem() {} };
let fails = 0; const ok = (c, m) => { if (!c) { fails++; if (fails < 40) console.log('FAIL', m); } };
let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gen = (kind, n, step, scale) => {
  const t0 = Date.UTC(2026, 0, 1); const c = []; let p = 100 * scale;
  for (let i = 0; i < n; i++) {
    let o = p, cl;
    if (kind === 'flat') cl = o;
    else if (kind === 'up') cl = o * 1.004;
    else if (kind === 'down') cl = o * .996;
    else if (kind === 'spike') cl = o * (1 + (rnd() < .03 ? (rnd() - .5) * .6 : (rnd() - .5) * .01));
    else cl = o * (1 + (rnd() - .5) * .02 + Math.sin(i / 8) * .004);
    let hi = Math.max(o, cl) * (kind === 'flat' ? 1 : 1 + rnd() * .004), lo = Math.min(o, cl) * (kind === 'flat' ? 1 : 1 - rnd() * .004);
    c.push({ time: t0 + i * step, closeTime: t0 + (i + 1) * step - 1, open: o, close: cl, high: hi, low: lo, volume: kind === 'zerovol' ? 0 : 50 + rnd() * 100 }); p = cl;
  }
  return c;
};
let bad = 0;
const ctx = new Proxy({}, { get: (t, k) => k === 'canvas' ? {} : (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad++; }, set: () => true });
const cv = { clientWidth: 360, width: 0, height: 0, getContext: () => ctx };
const finite = (o, keys, m) => keys.forEach(k => { if (o && o[k] != null) ok(Number.isFinite(o[k]), `${m}.${k} finite (${o[k]})`); });
let runs = 0;
for (const kind of ['flat', 'up', 'down', 'spike', 'zerovol', 'wave'])
  for (const scale of [1e-8, 1e-3, 1, 1e4, 1e6])
    for (const n of [60, 120, 300]) {
      const data = [gen(kind, n, 14400000, scale), gen(kind, n, 3600000, scale), gen(kind, n, 900000, scale)];
      for (const sets of [[data, ['4H', '1H', '15m']], [[data[0], data[2]], ['4H', '15m']]]) {
        const tag = `${kind}/${scale}/${n}/${sets[1].length}tf`; runs++;
        let S, M, F;
        try { S = smcTopDown(sets[0], sets[1]); } catch (e) { ok(false, 'smc throws ' + tag + ': ' + e.message); }
        try { M = msnrTD(sets[0], sets[1]); } catch (e) { ok(false, 'msnr throws ' + tag + ': ' + e.message); }
        try { F = fibTD(sets[0], sets[1]); } catch (e) { ok(false, 'fib throws ' + tag + ': ' + e.message); }
        for (const [T, nm] of [[S, 'smc'], [M, 'msnr'], [F, 'fib']]) if (T && T.plan) {
          finite(T.plan, ['e', 'sl', 'tp1', 'tp2', 'tp3', 'rr1', 'rr2', 'rr3'], nm + ' ' + tag);
          if (T.plan.valid) ok((T.plan.e - T.plan.sl) * T.plan.d > 0, nm + ' SL side ' + tag);
        }
        try {
          const as = sets[0].map((c, i) => { const a = analyzeForTest(c, i ? 1 : 0); a.x = extras(a); return a; });
          const sc = ahead(as.at(-1), as[0], sets[0].at(-1).at(-1).close);
          ['up', 'down'].forEach(k => finite(sc[k], ['e', 'sl', 'tp1', 'tp2'], 'ahead.' + k + ' ' + tag));
          ok(!sc.up.rr || Number.isFinite(sc.up.rr), 'ahead rr finite ' + tag);
          const ch = channel(as.at(-1)); finite(ch, ['hi', 'lo', 'slope'], 'channel ' + tag);
          as.forEach((a, i) => ['htf', 'mtf', 'mid', 'ltf'].forEach(role => draw(cv, a, { n: 80, off: i }, null, a.last, { ob: 1, fvg: 1, lq: 1, bos: 1, msnr: 1, sd: 1, ma: 1, ch: 1 }, null,
            S ? { T: S, role } : null, M ? { M, role } : null, F ? { F, role } : null)));
        } catch (e) { ok(false, 'analyze/draw throws ' + tag + ': ' + e.message); }
        try { const fc = buildMTFForecast(Object.fromEntries(sets[1].map((t, i) => [t, { candles: sets[0][i], isLive: true, dataQuality: { valid: true } }])), sets[1], sets[1].at(-1)); if (fc.ok) finite(fc.overall, ['upProb'], 'forecast ' + tag); }
        catch (e) { ok(false, 'forecast throws ' + tag + ': ' + e.message); }
      }
    }
ok(bad === 0, 'no NaN/Infinity reaches the canvas (' + bad + ')');
console.log(fails ? 'mtf-edge-test FAILED' : `mtf-edge-test OK (${runs} scenarios)`);
process.exit(fails ? 1 : 0);

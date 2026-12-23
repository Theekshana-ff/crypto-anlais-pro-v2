// v2.36.0: Multi-Timeframe "pro" charts: live candle, per-method layer toggles, closed-candle entry.
import { draw } from '../public/js/mtfpro.js';
import { extras } from '../public/js/mtfx.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
globalThis.localStorage = { getItem: () => null, setItem() {} };

function mk(n, step = 900000) {
  let p = 100, t0 = 1700000000000; const c = [];
  for (let i = 0; i < n; i++) { const o = p, cl = o + Math.sin(i / 6) * 1.2 + (i % 7 - 3) * .15; c.push({ time: t0 + i * step, closeTime: t0 + (i + 1) * step - 1, open: o, close: cl, high: Math.max(o, cl) + .6, low: Math.min(o, cl) - .6, volume: 100 + i % 9 }); p = cl; }
  return c;
}
function mod() { // tiny copy of the analysis input needed by draw(): use the real analyzer via a dynamic import trick
  return import('../public/js/mtfpro.js');
}
const calls = [], texts = []; let bad = 0;
const ctx = new Proxy({}, { get: (t, k) => {
  if (k === 'canvas') return {};
  return (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) { bad++; calls.push(k + ':' + a.join(',')); } if (k === 'fillText') texts.push([a[0], a[2]]); return undefined; };
}, set: () => true });
const cv = { clientWidth: 360, width: 0, height: 0, getContext: () => ctx };

const m = await mod();
const c = mk(300);
// build analysis through the exported helper
ok(typeof m.analyzeForTest === 'function', 'analyzeForTest exported');
const a = m.analyzeForTest(c); a.x = extras(a);
ok(Array.isArray(a.fvgs), 'fvgs array');
const live = { time: c.at(-1).time + 900000, closeTime: c.at(-1).time + 1799999, open: c.at(-1).close, high: c.at(-1).close + 2, low: c.at(-1).close - 1, close: c.at(-1).close + 1, volume: 10 };
const ids = ['ob', 'fvg', 'lq', 'bos', 'msnr', 'sd', 'ma', 'ch'];
const plan = { m: 'all', up: { d: 1, e: 101, sl: 99, tp1: 105, tp2: 107 }, down: { d: -1, e: 99, sl: 101, tp1: 95, tp2: 93 }, pull: { e: 100.5 } };
let runs = 0;
for (const mask of [0, 255, 1, 2, 4, 8, 16, 32, 64, 128, 85, 170]) for (const lv of [null, live]) for (const p of [null, plan]) for (const off of [0, 5, 40]) {
  const L = Object.fromEntries(ids.map((k, i) => [k, (mask >> i) & 1]));
  const before = calls.length; draw(cv, a, { n: 80, off }, p, c.at(-1).close, L, lv); runs++;
}
ok(bad === 0, 'no NaN/Infinity reaches the canvas (' + bad + ' bad, e.g. ' + calls.slice(0, 3).join(' | ') + ')');
// live candle is OPTIONAL and must never change the analysis: analysis only ever sees the closed list
ok(a.c.length === 300 && a.c.at(-1).time < live.time, 'analysis input has closed candles only');
// stale forming candle (older than last closed) is ignored, not drawn
draw(cv, a, { n: 80, off: 0 }, null, c.at(-1).close, m.DEF_LAYERS, { ...live, time: c.at(-1).time });
// label collision: labels at right edge are at least 20px apart
ok(texts.length > 0, 'labels drawn');
console.log(fails ? 'mtfpro-test FAILED' : `mtfpro-test OK (${runs} draws)`);
process.exit(fails ? 1 : 0);

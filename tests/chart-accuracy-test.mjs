// Chart maths and marker positions, checked against a separate calculation
import assert from 'assert';
import { analyzeIchimoku, analyzeMA, analyzeRSI, analyzeBollinger, CLOUD_AHEAD } from '../public/js/indicators.js';
let p = 100, r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647 - 0.5;
const K = Array.from({ length: 1600 }, (_, i) => { const o = p; p *= 1 + rnd() * 0.03 + Math.sin(i / 90) * 0.003; return { time: i * 144e5, open: o, high: Math.max(o, p) * (1.008 + rnd() * 0.012), low: Math.min(o, p) * (0.992 + rnd() * 0.012), close: p, volume: 10 }; });
let e = K[0].close; for (const c of K) e += (c.close - e) * 2 / 201;
assert(Math.abs(analyzeMA(K.slice(-1000)).v200 / e - 1) < 0.0005, 'EMA200 with 1000 candles');

const w = K.slice(-250), n = w.length, d = analyzeIchimoku(w), mid = (end, k) => { const x = w.slice(end - k + 1, end + 1); return (Math.max(...x.map(c => c.high)) + Math.min(...x.map(c => c.low))) / 2; };
assert.equal(d.senkouA.length, n + CLOUD_AHEAD); assert.equal(d.senkouA.at(-1), (mid(n - 1, 9) + mid(n - 1, 26)) / 2); assert.equal(d.senkouB.at(-1), mid(n - 1, 52));
assert.equal(d.sB, mid(n - 1 - 25, 52)); assert.equal(d.chikou[n - 1 - 25], w.at(-1).close); assert.equal(d.chikou.length, n);

// draw on a fake canvas and read where the marker circles land
const arcs = [], rects = [], ctx = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 40 }) : k === 'arc' ? (x, y) => arcs.push(x) : k === 'strokeRect' ? (x, y, q) => rects.push([x, q]) : t[k] ?? (() => {}), set: (t, k, v) => (t[k] = v, true) });
globalThis.window = { devicePixelRatio: 1 }; globalThis.document = { body: { classList: { contains: () => true } } };
const cv = { parentElement: { getBoundingClientRect: () => ({ width: 400 }) }, style: {}, getContext: () => ctx };
const C = await import('../public/js/charts.js'), X = (i, c) => 8 + (i + 0.5) / c * (400 - 8 - 56);
let at = -1; for (let i = 300; i < 1600; i++) if (analyzeRSI(K.slice(i - 250, i)).divergence) { at = i; break; }
assert(at > 0); const win = K.slice(at - 250, at), rsi = analyzeRSI(win), abs = [rsi.divergence.idx1, rsi.divergence.idx2].map(i => 250 - 36 + i);
for (const [delta, pan, live] of [[0, 0, 0], [20, 0, 0], [20, 2, 0], [20, 5, 0], [10, 0, 1]]) {
  arcs.length = 0; const shown = live ? [...win, K[at]] : win, cnt = 36 + delta, start = shown.length - pan - cnt;
  C.renderRSIChart(cv, shown, { ...rsi, live: !!live }, { divergence: true }, { delta, pan });
  assert.deepEqual(arcs.map(v => v.toFixed(3)), abs.every(i => i >= start && i < start + cnt) ? abs.map(i => X(i - start, cnt).toFixed(3)) : [], `divergence circles, zoom ${delta} pan ${pan}`);
}
const bb = analyzeBollinger(w); C.renderBollingerChart(cv, w, bb, { squeeze: true }, { delta: 0, pan: 150 }); assert.equal(rects.length, 0, 'no squeeze box on older candles');
C.renderIchimokuChart(cv, [...w, K[1599]], { ...d, live: true }, { cloud: true, chikou: true, tenkan: true, kijun: true }, { delta: 0, pan: 0 });
console.log('chart-accuracy-test: OK');

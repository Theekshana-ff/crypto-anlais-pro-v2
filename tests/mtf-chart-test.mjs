// v2.35.0: MTF chart upgrades (price scale, live price line, volume, EMA, % / RR labels, presets, countdown, copy plan).
import assert from 'node:assert/strict';

// minimal browser stand-ins so the canvas code can run in Node
globalThis.window = { devicePixelRatio: 1, innerHeight: 800 };
globalThis.document = { body: { classList: { contains: () => false } } };
const calls = { text: [], fillRect: 0, stroke: 0 };
const ctxTarget = {
  measureText: () => ({ width: 30 }),
  fillText: (s) => { calls.text.push(String(s)); },
  strokeText: () => {},
  fillRect: () => { calls.fillRect++; },
  stroke: () => { calls.stroke++; }
};
const ctx = new Proxy(ctxTarget, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const makeCanvas = () => ({
  style: {}, width: 0, height: 0,
  parentElement: { getBoundingClientRect: () => ({ width: 360 }) },
  getContext: () => ctx
});

const { applyLayerPreset, LAYER_PRESETS, pctMove, fmtPctSigned, candleCountdown, emaSeries, clampView, planCopyText } = await import('../public/js/mtfview.js');
const { renderMTFChart, MTF_CHART_LAYERS } = await import('../public/js/charts.js');
const { buildMTFMatrix, summarizeMTF, buildAllMethodPlans, buildChartOverlay } = await import('../public/js/mtf.js');
const { TF_MS } = await import('../public/js/api.js');

// ---- pure helpers ----
assert.equal(pctMove(100, 102, 'LONG'), 2);
assert.equal(pctMove(100, 98, 'LONG'), -2);
assert.equal(pctMove(100, 98, 'SHORT'), 2, 'short TP below entry is a gain');
assert.equal(pctMove(100, 102, 'SHORT'), -2, 'short SL above entry is a loss');
assert.equal(pctMove(0, 5, 'LONG'), null);
assert.equal(pctMove(NaN, 5, 'LONG'), null);
assert.equal(fmtPctSigned(1.234), '+1.23%');
assert.equal(fmtPctSigned(-0.8), '−0.80%');
assert.equal(fmtPctSigned(12.34), '+12.3%');
assert.equal(fmtPctSigned(NaN), '');

assert.equal(candleCountdown(0, 3600000, 3600000 - 65000), '01:05');
assert.equal(candleCountdown(0, 4 * 3600000, 3600000), '3:00:00');
assert.equal(candleCountdown(0, 86400000, 3600000), '23:00:00');
assert.equal(candleCountdown(0, 7 * 86400000, 0), '7d 00h 00m');
assert.equal(candleCountdown(0, 3600000, 3600001), null, 'closed candle shows nothing');
assert.equal(candleCountdown(0, 3600000, -9e9), null, 'not the live candle shows nothing');
assert.equal(candleCountdown(NaN, 3600000, 1), null);
assert.equal(candleCountdown(0, 0, 1), null);

const e = emaSeries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3);
assert.equal(e.length, 10);
assert.equal(e[0], null); assert.equal(e[1], null);
assert.equal(e[2], 2, 'seed = simple average');
assert.ok(e[9] > e[5] && e[9] < 10, 'EMA follows price with lag');
assert.deepEqual(emaSeries([1, 2], 5), [null, null]);

assert.deepEqual(clampView(300, 64, 0), { zoom: 64, pan: 0 });
assert.deepEqual(clampView(300, 5, 9999), { zoom: 18, pan: 282 });
assert.deepEqual(clampView(300, 999, 0), { zoom: 180, pan: 0 });
assert.deepEqual(clampView(40, 64, 50), { zoom: 40, pan: 0 }, 'cannot zoom out past the candles that exist');
assert.deepEqual(clampView(300, 'x', 'y'), { zoom: 64, pan: 0 });

const layers0 = { bos: true, choch: false, ob: false, fvg: false, ote: false, gp: false, fib: false, liq: false, forecast: false, fplan: true, plan: true, vol: true, ema: true, 'th-dow': true };
for (const id of Object.keys(LAYER_PRESETS)) {
  const n = applyLayerPreset(id, layers0);
  assert.deepEqual(Object.keys(n).sort(), Object.keys(layers0).sort(), 'no layer added or lost');
  assert.equal(n.vol, true); assert.equal(n.ema, true, 'presets never touch Volume / EMA');
  assert.equal(n['th-dow'], false, 'presets switch theory layers off');
  assert.equal(n.plan, true, 'Entry / SL / TP is in every preset');
}
assert.equal(applyLayerPreset('fib', layers0).gp, true);
assert.equal(applyLayerPreset('smc', layers0).ob, true);
assert.equal(applyLayerPreset('clean', layers0).ob, false);
assert.equal(applyLayerPreset('nope', layers0), null);
assert.ok(MTF_CHART_LAYERS.some(l => l.id === 'vol') && MTF_CHART_LAYERS.some(l => l.id === 'ema'));

const plan = { ok: true, tf: '1H', method: 'smc', direction: 'LONG', entryType: 'LIMIT', entryPrice: 100, entryLow: 99.5, entryHigh: 100.5, stopLoss: 98, tp1: 103, tp2: 106, tp3: null, rr1: 1.5, rr2: 3, rr3: null };
const txt = planCopyText('BTC/USDT', plan, (n) => String(n));
assert.ok(txt.startsWith('BTC/USDT 1H LONG · SMC'), txt);
assert.ok(txt.includes('Stop Loss: 98 (−2.00%)'), txt);
assert.ok(txt.includes('TP1: 103 (+3.00%) · RR 1:1.5'), txt);
assert.ok(!txt.includes('TP3'), 'missing TP3 is not printed');
assert.equal(planCopyText('X', { ok: false }), '');
const shortTxt = planCopyText('BTC/USDT', { ...plan, direction: 'SHORT', stopLoss: 102, tp1: 97, tp2: 94 }, (n) => String(n));
assert.ok(shortTxt.includes('Stop Loss: 102 (−2.00%)') && shortTxt.includes('TP1: 97 (+3.00%)'), shortTxt);
assert.ok(encodeURIComponent(shortTxt).length > 0 && decodeURIComponent(encodeURIComponent(shortTxt)) === shortTxt, 'copy text survives the HTML attribute round trip');

// ---- chart renderer ----
let seed = 7; const rnd = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
const end = Math.floor(Date.now() / 3600000) * 3600000;
const series = (tf, n) => { const st = TF_MS[tf]; let p = 47000; const o = [];
  for (let i = 0; i < n; i++) { const a = p, c = a * (1 + (rnd() - .5) * 0.01); o.push({ time: end - (n - i) * st, closeTime: end - (n - i - 1) * st - 1, open: a, high: Math.max(a, c) * 1.002, low: Math.min(a, c) * 0.998, close: c, volume: 100 + rnd() * 100 }); p = c; }
  return o; };
const tfs = ['1D', '4H', '1H', '15m', '5m'];
const tfData = {}; for (const tf of tfs) tfData[tf] = { candles: series(tf, 320), isLive: true, isStale: false, dataSource: 'x', dataQuality: { missingCount: 0, hasGaps: false } };
const summary = summarizeMTF(buildMTFMatrix(tfData, Date.now(), tfs), tfs);
const sets = buildAllMethodPlans(tfData, summary);
const ov = buildChartOverlay(tfData, '1H');
assert.ok(ov, 'overlay exists');
const candles = tfData['1H'].candles;
const allOn = Object.fromEntries(MTF_CHART_LAYERS.map(l => [l.id, true]));
const allOff = Object.fromEntries(MTF_CHART_LAYERS.map(l => [l.id, false]));
let rendered = 0;
for (const layers of [allOn, allOff, { ...allOff, vol: true }, { ...allOff, ema: true }, { ...allOff, plan: true, vol: true, ema: true }]) {
  for (const [zoom, pan] of [[64, 0], [18, 0], [180, 0], [64, 40], [30, 250], [64, 9999]]) {
    for (const p of sets.smc.plans.filter(x => x.ok).slice(0, 2).concat([null])) {
      calls.text.length = 0;
      const geo = renderMTFChart(makeCanvas(), candles, ov, layers, p, zoom, pan, null, null, null, null, { height: 420 });
      assert.ok(geo, 'geometry returned');
      assert.equal(geo.h, 420, 'height option is used');
      assert.ok(geo.count >= 15 && geo.count <= candles.length, 'visible count');
      assert.ok(geo.slotsTotal >= geo.count && geo.plotW > 100 && geo.plotH > 100, 'geometry is usable by the gestures');
      assert.ok(geo.hi > geo.lo && Number.isFinite(geo.lo) && Number.isFinite(geo.hi), 'price range');
      assert.ok(geo.baseAbs >= 0 && geo.baseAbs + geo.count <= candles.length, 'window inside the candles');
      assert.equal(geo.vis.length, geo.count);
      assert.ok(calls.text.some(t => /\d/.test(t)), 'price scale text drawn');
      if (layers.ema) assert.ok(calls.text.includes('EMA20') && calls.text.includes('EMA50'), 'EMA legend');
      if (layers.plan && p) assert.ok(calls.text.some(t => /[+−]\d/.test(t)), 'plan lines show % move (also for levels outside the view)');
      rendered++;
    }
  }
}
assert.equal(renderMTFChart(makeCanvas(), candles, null, allOn, null, 64, 0), null, 'no overlay: nothing drawn, null returned');
assert.equal(renderMTFChart(makeCanvas(), candles, ov, allOn, null, 64, 0).h, 330, 'default height');
assert.equal(renderMTFChart(makeCanvas(), candles, ov, allOn, null, 64, 0, null, null, null, null, { height: 5000 }).h, 900, 'height capped');
assert.equal(renderMTFChart(makeCanvas(), candles, ov, allOn, null, 64, 0, null, null, null, null, { height: 10 }).h, 260, 'height floor');
assert.ok(rendered > 80, 'enough chart cases');

// ---- gestures (drag, pinch, wheel, tap, mouse hover) on fake DOM objects ----
const { attachMtfGestures } = await import('../public/js/mtfview.js');
const fakeEl = () => { const h = {}; const el = { style: {}, width: 360, height: 330, className: '', handlers: h, innerHTML: '',
  addEventListener: (type, fn) => { (h[type] ||= []).push(fn); }, setPointerCapture() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 330 }), getContext: () => ctx,
  querySelector: () => null, appendChild() {}, parentElement: null }; return el; };
globalThis.document.createElement = () => fakeEl();
globalThis.requestAnimationFrame = (f) => { f(); return 1; };
const cv = fakeEl(); cv.parentElement = fakeEl();
const gl = { ...allOff, plan: true };
let geoG = null, view = { zoom: 64, pan: 0 }, redraws = 0;
const draw = () => { redraws++; geoG = renderMTFChart(cv, candles, ov, gl, null, view.zoom, view.pan, null, null, null, null, { height: 330 }); };
draw();
const bar = { innerHTML: '' };
attachMtfGestures(cv, { getGeo: () => geoG, getView: () => ({ ...view }), setView: (z, p) => { view = clampView(candles.length, z, p); return view; }, redraw: draw, ohlcEl: bar });
assert.equal(cv.style.touchAction, 'pan-y', 'page can still scroll vertically');
assert.ok(bar.innerHTML.includes('O <b>'), 'OHLC bar starts on the newest candle');
const fire = (type, e) => { for (const f of (cv.handlers[type] || [])) f({ preventDefault() { e.prevented = true; }, type, pointerType: 'touch', ...e }); };
const slotW = geoG.plotW / geoG.slotsTotal;

// horizontal drag: finger right = older candles (pan grows), redraws only the chart
const r0 = redraws;
fire('pointerdown', { pointerId: 1, clientX: 150, clientY: 100 });
fire('pointermove', { pointerId: 1, clientX: 150 + slotW * 3 + 1, clientY: 101 });
assert.equal(view.pan, 3, 'drag moved the chart by 3 candles');
assert.ok(redraws > r0, 'chart redrawn');
fire('pointermove', { pointerId: 1, clientX: 150 + slotW * 3 + 1 - slotW * 5, clientY: 101 });
assert.equal(view.pan, 0, 'dragging back returns to the newest candles and never goes below 0');
fire('pointerup', { pointerId: 1, clientX: 100, clientY: 101 });

// vertical drag: the page scrolls, the chart does not move
fire('pointerdown', { pointerId: 2, clientX: 100, clientY: 50 });
fire('pointermove', { pointerId: 2, clientX: 104, clientY: 200 });
assert.equal(view.pan, 0, 'mostly-vertical drag does not pan');
fire('pointerup', { pointerId: 2, clientX: 104, clientY: 200 });

// pinch: fingers apart = zoom in (fewer candles), together = zoom out
view = { zoom: 64, pan: 0 };
fire('pointerdown', { pointerId: 3, clientX: 100, clientY: 100 });
fire('pointerdown', { pointerId: 4, clientX: 200, clientY: 100 });
fire('pointermove', { pointerId: 4, clientX: 300, clientY: 100 });
assert.equal(view.zoom, 32, 'spreading the fingers to 2x halves the candle count');
fire('pointermove', { pointerId: 4, clientX: 140, clientY: 100 });
assert.equal(view.zoom, 160, 'pinching in shows more candles');
fire('pointerup', { pointerId: 4, clientX: 140, clientY: 100 });
fire('pointerup', { pointerId: 3, clientX: 100, clientY: 100 });
fire('pointermove', { pointerId: 3, clientX: 90, clientY: 100 });
assert.equal(view.zoom, 160, 'no more zooming after both fingers are up');

// Ctrl + wheel zooms and stops the page zoom; plain vertical wheel is left to the page
view = { zoom: 64, pan: 0 };
let ctrlPrevented = false; for (const f of cv.handlers.wheel) f({ deltaY: 100, deltaX: 0, ctrlKey: true, preventDefault() { ctrlPrevented = true; } });
assert.equal(ctrlPrevented, true, 'page zoom is stopped while the chart zooms');
assert.equal(view.zoom, 72, 'Ctrl + wheel down zooms out');
let prevented = false; for (const f of cv.handlers.wheel) f({ deltaY: 100, deltaX: 0, ctrlKey: false, preventDefault() { prevented = true; } });
assert.equal(prevented, false, 'plain vertical wheel keeps scrolling the page');
assert.equal(view.zoom, 72);

// tap shows the crosshair + that candle in the OHLC bar; tapping it again hides it
bar.innerHTML = '';
fire('pointerdown', { pointerId: 5, clientX: 180, clientY: 120 });
fire('pointerup', { pointerId: 5, clientX: 180, clientY: 120 });
assert.ok(bar.innerHTML.includes('O <b>') && bar.innerHTML.includes('C <b'), 'tap shows the candle under the finger');
fire('pointerdown', { pointerId: 6, clientX: 182, clientY: 121 });
fire('pointerup', { pointerId: 6, clientX: 182, clientY: 121 });

// mouse hover shows the crosshair without any click
bar.innerHTML = '';
fire('pointermove', { pointerId: 9, pointerType: 'mouse', clientX: 60, clientY: 90 });
assert.ok(bar.innerHTML.includes('O <b>'), 'hover shows the candle under the mouse');
fire('pointerleave', { pointerId: 9, pointerType: 'mouse' });
console.log('MTF CHART TEST PASSED (' + rendered + ' renders)');

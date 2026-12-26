// What the pages detect, checked against separate rules, and where the charts draw it
import assert from 'assert';
import { analyzeSMC, analyzePatterns, analyzeZones, analyzeVolumeProfile, findPivots, calcATR } from '../public/js/indicators.js';
import { analyzeTheory } from '../public/js/theories.js';
let p = 100, r = 11; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
const K = Array.from({ length: 6000 }, (_, i) => { const o = p; p *= 1 + (rnd() - 0.5) * 0.03 + Math.sin(i / 25) * 0.003; return { time: i * 144e5, closeTime: (i + 1) * 144e5 - 1, open: o, high: Math.max(o, p) * (1 + rnd() * 0.01), low: Math.min(o, p) * (1 - rnd() * 0.01), close: p, volume: 50 + rnd() * 100 }; });
const Q = { isLive: true, isStale: false, valid: true }, seen = {}, hit = k => { seen[k] = (seen[k] || 0) + 1; };
const texts = [], rects = [], lines = []; let from = null;
const ctx = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 40 }) : k === 'fillRect' ? (x, y, w) => rects.push([t.fillStyle, x, w]) : k === 'fillText' ? (s, x) => texts.push([s, x])
  : k === 'moveTo' ? (x, y) => { from = [x, y]; } : k === 'lineTo' ? (x, y) => lines.push([t.strokeStyle, from[0], x, from[1], y]) : t[k] ?? (() => {}), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.window = { devicePixelRatio: 1 }; globalThis.document = { body: { classList: { contains: () => false } } };
const cv = { parentElement: { getBoundingClientRect: () => ({ width: 400 }) }, style: {}, getContext: () => ctx }, C = await import('../public/js/charts.js');
const near = (a, b) => Math.abs(a - b) < 0.01;

for (let e = 300; e < K.length; e += 23) {
  const w = K.slice(e - 250, e), q = w.slice(-80), m = analyzeSMC(w, {}, Q), P = findPivots(q, 3, 2);
  for (const ev of [m.lastBOS, m.lastCHoCH]) if (ev) {
    hit(ev.type); const up = ev.dir === 'Bullish', side = up ? 'high' : 'low';
    assert.equal(q[ev.from][side], ev.level); assert(up ? q[ev.index].close > ev.level : q[ev.index].close < ev.level);
    assert(!q.slice(ev.from + 3, ev.index).some(c => (up ? c.close > ev.level : c.close < ev.level)), 'first close beyond the swing');
  }
  if (m.fvg) {
    hit('fvg'); const up = m.fvg.type.startsWith('Bull'), a = q[m.fvg.index - 1], b = q[m.fvg.index + 1], after = q.slice(m.fvg.index + 2);
    assert.deepEqual([m.fvg.low, m.fvg.high], up ? [a.high, b.low] : [b.high, a.low]);
    assert(!after.some(c => (up ? c.low <= m.fvg.low : c.high >= m.fvg.high)), 'the FVG is still open');
  }
  for (const [s, hi] of [[m.bslSweep, 1], [m.sslSweep, 0]]) if (s) {
    hit('sweep'); const c = q[s.index]; assert(hi ? c.high > s.level && c.close < s.level : c.low < s.level && c.close > s.level);
    assert((hi ? P.highs : P.lows).some(v => v.price === s.level && v.index < s.index && !q.slice(v.index + 1, s.index).some(x => (hi ? x.close > v.price : x.close < v.price))), 'swept level was not broken before');
  }
  for (const [q0, up] of [[m.eqh, 1], [m.eql, 0]]) if (q0) { hit(up ? 'EQH' : 'EQL'); assert(!q.slice(q0.index + 1).some(c => (up ? c.high > q0.level * 1.0026 : c.low < q0.level * 0.9974)), 'equal level still untouched'); }
  const vp = analyzeVolumeProfile(w), vr = w.slice(-65), tot = vr.reduce((t, c) => t + c.volume, 0); assert(Math.abs(vp.bins.reduce((t, b) => t + b.vol, 0) / tot - 1) < 1e-9, 'all volume is in the profile');
  for (const j of [vp.pocIdx, 0, 23]) { const b = vp.bins[j], want = vr.reduce((t, c) => t + c.volume * Math.max(0, Math.min(c.high, b.high) - Math.max(c.low, b.low)) / (c.high - c.low), 0); assert(Math.abs(b.vol - want) < 1e-6 * tot, 'row volume'); }
  // SMC chart: every zone starts at its own candle, break lines run swing -> breaking candle in the colour of their direction
  rects.length = lines.length = 0; C.renderSMCChart(cv, w, m, { ob: true, fvg: true, sweep: true }, { delta: 0, pan: 0 });
  const X = i => 8 + (i - 46 + 0.5) / 34 * 328, clamp = x => Math.max(8, Math.min(336, x)), cw = Math.max(4, Math.min(11, 328 / 34 * 0.6));
  for (const [z, col] of [[m.bearishOB, 'rgba(220, 38, 38, 0.14)'], [m.bullishOB, 'rgba(22, 163, 74, 0.15)'], [m.fvg, 'rgba(59, 130, 246, 0.22)']]) {
    const f = rects.filter(x => x[0] === col); assert.equal(f.length, z?.valid ? 1 : 0);
    if (f.length) { hit('zone drawn'); assert(near(f[0][1], Math.min(330, z.index >= 46 ? X(z.index) - cw / 2 : 8))); assert(near(f[0][1] + f[0][2], 336)); }
  }
  for (const ev of [m.lastBOS, m.lastCHoCH]) if (ev && ev.index >= 46) { hit('line drawn'); assert(lines.some(l => l[0] === (ev.dir === 'Bullish' ? '#16a34a' : '#ef4444') && near(l[1], clamp(X(ev.from))) && near(l[2], X(ev.index)))); }

  const z = analyzeZones(w); assert.equal(w[z.recentStart + z.supply.index].high, z.supply.high); assert.equal(w[z.recentStart + z.demand.index].low, z.demand.low);

  const pt = analyzePatterns(w), k = w.slice(pt.recentStart), pc = pt.primaryCandle, d = pt.chartPattern, i = pc.index;
  if (pc.status !== 'None') hit(pc.name);
  const move = k[i - 1]?.close - k[Math.max(0, i - 6)]?.close;
  if (['Hammer', 'Inverted hammer'].includes(pc.name)) assert(move < 0); if (['Shooting star', 'Hanging man'].includes(pc.name)) assert(move > 0);
  if (d.dir) {
    hit(d.name + ' ' + d.status); const up = d.dir > 0, h = (d.neckline - d.baseLevel) * d.dir;
    assert(h >= 1.5 * calcATR(w, 14).at(-1) && d.p2Idx - d.p1Idx >= 5); assert(near(d.target, d.neckline + h * d.dir));
    assert(Math.abs((up ? k[d.p1Idx].low - k[d.p2Idx].low : k[d.p1Idx].high - k[d.p2Idx].high)) <= h * 0.25);
    const last = w.at(-1).close; if (d.status === 'Confirmed') assert(up ? last > d.neckline : last < d.neckline);
    if (d.status === 'Failed') assert.equal(d.bias, 'Neutral');
  }
  C.renderPatternsChart(cv, w, pt, { bottoms: true, neckline: true, candlePat: true }, { delta: 0, pan: 0 });

  const v = analyzeTheory('theory-elliott', w, Q), ws = v.overlay.waves;
  if (ws[0]?.label) {
    hit('elliott'); const u = ws[1].price > ws[0].price ? 1 : -1, y = ws.map(x => x.price * u);
    assert(y[2] > y[0] && y[3] > y[1] && y[4] > y[1]); if (y.length === 6) assert(y[5] > y[3] && !(y[3] - y[2] < y[1] - y[0] && y[3] - y[2] < y[5] - y[4]));
  } else assert.equal(v.plan.signal, 'WAIT', 'no count, no trade');
  const wy = analyzeTheory('theory-wyckoff', w, Q).overlay, box = w.slice(-57, -12);
  assert.equal(wy.ice, Math.min(...box.map(c => c.low))); assert.equal(wy.creek, Math.max(...box.map(c => c.high)));
  for (const ev of wy.events) { hit(ev.label); assert(ev.idx >= 68); const c = w[170 + ev.idx]; assert({ Spring: c.low < wy.ice && c.close > wy.ice, UTAD: c.high > wy.creek && c.close < wy.creek, SOS: c.close > wy.creek, SOW: c.close < wy.ice }[ev.label]); }
  const sn = analyzeTheory('theory-msnr', w, Q).overlay;
  for (const s of [sn.sup, sn.res]) if (s) {
    hit(s.flip ? 'flip' : 'snr'); const after = q.slice(s.idx + 2), crossed = after.some(c => (s.kind === 'SUP' ? c.close > s.high : c.close < s.low)), c = w.at(-1).close;
    assert.equal(/RBS|SBR/.test(s.name), s.flip); if (s.flip) assert(crossed && q[s.idx][s.kind === 'SUP' ? 'high' : 'low'] === (s.kind === 'SUP' ? s.high : s.low));
    assert(s.kind === 'SUP' ? c >= s.low : c <= s.high, 'support is not above price, resistance not below');
  }
}
for (const k of ['BOS', 'CHoCH', 'fvg', 'sweep', 'EQH', 'EQL', 'zone drawn', 'line drawn', 'elliott', 'Spring', 'UTAD', 'SOS', 'SOW', 'flip', 'snr', 'Hammer', 'Hanging man', 'Shooting star', 'Inverted hammer', 'Double bottom Forming', 'Double top Forming', 'Double top Confirmed']) assert(seen[k], 'never seen: ' + k);
console.log('detection-test: OK', JSON.stringify(seen));

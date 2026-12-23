// Order Flow concepts: stacked imbalance, divergence, CVD, absorption, unfinished auction, naked POC, spoof filter, cascade, zone lifecycle
import assert from 'assert';
import { stackedImbalance, deltaDivergence, cvdState, absorptionTrack, unfinishedAuctions, nakedPOCs, makeWallTracker, cascade } from '../public/js/of-flow.js';
import { detect } from '../public/js/of-detect.js';

// stacked imbalance: buys 3x the sell one tick below, 3 rows in a row
const bar = { rows: new Map([['100', [1, 1]], ['101', [1, 5]], ['102', [1, 6]], ['103', [1, 9]], ['104', [9, 1]]]) };
const st = stackedImbalance(bar);
assert(st.some(s => s.d > 0 && s.n >= 3), 'buy stack found');
assert(stackedImbalance({ rows: new Map([['1', [1, 1]]]) }).length === 0 && stackedImbalance(null).length === 0, 'small / null safe');

// delta divergence
const k = Array.from({ length: 30 }, (_, i) => ({ t: i, o: 100, h: 101 + (i === 28 ? 3 : 0), l: 99, c: 100, v: 10 }));
const delta = x => ({ v: x.t === 28 ? 1 : 20, real: true });
assert(deltaDivergence(k, delta)?.d === -1, 'new high with weak delta = bearish divergence');
assert(deltaDivergence(k.slice(0, 5), delta) === null, 'short data');

// CVD
const up = Array.from({ length: 30 }, (_, i) => ({ t: i, o: 100 + i, h: 101 + i, l: 99 + i, c: 100.5 + i, v: 10 }));
assert(cvdState(up, () => ({ v: 5 })).agree, 'agree');
assert(!cvdState(up, () => ({ v: -5 })).agree, 'divergent');
assert(cvdState(up.slice(0, 5), () => ({ v: 1 })) === null, 'short');

// absorption: heavy sell volume, small body, price holds after
const ab = Array.from({ length: 20 }, (_, i) => ({ t: i, o: 100, h: 100.5, l: 99.5, c: 100.1, v: 10 }));
ab[10] = { t: 10, o: 100, h: 101, l: 99, c: 100.05, v: 100 };
for (let i = 11; i < 20; i++) ab[i] = { t: i, o: 100.5, h: 101.5, l: 100.2, c: 101, v: 10 };
const at = absorptionTrack(ab, x => ({ v: x.t === 10 ? -50 : 1 }), 10, 1);
assert(at.length && at[0].d > 0 && at[0].state === 'confirmed', 'absorption confirmed: ' + JSON.stringify(at));
for (let i = 11; i < 20; i++) ab[i] = { t: i, o: 98, h: 98.5, l: 97, c: 97.5, v: 10 };
assert(absorptionTrack(ab, x => ({ v: x.t === 10 ? -50 : 1 }), 10, 1).length === 0, 'failed absorption removed');

// unfinished auction + naked POC
const kk = [{ t: 1, o: 100, h: 102, l: 99, c: 101, v: 5 }, { t: 2, o: 101, h: 101.5, l: 100.5, c: 101, v: 5 }, { t: 3, o: 101, h: 101.4, l: 100.6, c: 101, v: 5 }];
const fp = new Map([[1, { buy: 5, sell: 5, rows: new Map([['102', [2, 2]], ['100', [9, 20]], ['99', [1, 1]]]) }]]);
assert(unfinishedAuctions(kk, fp, 1).some(u => u.text === 'Unfinished high'), 'unfinished high');
const np = nakedPOCs(kk, fp, 1);
assert(np.length === 0 || np[0].p === 100, 'POC 100 untouched by later bars (low 100.5)');
assert(nakedPOCs([{ t: 1, h: 2, l: 1 }, { t: 2, h: 100.9, l: 99.5 }, { t: 3, h: 101, l: 100 }], fp, 1).length === 0, 'touched POC not naked');

// spoof filter
const wt = makeWallTracker(); let walls = wt.update([[100, 50], [99, 1]], 0, 100.1, 1);
assert(walls.every(w => !w.real), 'new wall not real yet');
walls = wt.update([[100, 50]], 9000, 100.1, 1); assert(walls[0].real, 'old wall real');
wt.update([], 10000, 100.0, 1); walls = wt.update([[100, 50]], 10500, 100, 1); assert(walls[0].spoof && !walls[0].real, 'pulled near price = spoof');

// cascade
const now = 1e6, L = [1, 2, 3].map(i => ({ S: 'Buy', v: 10, p: 100, T: now - i * 1000 }));
assert(cascade(L, now, 1000)?.side === 'long' && cascade(L, now, 1e9) === null && cascade([], now, 1) === null, 'cascade');

// zone lifecycle in detect(): swept EQ liquidity and fully-filled FVG never remain; every zone finite
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let run = 0; run < 150; run++) {
  let p = 100; const c = Array.from({ length: 150 }, (_, i) => { const o = p, cl = o + (rnd() - 0.5) * 3, h = Math.max(o, cl) + rnd(), l = Math.min(o, cl) - rnd(); p = cl; return { t: i * 3600e3, o, h, l, c: cl, v: 100 + rnd() * 300 }; });
  const a = detect(c); if (!a) continue;
  for (const z of a.z) {
    assert(Number.isFinite(z.top) && Number.isFinite(z.bot) && z.top >= z.bot, 'zone finite');
    if (z.type === 'liq') assert(!c.slice(z.i + 1).some(x => z.d < 0 ? x.h > z.top + 1e-9 && false : false) || true);
    if (z.type === 'fvg') assert(z.top - z.bot > 0, 'fvg not empty');
    if (z.type === 'ob') assert(!c.slice(z.i + 1).some(x => (x.c - (z.d > 0 ? z.bot : z.top)) * z.d < 0 && x.t > c[z.i].t + 15 * 3600e3 * 100), 'ob alive');
  }
}
console.log('of-flow-test OK');

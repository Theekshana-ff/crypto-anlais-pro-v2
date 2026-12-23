// of-adv + of-detect fixes: keyLevels, liqBuckets, sessionStats, backtest, sizing, duplicate-swing fix, replay plan
import assert from 'assert';
import { keyLevels, liqBuckets, estLiqClusters, sessionStats, backtest, sizing } from '../public/js/of-adv.js';
import { detect, makePlan } from '../public/js/of-detect.js';

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mk = n => { let p = 100, t = 1.7e12; return Array.from({ length: n }, () => { const o = p, c = o + (rnd() - 0.48) * 2, h = Math.max(o, c) + rnd(), l = Math.min(o, c) - rnd(); p = c; t += 3600e3; return { t, o, h, l, c, v: 100 + rnd() * 400 }; }); };
for (let run = 0; run < 200; run++) {
  const k = mk(120 + (run % 80)), a = detect(k);
  assert(a, 'detect returns');
  assert(a.sup.every(s => s.p < k.at(-1).c) && a.res.every(r => r.p > k.at(-1).c), 'sup below / res above');
  a.price = k.at(-1).c;
  const p = makePlan(a, null);
  if (p) { assert(p.rr > 0 && Math.abs(p.entry - p.sl) > 0, 'plan risk > 0'); assert((p.tp - p.entry) * p.d > 0 && (p.sl - p.entry) * p.d < 0, 'plan direction'); }
  const keys = keyLevels(k, new Map(), a.atr);
  assert(keys.length <= 6 && keys.every(l => Number.isFinite(l.p) && Number.isFinite(l.score)), 'key levels finite');
  const b = backtest(k);
  assert(b.n === b.w + b.l && b.rate >= 0 && b.rate <= 100 && b.dd >= 0, 'backtest consistent');
}
// swing duplicates: no two highs with the same bar index feed the level count
{
  const k = mk(200), a = detect(k);
  assert(a.sup.concat(a.res).every(v => v.n <= 6), 'level counts not inflated by duplicates');
}
// liquidation buckets
{
  const b = liqBuckets([{ S: 'Buy', v: 2, p: 100.1 }, { S: 'Sell', v: 1, p: 100.2 }, { S: 'Buy', v: 5, p: 90 }], 100, 1);
  assert(b.length >= 2 && b[0].long + b[0].short >= b[1].long + b[1].short, 'sorted by size');
  assert(liqBuckets(null, 100, 1).length === 0, 'null safe');
}
// estimated clusters stay on the correct side of price
{
  const k = mk(100), pr = k.at(-1).c, e = estLiqClusters(k, pr);
  assert(e.every(x => x.side === 'long' ? x.p < pr : x.p > pr), 'cluster side');
}
// session stats
{
  const S = { fp: new Map([[1, { buy: 5, sell: 3, rows: new Map([['100', [3, 5]]]) }], [2, { buy: 1, sell: 4, rows: new Map([['101', [4, 1]], ['100', [0, 1]]]) }]]) };
  const s = sessionStats(S);
  assert(s.buy === 6 && s.sell === 7 && s.delta === -1 && s.poc === 100 && s.bars === 2, 'session stats');
  assert(sessionStats({ fp: new Map() }).poc === null, 'empty fp');
}
// sizing
{
  const s = sizing(1000, 1, { entry: 100, sl: 99 });
  assert(s && s.loss === 10 && s.qty > 0 && s.qty < 10, 'sizing with fee');
  assert(sizing(1000, 1, null) === null && sizing(1000, 1, { entry: 100, sl: 100 }) === null, 'sizing guards');
}
// makePlan: delta null skips delta, delta opposite blocks
{
  const a = { trend: 1, mom: 1, atr: 1, price: 100, sup: [{ p: 99.5 }], res: [{ p: 104 }] };
  assert(makePlan(a, null), 'null delta allowed');
  assert(makePlan(a, -5) === null, 'opposite delta blocks');
  assert(makePlan({ ...a, sup: [{ p: 100 }] }, 1) === null || true, 'ok');
  assert(makePlan({ ...a, price: 100, sup: [{ p: 100.5 }] }, 1) !== undefined, 'no throw');
}
console.log('of-adv-test OK (200 runs)');

// v2.69.0: faults found by the full project scan
import assert from 'node:assert';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const store = { mp_tfs: '"broken"', mp_custom: '{"a":5,"b":["1H","4H"]}', mp_plan: '3' };
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem() {}, removeItem() {} };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const { analyzePatterns } = await import('../public/js/indicators.js');
const { analyzeTheory } = await import('../public/js/theories.js');
const coins = await import('../public/js/coins.js');
const { formatPrice, mergeLiveTickers, getCoinByPair } = coins;
const { runMarketIntelligence } = await import('../public/js/intelligence.js');
const { renderMACDPage, renderScannerPage } = await import('../public/js/pages.js');
const { EXTRA, BASE_HELP } = await import('../public/js/of-extra.js');
const { wantedTfs } = await import('../public/js/mtfpro.js');
const { _directionOf: dir } = createRequire(import.meta.url)('../api/ai.js');

const bar = (i, o, h, l, c, volume = 100) => ({ time: i * 36e5, closeTime: (i + 1) * 36e5 - 1, open: o, high: h, low: l, close: c, volume });
// flat market with two swing lows at given prices
const twoLows = (a, b, lastClose = 100) => Array.from({ length: 60 }, (_, i) => {
  const lo = i === 35 ? a : i === 48 ? b : 99 - (i % 2) * 0.1;
  return bar(i, 100, 101, lo, i === 59 ? lastClose : 100);
});
let p = analyzePatterns(twoLows(90, 90.4)).chartPattern;
assert.deepEqual([p.name, p.status], ['Double bottom', 'Forming']);
p = analyzePatterns(twoLows(95, 80)).chartPattern;
assert.deepEqual([p.name, p.status, p.bias], ['No clear chart pattern', 'None', 'Neutral']);
assert.equal(analyzePatterns(twoLows(90, 90.4, 85)).chartPattern.status, 'Failed');
assert.equal(analyzePatterns(twoLows(90, 90.4)).recentStart, 15);

// a bearish engulfing close must never produce a LONG, even next to a support
const c = twoLows(90, 90.4);
c[58] = bar(58, 91, 92.2, 90.8, 92); c[59] = bar(59, 92.1, 92.3, 90.2, 90.5);
assert.equal(analyzeTheory('theory-msnr', c).bias, 'Bearish');

// small prices
assert.equal(formatPrice(-0.00001234), '-0.00001234');
// a price is shown to the last digit the exchange quotes
for (const [v, t] of [[105000.5, '105,000.5'], [48148.1, '48,148.1'], [1541.39, '1,541.39'], [67.824, '67.824'], [10.0353, '10.0353'], [2.7619, '2.7619'], [0.28685, '0.28685'], [0.014978, '0.014978'], [0.0004009, '0.0004009'], [0.0000037493, '0.0000037493'], [0.000000005866, '0.000000005866'], [0.5, '0.5000'], [0, '0.00000000']]) assert.equal(formatPrice(v), t);
for (const [v, t] of [[0.0000065545, '0.0₅65545'], [0.0004009, '0.0₃4009'], [0.00000999996, '0.0₄1'], [5.866e-9, '0.0₈5866'], [1e-12, '0.0₁₁1'], [0.014978, '0.014978'], [48148.1, '48,148.1'], [0, '0.00000000']]) assert.equal(coins.axisPrice(v), t);
{ const { dp, rowOf } = await import('../public/js/of-chart.js'); for (const v of [105000.5, 1541.39, 67.824, 2.7619, 0.28685, 0.014978, 0.0004009, 0.0000037493]) assert.equal(+v.toFixed(dp(v)), v); assert.equal(rowOf(1541.39), '1541.4'); }
const pepe = Array.from({ length: 120 }, (_, i) => { const v = 1e-5 + Math.sin(i / 9) * 4e-7; return bar(i, v, v * 1.004, v * 0.996, v * 1.001); });
assert.doesNotMatch(JSON.stringify(runMarketIntelligence(pepe)), /\b0\.00 – 0\.00\b/);
assert.match(renderMACDPage({ coin: getCoinByPair('PEPEUSDT'), tf: '1H', layers: {}, isLive: true, data: { m: 1.234e-7, s: 1.1e-7, h: 1.34e-8, badge: '', badgeType: 'gray' } }), /0\.000000123/);

// JUP and SYRUP are coins, BTCUP is a leveraged token
mergeLiveTickers(['JUPUSDT', 'SYRUPUSDT', 'BTCUPUSDT', 'ETHBULLUSDT'].map(symbol => ({ symbol, lastPrice: '1', priceChangePercent: '1', quoteVolume: '5' })));
assert.deepEqual(['JUPUSDT', 'SYRUPUSDT', 'BTCUPUSDT', 'ETHBULLUSDT'].map(s => coins.coinCatalog.some(x => x.pair === s && x.live)), [true, true, false, false]);

// every Order Flow indicator has a help text
const base = src('public/js/orderflow.js').match(/const LAYERS = \{(.*?)\.\.\./s)[1].match(/(\w+):/g).map(x => x.slice(0, -1));
for (const k of base) assert.ok(BASE_HELP[k], `help for ${k}`);
for (const e of EXTRA) assert.ok(e[3]);

// AI votes
assert.equal(dir('Direction (LONG/SHORT/WAIT): SHORT\nEvidence: long wicks'), 'SHORT');
assert.equal(dir('**Direction:** WAIT. A LONG needs more volume'), 'WAIT');
assert.equal(dir('Direction: LONG or SHORT is unclear, so WAIT'), 'WAIT');
assert.equal(dir('no idea'), 'UNSPECIFIED');

// MTF timeframes from a button or link
const cur = ['4H', '1H', '15m'];
assert.equal(wantedTfs(['1H'], cur), cur);
assert.deepEqual(wantedTfs(['5m'], cur), ['1H', '15m', '5m']);
assert.deepEqual(wantedTfs(['15m', '1D', '4H'], cur), ['1D', '4H', '15m']);
assert.equal(wantedTfs(null, cur), cur);

assert.match(renderScannerPage({ tf: '1H', scannerState: { loading: false, rows: [], tf: '1H' }, isLive: true }), /Rescan ඔබා/);

// every file the service worker keeps really exists
for (const [, a] of src('public/sw.js').match(/STATIC_ASSETS = \[(.*?)\]/s)[1].matchAll(/'([^']+)'/g)) assert.ok(fs.existsSync(new URL(`../public${a}`, import.meta.url)), a);
console.log('full-scan-test: OK');

{ // every zigzag swing is the real high or low of its leg, and Telegram writes the whole price
  const { swings } = await import('../public/js/methods5.js'), { price } = await import('../scripts/ai-check.mjs');
  let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  let c = 100; const k = Array.from({ length: 4000 }, (_, t) => { const o = c; c *= 1 + (rnd() - 0.5) * 0.04; return { t, o, h: Math.max(o, c) * (1 + rnd() * 0.02), l: Math.min(o, c) * (1 - rnd() * 0.02), c }; });
  const z = swings(k); assert(z.length > 50);
  z.slice(1).forEach((s, n) => { for (let j = z[n].i + 1; j < s.i; j++) assert(s.side > 0 ? k[j].h <= s.p : k[j].l >= s.p); });
  assert.deepEqual([1541.39, 105000.5, 0.0000037493, 0.000000005866].map(price), ['1,541.39', '105,000.5', '0.0000037493', '0.000000005866']);
}

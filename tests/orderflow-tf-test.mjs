// v2.54.1: Order Flow timeframes 1m, 5m, 15m, 1H, 4H, 12H, 1D.
import assert from 'assert';
import { OF_TFS, ofTfMs, ofTfMinutes, ofTfLabel, ofClock, ofSignalTtl, createFlowStore, addTrade } from '../public/js/orderflow-engine.js';
import { renderOrderFlowShell } from '../public/js/orderflow.js';

assert.deepStrictEqual(OF_TFS, ['1m', '5m', '15m', '1H', '4H', '12H', '1D']);
const MS = { '1m': 60e3, '5m': 300e3, '15m': 900e3, '1H': 3600e3, '4H': 14400e3, '12H': 43200e3, '1D': 86400e3 };
for (const tf of OF_TFS) { assert.strictEqual(ofTfMs(tf), MS[tf], tf); assert.strictEqual(ofTfMinutes(tf), MS[tf] / 60e3); }
assert.deepStrictEqual(OF_TFS.map((t) => ofTfLabel(ofTfMs(t))), ['1m', '5m', '15m', '1H', '4H', '12H', '1D']);

// countdown: mm:ss under an hour, h:mm:ss above
assert.strictEqual(ofClock(65e3), '01:05');
assert.strictEqual(ofClock(3600e3), '1:00:00');
assert.strictEqual(ofClock(86399e3), '23:59:59');
assert.strictEqual(ofClock(-5), '00:00');

// signal lifetime is unchanged up to 1H, longer above
assert.deepStrictEqual([60e3, 300e3, 900e3, 3600e3].map(ofSignalTtl), [5 * 60e3, 15 * 60e3, 30 * 60e3, 30 * 60e3]);
assert.deepStrictEqual([14400e3, 43200e3, 86400e3].map(ofSignalTtl), [4 * 3600e3, 12 * 3600e3, 12 * 3600e3]);

// live bars are bucketed on the UTC candle boundary of each timeframe (same as the exchange candles)
for (const tf of ['4H', '12H', '1D']) {
  const store = createFlowStore({ tfMs: ofTfMs(tf), tick: 1 });
  const t0 = Date.UTC(2026, 11, 20, 13, 7, 0);
  addTrade(store, { t: t0, p: 100, v: 1, side: 'buy' });
  addTrade(store, { t: t0 + 1000, p: 101, v: 2, side: 'sell' });
  assert.strictEqual(store.bars.size, 1, tf);
  const bar = [...store.bars.values()][0];
  assert.strictEqual(bar.t, Math.floor(t0 / MS[tf]) * MS[tf], tf + ' bucket start');
  assert.strictEqual(bar.buy, 1); assert.strictEqual(bar.sell, 2);
}

// the page shows a button for every timeframe and marks the selected one
const shell = renderOrderFlowShell({ coin: { base: 'BTC', price: 100, change: 1.2 }, ofTf: '12H', isLive: true, isStale: false });
for (const tf of OF_TFS) assert.ok(shell.includes(`data-of-tf="${tf}"`), 'button ' + tf);
assert.ok(/tf-btn active" data-of-tf="12H"/.test(shell), '12H active');
console.log('orderflow-tf-test OK');

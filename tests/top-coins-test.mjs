// v2.32.1: the 50-coin scanner gets 50 coins even when few pass the 20M volume floor; strict coins stay first.
import assert from 'node:assert/strict';
import { mergeLiveTickers, getTopCoins, MIN_TOP_VOLUME_USDT } from '../public/js/coins.js';
const t = [];
for (let i = 0; i < 200; i++) t.push({ symbol: 'C' + i + 'USDT', lastPrice: '1', priceChangePercent: String(i % 9 - 4), quoteVolume: String(i < 20 ? 5e7 : (i < 60 ? 1.5e7 : (i < 90 ? 3e6 : 1e5))), highPrice: '1', lowPrice: '1' });
mergeLiveTickers(t);
for (const mode of ['hot', 'gainers', 'losers', 'volume']) {
  const r = getTopCoins(mode, 50);
  assert.equal(r.length, 50, mode + ': 50 coins');
  assert.equal(new Set(r.map(c => c.pair)).size, 50, mode + ': no duplicates');
  assert.ok(r.slice(0, 20).every(c => c.vol >= MIN_TOP_VOLUME_USDT), mode + ': strict coins first');
}
assert.equal(getTopCoins('hot', 12).length, 12);
assert.ok(getTopCoins('hot', 12).every(c => c.vol >= MIN_TOP_VOLUME_USDT), 'a 12-coin list stays strict');
console.log('TOP COINS TEST PASSED');

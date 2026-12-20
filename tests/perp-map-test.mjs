// v2.54.0: spot coin -> Bybit perpetual symbol (1000PEPEUSDT style) used by the Order Flow page.
import assert from 'assert';
import { mergeLiveTickers, bybitPerpFor } from '../public/js/coins.js';

const row = (symbol, price, extra = {}) => ({ symbol, lastPrice: String(price), priceChangePercent: '1', quoteVolume: '50000000', highPrice: String(price * 1.01), lowPrice: String(price * 0.99), ...extra });

// list not loaded yet -> plain pair, exactly like before
assert.deepStrictEqual(bybitPerpFor('PEPEUSDT'), { symbol: 'PEPEUSDT', mult: 1 });

mergeLiveTickers([
  row('BTCUSDT', 100000, { src: 'bn', bbp: 1 }),
  row('PEPEUSDT', 0.000012, { src: 'bn' }),
  row('1000PEPEUSDT', 0.0121, { src: 'bbp', bbp: 1 }),
  row('SHIBUSDT', 0.0000248, { src: 'bn' }),
  row('SHIB1000USDT', 0.0247, { src: 'bbp', bbp: 1 }),
  row('NEWUSDT', 2, { src: 'bb' }),
  row('FAKEUSDT', 5, { src: 'bn' }),
  row('1000FAKEUSDT', 5.2, { src: 'bbp', bbp: 1 })      // price ratio 1.04 is not ~1000: must not be rescaled
]);

assert.deepStrictEqual(bybitPerpFor('BTCUSDT'), { symbol: 'BTCUSDT', mult: 1 }, 'normal coin keeps its own perp');
assert.deepStrictEqual(bybitPerpFor('PEPEUSDT'), { symbol: '1000PEPEUSDT', mult: 1000 });
assert.deepStrictEqual(bybitPerpFor('SHIBUSDT'), { symbol: 'SHIB1000USDT', mult: 1000 }, 'SHIB1000 naming');
assert.deepStrictEqual(bybitPerpFor('NEWUSDT'), { symbol: 'NEWUSDT', mult: 1 }, 'no perp anywhere: plain pair (page shows the existing "not on Perp" banner)');
assert.deepStrictEqual(bybitPerpFor('FAKEUSDT'), { symbol: 'FAKEUSDT', mult: 1 }, 'price sanity check blocks a wrong match');
assert.deepStrictEqual(bybitPerpFor('1000PEPEUSDT'), { symbol: '1000PEPEUSDT', mult: 1 });
console.log('perp-map-test OK');

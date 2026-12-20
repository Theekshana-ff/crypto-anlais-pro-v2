import assert from 'node:assert/strict';
import { nearestProtectiveLevel } from '../public/js/orderflow-engine.js';
assert.equal(nearestProtectiveLevel([98, 99.5, 97, 100.2], 'LONG', 100), 99.5, 'LONG chooses nearest support below price');
assert.equal(nearestProtectiveLevel([101, 102.5, 103], 'SHORT', 100), 101, 'SHORT chooses nearest resistance above price');
assert.equal(nearestProtectiveLevel([100, 101], 'LONG', 100), null, 'LONG excludes levels at/above price');
assert.equal(nearestProtectiveLevel([99, 100], 'SHORT', 100), null, 'SHORT excludes levels at/below price');
assert.equal(nearestProtectiveLevel([], 'LONG', 100), null);
console.log('orderflow-nearest-level-test OK');

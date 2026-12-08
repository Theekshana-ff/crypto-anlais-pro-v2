import assert from 'node:assert';
import { eventWarning } from '../public/js/events.js';
assert.match(eventWarning(Date.parse('2026-12-09T00:00Z')), /FOMC/);
assert.match(eventWarning(Date.parse('2026-12-10T14:00Z')), /CPI/);
assert.strictEqual(eventWarning(Date.parse('2026-12-20T00:00Z')), '');
assert.match(eventWarning(Date.parse('2027-02-10T00:00Z')), /events\.js/);
console.log('EVENT WARNING TESTS PASSED');

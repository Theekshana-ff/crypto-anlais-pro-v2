import assert from 'node:assert';
import { killZoneList } from '../public/js/datetime.js';
assert.deepStrictEqual(killZoneList(new Date('2026-12-14T12:00:00Z'))[1], ['London', 7, 10]);
assert.deepStrictEqual(killZoneList(new Date('2026-07-14T12:00:00Z'))[2], ['NY', 11, 14]);
console.log('KILL ZONE DST TEST PASSED');

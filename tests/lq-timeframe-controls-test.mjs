import assert from 'node:assert/strict';
import fs from 'node:fs';
const source = fs.readFileSync(new URL('../public/js/of-liquidity.js', import.meta.url), 'utf8');
assert.match(source, /type="button"[^>]*data-lq=/, 'timeframe controls must not submit a parent form');
assert.match(source, /addEventListener\('click',[\s\S]*?\}, true\);/, 'chart controls must capture clicks before parent handlers');
assert.match(source, /Number\.parseInt\(b\.dataset\.lq, 10\)/, 'timeframe index must be parsed explicitly');
assert.match(source, /syncWindowButtons\(\)/, 'selected timeframe state must be reflected in the UI');
console.log('lq-timeframe-controls-test OK');

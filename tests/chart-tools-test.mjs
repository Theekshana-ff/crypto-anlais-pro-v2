// Chart Analysis tool list: the v2.26 Fibonacci tools exist and are wired into the toolbar.
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/js');
const src = fs.readFileSync(path.join(dir, 'chart-analysis.js'), 'utf8');

for (const id of ['fib_retest', 'golden_pocket', 'auto_fib', 'fib_retracement']) {
  assert.ok(new RegExp(`id: '${id}'`).test(src), `tool ${id} missing from CA_TOOL_CATEGORIES`);
}
assert.ok(/LEFT_BAR_TOOLS = \[[^\]]*'fib_retest'/.test(src), 'fib_retest missing from the left bar');
assert.ok(/serializeDrawings = [\s\S]{0,200}t: timeOfBarExact/.test(src), 'drawings must be saved with a timestamp');
assert.ok(/localStorage\.setItem\(storageKey, JSON\.stringify\(serializeDrawings\(\)\)\)/.test(src), 'saveDrawings must use serializeDrawings');
for (const id of ['ca-btn-fs', 'ca-btn-saved', 'ca-btn-export', 'ca-btn-chartset', 'ca-jump-latest']) {
  assert.ok(src.includes(id), `${id} missing`);
}
console.log('CHART TOOLS TEST PASSED');

// v2.30.0 regression tests for the full-project scan fixes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// 1) every makeLogEntry call in app.js passes the timeframe length (the live-record safety check needs it)
const app = read('public/js/app.js');
const calls = app.match(/makeLogEntry\(\{[^}]*\}\)/g) || [];
assert.ok(calls.length >= 2, 'app.js should call makeLogEntry');
for (const c of calls) assert.match(c, /tfMs:/, 'makeLogEntry call without tfMs: ' + c);

// 2) the 45 s background refresh must not rebuild the Chart Analysis page
const m = app.match(/setInterval\(async \(\) => \{[\s\S]*?await loadAllTickers\(\);[\s\S]*?\}, 45000\);/);
assert.ok(m, '45 s refresh block not found');
assert.match(m[0], /state\.route !== 'chart-analysis'/, 'refresh must skip chart-analysis');

// 3) version strings agree everywhere
const pkg = JSON.parse(read('package.json')).version;
assert.match(read('public/sw.js'), new RegExp(`cryptoanlais-v${pkg.replace(/\./g, '\\.')}`), 'sw.js cache name');
const html = read('public/index.html');
assert.ok(html.includes(`v${pkg}`), 'index.html menu version');
assert.ok(!/\?v=(?!\d)/.test(html));
for (const v of html.match(/\?v=[0-9.]+/g) || []) assert.equal(v, `?v=${pkg}`, 'stylesheet cache-bust');

// 4) Telegram: a long text is cut cleanly (no half HTML entity / tag) and still accepted
const tg = require('../api/telegram.js');
let sent = null;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => { sent = JSON.parse(opts.body); return { ok: true, json: async () => ({ ok: true }) }; };
const mkRes = () => { const r = { code: 200, body: null, setHeader() {}, status(c) { r.code = c; return r; }, json(o) { r.body = o; return r; } }; return r; };
const token = '123456789:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const long = 'x'.repeat(3797) + '&amp; tail';           // cut would land inside "&amp;"
const res = mkRes();
await tg({ method: 'POST', headers: {}, query: {}, socket: { remoteAddress: '9.9.9.9' }, body: { token, chatId: '123456', text: long } }, res);
globalThis.fetch = realFetch;
assert.equal(res.code, 200);
assert.ok(sent.text.length <= 3800);
assert.ok(!/&[a-zA-Z0-9#]{0,8}$/.test(sent.text), 'telegram text ends with half an entity');
console.log('SCAN FIX TESTS PASSED');

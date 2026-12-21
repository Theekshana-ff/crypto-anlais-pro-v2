// v2.56.5: regression tests for the faults found in the line-by-line Order Flow review + project scan.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// 1) every api/*.js handler must be routed by the local / Termux server (trades-history was missing -> footprint history 404 off Vercel)
const server = read('server.js');
for (const f of fs.readdirSync(new URL('../api/', import.meta.url)).filter((x) => x.endsWith('.js'))) {
  const name = f.replace(/\.js$/, '');
  assert.ok(server.includes(`'/api/${name}'`), `server.js does not route /api/${name}`);
}

// 2) source-level guards
const of = read('public/js/orderflow.js');
assert.match(of, /Number\.isFinite\(x\.r\) && Number\.isFinite\(x\.t\)/, 'stored forward-test rows need a valid time');
assert.ok(!/S\.fp\.el\.sub\.textContent \+=/.test(of), 'footprint sub text must not be appended to on every tick');
assert.match(of, /subExtra: fpExtra/, 'footprint extra status text is passed to the chart');
assert.match(of, /S\.ac\.resume/, 'AudioContext must be resumed');
const fp = read('public/js/footprint.js');
assert.match(fp, /d\.subExtra/, 'footprint draw uses subExtra');
assert.match(fp, /Math\.abs\(\(el\.scroll\.scrollLeft \|\| 0\) - target\) > 1/, 'programmatic scroll flag only when the position really changes');
assert.match(fp, /s\.bar\.est && rows\.size/, 'estimated bar with no visible rows must not call Math.max on nothing');
const heat = read('public/js/of-liqheat.js');
assert.match(heat, /removeEventListener\('fullscreenchange', onFs\)/, 'heatmap fullscreen listener must be removed on destroy');
assert.match(read('public/js/pages.js'), /function safeLsGet/, 'settings page must read storage safely');

// 3) behaviour: liquidation topic gets its own subscribe message, trades + book stay together in the first one
globalThis.localStorage = { getItem: () => null, setItem() {} };
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const els = {};
const mkEl = (id) => ({ id, innerHTML: '', textContent: '', style: {}, clientWidth: 260, classList: { toggle() {}, contains: () => false }, addEventListener() {}, querySelectorAll() { return []; }, querySelector(sel) { return (els[sel] = els[sel] || mkEl(sel)); }, getBoundingClientRect: () => ({ width: 360 }), parentElement: { getBoundingClientRect: () => ({ width: 360 }) }, getContext: () => ctx });
const root = { isConnected: true, innerHTML: '', querySelector(sel) { return (els[sel] = els[sel] || mkEl(sel)); } };
globalThis.document = { hidden: false, body: { classList: { contains: () => false } }, getElementById: (id) => (id === 'of-root' ? root : null), addEventListener() {}, removeEventListener() {} };
globalThis.window = { devicePixelRatio: 1 };
const sockets = [];
globalThis.WebSocket = class { constructor(url) { this.url = url; this.sent = []; sockets.push(this); } send(m) { this.sent.push(JSON.parse(m)); } close() {} };
const { mountOrderFlow, destroyOrderFlow } = await import('../public/js/orderflow.js');
mountOrderFlow({ pair: 'BTCUSDT', tf: '5m', candles: [] });
const [perp, spot] = sockets;
perp.onopen(); spot.onopen();
assert.equal(perp.sent.length, 2, 'perp feed sends two subscribe messages');
assert.ok(perp.sent[0].args.includes('publicTrade.BTCUSDT') && perp.sent[0].args.some((a) => a.startsWith('orderbook.50.')), 'trades + book in the first message');
assert.deepEqual(perp.sent[1].args, ['allLiquidation.BTCUSDT'], 'liquidation topic alone');
assert.equal(spot.sent.length, 1, 'spot feed sends one subscribe message');
destroyOrderFlow();
console.log('scan-v256-5-test OK');
process.exit(0);

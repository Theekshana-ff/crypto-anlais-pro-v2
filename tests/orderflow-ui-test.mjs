// v2.49.0: live Order Flow page end to end with a fake DOM and a fake Bybit WebSocket: messages in -> panels + canvases out, no throw, no NaN.
globalThis.localStorage = { getItem: () => null, setItem() {} };
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
let bad = 0, drawn = 0;
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { drawn++; if (a.some((v) => typeof v === 'number' && !Number.isFinite(v))) bad++; }), set: (t, k, v) => { t[k] = v; return true; } });
const els = {};
const mkEl = (id) => ({ id, innerHTML: '', textContent: '', style: {}, parentElement: { getBoundingClientRect: () => ({ width: 360 }) }, getContext: () => ctx });
const root = { isConnected: true, innerHTML: '', querySelector(sel) { return (els[sel] = els[sel] || mkEl(sel)); } };
globalThis.document = { hidden: false, body: { classList: { contains: () => false } }, getElementById: (id) => (id === 'of-root' ? root : null) };
globalThis.window = { devicePixelRatio: 1 };
const sockets = [];
globalThis.WebSocket = class { constructor(url) { this.url = url; this.sent = []; sockets.push(this); } send(m) { this.sent.push(m); } close() { this.closed = true; } };

const { mountOrderFlow, destroyOrderFlow, renderOrderFlowShell, bucketSeries } = await import('../public/js/orderflow.js');
const shell = renderOrderFlowShell({ coin: { base: 'BTC', price: 100, change: 1.2 }, ofTf: '5m', isLive: true, isStale: false });
ok(shell.includes('data-of-tf="1m"') && shell.includes('id="of-root"') && shell.includes('data-coin-search'), 'shell has tf buttons, root and coin search');

const candles = Array.from({ length: 60 }, (_, i) => ({ time: Math.floor(Date.now() / 300e3) * 300e3 - (60 - i) * 300e3, open: 100, high: 100.9, low: 99.1, close: 100, volume: 50 }));
mountOrderFlow({ pair: 'BTCUSDT', tf: '5m', candles });
ok(sockets.length === 2 && sockets[0].url.includes('/linear') && sockets[1].url.includes('/spot'), 'perp + spot sockets opened');
const [perp, spot] = sockets;
perp.onopen(); spot.onopen();
ok(JSON.parse(perp.sent[0]).args.some((a) => a === 'publicTrade.BTCUSDT') && JSON.parse(perp.sent[0]).args.some((a) => a.startsWith('orderbook.50.')), 'subscribed to trades + book');

const now = Date.now();
const book = (mid) => ({ topic: 'orderbook.50.BTCUSDT', type: 'snapshot', data: { s: 'BTCUSDT', b: Array.from({ length: 50 }, (_, i) => [(mid - 0.1 * (i + 1)).toFixed(1), String(i === 5 ? 30 : 1)]), a: Array.from({ length: 50 }, (_, i) => [(mid + 0.1 * (i + 1)).toFixed(1), '1']) } });
perp.onmessage({ data: JSON.stringify(book(100)) });
for (let s = 95; s >= 0; s--) {
  const T = now - s * 1000;
  const buy = (s % 7) !== 0;
  perp.onmessage({ data: JSON.stringify({ topic: 'publicTrade.BTCUSDT', data: [{ T, s: 'BTCUSDT', S: buy ? 'Buy' : 'Sell', v: '0.4', p: (100 + (95 - s) * 0.002).toFixed(2) }] }) });
  spot.onmessage({ data: JSON.stringify({ topic: 'publicTrade.BTCUSDT', data: [{ T, S: buy ? 'Buy' : 'Sell', v: '1.2', p: '100.00' }] }) });
}
perp.onmessage({ data: JSON.stringify({ topic: 'allLiquidation.BTCUSDT', data: [{ T: now, s: 'BTCUSDT', S: 'Sell', v: '3', p: '100.1' }] }) });
perp.onmessage({ data: 'not json' }); perp.onmessage({ data: JSON.stringify({ success: false, ret_msg: 'error:handler not found,args:[allLiquidation.BTCUSDT]' }) });
await new Promise((r) => setTimeout(r, 1300));
const html = (sel) => (els[sel] ? els[sel].innerHTML : '');
ok(/LIVE/.test(html('#of-status')), 'status shows LIVE: ' + html('#of-status').slice(0, 120));
ok(/LONG|SHORT|WAIT/.test(html('#of-signal')), 'signal card rendered');
ok(/Order Book/.test(html('#of-book')) && /Bid wall/.test(html('#of-book')), 'book panel with walls');
ok(/Delta 1m/.test(html('#of-metrics')), 'metrics panel');
ok(/Signal Checklist/.test(html('#of-checks')), 'checklist panel');
ok(/Market Direction/.test(html('#of-dir')) && /Bid volume/.test(html('#of-dir')) && /Green numbers/.test(html('#of-dir')), 'Market Direction panel: ' + html('#of-dir').slice(0, 100));
ok(/Buyers|Sellers|දිශාව/.test(html('#of-dir')), 'direction verdict shown');
ok(/Iceberg/.test(html('#of-guide')) && /Absorption/.test(html('#of-guide')) && /POC/.test(html('#of-guide')), 'guide table with 6 live rows');
ok(/පියවර 6ක්/.test(html('#of-steps')) && /Entry \/ SL \/ TP/.test(html('#of-steps')), 'step-by-step note at the bottom');
ok(!/NaN|undefined/.test(html('#of-dir') + html('#of-guide') + html('#of-steps')), 'new panels have no NaN / undefined');
ok(/Liq|liquidation/i.test(html('#of-tape')) || /Absorption|big print/i.test(html('#of-tape')), 'tape has events');
ok(drawn > 200 && bad === 0, `canvas drawn (${drawn} calls) with no NaN (${bad})`);
const sig = /(LONG|SHORT|WAIT)/.exec(html('#of-signal'))[1];
if (sig !== 'WAIT') ok(/Entry Zone/.test(html('#of-signal')) && /Stop Loss/.test(html('#of-signal')) && /Take Profit 2/.test(html('#of-signal')), 'plan shown with entry/SL/TP');
const ser = bucketSeries({ lastTradeAt: now, trades: [], spot: [], nSpot: 0 }); ok(ser.length === 40 && ser.every((b) => Number.isFinite(b.cvd)), 'bucketSeries empty-safe');

// re-mount same pair/tf keeps the session (no new sockets); other pair replaces it; destroy closes feeds
mountOrderFlow({ pair: 'BTCUSDT', tf: '5m', candles }); ok(sockets.length === 2, 're-render reuses the session');
mountOrderFlow({ pair: 'ETHUSDT', tf: '5m', candles }); ok(sockets.length === 4 && perp.closed && spot.closed, 'coin change closes old feeds, opens new');
destroyOrderFlow(); ok(sockets[2].closed && sockets[3].closed, 'destroy closes feeds');
// perp symbol missing on Bybit
const before = sockets.length;
mountOrderFlow({ pair: 'XYZUSDT', tf: '1m', candles }); sockets[before].onopen(); sockets[before].onmessage({ data: JSON.stringify({ success: false, ret_msg: 'error:handler not found,args:[publicTrade.XYZUSDT]' }) });
await new Promise((r) => setTimeout(r, 700));
ok(/Perp එකේ නෑ/.test(html('#of-status')), 'missing perp symbol is explained: ' + html('#of-status').slice(0, 90));
destroyOrderFlow();
if (fails) { console.log(fails + ' failure(s)'); process.exit(1); }
console.log('orderflow-ui-test OK (signal ' + sig + ', canvas calls ' + drawn + ')');
setTimeout(() => process.exit(0), 50);

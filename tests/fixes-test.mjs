import assert from 'node:assert';
import { resolveEntry } from '../public/js/forecastlog.js';

const H = 3600000;
const entry = { t: 10 * H - 1, tfMs: H, horizon: 2, price: 100, bias: 'Bullish', plan: null, done: false };
const at = (start) => [0, 1, 2].map((i) => ({ time: (start + i) * H, high: 111, low: 99, close: 110 }));

assert.strictEqual(resolveEntry(entry, at(10)).dirHit, true);
const gap = resolveEntry(entry, at(500));
assert.strictEqual(gap.done, true);
assert.strictEqual(gap.dirHit, null);
console.log('LIVE RECORD FIX TESTS PASSED');

{
  const { createRequire } = await import('node:module');
  const assert = (await import('node:assert/strict')).default;
  const handler = createRequire(import.meta.url)('../api/telegram.js');
  Object.assign(process.env, { TELEGRAM_BOT_TOKEN: '1234567:abcdefghijklmnopqrstuvwxyz', TELEGRAM_CHAT_ID: '123456' });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  const send = async (key) => { let code; const res = { setHeader() {}, status(c) { code = c; return this; }, json() {} }; await handler({ method: 'POST', headers: {}, body: { text: 'x', key } }, res); return code; };
  delete process.env.TELEGRAM_ALERT_KEY;
  assert.equal(await send('a'), 403);
  process.env.TELEGRAM_ALERT_KEY = 'secret-key';
  assert.equal(await send('bad'), 403);
  assert.equal(await send('secret-key'), 200);
  globalThis.fetch = realFetch;
  console.log('TELEGRAM KEY TESTS PASSED');
}

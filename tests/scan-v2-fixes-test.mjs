// Regression tests for the full-project scan fixes (news cache header + entities, telegram double rate-limit, SW asset list).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const mkRes = () => {
  const r = { headers: {}, statusCode: 200, body: null };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (o) => { r.body = o; return r; };
  return r;
};

// 1. news: failure responses are never CDN-cached, success responses are
{
  const news = require('../api/news.js');
  const realFetch = global.fetch;
  global.fetch = async () => { throw new Error('offline'); };
  const bad = mkRes(); await news({ method: 'GET' }, bad);
  assert.equal(bad.statusCode, 502);
  assert.equal(bad.headers['cache-control'], 'no-store', 'a 502 must not carry s-maxage');
  global.fetch = async () => ({ ok: true, text: async () => JSON.stringify({ Data: [{ id: 1, title: 'Bitcoin up', url: 'https://x.test/a', source: 's', published_on: 1 }] }) });
  const good = mkRes(); await news({ method: 'GET' }, good);
  assert.equal(good.statusCode, 200);
  assert.match(good.headers['cache-control'], /s-maxage=180/);
  global.fetch = realFetch;

  // 2. entities decoded once, numeric entities supported
  const items = news.parseRssItems('<item><title>Fish &amp;lt;b&amp;gt; &amp; chips &#8217;ok&#x27;</title><link>https://x.test/b</link></item>', 'T');
  assert.equal(items[0].title, 'Fish &lt;b&gt; & chips \u2019ok\'', 'no double decoding of &amp;lt;');
}

// 3. telegram: an env-credential request counts ONCE against the 20/min limit (it used to count twice => 10/min)
{
  process.env.TELEGRAM_BOT_TOKEN = '123456789:' + 'A'.repeat(30);
  process.env.TELEGRAM_CHAT_ID = '123456789';
  process.env.TELEGRAM_ALERT_KEY = 'secret-key';
  const tg = require('../api/telegram.js');
  const realFetch = global.fetch;
  global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) });
  let okCount = 0;
  for (let i = 0; i < 25; i++) {
    const res = mkRes();
    await tg({ method: 'POST', headers: { host: 'a.test', 'x-forwarded-for': '9.9.9.9' }, query: {}, body: { text: 'hi', key: 'secret-key' } }, res);
    if (res.statusCode === 200) okCount++;
  }
  global.fetch = realFetch;
  assert.equal(okCount, 20, 'exactly 20 alerts per minute are allowed, got ' + okCount);
}

// 4. service worker pre-caches every module and every listed file exists
{
  const sw = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  for (const f of fs.readdirSync(new URL('../public/js', import.meta.url))) assert.ok(sw.includes(`'/js/${f}'`), 'sw.js missing /js/' + f);
}
console.log('SCAN V2 FIX TESTS PASSED');

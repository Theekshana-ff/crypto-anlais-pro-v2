// Regression tests for the v2.48.0 full-project scan fixes.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import http from 'node:http';
const require = createRequire(import.meta.url);

const mkRes = () => {
  const r = { headers: {}, statusCode: 200, body: null };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (o) => { r.body = o; return r; };
  return r;
};

// 1. local server survives a NUL byte in the URL (it used to crash the whole process)
{
  const port = 3900 + Math.floor(Math.random() * 90);
  const child = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' }, stdio: 'ignore' });
  const get = (path) => new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', () => resolve(0));
  });
  try {
    let up = 0;
    for (let i = 0; i < 30 && up !== 200; i++) { await new Promise((r) => setTimeout(r, 150)); up = await get('/'); }
    assert.equal(up, 200, 'server starts');
    assert.equal(await get('/%00'), 400, 'NUL byte answers 400');
    assert.equal(await get('/'), 200, 'server still alive after the NUL byte');
  } finally { child.kill(); }
}

// 2. /api/ai: wrong access codes count against the rate limit (no free brute force)
{
  process.env.AI_API_KEY = 'sk-test-key-123456789012345678901234';
  process.env.AI_ACCESS_CODE = 'right-code';
  const ai = require('../api/ai.js');
  ai._resetLimits();
  let last = null;
  for (let i = 0; i < 12; i++) {
    const res = mkRes();
    await ai({ method: 'POST', headers: { 'x-ai-code': 'guess' + i, 'x-real-ip': '9.9.9.9' }, body: { task: 'test' } }, res);
    last = res;
  }
  assert.equal(last.statusCode, 429, 'after 10 wrong codes the caller is rate limited');
  ai._resetLimits();
  delete process.env.AI_ACCESS_CODE;
  delete process.env.AI_API_KEY;
}

// 3. empty news is not cached for 3 minutes
{
  const deps = require('../lib/ai-deps');
  const rag = require('../lib/ai-rag');
  rag._reset();
  let calls = 0;
  const orig = deps.getNews;
  deps.getNews = async () => { calls++; return calls === 1 ? { news: [] } : { news: [{ title: 'Bitcoin rises', url: 'https://x.test/a', source: 's', body: 'b' }] }; };
  await assert.rejects(() => rag.newsContext({ pair: 'BTCUSDT', crawlPages: 0 }), /unavailable/);
  const ok = await rag.newsContext({ pair: 'BTCUSDT', crawlPages: 0 });
  assert.equal(calls, 2, 'the empty answer was not cached');
  assert.ok(ok.headlines.length >= 1);
  deps.getNews = orig;
  rag._reset();
}

// 4. engine: a slow LangChain failure does not trigger a second full model call
{
  const deps = require('../lib/ai-deps');
  const engine = require('../lib/ai-engine');
  const prov = { id: 'openai', style: 'openai', key: 'k', baseUrl: 'https://x.test/v1', model: 'm' };
  let fetches = 0;
  const origFetch = deps.fetch;
  deps.fetch = async () => { fetches++; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'hi' } }] }) }; };
  deps.lcLoad = async () => ({
    ChatPromptTemplate: { fromMessages: () => ({ pipe: () => ({ pipe: () => ({ invoke: async () => { await new Promise((r) => setTimeout(r, 70)); throw new Error('glue problem'); } }) }) }) },
    MessagesPlaceholder: class {}, StringOutputParser: class {}, Chat: class {}
  });
  await assert.rejects(() => engine.complete(prov, { system: 's', user: 'u', timeoutMs: 100 }), /in time/);
  assert.equal(fetches, 0, 'no second model call after a slow failure');
  deps.lcLoad = null;
  deps.fetch = origFetch;
}

console.log('scan-v3-fixes-test OK');

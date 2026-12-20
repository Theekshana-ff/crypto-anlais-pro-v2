'use strict';
const assert = require('node:assert/strict');
const limits = require('../lib/global-limits');
(async () => {
  const oldFetch = global.fetch;
  const oldVercel = process.env.VERCEL;
  const oldUrl = process.env.UPSTASH_REDIS_REST_URL;
  const oldToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  try {
    delete process.env.VERCEL;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    limits.resetLocal();
    let status = 200, body;
    const res = { headers:{}, setHeader(k,v){this.headers[k]=v;}, status(n){status=n;return this;}, json(v){body=v;return this;} };
    const req = { headers:{'x-forwarded-for':'198.51.100.7','x-real-ip':'198.51.100.8'}, socket:{remoteAddress:'127.0.0.1'} };
    assert.equal(await limits.enforce(req,res,{scope:'test',limit:1,windowSec:60}),true);
    assert.equal(await limits.enforce(req,res,{scope:'test',limit:1,windowSec:60}),false);
    assert.equal(status,429);
    assert.match(body.error,/Rate limit/);

    // Redis path uses one atomic EVAL command and sends no credentials to the client.
    process.env.VERCEL='1'; process.env.UPSTASH_REDIS_REST_URL='https://redis.example'; process.env.UPSTASH_REDIS_REST_TOKEN='secret';
    let command;
    global.fetch=async (_url,opts)=>{ command=JSON.parse(opts.body); return {ok:true,json:async()=>({result:1})}; };
    status=200; body=null;
    assert.equal(await limits.enforce(req,res,{scope:'redis-test',limit:2,windowSec:60}),true);
    assert.equal(command[0],'EVAL');
    assert.match(command[1],/INCR/);
    assert.equal(JSON.stringify(res.headers).includes('secret'),false);

    // v2.55.3: Vercel WITHOUT Redis must keep working (per-instance limiter), not answer 503 for every request.
    delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN; delete process.env.REDIS_REQUIRED;
    global.fetch=async()=>{ throw new Error('no network expected'); };
    limits.resetLocal(); status=200; body=null;
    assert.equal(await limits.enforce(req,res,{scope:'noredis',limit:1,windowSec:60}),true);
    assert.equal(await limits.enforce(req,res,{scope:'noredis',limit:1,windowSec:60}),false);
    assert.equal(status,429);
    const q1 = await limits.daily({scope:'noredis',limit:1}); assert.equal(q1.allowed,true);
    const q2 = await limits.daily({scope:'noredis',limit:1}); assert.equal(q2.allowed,false);

    // REDIS_REQUIRED=1 restores the strict behaviour (503 while Redis is missing).
    process.env.REDIS_REQUIRED='1'; status=200; body=null;
    assert.equal(await limits.enforce(req,res,{scope:'strict',limit:5,windowSec:60}),false);
    assert.equal(status,503);
    delete process.env.REDIS_REQUIRED;

    // The KV_REST_API_* names (Vercel's Upstash integration) are accepted too.
    process.env.KV_REST_API_URL='https://kv.example'; process.env.KV_REST_API_TOKEN='kvsecret';
    let kvUrl; global.fetch=async(u,opts)=>{ kvUrl=u; command=JSON.parse(opts.body); return {ok:true,json:async()=>({result:1})}; };
    status=200; body=null;
    assert.equal(await limits.enforce(req,res,{scope:'kv',limit:2,windowSec:60}),true);
    assert.equal(kvUrl,'https://kv.example'); assert.equal(command[0],'EVAL');

    // Redis configured but failing: fail closed (503), unless REDIS_FAIL_OPEN=1.
    global.fetch=async()=>{ throw new Error('redis down'); };
    status=200; body=null;
    assert.equal(await limits.enforce(req,res,{scope:'down',limit:2,windowSec:60}),false);
    assert.equal(status,503);
    process.env.REDIS_FAIL_OPEN='1';
    assert.equal(await limits.enforce(req,res,{scope:'down',limit:2,windowSec:60}),true);
    delete process.env.REDIS_FAIL_OPEN;
    delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN;
  } finally {
    global.fetch=oldFetch;
    for (const [k,v] of [['VERCEL',oldVercel],['UPSTASH_REDIS_REST_URL',oldUrl],['UPSTASH_REDIS_REST_TOKEN',oldToken]]) { if(v===undefined) delete process.env[k]; else process.env[k]=v; }
    limits.resetLocal();
  }
  console.log('global-limits-test OK');
})().catch(e=>{console.error(e);process.exit(1);});

'use strict';
const assert = require('node:assert/strict');
const handler = require('../api/trades');
(async () => {
  const originalFetch = global.fetch;
  const originalVercel = process.env.VERCEL;
  const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
  const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  try {
    delete process.env.VERCEL; delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;
    let status = 200, payload, headers={};
    const res={setHeader(k,v){headers[k]=v;},status(n){status=n;return this;},json(v){payload=v;return this;}};
    global.fetch=async (url)=>({ok:true,json:async()=>({retCode:0,result:{list:[
      {time:'1700000000000',price:'100',size:'2',side:'Buy'},
      {time:'1700000001000',price:'101',size:'3',side:'Sell'},
      {time:'1700000002000',price:'102',size:'4',side:'Unknown'},
      {time:'bad',price:'102',size:'4',side:'Buy'}
    ]}})});
    await handler({method:'GET',query:{symbol:'BTCUSDT',category:'linear',limit:'4'},headers:{},socket:{remoteAddress:'127.0.0.1'}},res);
    assert.equal(status,200); assert.equal(payload.trades.length,2);
    assert.deepEqual(payload.trades.map(x=>x.side),['buy','sell']);
    assert.equal(payload.completeHistoricalArchive,false);
    assert.match(payload.note,/not provide a complete historical archive/);
    status=200; payload=null;
    await handler({method:'GET',query:{symbol:'BTCUSDT<script>',category:'linear'},headers:{},socket:{remoteAddress:'127.0.0.1'}},res);
    assert.equal(status,400);
    console.log('trades-api-test OK');
  } finally {
    global.fetch=originalFetch;
    for(const [k,v] of [['VERCEL',originalVercel],['UPSTASH_REDIS_REST_URL',originalUrl],['UPSTASH_REDIS_REST_TOKEN',originalToken]]){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  }
})().catch(e=>{console.error(e);process.exit(1);});

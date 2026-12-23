// v2.12 regression tests: MTF context follows the selected timeframes, PDH/PDL reference time, OKX UTC bars.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { calcUtcKeyLevels, analyzeSMC } from '../public/js/indicators.js';
import { smcContextMap, buildTradePlans, buildFocusReport, buildMTFMatrix, summarizeMTF, tfMinutes } from '../public/js/mtf.js';
import { TF_MS } from '../public/js/api.js';

const DAY = 86400000;
let seed = 7;
const rnd = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };

// closed candles ending exactly at `endMs`
function mk(tf, n, endMs, start = 100) {
  const step = TF_MS[tf]; const out = []; let p = start;
  for (let i = 0; i < n; i++) {
    const open = p, close = open * (1 + (rnd() - 0.47) * 0.01);
    out.push({ time: endMs - (n - i) * step, closeTime: endMs - (n - i - 1) * step - 1, open, close,
      high: Math.max(open, close) * 1.003, low: Math.min(open, close) * 0.997, volume: 100 + rnd() * 50 });
    p = close;
  }
  return out;
}
const entry = (tf, n, end) => ({ candles: mk(tf, n, end), isLive: true, isStale: false, dataSource: 'binance-proxy', dataQuality: { missingCount: 0, hasGaps: false } });

// 1. PDH/PDL use YESTERDAY (closed daily candles end at today 00:00 UTC)
{
  const today0 = Math.floor(Date.UTC(2026, 11, 7, 15) / DAY) * DAY;           // Mon 2026-12-07
  const d = mk('1D', 60, today0);
  const kl = calcUtcKeyLevels(d, d);
  const yesterday = d[d.length - 1];
  assert.equal(kl.pdh, yesterday.high, 'PDH must be the last CLOSED day, not the day before');
  assert.equal(kl.pdl, yesterday.low);
  const prevWeek = d.filter(c => c.time >= today0 - 7 * DAY && c.time < today0);   // Mon 11-30 .. Sun 12-06
  assert.equal(kl.pwh, Math.max(...prevWeek.map(c => c.high)), 'PWH = previous completed ISO week');
  assert.equal(kl.pwl, Math.min(...prevWeek.map(c => c.low)));
}
// 2. 5m data that does not reach back a full previous day gives NO previous-day level (instead of a partial range)
{
  const end = Date.UTC(2026, 11, 7, 12, 0);
  const m5 = mk('5m', 200, end);     // ~16 h only
  const kl = calcUtcKeyLevels(m5, null);
  assert.equal(kl.pdh, null); assert.equal(kl.pwh, null);
}
// 3. context follows the selected timeframes
{
  const end = Math.floor(Date.now() / DAY) * DAY;
  const tfData = {}; for (const tf of ['15m', '30m', '2H', '6H', '1W']) tfData[tf] = entry(tf, 300, end);
  const m = smcContextMap(tfData, '30m');
  assert.deepEqual(m.__ctx.htf.map(x => x.tf), ['1W', '6H']);
  assert.deepEqual(m.__ctx.ltf.map(x => x.tf), ['15m']);
  const top = smcContextMap(tfData, '1W');
  assert.deepEqual(top.__ctx.htf.map(x => x.tf), ['1W'], 'highest timeframe references itself');
  assert.equal(top.__ctx.ltf.length, 3);
  const smc = analyzeSMC(tfData['30m'].candles, m, { isLive: true, isStale: false, valid: true });
  assert.notEqual(smc.bias.htfBias, 'Unavailable');
  assert.ok(!smc.bias.missingTimeframes.includes('1D'), 'no phantom 1D requirement');
  assert.ok(smc.bias.details['1W'] && smc.bias.details['6H']);
}
// 4. classic call (SMC page) is unchanged
{
  const end = Math.floor(Date.now() / DAY) * DAY;
  const map = { '1D': mk('1D', 120, end), '4H': mk('4H', 200, end) };
  const smc = analyzeSMC(mk('1H', 250, end), map, { isLive: true, isStale: false, valid: true });
  assert.ok(smc.bias.details['1D'] && smc.bias.details['4H']);
}
// 5. the full MTF pipeline works on a selection with NO classic timeframes
{
  const end = Math.floor(Date.now() / 3600000) * 3600000;
  const tfs = ['30m', '2H', '6H', '12H'];
  const tfData = {}; for (const tf of tfs) tfData[tf] = entry(tf, 400, end);
  const summary = summarizeMTF(buildMTFMatrix(tfData, Date.now(), tfs), 'all');
  const set = buildTradePlans(tfData, summary);
  assert.equal(set.plans.length, tfs.length);
  const rep = buildFocusReport(tfData, '2H', summary);
  assert.ok(rep.ok);
  for (const p of set.plans) if (p.ok) assert.ok(Number.isFinite(p.stopLoss) && Number.isFinite(p.tp1));
}
// 6. OKX fallback uses UTC-aligned bars for 6H and longer
{
  const src = fs.readFileSync(new URL('../api/klines.js', import.meta.url), 'utf8');
  for (const b of ['6Hutc', '12Hutc', '1Dutc', '3Dutc', '1Wutc']) assert.ok(src.includes(`'${b}'`), b);
  assert.ok(src.includes('X-Kline-Source'));
}
console.log('MTF CONTEXT TESTS PASSED');

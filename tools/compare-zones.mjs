// Usage: node tools/compare-zones.mjs BTCUSDT 1h
import { forecastTimeframe } from '../public/js/forecast.js';

const symbol = (process.argv[2] || 'BTCUSDT').toUpperCase();
const interval = (process.argv[3] || '1h').toLowerCase();
const res = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=1000`);
if (!res.ok) throw new Error(`Binance HTTP ${res.status}`);
const candles = (await res.json())
  .filter((k) => k[6] < Date.now())
  .map((k) => ({ time: k[0], open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5], closeTime: k[6] }));
const tf = interval.endsWith('m') ? interval : interval.toUpperCase();
const pct = (v) => (Number.isFinite(v) ? `${(v * 100).toFixed(1)}%` : 'n/a');

for (const [name, zoneNudge] of [['zones OFF', 0], ['zones ON ', 0.15]]) {
  const f = forecastTimeframe(tf, { candles, isLive: true, isStale: false, dataSource: 'binance' }, undefined, { zoneNudge });
  if (!f.ok) { console.log(name, f.reason); continue; }
  console.log(name, `| samples ${f.samples} | accuracy ${pct(f.accuracy)} | test ${pct(f.walkForward.testAccuracy)} (${f.walkForward.testSamples})`);
}

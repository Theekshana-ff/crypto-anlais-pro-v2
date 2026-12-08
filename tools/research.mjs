// Usage: node tools/research.mjs BTCUSDT 1h 10000
import { makeScorer, FORECAST_HORIZON as H } from '../public/js/forecast.js';

const symbol = (process.argv[2] || 'BTCUSDT').toUpperCase();
const interval = (process.argv[3] || '1h').toLowerCase();
const want = Math.min(Number(process.argv[4]) || 10000, 20000);

let rows = [], end = Date.now();
while (rows.length < want) {
  const res = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=1000&endTime=${end}`);
  if (!res.ok) throw new Error(`Binance HTTP ${res.status}`);
  const page = await res.json();
  if (!page.length) break;
  rows = page.concat(rows);
  end = page[0][0] - 1;
  if (page.length < 1000) break;
}
const candles = rows.filter((k) => k[6] < Date.now()).slice(-want)
  .map((k) => ({ time: k[0], open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5], closeTime: k[6] }));

// Funding rate history (Binance futures)
const funding = [];
let from = candles[0].time;
while (true) {
  const res = await fetch(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=${symbol}&startTime=${from}&limit=1000`).catch(() => null);
  const page = res && res.ok ? await res.json() : [];
  funding.push(...page);
  if (page.length < 1000) break;
  from = page[page.length - 1].fundingTime + 1;
}
function crowding(i, dir) {
  let last = null;
  for (const f of funding) { if (f.fundingTime > candles[i].closeTime) break; last = f; }
  if (!last) return 'no funding data';
  const r = Number(last.fundingRate);
  if (Math.abs(r) < 0.0003) return 'funding normal';
  return Math.sign(r) === dir ? 'with crowd' : 'against crowd';
}

const scorer = makeScorer(candles);
const parts = candles.map((_, i) => (i >= 55 ? scorer.parts(i) : null));
const move = candles.map((c, i) => (i ? Math.abs(c.close / candles[i - 1].close - 1) : 0));
const avg = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);

function signals(off) {
  const out = [];
  for (let i = 120; i + H < candles.length; i++) {
    let p = parts[i];
    if (!p || !p.trending) continue;
    if (off) {
      if (off in p.zones) {
        const z = { ...p.zones, [off]: 0 };
        p = { ...p, zones: { ...z, score: (z.fvg + z.ob + z.fib) / 3 } };
      } else p = { ...p, [off]: 0 };
    }
    const s = scorer.scoreOf(p);
    if (Math.abs(s) < 0.3) continue;
    const ret = candles[i + H].close - candles[i].close;
    const hour = new Date(candles[i].closeTime).getUTCHours();
    out.push({
      i, crowd: crowding(i, Math.sign(s)), win: Math.sign(s) * ret > 0,
      vol: avg(move.slice(i - 19, i + 1)) > avg(move.slice(i - 99, i + 1)) ? 'high volatility' : 'low volatility',
      session: hour >= 7 && hour < 10 ? 'London' : (hour >= 12 && hour < 15 ? 'New York' : 'other hours')
    });
    i += H - 1;
  }
  return out;
}

function line(name, list) {
  const n = list.length;
  if (!n) return console.log(name.padEnd(18), 'no signals');
  const p = list.filter((x) => x.win).length / n;
  const err = 1.96 * Math.sqrt(p * (1 - p) / n);
  console.log(name.padEnd(18), `${(p * 100).toFixed(1)}% ±${(err * 100).toFixed(1)}  (n=${n})`);
}

console.log(`${symbol} ${interval}: ${candles.length} candles`);
const all = signals();
line('ALL', all);
line('first 60%', all.filter((x) => x.i < candles.length * 0.6));
line('last 40%', all.filter((x) => x.i >= candles.length * 0.6));
console.log('\n-- one feature switched off --');
for (const k of ['trend', 'structure', 'position', 'momentum', 'macd', 'volume', 'fvg', 'ob', 'fib']) line(`without ${k}`, signals(k));
console.log('\n-- regime and session (UTC) --');
for (const k of ['high volatility', 'low volatility']) line(k, all.filter((x) => x.vol === k));
if (!/[dw]$/.test(interval)) for (const k of ['London', 'New York', 'other hours']) line(k, all.filter((x) => x.session === k));
console.log('\n-- funding at signal time --');
for (const k of ['funding normal', 'with crowd', 'against crowd', 'no funding data']) line(k, all.filter((x) => x.crowd === k));

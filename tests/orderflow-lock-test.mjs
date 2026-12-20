// v2.51.0: signal lock + live forward-test + data-quality gates + evidence-group grade.
import { createFlowStore, addTrade, addSpotTrade, setBook, analyzeFlow, atrOf, createSignalTracker, trackStats, trendBias, rangeSince } from '../public/js/orderflow-engine.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };

// ---------- tracker (fake results, fake clock) ----------
const mkRes = (dir, extra = {}) => ({
  ready: true, signal: dir, grade: 'B', aligned: 3, against: 0, confidence: 66, score: 3, warnings: [],
  groups: [{ id: 'aggr', label: 'Aggression', stance: dir === 'LONG' ? 1 : -1 }],
  plan: dir === 'WAIT' ? { signal: 'WAIT' } : (dir === 'LONG'
    ? { signal: 'LONG', entry: 100, entryLow: 99.9, entryHigh: 100.1, sl: 99, tp1: 101.6, tp2: 103, rr1: 1.4, rr2: 2.8, slPct: 1, tp1Basis: '1.6R', tp2Basis: 'ext', slBasis: 'abs' }
    : { signal: 'SHORT', entry: 100, entryLow: 99.9, entryHigh: 100.1, sl: 101, tp1: 98.4, tp2: 97, rr1: 1.4, rr2: 2.8, slPct: 1, tp1Basis: '1.6R', tp2Basis: 'ext', slBasis: 'abs' }),
  ...extra
});
const OPT = (price, hi, lo) => ({ price, hi, lo, tfMs: 300e3, pair: 'BTCUSDT', tf: '5m' });
const T0 = 1_000_000;
const sec = (n) => T0 + n * 1000;

// confirm delay: 5 s is not enough, 6 s locks, and the plan is frozen
{
  const closed = [];
  const T = createSignalTracker({ onClose: (r) => closed.push(r) });
  let v;
  for (let s = 0; s <= 5; s++) v = T.update(mkRes('LONG'), sec(s), OPT(100, 100, 100));
  ok(v.state === 'confirming' && !v.lock && v.cand.dir === 'LONG', 'confirming before 6 s');
  v = T.update(mkRes('LONG'), sec(6), OPT(100.05, 100.05, 100));
  ok(v.state === 'locked' && v.lock.dir === 'LONG' && v.lock.plan.entry === 100, 'locked after 6 s');
  const r2 = mkRes('LONG'); r2.plan.entry = 100.5; r2.plan.sl = 99.5;
  v = T.update(r2, sec(7), OPT(100.2, 100.2, 100.2));
  ok(v.lock.plan.entry === 100 && v.lock.plan.sl === 99, 'plan stays frozen while the live signal moves');
  // SL touched by a spike that the last tick did not show (lo of the tape)
  v = T.update(mkRes('LONG'), sec(8), OPT(100.1, 100.3, 98.9));
  ok(!v.lock && closed.length === 1 && closed[0].outcome === 'SL' && closed[0].r === -1, 'SL from the tape low closes the lock: ' + JSON.stringify(closed[0]));
  ok(v.stats.n === 1 && v.stats.losses === 1 && v.stats.winRate === 0, 'stats after one loss');
  // cooldown: same signal right after a close does not re-lock for 30 s
  for (let s = 9; s <= 30; s++) v = T.update(mkRes('LONG'), sec(s), OPT(100, 100, 100));
  ok(!v.lock, 'cooldown blocks an immediate re-lock');
  v = T.update(mkRes('LONG'), sec(40), OPT(100, 100, 100));
  ok(v.lock && v.lock.id, 're-lock allowed after the cooldown');
}

// flicker tolerance and reset
{
  const T = createSignalTracker();
  let v;
  for (let s = 0; s <= 2; s++) v = T.update(mkRes('LONG'), sec(s), OPT(100, 100, 100));
  v = T.update(mkRes('WAIT'), sec(3), OPT(100, 100, 100));
  v = T.update(mkRes('WAIT'), sec(4), OPT(100, 100, 100));
  ok(v.state === 'confirming', 'a 2 s dip does not reset the confirmation');
  for (let s = 5; s <= 7; s++) v = T.update(mkRes('LONG'), sec(s), OPT(100, 100, 100));
  ok(v.state === 'locked', 'confirmation continues after a short dip');
  const T2 = createSignalTracker();
  for (let s = 0; s <= 4; s++) T2.update(mkRes('LONG'), sec(s), OPT(100, 100, 100));
  for (let s = 5; s <= 9; s++) T2.update(mkRes('WAIT'), sec(s), OPT(100, 100, 100));
  v = T2.update(mkRes('LONG'), sec(10), OPT(100, 100, 100));
  ok(v.state === 'confirming' && v.cand.secs < 1, 'a long WAIT resets the timer: ' + JSON.stringify(v.cand));
  const T3 = createSignalTracker();
  v = null; for (let s = 0; s <= 12; s++) v = T3.update(mkRes('LONG', { ready: false }), sec(s), OPT(100, 100, 100));
  ok(v.state === 'idle', 'not ready never locks');
}

// outcomes: TP1 then TP2, TP1 then back to entry, same tick SL+TP1, expiry, flip, fade, late
{
  const lockNow = (T, dir = 'LONG', start = 0) => { let v; for (let s = start; s <= start + 6; s++) v = T.update(mkRes(dir), sec(s), OPT(100, 100, 100)); return v; };
  const a = createSignalTracker(); lockNow(a);
  let v = a.update(mkRes('LONG'), sec(10), OPT(101.7, 101.7, 100.2));
  ok(v.lock && v.lock.status === 'tp1', 'TP1 reached => status tp1, still open');
  v = a.update(mkRes('LONG'), sec(12), OPT(103.1, 103.2, 101.9));
  ok(!v.lock && v.lastClosed.outcome === 'TP2' && v.lastClosed.r === 2.8, 'TP2 closes with rr2');
  const b = createSignalTracker(); lockNow(b);
  b.update(mkRes('LONG'), sec(10), OPT(101.7, 101.7, 100.2));
  v = b.update(mkRes('LONG'), sec(14), OPT(99.95, 100.4, 99.9));
  ok(!v.lock && v.lastClosed.outcome === 'TP1' && v.lastClosed.r === 1.4, 'TP1 then back to entry = TP1 (rr1)');
  const c = createSignalTracker(); lockNow(c);
  v = c.update(mkRes('LONG'), sec(10), OPT(101, 102, 98.5));
  ok(v.lastClosed.outcome === 'SL', 'SL and TP1 in the same tick counts as SL');
  const d = createSignalTracker(); lockNow(d);
  v = d.update(mkRes('LONG'), sec(6 + 15 * 60), OPT(100.5, 100.5, 100.5));
  ok(v.lastClosed && v.lastClosed.outcome === 'EXP' && v.lastClosed.r > 0 && v.lastClosed.r < 1, 'expiry records the unrealized R: ' + JSON.stringify(v.lastClosed && v.lastClosed.r));
  const e = createSignalTracker(); lockNow(e);
  for (let s = 8; s <= 15; s++) v = e.update(mkRes('SHORT'), sec(s), OPT(100, 100, 100));
  ok(v.lock && v.lock.dir === 'SHORT' && v.stats.n === 1 && e.history[0].outcome === 'FLIP', 'opposite signal held 6 s => FLIP and a new SHORT lock');
  const f = createSignalTracker(); lockNow(f);
  for (let s = 7; s <= 30; s++) v = f.update(mkRes('WAIT'), sec(s), OPT(100, 100, 100));
  ok(v.lock && v.lock.faded, 'edge faded flag after 20 s of WAIT');
  v = f.update(mkRes('LONG'), sec(31), OPT(100, 100, 100));
  ok(!v.lock.faded, 'fade clears when the signal returns');
  const g = createSignalTracker(); lockNow(g);
  v = g.update(mkRes('LONG'), sec(8), OPT(100.8, 100.8, 100.7));
  ok(v.lock && v.lock.late, 'late flag when price ran away from the entry');
  const sh = createSignalTracker(); lockNow(sh, 'SHORT');
  v = sh.update(mkRes('SHORT'), sec(10), OPT(100, 101.2, 99.8));
  ok(v.lastClosed && v.lastClosed.outcome === 'SL', 'short SL uses the tape high');
}

// stats
{
  const h = [
    { outcome: 'TP1', r: 1.4, grade: 'A' }, { outcome: 'SL', r: -1, grade: 'A' }, { outcome: 'TP2', r: 2.8, grade: 'B' },
    { outcome: 'EXP', r: 0.2, grade: 'C' }, { outcome: 'SL', r: -1, grade: 'C' }
  ];
  const s = trackStats(h);
  ok(s.n === 5 && s.wins === 2 && s.losses === 2 && s.other === 1 && Math.abs(s.winRate - 0.5) < 1e-9 && Math.abs(s.sumR - 2.4) < 1e-9, 'trackStats: ' + JSON.stringify(s));
  ok(trackStats(h, (x) => x.grade === 'A').n === 2 && trackStats([]).winRate === null, 'trackStats filter / empty');
}

// ---------- analyzeFlow gates and grade ----------
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const flatCandles = (dirn) => Array.from({ length: 80 }, (_, i) => { const base = 100 + dirn * (i - 80) * 0.05; return { time: i * 300e3, open: base, high: base + 0.8, low: base - 0.8, close: base + dirn * 0.02, volume: 100 }; });
const book = (mid, step, bias) => { const bids = [], asks = []; for (let i = 1; i <= 50; i++) { bids.push([Number((mid - i * step).toFixed(3)), (i === 8 ? 40 : 1) * bias]); asks.push([Number((mid + i * step).toFixed(3)), i === 12 ? 6 : 1]); } return { bids, asks }; };
function feed({ perSec = 6, seconds = 150, step = 0.01, buyBias = 0.8, spot = true, every = 1 } = {}) {
  const st = createFlowStore({ tfMs: 300e3, tick: 0.01 });
  const t0 = 1_800_000_000_000; let price = 100;
  setBook(st, book(price, step, 3));
  for (let s = 0; s < seconds; s++) {
    if (s % every !== 0) continue;
    for (let k = 0; k < perSec; k++) {
      const buy = rnd() < buyBias, t = t0 + s * 1000 + k * Math.floor(1000 / perSec);
      const v = (rnd() < 0.02 ? 12 : 0.2) * (0.5 + rnd());
      addTrade(st, { t, p: Number(price.toFixed(2)), v, side: buy ? 'buy' : 'sell' });
      if (spot) addSpotTrade(st, { t, p: Number(price.toFixed(2)), v: v * 3, side: buy ? 'buy' : 'sell' });
      price += (buy ? 1 : -1) * 0.0004 * (rnd() < 0.5 ? 1 : 0);
    }
    if (s % 5 === 0) setBook(st, book(price, step, 3));
  }
  return { st, price };
}
const candles = flatCandles(0); const atr = atrOf(candles);
{
  const { st, price } = feed();
  const r = analyzeFlow(st, { price, atr, candles });
  ok(r.signal === 'LONG' && ['A', 'B', 'C'].includes(r.grade) && r.groups.length === 6 && r.aligned >= 2, 'normal market gives a graded LONG: ' + r.signal + r.grade);
  ok(r.quality && r.quality.tradesPerMin >= 12 && r.quality.spreadPct < 0.15, 'quality block present');
  const wide = feed({ step: 0.2 });                 // 0.4 % spread
  const rw = analyzeFlow(wide.st, { price: wide.price, atr, candles });
  ok(rw.signal === 'WAIT' && /Spread/.test(rw.reason), 'wide spread => WAIT: ' + rw.reason);
  const rs = analyzeFlow(st, { price, atr, candles, bookAgeMs: 20000 });
  ok(rs.signal === 'WAIT' && !rs.ready && /stale/.test(rs.reason) && rs.book.stale, 'stale order book => WAIT: ' + rs.reason);
  const quiet = feed({ perSec: 1, seconds: 500, every: 8 });
  const rq = analyzeFlow(quiet.st, { price: quiet.price, atr, candles });
  ok(rq.signal === 'WAIT', 'dead market => WAIT (' + rq.reason + ')');
  const ev = analyzeFlow(st, { price, atr, candles, event: { name: 'US CPI' } });
  ok(ev.signal === 'LONG' && ev.grade === 'C' && ev.warnings.some((w) => /US CPI/.test(w)), 'macro event caps the grade at C');
  const dn = flatCandles(-1);
  ok(trendBias(dn).dir === -1 && trendBias(flatCandles(1)).dir === 1 && trendBias(candles).dir === 0 && trendBias([]).ready === false, 'trendBias');
  const rc = analyzeFlow(st, { price, atr, candles: dn });
  ok(rc.signal === 'LONG' && rc.grade !== 'A' && rc.warnings.some((w) => /Trend/.test(w)), 'counter-trend signal is never grade A and carries a warning: ' + rc.grade);
  const rn = analyzeFlow(st, { price, atr, candles: [] });
  ok(rn.signal === 'LONG' && rn.trend.ready === false, 'no candles => trend unknown, signal still works');
  const rr = rangeSince(st, st.lastTradeAt - 5000);
  ok(rr.n > 10 && rr.hi >= rr.lo, 'rangeSince');
  ok(rangeSince(st, st.lastTradeAt + 10).n === 0, 'rangeSince empty');
}
// fuzz: grade / groups never NaN, never throw
for (let k = 0; k < 40; k++) {
  const { st, price } = feed({ perSec: 2 + Math.floor(rnd() * 8), seconds: 60 + Math.floor(rnd() * 120), buyBias: rnd(), spot: rnd() > 0.3 });
  const r = analyzeFlow(st, { price, atr, candles: rnd() > 0.5 ? candles : flatCandles(rnd() > 0.5 ? 1 : -1), bookAgeMs: rnd() > 0.9 ? 30000 : 0 });
  ok(r.ok && Number.isFinite(r.score) && r.groups.every((g) => [-1, 0, 1].includes(g.stance)) && (r.signal === 'WAIT' ? r.grade === '-' : ['A', 'B', 'C'].includes(r.grade)), 'fuzz shape');
  ok(r.confidence >= 50 && r.confidence <= 88, 'confidence bounds');
}
if (fails) { console.log(fails + ' failure(s)'); process.exit(1); }
console.log('orderflow-lock-test OK');

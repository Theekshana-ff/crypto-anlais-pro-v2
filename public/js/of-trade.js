// Locked Order Flow trades. A setup is taken once, at a candle close; entry / SL / TP then never move until SL, TP or time-out.
import { FEE_RT, isStrong, planSetup } from './of-detect.js';

export const MAX_BARS = 60;      // a trade that reached neither level by then is closed at market
export const LATE_R = 0.25;      // price further than this from entry (in R) = too late to enter
const KEY = 'of_signals';
const RULE = 'brk48-1r';           // change when planSetup changes, so records of different rules never mix

export const riskOf = s => Math.abs(s.entry - s.sl);
export const netR = (s, exit) => ((exit - s.entry) * s.d - s.entry * FEE_RT) / riskOf(s);
export const isLate = (s, price) => Math.abs(price - s.entry) > riskOf(s) * LATE_R;
// the test entered at the candle right after the signal: one more candle is the limit for a new entry
export const tooLate = (s, x, ms) => isLate(s, x.c) || x.t - s.t > ms;

// s.t = open time of the first candle after the signal. The entry is that candle's open, so its whole range counts (live candle too).
// A candle that touches both levels counts as a loss.
export function advance(s, k, ms) {
  if (s.r || !k.length) return s;
  if (!(s.entry > 0) || k[0].t > s.t) return { ...s, r: 'unknown' };
  for (const x of k) {
    if (x.t < s.t) continue;
    const end = (r, exit) => ({ ...s, r, exit, net: netR(s, exit), end: x.t });
    if (s.d > 0 ? x.l <= s.sl : x.h >= s.sl) return end('loss', s.sl);
    if (s.d > 0 ? x.h >= s.tp : x.l <= s.tp) return end('win', s.tp);
    if (x.t >= s.t + (MAX_BARS - 1) * ms && x !== k.at(-1)) return end('time', x.c);
  }
  return s;
}

// plan made on the candle before k.at(-1); null when price already ran away or touched a level
export function openTrade(plan, k) {
  const x = k.at(-1);
  if (!plan || !x || isLate(plan, x.c)) return null;
  if (plan.d > 0 ? x.l <= plan.sl || x.h >= plan.tp : x.h >= plan.sl || x.l <= plan.tp) return null;
  return { d: plan.d, entry: plan.entry, sl: plan.sl, tp: plan.tp, rr: plan.rr, t: x.t };
}

// The rule replayed over history, one trade at a time, exactly like the README test. k.at(-1) is the running candle.
// open = trade still running now, last = the one before it, hi / lo = levels the running candle has to close beyond.
export function replay(k, ms, all = null) {
  let open = null, last = null, i = 50;
  while (i < k.length) {
    const w = k.slice(i - 50, i), p = planSetup(w, w.slice(-14).reduce((a, x) => a + x.h - x.l, 0) / 14).plan;
    if (!p) { i++; continue; }
    const s = advance({ d: p.d, entry: p.entry, sl: p.sl, tp: p.tp, rr: p.rr, t: k[i].t }, k.slice(i), ms);
    if (!s.r) { open = s; break; }
    last = s; all?.push(s);
    i = k.findIndex(x => x.t === s.end) + 1;
  }
  const n = k.slice(-49, -1);
  return { open, last, hi: Math.max(...n.map(x => x.h)), lo: Math.min(...n.map(x => x.l)) };
}

// ⭐ or not, read from the candles before the trade opened
export function strongAt(k, s) {
  const i = k.findIndex(x => x.t === s.t);
  return i > 0 && isStrong(k.slice(0, i), s.d);
}

// Every trade of the rule on these candles, the running one last. The ⭐ is read from 299 candles, as on the card; earlier trades have none, so they are left out.
export function history(k, ms) {
  const all = [], { open } = replay(k, ms, all);
  if (open) all.push(open);
  return all.flatMap(s => { const i = k.findIndex(x => x.t === s.t); return i < 299 ? [] : [{ ...s, strong: isStrong(k.slice(i - 299, i), s.d) }]; });
}

// a trade the Order Flow page recorded, if it is still running on these candles
export function savedOpen(s, k, ms) {
  const r = s && !s.r ? advance(s, k, ms) : null;
  return r && !r.r ? r : null;
}

export function summary(list) {
  const done = list.filter(s => s.entry > 0 && ['win', 'loss', 'time'].includes(s.r));
  const net = done.reduce((a, s) => a + s.net, 0), mean = done.length ? net / done.length : 0;
  const se = done.length > 1 ? Math.sqrt(done.reduce((a, s) => a + (s.net - mean) ** 2, 0) / (done.length - 1) / done.length) : Infinity;
  return { n: done.length, tp: done.filter(s => s.r === 'win').length, sl: done.filter(s => s.r === 'loss').length, time: done.filter(s => s.r === 'time').length, net, se };
}

// The forward record is worth trusting only with enough trades and a result clearly above zero (mean > 2 standard errors)
export const NEED = 100;
export function readiness(s) {
  const ok = s.n >= NEED && s.net / s.n > 2 * s.se;
  return { ok, n: s.n, need: NEED, net: s.net };
}

// One open trade per coin + timeframe, kept in localStorage. Re-read on every sync so two open tabs do not overwrite each other.
export function createBook({ pair, tf, ms, onOpen, onClose, store = localStorage }) {
  let mem = [];
  const read = () => { try { const v = JSON.parse(store.getItem(KEY)); return Array.isArray(v) ? v : mem; } catch (_) { return mem; } };
  const mineOf = l => l.filter(s => s.pair === pair && s.tf === tf);
  return {
    sync(k, plan) {
      let list = read(), changed = false;
      list = list.map(s => {
        if (s.pair !== pair || s.tf !== tf || s.r) return s;
        const n = advance(s, k, ms);
        if (n !== s) { changed = true; if (n.r !== 'unknown') onClose?.(n); }
        return n;
      });
      if (k.length && !mineOf(list).some(s => !s.r || s.t === k.at(-1).t || s.end === k.at(-1).t)) {
        const s = openTrade(plan, k);
        if (s) { const rec = { pair, tf, rule: RULE, ...s }; list.push(rec); changed = true; onOpen?.(rec); }
      }
      mem = list = list.slice(-1000);
      if (changed) try { store.setItem(KEY, JSON.stringify(list)); } catch (_) {}
      const mine = mineOf(list);
      return { open: mine.find(s => !s.r) || null, last: mine.filter(s => s.r && s.r !== 'unknown').at(-1) || null, stats: summary(mine), all: summary(list.filter(s => s.tf === tf && s.rule === RULE)) };
    },
  };
}

// Candles a chart page does not have itself: the bigger timeframes, and a longer row when the page only shows a few.
import { fetchCandles } from './api.js';

const more = new Map();
export const plain = x => ({ t: x.time ?? x.t, o: x.open ?? x.o, h: x.high ?? x.h, l: x.low ?? x.l, c: x.close ?? x.c, v: x.volume ?? x.v });
// candles the page itself does not have. Asked again after 5 minutes; after 30 s when the answer failed or is older than need
export function extra(pair, tf, ready, need = 0, size = 300) {
  const id = `${pair}|${tf}|${size}`, was = more.get(id);
  if (!was || (!was.busy && Date.now() - was.at > (was.k && was.k.at(-1).t >= need ? 3e5 : 3e4))) {
    const now = { k: was?.k || null, at: Date.now(), busy: true, wait: [] }; more.set(id, now);
    fetchCandles(pair, tf, size).then(r => { if (r.isLive && !r.isStale) now.k = r.candles.map(plain); }).catch(() => {}).finally(() => { now.busy = false; const w = now.wait; now.wait = []; w.forEach(go => go()); });
  }
  const q = more.get(id); if (q.busy && ready) q.wait.push(ready);
  return { k: q.k, first: q.busy && !q.k };
}
// mul: the page counts in 1000PEPE, the extra candles in PEPE
export const sized = (a, mul) => (mul === 1 || !a ? a : a.map(x => ({ t: x.t, o: x.o * mul, h: x.h * mul, l: x.l * mul, c: x.c * mul, v: x.v })));
// the last 300 closed candles that end where the page ends, or null
export function rowFor(pair, tf, k, ready, mul = 1) {
  if (!k?.length) return null;
  const end = plain(k.at(-1)).t;
  if (k.length < 150) k = sized(extra(pair, tf, ready, end).k, mul)?.filter(x => x.t <= end) || [];
  return k.length < 60 || plain(k.at(-1)).t !== end ? null : k.slice(-300).map(plain);
}
// candles of a bigger timeframe that had closed when the row ended
export function closedBy(big, own) {
  const close = own.at(-1).t * 2 - own.at(-2).t, ms = big?.length > 1 ? big[1].t - big[0].t : 0;
  return big?.filter(x => x.t + ms <= close) || null;
}

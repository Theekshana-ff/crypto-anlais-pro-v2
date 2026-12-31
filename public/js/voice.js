// 🔊 Reads the idea of a chart aloud with the voice of the phone. Sinhala when the phone has it, else simple English.
import { formatPrice as f } from './coins.js';
import { words } from './idea.js';

const TF = { m: 'විනාඩි', h: 'පැය', H: 'පැය' };
export const clean = s => s.replace(/<[^>]*>/g, '').replace(/\([^)]*\)/g, '').replace(/[▲▼↔⚠]/g, ' ').replace(/(\d),(?=\d{3})/g, '$1').replace(/\b1D\b/g, 'දවසේ').replace(/\b1W\b/g, 'සතියේ').replace(/\b(\d+)([mhH])\b/g, (_, n, u) => `${TF[u]} ${n}`).replace(/\s+/g, ' ').trim();
export function sayings(r, { pair, tf }, day, si = true) {
  const coin = pair.replace(/USDT$/, ''), pc = day && Math.round(day.used * 100);
  if (si) { const w = words(r, tf); return [`${coin}, ${tf} chart එක.`, `${w.now}`, `ඊළඟට. ${w.then}`, `${r.main ? 'වැරදි වෙන්නේ' : 'එතකල්'}. ${w.wrong}`, ...(day ? [`අද සාමාන්‍ය දවසක දුරෙන් සියයට ${pc}ක් ගිහින්.`] : []), 'මේක ඉඩක් විතරයි, සහතිකයක් නෙවෙයි.'].map(clean); }
  const m = r.main, g = r.range, n = v => f(v).replace(/,/g, '');
  return [`${coin}, ${tf.replace(/(\d+)H/, '$1 hour').replace(/(\d+)m/, '$1 minute').replace('1D', '1 day').replace('1W', '1 week')} chart.`, r.lean ? `The chart leans ${r.lean > 0 ? 'up' : 'down'}${r.clear ? '' : ' a little'}.` : 'No clear side.',
    m ? `There is room to ${m.d > 0 ? 'rise' : 'fall'} to ${n(m.t1.p)}.` : `A close above ${n(g.hi)} can go to ${n(g.up.p)}. A close below ${n(g.lo)} can go to ${n(g.down.p)}.`, m ? `The idea is wrong if a candle closes ${m.d > 0 ? 'below' : 'above'} ${n(m.bad)}.` : 'Between them, wait.', ...(day ? [`Today it has gone ${pc} percent of its usual day.`] : []), 'This is only a possibility, not a promise.'];
}
const S = () => globalThis.speechSynthesis;
const voices = () => { const s = S(), now = s.getVoices(); return now.length ? Promise.resolve(now) : new Promise(ok => { const done = () => ok(s.getVoices()); s.addEventListener?.('voiceschanged', done, { once: true }); setTimeout(done, 700); }); };
let end = null;
export function hush() { const e = end; end = null; S()?.cancel(); e?.(); }
// make(si): the sentences. onEnd is called once, also when it is stopped. Returns { si, text } or null when the browser cannot speak
export async function speak(make, onEnd) {
  hush(); if (!S() || !globalThis.SpeechSynthesisUtterance) return null;
  end = onEnd;
  const v = (await voices()).find(x => /^si([-_]|$)/i.test(x.lang)), text = make(!!v); if (end !== onEnd) return { si: !!v, text };
  text.forEach((s, i) => { const q = new window.SpeechSynthesisUtterance(s); q.lang = v ? v.lang : 'en-US'; if (v) q.voice = v; q.rate = 0.95; if (i === text.length - 1) q.onend = () => { if (end === onEnd) hush(); }; q.onerror = () => { if (end === onEnd) hush(); }; S().speak(q); });
  return { si: !!v, text };
}
if (typeof window !== 'undefined' && window.addEventListener) for (const e of ['hashchange', 'pagehide']) window.addEventListener(e, hush);

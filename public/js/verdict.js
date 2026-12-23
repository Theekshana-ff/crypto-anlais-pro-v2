// v2.43.0: one trade decision from the SMC, Fibonacci and MSNR top-down results (closed-candle engines).
export const COST = 0.0015; // fee + slippage, round trip estimate (fraction of price)
export const FAR_PCT = 3;   // a limit entry further than this from price is not actionable yet

const live = (p, price) => (p.d > 0 ? price > p.sl && price < p.tp1 : price < p.sl && price > p.tp1);

export function verdict(T, FB, MN, price) {
  const src = [['SMC', T], ['Fib', FB], ['MSNR', MN]];
  const agree = d => src.filter(([, x]) => x && x.d === d).map(([n]) => n);
  const out = { action: 'WAIT', grade: '-', plan: null, by: '', why: '', agree: [], dist: null, netRR: null, riskFactor: 0 };
  if (T && FB && T.d && FB.d && T.d !== FB.d) { out.why = 'SMC සහ Fib දිශා දෙකකට. Trade එකක් ගන්න එපා.'; return out; }
  const usable = src.slice(0, 2).filter(([, x]) => x && x.plan && x.plan.valid && live(x.plan, price));
  const ready = usable.filter(([, x]) => x.ok);
  const pick = ready[0] || usable[0];
  if (!pick) { out.why = 'SMC හෝ Fib වලින් valid plan එකක් නැහැ.'; return out; }
  const [name, x] = pick, p = x.plan;
  out.plan = p; out.by = name; out.agree = agree(p.d);
  out.dist = Math.abs(price - p.e) / price * 100;
  const c = p.e * COST, tp = p.tp2 ?? p.tp1;
  out.netRR = (Math.abs(tp - p.e) - c) / (Math.abs(p.e - p.sl) + c);
  if (!ready.length) { out.why = `${name} plan එක තියෙනවා, ඒත් confirmation තවම නැහැ.`; return out; }
  if (p.limit && out.dist > FAR_PCT) { out.why = `Entry එක price එකෙන් ${out.dist.toFixed(1)}% ඈතයි. ළඟට එනකම් බලා ඉන්න.`; return out; }
  if (out.netRR < 1.8) { out.why = `Fee/slippage අඩු කළාම R:R 1:${out.netRR.toFixed(1)} විතරයි.`; return out; }
  const both = ready.length === 2, two = out.agree.length >= 2;
  out.grade = both ? 'A' : two ? 'B' : 'C';
  out.riskFactor = both ? 1 : two ? 0.75 : 0.5;
  out.action = p.d > 0 ? 'LONG' : 'SHORT';
  out.why = both ? 'SMC සහ Fib දෙකම confirm කරලා.' : `${name} confirm කරලා${two ? ', ' + out.agree.filter(n => n !== name).join(' + ') + ' දිශාවත් ගැළපෙනවා' : ' (තනි method එකයි)'}.`;
  return out;
}

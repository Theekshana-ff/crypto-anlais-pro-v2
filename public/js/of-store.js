// Keeps zones / naked POCs across reloads. A saved item survives only if the loaded candles can still vouch for it.
export function mergeZones(saved, fresh, k, ms) {
  const out = [...fresh];
  if (!k.length || !saved || !(saved.seen >= k[0].t - ms)) return out;          // unseen gap since last save: cannot verify
  for (const z of saved.z || []) {
    if (out.some(f => f.type === z.type && f.d === z.d && Math.abs(f.top - z.top) < 1e-9 * z.top + 1e-12)) continue;
    const i = k.findIndex(x => x.t === z.t);
    if (i >= 0 && z.t >= k[0].t + 6 * ms && z.type !== 'ob' && z.type !== 'fvg') continue;   // inside the window detect() is authoritative
    let top = z.top, bot = z.bot, dead = false, tested = !!z.tested;
    for (const x of k.filter(x => x.t > z.t + ms)) {
      if (z.type === 'liq') dead = z.d < 0 ? x.h > top : x.l < bot;
      else if (z.type === 'ob') { dead = (x.c - (z.d > 0 ? bot : top)) * z.d < 0; if (z.d > 0 ? x.l <= top : x.h >= bot) tested = true; }
      else { if (z.d > 0 && x.l < top) { top = x.l; tested = true; } if (z.d < 0 && x.h > bot) { bot = x.h; tested = true; } dead = top <= bot; }
      if (dead) break;
    }
    if (!dead) out.push({ ...z, top, bot, tested, i: i >= 0 ? i : -1 });
  }
  return out.slice(-20);
}
export const packZones = (z, k) => ({ seen: k.at(-1).t, z: z.map(x => ({ type: x.type, d: x.d, top: x.top, bot: x.bot, text: x.text, tested: !!x.tested, t: x.i >= 0 ? k[x.i].t : x.t })) });
export function mergePOCs(saved, fresh, k, ms) {
  const usable = saved && saved.seen >= k[0]?.t - ms ? saved.npoc || [] : [];
  const all = new Map([...usable, ...fresh].map(q => [q.t, { p: q.p, t: q.t }]));
  return [...all.values()].filter(q => !k.some(x => x.t > q.t && x.l <= q.p && x.h >= q.p)).sort((a, b) => a.t - b.t).slice(-8);
}

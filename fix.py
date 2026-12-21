def sub(f,old,new):
    s=open(f).read(); assert old in s,(f,old); open(f,'w').write(s.replace(old,new,1))
f='public/js/of-liquidity.js'
sub(f,"drawLiquidity(canvas, data, { price: d.price, dark: d.dark, store: d.store });","const box = drawLiquidity(canvas, data, { price: d.price, dark: d.dark, store: d.store });\n    const lq = data.ok ? drawLiqs(canvas, data, box, d.store.liqs || []) : [];\n    if (liqOut) {\n      const usd = (x) => '$' + Math.round(x).toLocaleString('en-US');\n      const total = (long) => lq.filter((l) => !!l.longLiquidated === long).reduce((s, l) => s + l.v * l.p, 0);\n      const html = `<div><b>ඇත්ත liquidations (Bybit, මේ chart කාලය)</b></div><div>Long ${usd(total(true))} · Short ${usd(total(false))}</div>`\n        + (lq.length ? lq.slice(-5).reverse().map((l) => `<div style=\"color:${l.longLiquidated ? '#22c55e' : '#ef4444'}\">${clock(l.t)} · ${l.longLiquidated ? 'Long' : 'Short'} · ${formatPrice(l.p)} · ${usd(l.v * l.p)}</div>`).join('') : '<div>තවම liquidation එකක් ආවේ නෑ.</div>');\n      if (liqOut.__h !== html) { liqOut.__h = html; liqOut.innerHTML = html; }\n    }")
sub(f,"const walls = host.querySelector('.lq-walls');","const walls = host.querySelector('.lq-walls');\n  const liqOut = host.querySelector('.lq-liqs');")
sub(f,'<div class="stat-sub lq-walls"></div>','<div class="stat-sub lq-liqs"></div>\n    <div class="stat-sub lq-walls"></div>')
sub(f,'◌ Price collects liquidity</span>','◌ Price collects liquidity</span><span class="legend-item">◆ ඇත්ත liquidation (කොළ Long / රතු Short)</span>')
sub(f,"export function mountLiquidity(host, st) {","""// Executed liquidations from the live feed: a zone line from the event to the right edge plus a diamond sized by USD value.
export function drawLiqs(canvas, data, box, liqs) {
  const shown = liqs.filter((l) => l.t >= data.t0 && l.t <= data.t1 && l.p >= data.lo && l.p <= data.hi);
  const g = canvas.getContext && canvas.getContext('2d');
  if (!g || !box || !shown.length) return liqs.filter((l) => l.t >= data.t0 && l.t <= data.t1);
  const max = Math.max(...shown.map((l) => l.v * l.p));
  g.save();
  for (const l of shown) {
    const x = box.plotL + (l.t - data.t0) / (data.t1 - data.t0) * (box.plotR - box.plotL);
    const y = box.plotB - (l.p - data.lo) / (data.hi - data.lo) * (box.plotB - box.plotT);
    const r = 4 + 9 * Math.sqrt(l.v * l.p / max);
    g.fillStyle = g.strokeStyle = l.longLiquidated ? '#22c55e' : '#ef4444';
    g.globalAlpha = 0.3; g.fillRect(x, y - 2, box.plotR - x, 4);
    g.globalAlpha = 0.9; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill();
  }
  g.restore();
  return liqs.filter((l) => l.t >= data.t0 && l.t <= data.t1);
}

export function mountLiquidity(host, st) {""")
sub('public/sw.js',"v2.56.2-r3'","v2.56.2-r4'")

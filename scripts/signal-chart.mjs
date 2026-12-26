// Picture for a Telegram signal: 4H candles, volume and the Entry / SL / TP lines. Drawn as SVG and photographed by the Chrome
// that is installed on GitHub's runners, so there is no dependency. Any problem gives null and the message goes out as text.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { price } from './ai-check.mjs';

const W = 1000, H = 760, L = 24, R = 150, TOP = 96, PH = 470, VT = 600, VH = 90, SHOW = 72;
const UP = '#26a69a', DOWN = '#ef5350', INK = '#e6edf3', DIM = '#8b98a5', GRID = '#1f2a36', BLUE = '#4c8dff', AMBER = '#f0b429';
const when = t => new Date(t + 19800e3).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });      // Sri Lanka day

// k: 4H candles {t,o,h,l,c,v}, the last one still running; s: the trade, or null for the bare chart
export function chartSvg(coin, k, s) {
  const x = k.slice(-SHOW), n = x.length, step = (W - L - R) / (n + 1), X = i => L + step * (i + 0.5);
  const at = s ? x.findIndex(b => b.t === s.t) : -1, all = s ? k.findIndex(b => b.t === s.t) : -1, sig = at - 1;
  const before = all >= 49 ? k.slice(all - 49, all - 1) : [], level = !before.length ? null : s.d > 0 ? Math.max(...before.map(b => b.h)) : Math.min(...before.map(b => b.l));
  const nums = [...x.flatMap(b => [b.h, b.l]), ...(s ? [s.sl, s.tp] : [])], hi0 = Math.max(...nums), lo0 = Math.min(...nums), pad = (hi0 - lo0) * 0.05 || hi0 * 0.01;
  const hi = hi0 + pad, lo = lo0 - pad, Y = p => TOP + (hi - p) / (hi - lo) * PH, vmax = Math.max(...x.map(b => b.v)) || 1;
  const right = W - R, f = v => v.toFixed(1), line = (p, c, dash = '') => `<line x1="${L}" x2="${right}" y1="${f(Y(p))}" y2="${f(Y(p))}" stroke="${c}" stroke-width="2"${dash && ` stroke-dasharray="${dash}"`}/>`;
  let g = '';
  for (let i = 0; i <= 5; i++) { const p = lo + (hi - lo) * i / 5; g += `<line x1="${L}" x2="${right}" y1="${f(Y(p))}" y2="${f(Y(p))}" stroke="${GRID}"/>`; }
  x.forEach((b, i) => { if (i % 12 === 6) g += `<text x="${f(X(i))}" y="${H - 38}" text-anchor="middle" fill="${DIM}">${when(b.t)}</text>`; });
  if (s && at >= 0) {
    const a = X(at) - step / 2, box = (p, c) => `<rect x="${f(a)}" width="${f(right - a)}" y="${f(Math.min(Y(p), Y(s.entry)))}" height="${f(Math.abs(Y(p) - Y(s.entry)))}" fill="${c}" opacity=".16"/>`;
    g += box(s.tp, UP) + box(s.sl, DOWN);
  }
  if (sig >= 0) g += `<rect x="${f(X(sig) - step / 2)}" width="${f(step)}" y="${TOP}" height="${VT + VH - TOP}" fill="${AMBER}" opacity=".16"/>`;
  x.forEach((b, i) => {
    const c = b.c >= b.o ? UP : DOWN, w = step * 0.66, t = Y(Math.max(b.o, b.c)), h = Math.max(1.5, Math.abs(Y(b.o) - Y(b.c))), vh = Math.max(1, b.v / vmax * VH);
    g += `<line x1="${f(X(i))}" x2="${f(X(i))}" y1="${f(Y(b.h))}" y2="${f(Y(b.l))}" stroke="${c}" stroke-width="1.6"/><rect x="${f(X(i) - w / 2)}" y="${f(t)}" width="${f(w)}" height="${f(h)}" fill="${c}"/>`;
    g += `<rect x="${f(X(i) - w / 2)}" y="${f(VT + VH - vh)}" width="${f(w)}" height="${f(vh)}" fill="${c}" opacity=".55"/>`;
  });
  if (level) g += line(level, AMBER, '7 6');
  // labels on the right, kept apart when two levels are close
  const tags = s ? [['TP', s.tp, UP], ['Entry', s.entry, BLUE], ['SL', s.sl, DOWN]] : [['Now', x.at(-1).c, BLUE]];
  let y = -99;
  for (const [name, p, c] of tags.sort((a, b) => b[1] - a[1])) {
    y = Math.max(Y(p), y + 48);
    g += line(p, c) + `<path d="M${right} ${f(Y(p))}L${right + 10} ${f(y)}" stroke="${c}" stroke-width="2"/><rect x="${right + 10}" y="${f(y - 22)}" width="${R - 18}" height="44" rx="6" fill="${c}"/><text x="${right + 20}" y="${f(y - 4)}" fill="#0b0f14" font-size="15">${name}</text><text x="${right + 20}" y="${f(y + 15)}" fill="#0b0f14" font-size="19" font-weight="700">${price(p)}</text>`;
  }
  const vol = all >= 20 ? k[all - 1].v / (k.slice(all - 20, all).reduce((a, b) => a + b.v, 0) / 20) : 0;
  const star = s?.strong ? `<path transform="translate(${L} 26) scale(1.5)" d="M12 1.5l3.2 6.9 7.5.9-5.5 5.2 1.4 7.4L12 18.2l-6.6 3.7 1.4-7.4L1.3 9.3l7.5-.9z" fill="${AMBER}"/>` : '', tx = L + (star ? 46 : 0);
  const head = s ? `<tspan fill="${s.d > 0 ? UP : DOWN}">${s.d > 0 ? 'LONG' : 'SHORT'}</tspan> ${coin}/USDT` : `${coin}/USDT`;
  const key = level ? `<rect x="${L}" y="${H - 21}" width="14" height="14" fill="${AMBER}" opacity=".5"/><text x="${L + 22}" y="${H - 8}" fill="${DIM}">Signal candle, volume ${vol.toFixed(1)}x</text><line x1="${L + 300}" x2="${L + 334}" y1="${H - 14}" y2="${H - 14}" stroke="${AMBER}" stroke-width="2" stroke-dasharray="7 6"/><text x="${L + 344}" y="${H - 8}" fill="${DIM}">${s.d > 0 ? '8-day high' : '8-day low'} that was broken</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter,Roboto,Noto Sans,DejaVu Sans,Arial,sans-serif" font-size="17"><rect width="${W}" height="${H}" fill="#0f151c"/>${star}<text x="${tx}" y="56" fill="${INK}" font-size="32" font-weight="700">${head}</text><text x="${W - 16}" y="54" text-anchor="end" fill="${DIM}" font-size="19">4H · CryptoAnlais Pro</text>${g}<text x="${L}" y="${VT - 6}" fill="${DIM}" font-size="15">Volume</text>${key}</svg>`;
}

const run = (bin, args) => new Promise((ok, no) => execFile(bin, args, { timeout: 25000 }, e => e ? no(e) : ok()));

export async function chartPng(coin, k, s) {
  let dir;
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chart-'));
    const html = path.join(dir, 'c.html'), png = path.join(dir, 'c.png');
    fs.writeFileSync(html, `<!DOCTYPE html><meta charset="utf-8"><style>html,body{margin:0;background:#0f151c;overflow:hidden}svg{display:block}</style>${chartSvg(coin, k, s)}`);
    for (const bin of [process.env.CHROME_BIN, 'google-chrome', 'chromium'].filter(Boolean)) {
      try {
        await run(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${path.join(dir, 'p')}`, `--window-size=${W},${H}`, `--screenshot=${png}`, 'file://' + html]);
        const b = fs.readFileSync(png);
        if (b.length > 5000) return b;
      } catch (_) {}
    }
  } catch (_) {} finally { if (dir) try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {} }
  console.log('no chart picture, text only');
  return null;
}

// The page 🔗 Linked Coins: trades in coins that move together are one trade taken twice.
import { pick } from './deep.js';
import { links, pairsOf, together } from './range.js';
import { AM, card, DIM, DN, sub, svg, tx, UP } from './m5kit.js';

const MOST = 6, two = v => v.toFixed(2), hue = v => (v >= 0.8 ? DN : v >= 0.6 ? AM : UP);
export const LINK_TEST = 'දවස් 30ක් 0.80+ තිබුණු coin දෙකක්, ඊළඟ දවස් 30 එකේත් 0.70+ තිබුණේ 77% වාරයක් (coins 20, අවුරුදු 4). ඒ නිසා මේක වෙනස් වෙනවා, මාසෙකට සැරයක්වත් බලන්න.';
export function linkedPage(W, { t, m }) {
  const l = links(m, t), all = l.coins; let mine = pick.link.split(',').filter(c => all.includes(c)); if (!mine.length) mine = all.slice(0, 2);
  const s = together(l.r, mine), n = mine.length, last = mine.at(-1), bad = n > 1 && s.real / n < 0.6;
  const flip = c => (mine.includes(c) ? (n > 1 ? mine.filter(x => x !== c) : mine) : [...mine, c].slice(-MOST)).join(',');
  const chips = `<div class="m5-chips lk-chips">${all.map(c => `<button type="button" class="m5-chip" data-m5-set="link:${flip(c)}" aria-pressed="${mine.includes(c)}">${c}</button>`).join('')}</div>`;
  const L = 48, cw = Math.min(64, (W - L) / n), H = 24 + n * 34, box = mine.map((a, y) => tx(4, 24 + y * 34 + 21, a, 'start', 'var(--text)', 12.5) + mine.map((b, x) => { const v = l.r[a][b], X = L + x * cw; return `<rect x="${(X + 1).toFixed(1)}" y="${25 + y * 34}" width="${(cw - 2).toFixed(1)}" height="32" rx="5" style="fill:${a === b ? DIM : hue(v)};fill-opacity:${a === b ? 0.12 : 0.3}"/>${tx(X + cw / 2, 24 + y * 34 + 21, a === b ? '–' : two(v), 'middle', 'var(--text)', 12.5)}`; }).join('')).join('') + mine.map((b, x) => tx(L + x * cw + cw / 2, 16, b, 'middle', 'var(--text)', 12)).join('');
  const rest = all.filter(c => c !== last).sort((a, b) => l.r[last][b] - l.r[last][a]), R = 22, bw = W - 60 - 44;
  const bars = rest.map((c, i) => { const v = l.r[last][c], y = i * R; return tx(4, y + 16, c, 'start', 'var(--text)', 12.5) + `<rect x="60" y="${y + 5}" width="${bw}" height="12" rx="4" style="fill:${DIM};opacity:.14"/><rect x="60" y="${y + 5}" width="${Math.max(2, Math.max(0, v) * bw).toFixed(1)}" height="12" rx="4" style="fill:${hue(v)}"/>` + tx(W - 4, y + 16, two(v), 'end', 'var(--text)', 12.5); }).join('');
  const P = pairsOf(l), show = q => q.map(p => `${p.a}–${p.b} ${two(p.v)}`).join(', ');
  return {
    head: [`Coins ${all.length} · දවස් 30 · 4H`, n > 1 ? `${n} → ${s.real.toFixed(1)}` : last],
    chart: { html: `<section class="chart-card"><p class="lk-ask"><b>ඔයා ගන්න හිතන coins ඔබන්න</b> (${MOST}ක් වෙනකම්)</p>${chips}${n > 1 ? sub('කොච්චර එකට යනවද (1.00 = හරියටම එකට)') + svg(W, H, box, `${mine.join(', ')} එකට යන ප්‍රමාණය`, false) : ''}${sub(`${last} එක්ක යන coins`)}${svg(W, rest.length * R + 4, bars, `${last} එක්ක අනිත් coins යන ප්‍රමාණය`, false)}</section>` },
    after: card('එකම පැත්තට ගත්තොත්', n < 2 ? 'gray' : bad ? 'red' : 'green', n < 2 ? 'තව coin එකක් ඔබන්න' : bad ? 'එකම trade එක වගේ' : 'ටිකක් වෙනස්', n < 2 ? [] : [['ගන්න trades', n], ['ඇත්තටම වෙනස් trades', `${s.real.toFixed(1)}ක් වගේ`], ['උඩ පහළ යන ගාණ', `එක trade එකක් වගේ ${s.swing.toFixed(1)}x`]],
      n < 2 ? '' : `<p class="tp-foot">Trades ඔක්කොම එකම ගාණට, එකම පැත්තට නම්. ${bad ? `Risk එක වැඩි නොකර ගන්න නම්, එක trade එකකට දාන risk එක ${s.swing.toFixed(1)}න් බෙදන්න.` : ''}</p>`)
      + card('Coins ' + all.length + 'න්', 'gray', 'දවස් 30', [['එකටම යන', show(P.slice(0, 3))], ['වෙනස්ම', show(P.slice(-3).reverse())]])
      + `<section class="card m5-note"><p><span class="down">●</span> 0.80+ එකටම යනවා · <span style="color:${AM}">●</span> 0.60+ ගොඩක් එකට · <span class="up">●</span> ඊට අඩු: ටිකක් වෙනස්</p><p><b>පරණ test:</b> ${LINK_TEST}</p><p>Market එක ලොකුවට බහිනකොට හැම coin එකක්ම වගේ එකට බහින්න පුළුවන්.</p></section>`
  };
}

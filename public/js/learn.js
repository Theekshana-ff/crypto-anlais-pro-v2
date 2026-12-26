// Lessons for beginners: twelve short lessons in simple Sinhala, each with a picture and one question.
// Works without live data. Which lessons are done is kept on this device only.
import { positionSize } from './risk.js';

const KEY = 'ca_learn_v1', W = 340;
const UP = 'var(--green)', DN = 'var(--red)', BL = 'var(--blue)', DIM = 'var(--text-muted)', TXT = 'var(--text)', AM = '#e0a100';

// ---- small drawing kit ----
const ln = (x1, y1, x2, y2, c = DIM, w = 1.5, dash = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="stroke:${c};stroke-width:${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
const tx = (x, y, s, c = TXT, a = 'start', size = 12) => `<text x="${x}" y="${y}" text-anchor="${a}" style="fill:${c};font-size:${size}px;font-weight:600">${s}</text>`;
const box = (x, y, w, h, c, o = 0.16) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" style="fill:${c};opacity:${o}"/>`;
const candle = (x, o, h, l, c, w = 9) => { const col = c <= o ? UP : DN; return ln(x, h, x, l, col, 1.6) + `<rect x="${x - w / 2}" y="${Math.min(o, c)}" width="${w}" height="${Math.max(2, Math.abs(o - c))}" rx="1" style="fill:${col}"/>`; };
// closes (as y on the picture) -> candles
const series = (ys, x0, step, w = 9) => ys.slice(1).map((c, i) => { const o = ys[i]; return candle(x0 + i * step, o, Math.min(o, c) - 5, Math.max(o, c) + 5, c, w); }).join('');
const pic = (h, g, label) => `<svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${label}">${g}</svg>`;

const money = v => (v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : v.toFixed(2));
const slider = (id, label, min, max, step, value, unit) => `<label class="ln-sl"><span>${label}<b data-ln-val="${id}">${value}${unit}</b></span><input type="range" data-ln-in="${id}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;

// share of trades that must win to end at zero, before fees
export const breakEven = rr => 100 / (1 + rr);
export function riskText({ bal, risk, sl }) {
  const r = positionSize({ balance: bal, riskPct: risk, entry: 100, sl: 100 - sl, leverage: 5 });
  if (!r.ok) return `<p>${r.error}</p>`;
  let left = bal;
  for (let i = 0; i < 10; i++) left *= 1 - r.riskPctReal / 100;
  return `<div class="ln-out"><div><small>ගන්න position එක</small><b>${money(r.notional)} USDT</b></div><div><small>SL වැදුණොත් පාඩුව</small><b class="down">-${money(r.riskUsd)} USDT</b></div></div>
    <p>දිගටම 10ක් පැරදුණත් ඉතුරු වෙන්නේ <b>${money(left)} USDT</b> (${Math.round(left / bal * 100)}%).${r.capped ? ' Leverage 5x එකෙන් මීට වඩා ලොකු position එකක් ගන්න බැහැ.' : ''}</p>${risk > 2 ? '<p class="down">⚠ 2% ට වැඩියි. අලුත් කෙනෙක්ට මේක භයානකයි.</p>' : ''}`;
}
export function leverageText({ lev }) {
  const move = Math.max(0, 100 / lev - 0.5);
  return `<div class="ln-out"><div><small>මිල 1% වෙනස් වුණොත්</small><b>margin එකෙන් ±${lev}%</b></div><div><small>Liquidation වෙන්න ඇති</small><b class="down">${lev === 1 ? 'හරිම ඈතයි' : `මිල ${move.toFixed(1)}% වැරදි පැත්තට`}</b></div></div>
    <p>${lev <= 3 ? '✅ අලුත් කෙනෙක්ට මේ වගේ අඩු ගාණක් හොඳයි.' : lev <= 10 ? '⚠ පරිස්සමෙන්. SL එක නැතුව trade කරන්නම එපා.' : '❌ භයානකයි. Crypto මිල දවසකට 5% කට වඩා යන එක සාමාන්‍ය දෙයක්.'}</p>`;
}

const LAB = {
  risk: { html: () => slider('bal', 'ඔයාගේ account එක', 100, 5000, 100, 1000, ' USDT') + slider('risk', 'එක trade එකක risk', 0.5, 10, 0.5, 1, '%') + slider('sl', 'Entry සිට SL දුර', 0.5, 10, 0.5, 2, '%'), out: riskText },
  lev: { html: () => slider('lev', 'Leverage', 1, 50, 1, 5, 'x'), out: leverageText }
};

export const LESSONS = [
  { id: 'candle', t: 'Candle එකක් කියන්නේ මොකක්ද',
    pic: pic(180, ln(95, 20, 95, 160, UP, 3) + `<rect x="78" y="55" width="34" height="70" rx="3" style="fill:${UP}"/>` + ln(240, 20, 240, 160, DN, 3) + `<rect x="223" y="55" width="34" height="70" rx="3" style="fill:${DN}"/>`
      + tx(120, 24, 'High') + tx(120, 60, 'Close') + tx(120, 128, 'Open') + tx(120, 163, 'Low') + tx(265, 24, 'High') + tx(265, 60, 'Open') + tx(265, 128, 'Close') + tx(265, 163, 'Low') + tx(66, 94, 'කොළ', UP, 'end') + tx(212, 94, 'රතු', DN, 'end'), 'කොළ candle එකක් සහ රතු candle එකක්'),
    p: ['Candle එකකින් පෙන්නන්නේ එක කාලයක් ඇතුළත මිල කොහොමද ගියේ කියලා.', '<b>කොළ</b> = මිල නැග්ගා. පටන් ගත්ත මිලට වඩා උඩින් ඉවර වුණා.', '<b>රතු</b> = මිල බැස්සා. පටන් ගත්ත මිලට වඩා යටින් ඉවර වුණා.', 'උඩට යටට තියෙන හීනි ඉර (wick) කියන්නේ මිල ගිහින් ආපහු ආපු තැන්.'],
    key: 'Candle එක ඉවර (close) වෙනකම් පාට මාරු වෙන්න පුළුවන්. ඉවර වුණ candle එක විතරක් විශ්වාස කරන්න.',
    q: 'රතු candle එකකින් කියන්නේ?', a: ['මිල නැග්ගා', 'මිල බැස්සා', 'මිල වෙනස් වුණේ නැහැ'], r: 1, why: 'රතු නම් close එක open එකට වඩා යටින්.' },
  { id: 'tf', t: 'Timeframe: 5m, 1H, 4H, 1D',
    pic: pic(170, candle(60, 135, 28, 148, 45, 34) + tx(60, 166, '4H candle 1', DIM, 'middle') + tx(128, 95, '=', TXT, 'middle', 22) + series([135, 100, 112, 70, 45], 180, 38, 20) + tx(237, 166, '1H candles 4', DIM, 'middle'), 'එක 4H candle එකක් 1H candles හතරකට සමානයි'),
    p: ['Timeframe කියන්නේ එක candle එකක් හැදෙන්න යන කාලය.', '4H candle එකක් හැදෙන්න පැය 4ක් යනවා. ඒක ඇතුළේ 1H candles 4ක් තියෙනවා.', 'පොඩි timeframe (5m, 15m) වල බොරු චලන වැඩියි.', 'ලොකු timeframe (4H, 1D) වල ප්‍රධාන පැත්ත පැහැදිලියි.'],
    key: 'අලුත් කෙනෙක් 4H එකෙන් පටන් ගන්න. දවසකට candles 6යි, කලබලයක් නැහැ.',
    q: '4H candle එකක් ඇතුළේ 1H candles කීයද?', a: ['1', '4', '24'], r: 1, why: 'පැය 4ක් = පැයේ candles 4ක්.' },
  { id: 'trend', t: 'Trend: මිල යන පැත්ත',
    pic: pic(150, `<polyline points="10,120 32,80 48,98 72,50 88,68 104,28" style="fill:none;stroke:${UP};stroke-width:3"/>` + `<polyline points="124,28 146,70 162,50 186,98 200,80 216,120" style="fill:none;stroke:${DN};stroke-width:3"/>` + `<polyline points="236,90 252,55 268,92 284,56 300,92 318,58 330,80" style="fill:none;stroke:${AM};stroke-width:3"/>` + tx(57, 143, 'උඩට', UP, 'middle') + tx(170, 143, 'පහළට', DN, 'middle') + tx(284, 143, 'හරස් අතට', DIM, 'middle'), 'උඩට, පහළට සහ හරස් අතට යන trend තුන'),
    p: ['<b>උඩට:</b> හැම මුදුනක්ම සහ හැම පතුලක්ම කලින් එකට වඩා උඩින්.', '<b>පහළට:</b> හැම මුදුනක්ම සහ හැම පතුලක්ම කලින් එකට වඩා පහළින්.', '<b>හරස් අතට:</b> එකම පරාසයක උඩ පහළ යනවා.'],
    key: 'Trend එකේ පැත්තටම trade කරන එක ලේසියි. හරස් අතට යනවා නම් බලාගෙන ඉන්න.',
    q: 'මුදුන් සහ පතුල් දෙකම කලින් ඒවට වඩා උඩින් නම්?', a: ['Trend එක උඩට', 'Trend එක පහළට', 'හරස් අතට'], r: 0, why: 'උඩට යන trend එකක ලකුණ ඒක.' },
  { id: 'sr', t: 'Support සහ Resistance',
    pic: pic(170, box(0, 18, W, 16, DN) + box(0, 132, W, 16, UP) + `<polyline points="10,95 40,132 78,36 118,130 160,35 200,131 236,38 268,82" style="fill:none;stroke:${BL};stroke-width:3"/>` + tx(334, 14, 'Resistance (තට්ටුව)', DN, 'end') + tx(334, 164, 'Support (බිම)', UP, 'end'), 'මිල support සහ resistance අතර උඩ පහළ යන හැටි'),
    p: ['<b>Support</b> = බිම වගේ. මිල බැහැලා එතනින් ආපහු නැගපු තැනක්.', '<b>Resistance</b> = තට්ටුව වගේ. මිල නැගලා එතනින් ආපහු බැහැපු තැනක්.', 'ඒ තැනකට වඩා පිටින් candle එකක් close වුණොත් ඒක <b>breakout</b> එකක්.'],
    key: 'මේවා හරියටම එක මිලක් නෙවෙයි, පෙදෙසක්. හැම පාරම වැඩ කරන්නෙත් නැහැ.',
    q: 'Breakout එකක් කියන්නේ?', a: ['Wick එක විතරක් level එකෙන් පිටට ගියා', 'Candle එක level එකෙන් පිටින් close වුණා', 'මිල level එකට ළං වුණා'], r: 1, why: 'Wick එකක් ගිහින් ආපහු එන්න පුළුවන්. Close එක තමයි බලන්න ඕන.' },
  { id: 'vol', t: 'Volume සහ EMA',
    pic: pic(185, series([112, 100, 106, 92, 98, 84, 90, 78, 44, 30], 24, 34, 15) + `<path d="M10 122 C110 116 210 104 330 70" style="fill:none;stroke:${BL};stroke-width:2.5"/>` + tx(334, 92, 'EMA', BL, 'end') + [14, 18, 12, 16, 13, 18, 14, 44, 34].map((h, i) => `<rect x="${17 + i * 34}" y="${180 - h}" width="15" height="${h}" style="fill:${i === 7 ? AM : DIM};opacity:${i === 7 ? 1 : 0.45}"/>`).join('') + tx(238, 148, 'Volume වැඩියි', AM, 'end'), 'Volume වැඩි වෙලා මිල උඩට කඩාගෙන යන හැටි'),
    p: ['<b>Volume</b> = ඒ කාලේ ගනුදෙනු වුණ ගාණ. වැඩි නම් ගොඩක් අය ඒ චලනයට එකතු වෙලා.', '<b>EMA</b> = පහුගිය මිල වල සාමාන්‍යය පෙන්නන ඉර.', 'මිල EMA 200 ට උඩින් නම් දිගුකාලීන පැත්ත උඩට. යටින් නම් පහළට.'],
    key: 'Volume අඩු breakout එකක් ගොඩක් වෙලාවට බොරු එකක්.',
    q: 'වඩා විශ්වාස කරන්න පුළුවන් breakout එක?', a: ['Volume අඩු එක', 'Volume වැඩි එක', 'දෙකම එකයි'], r: 1, why: 'Volume වැඩි නම් ඒ චලනයට ගොඩක් සල්ලි එකතු වෙලා.' },
  { id: 'side', t: 'LONG සහ SHORT',
    pic: pic(160, `<polyline points="20,120 60,92 80,104 130,40" style="fill:none;stroke:${UP};stroke-width:3"/>` + tx(20, 142, 'LONG: මෙතනින් ගන්නවා', UP, 'start', 11) + tx(130, 28, 'ලාභය', UP, 'middle') + `<polyline points="205,40 245,68 265,56 315,120" style="fill:none;stroke:${DN};stroke-width:3"/>` + tx(205, 28, 'SHORT: මෙතනින්', DN, 'start', 11) + tx(315, 142, 'ලාභය', UP, 'middle') + ln(170, 15, 170, 150, DIM, 1, '4 4'), 'LONG එකෙන් මිල නගිනකොට ලාභ, SHORT එකෙන් මිල බහිනකොට ලාභ'),
    p: ['<b>LONG</b> = මිල නගියි කියලා හිතනවා. නැග්ගොත් ලාභ, බැස්සොත් පාඩු.', '<b>SHORT</b> = මිල බහියි කියලා හිතනවා. බැස්සොත් ලාභ, නැග්ගොත් පාඩු.', '<b>Spot</b> වල coin එක ඇත්තටම ගන්නවා, LONG විතරයි. SHORT කරන්න <b>Futures</b> ඕන.'],
    key: 'අලුත් කෙනෙක් Spot එකෙන් පටන් ගන්න. එතන liquidation නැහැ.',
    q: 'SHORT එකක් ගත්තම ලාභ වෙන්නේ කවද්ද?', a: ['මිල නැග්ගොත්', 'මිල බැස්සොත්', 'මිල එකම තැන හිටියොත්'], r: 1, why: 'SHORT එකෙන් ලාභ ගන්නේ මිල බහිනකොට.' },
  { id: 'plan', t: 'Entry, Stop Loss, Take Profit',
    pic: pic(180, box(110, 25, 225, 60, UP) + box(110, 85, 225, 55, DN) + series([128, 116, 122, 100, 85], 16, 24, 11) + ln(110, 85, 335, 85, BL, 2.5) + ln(110, 25, 335, 25, UP, 2.5, '6 5') + ln(110, 140, 335, 140, DN, 2.5, '6 5') + tx(329, 80, 'Entry: ඇතුල් වෙන මිල', BL, 'end') + tx(329, 42, 'TP: ලාභෙට වහන මිල', UP, 'end') + tx(329, 158, 'SL: පාඩුව නවත්තන මිල', DN, 'end'), 'LONG trade එකක Entry, SL සහ TP'),
    p: ['<b>Entry</b> = trade එකට ඇතුල් වෙන මිල.', '<b>Stop Loss (SL)</b> = වැරදුණොත් ඉබේම වැහෙන මිල. පාඩුව එතනින් නවතිනවා.', '<b>Take Profit (TP)</b> = හරි ගියොත් ලාභෙට ඉබේම වැහෙන මිල.', 'LONG එකක SL එක Entry එකට යටින්. SHORT එකක උඩින්.'],
    key: 'Trade එක ගන්න කලින් තුනම තීරණය කරන්න. SL නැතුව trade එපා.',
    q: 'LONG එකක Stop Loss එක තියෙන්නේ කොහෙද?', a: ['Entry එකට උඩින්', 'Entry එකට යටින්', 'TP එක ළඟ'], r: 1, why: 'LONG එක වැරදෙන්නේ මිල බැස්සොත්. ඒ නිසා SL එක යටින්.' },
  { id: 'rr', t: 'R:R සහ දිනන ගාණ',
    pic: pic(165, [[1, 50], [2, 34], [3, 25]].map(([r, w], i) => { const x = 30 + i * 108; return box(x, 120 - r * 28, 60, r * 28, UP, 0.75) + box(x, 120, 60, 28, DN, 0.75) + tx(x + 30, 114 - r * 28, `1:${r}`, TXT, 'middle', 14) + tx(x + 30, 163, `100න් ${w}ක්`, DIM, 'middle', 11); }).join(''), 'R:R එක වැඩි වෙනකොට දිනන්න ඕන trades ගාණ අඩු වෙනවා'),
    p: ['<b>R</b> = SL වැදුණොත් නැති වෙන ගාණ.', '<b>1:2</b> කියන්නේ R එකක් risk කරලා R දෙකක් ගන්න බලනවා.', 'පාඩු නොවී ඉන්න දිනන්න ඕන ගාණ (fees නැතුව): 1:1 නම් 100න් 50ක්, 1:2 නම් 34ක්, 1:3 නම් 25ක්.', 'උදාහරණය: 1:2 trades 10කින් 4ක් දිනුවොත් +8R, 6ක් පැරදුණොත් -6R. එකතුව <b class="up">+2R</b>.'],
    key: 'TP එක ඈතට දැම්මොත් එතනට එන්න තියෙන ඉඩත් අඩුයි. ඒ නිසා R:R විතරක් බලන්න එපා.',
    q: '1:2 trades 10කින් 4ක් දිනුවොත් (fees නැතුව)?', a: ['පාඩුයි', 'ලාභයි', 'හරියටම බිංදුවයි'], r: 1, why: '4 × 2R = 8R ලාභ, 6 × 1R = 6R පාඩු. එකතුව +2R.' },
  { id: 'risk', t: 'Risk: එක trade එකක 1% යි', lab: 'risk',
    p: ['වැදගත්ම පාඩම මේක. හොඳම trader කෙනත් දිගටම කීප පාරක් පරදිනවා.', 'එක trade එකක account එකෙන් <b>1%</b> කට වඩා නැති වෙන්න දෙන්න එපා.', 'පහළ ඉරි එහෙ මෙහෙ කරලා බලන්න.'],
    key: 'මුලින් risk එක තීරණය කරන්න. Position එකේ ලොකු කම ඒකෙන් හැදෙනවා, හිතුමනාපෙට නෙවෙයි.',
    q: '1000 USDT account එකක 1% risk කියන්නේ?', a: ['10 USDT ක position එකක් ගන්න එක', 'SL වැදුණොත් 10 USDT ක් නැති වෙන එක', '100 USDT ක් නැති වෙන එක'], r: 1, why: 'Risk කියන්නේ SL වැදුණොත් නැති වෙන ගාණ. Position එක ඊට වඩා ලොකුයි.' },
  { id: 'lev', t: 'Leverage සහ Liquidation', lab: 'lev',
    p: ['<b>Leverage</b> = ණයට අරගෙන ලොකු position එකක් ගන්න එක. 10x නම් 100 USDT කින් 1000 USDT ක trade එකක්.', 'ලාභය වගේම පාඩුවත් ඒ ගාණින්ම වැඩි වෙනවා.', '<b>Liquidation</b> = පාඩුව margin එක ළඟට ආවම exchange එක trade එක වහනවා. දාපු margin එක ඉවරයි.'],
    key: 'Liquidation එකට කලින් SL එක වදින්න ඕන. නැත්නම් leverage එක වැඩියි.',
    q: '20x වල මිල කීයක් විතර වැරදි පැත්තට ගියොත් margin එක ඉවරද?', a: ['20% ක් විතර', '5% ක් විතර', '50% ක් විතර'], r: 1, why: '100 ÷ 20 = 5%. ඇත්තටම ඊටත් ටිකක් කලින්.' },
  { id: 'err', t: 'අලුත් අය කරන වැරදි',
    pic: pic(170, series([140, 128, 134, 112, 84, 48, 32, 58, 80, 104], 22, 30, 14) + `<circle cx="172" cy="32" r="11" style="fill:none;stroke:${DN};stroke-width:2.5"/>` + tx(190, 26, 'මෙතනින් දුවලා ගන්නවා ❌', DN, 'start', 11) + `<circle cx="82" cy="123" r="17" style="fill:none;stroke:${UP};stroke-width:2.5"/>` + tx(108, 140, '✅ Plan එකේ entry එක මෙතන', UP, 'start', 11), 'මිල ගොඩක් නැග්ගට පස්සේ පහු වෙලා ගන්න වැරැද්ද'),
    p: ['<b>පස්සෙන් දුවන එක:</b> මිල ගොඩක් නැග්ගට පස්සේ ගන්නවා.', '<b>SL එක ඈත් කරන එක:</b> පොඩි පාඩුව ලොකු පාඩුවක් වෙනවා.', '<b>පළිගන්න trade එක:</b> පැරදුණ ගමන් ලොකු එකක් ගන්නවා.', '<b>Trades ගොඩක් ගන්න එක:</b> හැම එකකටම fees යනවා. දිනුවත් පැරදුණත් යනවා.'],
    key: 'දවසකට 3 පාරක් පැරදුණොත් එදාට නවත්තන්න.',
    q: 'Trade එකක් පැරදුණා. දැන් හොඳම දේ?', a: ['ඊළඟ එක දෙගුණයක් ලොකුවට ගන්න', 'ටිකක් නැවතිලා, ඊළඟ එකත් 1% risk එකෙන්ම', 'SL නැතුව එකක් ගන්න'], r: 1, why: 'එකම risk එකෙන් ඉන්න එක තමයි දිගටම රැකෙන්න විදිය.' },
  { id: 'site', t: 'මේ site එකේ signal එක කියවන හැටි',
    pic: pic(160, `<rect x="20" y="12" width="300" height="136" rx="12" style="fill:var(--card-soft);stroke:var(--border);stroke-width:1.5"/>` + tx(36, 40, '4H signal', TXT, 'start', 14) + `<rect x="236" y="24" width="68" height="24" rx="6" style="fill:#15803d"/>` + tx(270, 41, 'LONG', '#fff', 'middle') + tx(36, 76, 'Entry', DIM) + tx(36, 98, 'SL', DN) + tx(36, 120, 'TP', UP) + tx(304, 76, 'ඇතුල් වෙන මිල', DIM, 'end') + tx(304, 98, 'පාඩුව නවතින තැන', DIM, 'end') + tx(304, 120, 'ලාභ ගන්න තැන', DIM, 'end') + tx(36, 140, '⭐ Volume 2x + trend', AM, 'start', 11), '4H signal card එකේ කොටස්'),
    p: ['<b>4H card එක</b> තමයි පරණ data එක්ක test කරපු signal එක. Trade එකට බලන්නේ ඒක.', '<b>⭐</b> = volume 2x ට වැඩියි, trend එකත් ඒ පැත්තට. <b>🏆</b> = ⭐ එකයි, 3/3 steps දෙකම.', '<b>WAIT</b> කියලා තිබුණොත් trade එකක් නැහැ. ඒකත් තීරණයක්.', 'අනිත් pages market එක තේරුම් ගන්න උදව්වක් විතරයි.'],
    key: '⭐ තිබුණත් signals ගොඩක් පරදිනවා. ඇත්ත ගණන් Signal Results page එකේ තියෙනවා.', links: [['scanner', 'Scanner'], ['results', 'Signal Results']],
    q: '⭐ signal එකක් කියන්නේ?', a: ['අනිවාර්යයෙන් දිනනවා', 'හොඳ කොන්දේසි තියෙනවා, ඒත් පරදින්නත් පුළුවන්', 'SL එකක් ඕන නැහැ'], r: 1, why: 'කිසිම signal එකක් සහතික නැහැ. SL සහ 1% risk හැමදාම ඕන.' }
];

// the right answer moves around, so nobody learns "always the middle one"
[1, 2, 0, 0, 2, 1, 0, 2, 1, 0, 2, 1].forEach((to, i) => { const l = LESSONS[i], [good] = l.a.splice(l.r, 1); l.a.splice(to, 0, good); l.r = to; });

// ---- what is done ----
const load = () => { try { const j = JSON.parse(localStorage.getItem(KEY) || '[]'); return new Set((Array.isArray(j) ? j : []).filter(id => LESSONS.some(l => l.id === id))); } catch (_) { return new Set(); } };
let done = null;
const markDone = id => { done.add(id); try { localStorage.setItem(KEY, JSON.stringify([...done])); } catch (_) { /* storage blocked: kept until the page is closed */ } };

export const lessonOf = hash => { const n = +(/^#\/?learn\?l=(\d+)$/.exec(hash || '')?.[1] || 0); return n >= 1 && n <= LESSONS.length ? n : 0; };

export function listHtml(d = new Set()) {
  const n = LESSONS.length, next = LESSONS.findIndex(l => !d.has(l.id)) + 1;
  return `<section class="card ln-top"><div class="ln-big"><b>${d.size} / ${n}</b><span>${d.size === n ? 'පාඩම් ඔක්කොම ඉවරයි 🎉' : 'පාඩම් ඉවරයි'}</span></div><div class="ln-bar"><i style="width:${Math.round(d.size / n * 100)}%"></i></div>
    ${next ? `<button type="button" class="ln-btn" data-ln-go="${next}">${d.size ? 'ඊළඟ පාඩම' : 'පටන් ගන්න'}: ${LESSONS[next - 1].t}</button>` : '<p>දැන් Paper trade කරලා පුරුදු වෙන්න: ඇත්ත සල්ලි නැතුව signals ලියාගෙන, ප්‍රතිඵල බලන්න.</p>'}</section>
    <section class="card ln-list">${LESSONS.map((l, i) => `<button type="button" data-ln-go="${i + 1}"><i class="${d.has(l.id) ? 'ok' : ''}">${d.has(l.id) ? '✓' : i + 1}</i><span>${l.t}</span></button>`).join('')}</section>
    <p class="page-footer-note">ඉගෙන ගන්න විතරයි · financial advice නොවෙයි</p>`;
}
export function lessonHtml(n, d = new Set()) {
  const l = LESSONS[n - 1], last = n === LESSONS.length;
  return `<section class="card ln-les"><div class="ln-no"><button type="button" data-ln-go="0">‹ පාඩම් ඔක්කොම</button><span>${n} / ${LESSONS.length}${d.has(l.id) ? ' · ✓' : ''}</span></div>
    <h2>${l.t}</h2>${l.pic ? `<div class="ln-pic">${l.pic}</div>` : ''}${l.p.map(x => `<p>${x}</p>`).join('')}
    ${l.lab ? `<div class="ln-lab" data-ln-lab="${l.lab}">${LAB[l.lab].html()}<div data-ln-out aria-live="polite"></div></div>` : ''}
    <p class="ln-key">💡 ${l.key}</p>${l.links ? `<div class="ln-links">${l.links.map(([r, t]) => `<button type="button" data-route="${r}">${t} ›</button>`).join('')}</div>` : ''}</section>
    <section class="card ln-quiz"><h3>${l.q}</h3>${l.a.map((x, i) => `<button type="button" data-ln-ans="${i}">${x}</button>`).join('')}<p data-ln-why aria-live="polite"></p></section>
    <div class="ln-nav"><button type="button" ${n === 1 ? 'disabled' : ''} data-ln-go="${n - 1}">‹ කලින්</button><button type="button" class="ln-btn" data-ln-go="${last ? 0 : n + 1}">${last ? 'ඉවරයි' : 'ඊළඟ ›'}</button></div>`;
}

let onPop = null;
export function mountLearn(root, header, onRoute) {
  done ??= load();
  let n = 0;
  const lab = () => {
    const el = root.querySelector('[data-ln-lab]');
    if (!el) return;
    const v = {};
    el.querySelectorAll('[data-ln-in]').forEach(i => { v[i.dataset.lnIn] = +i.value; el.querySelector(`[data-ln-val="${i.dataset.lnIn}"]`).textContent = i.value + i.dataset.unit; });
    el.querySelector('[data-ln-out]').innerHTML = LAB[el.dataset.lnLab].out(v);
  };
  const paint = () => { n = lessonOf(location.hash); root.innerHTML = `${header()}<div class="ln" data-ln>${n ? lessonHtml(n, done) : listHtml(done)}</div>`; bind(); lab(); };
  const go = to => { history.pushState(null, '', to ? `#learn?l=${to}` : '#learn'); paint(); window.scrollTo({ top: 0, behavior: 'instant' }); };
  const bind = () => {
    onRoute(root);
    const el = root.querySelector('[data-ln]');
    el.oninput = lab;
    el.onclick = e => {
      const g = e.target.closest('[data-ln-go]'), a = e.target.closest('[data-ln-ans]');
      if (g) { go(+g.dataset.lnGo); return; }
      if (!a || !n) return;
      const l = LESSONS[n - 1], ok = +a.dataset.lnAns === l.r, why = el.querySelector('[data-ln-why]');
      el.querySelectorAll('[data-ln-ans]').forEach(b => { b.classList.remove('bad'); if (ok) b.disabled = true; });
      a.classList.add(ok ? 'good' : 'bad');
      why.innerHTML = ok ? `✅ හරි! ${l.why}` : '❌ වැරදියි. පාඩම ආයෙ බලලා උත්තරයක් දෙන්න.';
      if (ok) markDone(l.id);
    };
  };
  if (onPop) window.removeEventListener('popstate', onPop);
  onPop = () => { if (/^#\/?learn(\?|$)/.test(location.hash) && root.querySelector('[data-ln]')) paint(); };      // the phone's Back button goes from a lesson to the list
  window.addEventListener('popstate', onPop);
  paint();
}

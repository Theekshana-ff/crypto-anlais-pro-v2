// The second row under every chart: 📤 photo, 🔊 listen, 📏 how far today went.
import { formatPrice as f, getCoinByPair } from './coins.js';
import { extra, plain, sized } from './chartdata.js';
import { dayRange, dayStart } from './range.js';
import { send } from './shot.js';
import { hush, sayings, speak } from './voice.js';

let on = false; try { on = localStorage.getItem('ca_range') === '1'; } catch (_) { /* private mode */ }
let again = () => {}; export const onRange = go => { again = go; };
const btn = (k, s, x = '') => `<button type="button" class="id-btn" data-ct="${k}"${x}>${s}</button>`;
export const rangeButton = () => btn('day', `📏 අද දුර <b>${on ? 'ON' : 'OFF'}</b>`, ` aria-pressed="${on}"`);
export function dayOf(g, ready) {
  const m = g.mul || 1, now = Date.now(), c = getCoinByPair(g.pair), d = extra(g.pair, '1D', ready, dayStart(now) - 864e5).k, q = extra(g.pair, '15m', ready, now - 18e5).k;
  return q ? dayRange(sized(d, m), [...sized(q, m), ...(g.k || []).slice(-300).map(plain)], c.live ? c.price * m : null, now) : null;
}

export function rangeHtml(r) {
  if (!r) return '<div class="id-short"><p>📏 දවසේ candles තාම ආවේ නැහැ.</p></div>';
  const p = Math.round(r.used * 100), pc = v => `${(v * 100).toFixed(1)}%`;
  return `<div class="id-short ct-day"><p><b>📏 අද ${p}%ක් ගිහින්</b> <span class="wy-t">5:30 AM ඉඳන්</span></p><div class="ct-bar" role="img" aria-label="${p}%"><i style="width:${Math.min(100, p)}%"${p >= 100 ? ' class="full"' : ''}></i></div><p>සාමාන්‍ය දවසක දුර <b>${pc(r.usual)}</b> · අද <b>${pc(r.far)}</b> (${f(r.lo)} – ${f(r.hi)})</p>${r.up ? `<p>අදත් සාමාන්‍ය දවසක් නම්: උඩට ගියොත් <b>${f(r.up)}</b> වෙනකම්, පහළට ගියොත් <b>${f(r.down)}</b> වෙනකම්.</p>` : '<p>සාමාන්‍ය දවසකට වඩා දැනටමත් ගිහින්.</p>'}<small>100% වුණා කියලා නවතින්නේ නැහැ: පරණ test එකේ 80–120% ගිය වෙලාවල් වලින් 61%ක් ඒ දවසේම තව දිගට ගියා (coins 20, අවුරුදු 4). Entry එක 4H card එකෙන්.</small></div>`;
}
let live = null;      // the chart that is being read aloud: { id, html, b, out }; a page that is built again takes it over
const rest = () => { const l = live; live = null; if (l) { l.b.setAttribute('aria-pressed', 'false'); l.b.textContent = '🔊 අහන්න'; } };
const show = () => { live.b.setAttribute('aria-pressed', 'true'); live.b.textContent = '⏹ නවත්තන්න'; live.out.innerHTML = live.html; };
const note = s => (s ? `<div class="id-short"><p>${s}</p></div>` : '');
// box: the chart. get: () => ({ pair, tf, k, mul }). reading: () => the idea of this chart or null. photo: the page's own way to save a picture
export function toolsFor(host, box, get, { photo = null, reading = null, title = '' } = {}) {
  const old = get ? null : host.querySelector('.id-row'), row = old || document.createElement('div'), out = document.createElement('div'), far = document.createElement('div'); if (!old) row.className = 'id-row ct-row'; out.setAttribute('role', 'status');
  row.insertAdjacentHTML('beforeend', btn('photo', '📤 Photo') + (reading ? btn('say', '🔊 අහන්න', ' aria-pressed="false"') : '') + (get ? rangeButton() : '')); host.append(row, out, far);
  const say = s => { out.innerHTML = note(s); }, b = row.querySelector('[data-ct=say]'), id = () => { const g = get?.(); return `${location.hash.split('?')[0]}|${g?.pair}|${g?.tf}`; }; let busy = false, shown = '';
  if (b && live?.id === id()) { Object.assign(live, { b, out }); show(); }
  const talk = (me, tries = 0) => {
    const g = get(), r = g?.k && reading(() => { if (tries < 3 && live === me) talk(me, tries + 1); });
    if (!r) { if (tries >= 3 || !g?.k) { rest(); say('Live candles ආවම ආයේ ඔබන්න.'); } else { me.html = note('අදහස හදනවා…'); show(); setTimeout(() => { if (live === me && !me.on) { rest(); say('Live candles ආවම ආයේ ඔබන්න.'); } }, 9000); } return; }
    if (me.on) return; me.on = true;
    speak(si => sayings(r, g, dayOf(g), si), () => { if (live === me) rest(); }).then(q => {
      if (!q) { rest(); say('මේ browser එකට කතා කරන්න බැහැ. Chrome එකෙන් බලන්න.'); return; }
      if (live === me) { me.html = note(`${q.text.join(' ')}${q.si ? '' : '<br><small>මේ phone එකේ සිංහල voice එකක් හම්බුණේ නැහැ, ඒ නිසා English. Android නම්: Settings → Text-to-speech → Google → Install voice data → සිංහල.</small>'}`); show(); }
    });
  };
  row.addEventListener('click', async e => {
    const k = e.target.closest('[data-ct]')?.dataset.ct;
    if (k === 'photo') { if (photo) return photo(); if (busy) return; busy = true; const s = await send(box, { ...(get?.() || {}), ...(get ? {} : { title }) }); busy = false; say(s); }
    if (k === 'say') { const mine = live?.b === b; rest(); hush(); if (mine) say(''); else { live = { id: id(), html: '', b, out }; show(); talk(live); } }
  });
  return { read: (g, ready) => { const h = on && g?.pair ? rangeHtml(dayOf(g, ready)) : ''; if (h !== shown) far.innerHTML = shown = h; } };
}
if (typeof document !== 'undefined') document.addEventListener?.('click', e => {
  if (!e.target.closest?.('[data-ct=day]')) return;
  on = !on; try { localStorage.setItem('ca_range', on ? '1' : '0'); } catch (_) { /* private mode */ }
  document.querySelectorAll('[data-ct=day]').forEach(b => { b.setAttribute('aria-pressed', on); b.querySelector('b').textContent = on ? 'ON' : 'OFF'; });
  again();
});

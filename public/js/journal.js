import { summarizeLog } from './forecastlog.js';
const KEY = 'ca_journal_v1';
const $ = (id) => document.getElementById(id);
let trades = [];
try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) trades = v.filter((t) => t && typeof t === 'object'); } catch (_) {}

// The day on this device's calendar (UTC would still say yesterday before 05:30 in Sri Lanka)
const localDay = (d = new Date()) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');

// R multiple after round-trip cost (% of entry price)
function rMultiple(t) {
  const move = t.side === 'LONG' ? t.exit - t.entry : t.entry - t.exit;
  return (move - t.entry * t.cost / 100) / Math.abs(t.entry - t.sl);
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(trades)); }
  catch (_) { $('err').textContent = 'Save වුණේ නැහැ (browser storage).'; }
  render();
}

function render() {
  const rs = trades.map(rMultiple);
  const total = rs.reduce((a, b) => a + b, 0);
  $('stats').textContent = rs.length
    ? `Trades ${rs.length} · Win ${Math.round(100 * rs.filter((r) => r > 0).length / rs.length)}% · Total ${total.toFixed(2)}R · Avg ${(total / rs.length).toFixed(2)}R`
    : 'තාම trades නැහැ.';
  $('list').replaceChildren(...trades.map((t, i) => {
    const row = document.createElement('div');
    row.className = 'row';
    const text = document.createElement('span');
    text.textContent = `${t.date} ${t.pair} ${t.side} ${rs[i].toFixed(2)}R ${t.note}`;
    const del = document.createElement('button');
    del.textContent = '✕';
    del.onclick = () => { if (del.dataset.ok) { trades.splice(i, 1); save(); } else { del.dataset.ok = '1'; del.textContent = 'Delete?'; } };
    row.append(text, del);
    return row;
  }));
}

$('f').onsubmit = (e) => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  const t = { date: localDay(), pair: d.pair.trim().toUpperCase(), side: d.side, entry: +d.entry, sl: +d.sl, exit: +d.exit, cost: +d.cost || 0, note: d.note.trim() };
  const err = !t.pair ? 'Coin එක දාන්න.'
    : !(t.entry > 0 && t.sl > 0 && t.exit > 0) ? 'Entry, Stop Loss සහ Exit 0 ට වැඩි අගයන් වෙන්න ඕන.'
      : !(t.side === 'LONG' ? t.sl < t.entry : t.sl > t.entry) ? 'Stop Loss එක වැරදි පැත්තේ (LONG: entry ට යටින්, SHORT: උඩින්).' : '';
  $('err').textContent = err;
  if (err) return;
  trades.unshift(t);
  e.target.reset();
  save();
};

$('csv').onclick = () => {
  const cell = (v) => `"${String(v).replace(/^(?=[=+\-@\t\r])(?![+-]?\d+(\.\d+)?$)/, "'").replace(/"/g, '""')}"`;
  const cols = ['date', 'pair', 'side', 'entry', 'sl', 'exit', 'cost', 'note'];
  const csv = [[...cols, 'R'], ...trades.map((t) => [...cols.map((c) => t[c]), rMultiple(t).toFixed(2)])].map((r) => r.map(cell).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'journal.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
render();

// Live record of the forecasts the app made in this browser (read only)
let log = [];
try { const v = JSON.parse(localStorage.getItem('ca_fc_log_v1')); if (Array.isArray(v)) log = v; } catch (_) {}
const keys = [...new Set(log.map((e) => `${e.pair}|${e.tf}`))].sort();
const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
$('record').replaceChildren(...(keys.length ? keys : ['']).map((k) => {
  const row = document.createElement('div');
  row.className = 'row';
  if (!k) { row.textContent = 'තාම forecast record නැහැ.'; return row; }
  const [pair, tf] = k.split('|');
  const s = summarizeLog(log, pair, tf);
  row.textContent = `${pair} ${tf}: දිශාව ${pct(s.hitRate)} (n=${s.resolved}) · TP1 ${pct(s.planWinRate)} (n=${s.planResolved}) · open ${s.open}${s.resolved < 20 ? ' · samples මදි' : ''}`;
  return row;
}));

// Shared date/time helper (kept separate to avoid a pages.js <-> theories.js circular import)
export function formatHeaderDateTime() {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleString('en-US', { month: 'short' });
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${mon} · ${hh}:${mm}`;
}

// ICT London / New York kill zones follow New York time, so they move 1h earlier (UTC) during US daylight saving.
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' });
export function killZoneList(d = new Date()) {
  const s = ((d.getUTCHours() - Number(NY.format(d)) + 24) % 24) === 4 ? -1 : 0;
  return [['Asia', 0, 5], ['London', 7 + s, 10 + s], ['NY', 12 + s, 15 + s]];
}
export function kzLabel(a, b, offset = 0) {
  const t = (x) => { const v = (x + offset + 24) % 24; return `${String(Math.floor(v)).padStart(2, '0')}:${v % 1 ? '30' : '00'}`; };
  return `${t(a)} – ${t(b)}`;
}

// Shared date/time helper (kept separate to avoid a pages.js <-> theories.js circular import)
export function formatHeaderDateTime() {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleString('en-US', { month: 'short' });
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${mon} · ${hh}:${mm}`;
}

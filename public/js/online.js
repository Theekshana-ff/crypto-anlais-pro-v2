// Online visitors badge: anonymous heartbeat every 30s, shows only the count.
const HEARTBEAT_MS = 30 * 1000;
const STORAGE_KEY = 'cryptoanlais_visitor_id';

let visitorId = '';
let lastCount = null;
let timer = null;

function makeId() {
  const bytes = new Uint8Array(12);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function getVisitorId() {
  if (visitorId) return visitorId;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && /^[a-z0-9]{8,40}$/.test(saved)) { visitorId = saved; return visitorId; }
  } catch (_) {}
  visitorId = makeId();
  try { localStorage.setItem(STORAGE_KEY, visitorId); } catch (_) {}
  return visitorId;
}

export function onlineBadgeHtml() {
  const hasCount = Number.isFinite(lastCount);
  return `<span class="online-badge${hasCount ? '' : ' is-pending'}" data-online-badge="1" title="Online now" aria-live="polite"><span class="online-dot"></span><span data-online-count="1">${hasCount ? lastCount : '–'}</span> online</span>`;
}

function paint() {
  document.querySelectorAll('[data-online-badge="1"]').forEach(el => {
    el.classList.toggle('is-pending', !Number.isFinite(lastCount));
    const c = el.querySelector('[data-online-count="1"]');
    if (c) c.textContent = Number.isFinite(lastCount) ? String(lastCount) : '–';
  });
}

async function ping() {
  try {
    const res = await fetch(`/api/online?id=${getVisitorId()}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) return;
    const data = await res.json();
    if (data && data.ok && Number.isFinite(data.online)) {
      lastCount = data.online;
      paint();
    }
  } catch (_) {}
}

export function startOnlineCounter() {
  if (timer) return;
  ping();
  timer = setInterval(() => { if (!document.hidden) ping(); }, HEARTBEAT_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });
  // Repaint after the app re-renders the header.
  new MutationObserver(() => {
    const el = document.querySelector('[data-online-count="1"]');
    if (el && Number.isFinite(lastCount) && el.textContent !== String(lastCount)) paint();
  }).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
}

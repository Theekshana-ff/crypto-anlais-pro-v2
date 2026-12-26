// US macro events (UTC). Update this list when it runs out. Check dates at federalreserve.gov and bls.gov.
export const EVENTS = [
  ['FOMC', '2026-12-09T19:00Z'], ['US CPI', '2026-12-10T13:30Z'], ['US CPI', '2027-01-13T13:30Z'],
  ['US CPI', '2027-02-11T13:30Z'], ['US CPI', '2027-03-10T13:30Z'], ['US CPI', '2027-04-13T12:30Z'],
  ['FOMC', '2027-01-27T19:00Z'], ['FOMC', '2027-03-17T18:00Z'], ['FOMC', '2027-04-28T18:00Z'],
  ['FOMC', '2027-06-09T18:00Z'], ['FOMC', '2027-07-28T18:00Z'], ['FOMC', '2027-09-15T18:00Z']
];
const HOUR = 3600000;

// Warns from 24 h before an event until 2 h after it. CPI dates are listed only up to April 2027.
export function eventWarning(now = Date.now()) {
  const hit = EVENTS.find(([, at]) => Date.parse(at) - now <= 24 * HOUR && now - Date.parse(at) <= 2 * HOUR);
  if (hit) return `⚠ ${hit[0]} ළඟයි (${new Date(hit[1]).toLocaleString('en-GB')}). මිල හදිසියේ වෙනස් වෙන්න පුළුවන්.`;
  const lastCpi = Math.max(...EVENTS.filter((e) => e[0] === 'US CPI').map((e) => Date.parse(e[1])));
  return now > lastCpi ? 'ℹ News list එකේ CPI දින ඉවරයි. events.js update කරන්න.' : '';
}

// True when a signal should be held back: from 12 h before a listed event until 2 h after it.
// Returns { name, at } or null. (eventWarning above is the softer 24 h notice shown on the card.)
export function eventNear(now = Date.now()) {
  const hit = EVENTS.find(([, at]) => Date.parse(at) - now <= 12 * HOUR && now - Date.parse(at) <= 2 * HOUR);
  return hit ? { name: hit[0], at: hit[1] } : null;
}

// The nearest listed event from 24 h before until 2 h after it, or null. The AI plan request carries it so the server can cap the grade.
export function nextEvent(now = Date.now()) {
  const hit = EVENTS.find(([, at]) => Date.parse(at) - now <= 24 * HOUR && now - Date.parse(at) <= 2 * HOUR);
  return hit ? { name: hit[0], at: hit[1] } : null;
}

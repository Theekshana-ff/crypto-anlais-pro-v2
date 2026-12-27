// The US economy in monthly steps: inflation (CPI), interest rate, jobs. FRED's public files (St. Louis Fed); the rate also from the New York Fed.
const FRED = 'https://fred.stlouisfed.org/graph/fredgraph.csv', NYFED = 'https://markets.newyorkfed.org/api/rates/unsecured/effr/last/500.json';

// "2026-11-01,336.04" lines -> [["2026-11", 336.04]]; a month that was never published stays null
function csv(text) {
  return String(text || '').split(/\r?\n/).slice(1).flatMap((l) => { const m = /^(\d{4}-\d\d-\d\d),(.*)$/.exec(l.trim()); return m ? [[m[1], m[2] !== '' && Number.isFinite(Number(m[2])) ? Number(m[2]) : null]] : []; });
}
const back = (ym, n) => { const [y, m] = ym.split('-').map(Number), q = y * 12 + m - 1 - n; return `${Math.floor(q / 12)}-${String(q % 12 + 1).padStart(2, '0')}`; };
const byMonth = (rows) => new Map(rows.filter((x) => x[1] != null).map(([d, v]) => [d.slice(0, 7), v]));      // days: the last one of the month stays

function build({ cpi, jobs, un, hi, lo, ecb, y10, ny }) {
  let up = hi, dn = lo;
  if (!up.length && ny.length) { up = ny.map((x) => [x[0], x[2]]); dn = ny.map((x) => [x[0], x[1]]); }
  if (!cpi.length && !up.length) return null;
  const C = byMonth(cpi), J = byMonth(jobs), U = byMonth(un), R = byMonth(up), last = [...C.keys(), ...J.keys(), ...U.keys(), ...R.keys()].sort().at(-1);
  const months = Array.from({ length: 36 }, (_, i) => back(last, 35 - i)).map((m) => {
    const a = C.get(m), b = C.get(back(m, 12)), j = J.get(m), k = J.get(back(m, 1));
    return { m, cpi: a && b ? Math.round((a / b - 1) * 1000) / 10 : null, jobs: j != null && k != null ? Math.round(j - k) : null, un: U.get(m) ?? null, rate: R.get(m) ?? null };
  });
  const moves = up.filter((x) => x[1] != null).flatMap((x, i, l) => (i && x[1] !== l[i - 1][1] ? [{ d: x[0], by: Math.round((x[1] - l[i - 1][1]) * 100) / 100 }] : []));
  const end = (l) => l.findLast((x) => x[1] != null) || null, ten = y10.filter((x) => x[1] != null);
  return { months, rate: end(up) && { lo: end(dn)?.[1] ?? null, hi: end(up)[1] }, moves: moves.slice(-4), ecb: end(ecb)?.[1] ?? null, y10: ten.length ? { now: ten.at(-1)[1], was: (ten.at(-23) || ten[0])[1] } : null };
}

// text(url) -> string or null, never throws
async function macro(text, now = Date.now()) {
  const from = `${new Date(now).getUTCFullYear() - 5}-01-01`, near = `${new Date(now).getUTCFullYear() - 1}-01-01`;
  const one = (id, d = from) => text(`${FRED}?id=${id}&cosd=${d}`).then(csv);
  const [cpi, jobs, un, hi, lo, ecb, y10, ny] = await Promise.all([
    one('CPIAUCNS'), one('PAYEMS'), one('UNRATE'), one('DFEDTARU'), one('DFEDTARL'), one('ECBDFR', near), one('DGS10', near),
    text(NYFED).then((t) => { try { return JSON.parse(t).refRates.map((x) => [x.effectiveDate, x.targetRateFrom, x.targetRateTo]).reverse(); } catch (_) { return []; } })
  ]);
  return build({ cpi, jobs, un, hi, lo, ecb, y10, ny });
}
module.exports = { macro, csv, build };

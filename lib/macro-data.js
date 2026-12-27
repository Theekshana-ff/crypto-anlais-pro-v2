// The US economy in monthly steps: inflation (CPI), interest rate, jobs. BLS, then FRED (St. Louis Fed); the rate from FRED or the New York Fed.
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

// The Bureau of Labor Statistics itself: three series in one question, newest first -> rows like csv()
const BLS = 'https://api.bls.gov/publicAPI/v1/timeseries/data/', IDS = { cpi: 'CUUR0000SA0', jobs: 'CES0000000001', un: 'LNS14000000' };
function bls(text) {
  let list = [];
  try { list = JSON.parse(text).Results.series; } catch (_) { /* refused or over its daily limit */ }
  const of = (id) => ((Array.isArray(list) ? list : []).find((x) => x.seriesID === id)?.data || []).filter((x) => /^M(0[1-9]|1[0-2])$/.test(x.period)).map((x) => [`${x.year}-${x.period.slice(1)}-01`, Number.isFinite(Number(x.value)) && x.value !== '' ? Number(x.value) : null]).reverse();
  return { cpi: of(IDS.cpi), jobs: of(IDS.jobs), un: of(IDS.un) };
}
const over = (old, now) => [...new Map([...(old || []), ...now.filter((x) => x[1] != null)].map((x) => [x[0], x])).values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));

// text(url, body) -> string or null, never throws. `saved`: the copy that ships with the site; live values replace it month by month.
async function macro(text, now = Date.now(), saved = null) {
  const year = new Date(now).getUTCFullYear(), from = `${year - 5}-01-01`, near = `${year - 1}-01-01`;
  const one = (id, d = from) => text(`${FRED}?id=${id}&cosd=${d}`).then(csv);
  const [b, hi, lo, ecb, y10, ny] = await Promise.all([
    text(BLS, { seriesid: Object.values(IDS), startyear: String(year - 4), endyear: String(year) }).then(bls), one('DFEDTARU'), one('DFEDTARL'), one('ECBDFR', near), one('DGS10', near),
    text(NYFED).then((t) => { try { return JSON.parse(t).refRates.map((x) => [x.effectiveDate, x.targetRateFrom, x.targetRateTo]).reverse(); } catch (_) { return []; } })
  ]);
  const [cpi, jobs, un] = await Promise.all([['cpi', 'CPIAUCNS'], ['jobs', 'PAYEMS'], ['un', 'UNRATE']].map(([k, id]) => (b[k].length ? b[k] : one(id))));
  const up = hi.length ? hi : ny.map((x) => [x[0], x[2]]), dn = lo.length ? lo : ny.map((x) => [x[0], x[1]]);
  const d = build({ cpi: over(saved?.cpi, cpi), jobs: over(saved?.jobs, jobs), un: over(saved?.un, un), hi: over(saved?.hi, up), lo: over(saved?.lo, dn), ecb, y10, ny: [] });
  // which part is only the saved copy, and from when
  if (d) d.saved = saved && (!cpi.length || !jobs.length || !un.length || !up.length) ? saved.at : null;
  return d;
}
module.exports = { macro, csv, bls, build };

// v2.34 "One verdict": reconciles the independent engines on the Multi-Timeframe page (pure logic, no DOM).
//
// The page has several engines that each answer "which way?" on their own:
//   - Final MTF bias (summary)          - SMC / ICT / Fibonacci plan per timeframe (planSets)
//   - Smart Entry (staged)              - Forecast (next 6 candles)
// Before v2.34 each card spoke alone, so the page could say "Bullish, Risk Low, Counter trend: None" while the
// method table said "Methods disagree" and the Forecast said "WAIT, 50% / 50%". This module compares them and
// produces ONE verdict plus the list of reasons. It never invents data: it only counts what the engines already say.
import { tfMinutes } from './mtf.js';

const PLAN_IDS = ['smc', 'ict', 'fib'];
const wantOf = (dir) => (dir === 'Bullish' ? 'LONG' : (dir === 'Bearish' ? 'SHORT' : null));

// Direction counts of the valid SMC / ICT / Fibonacci plans on ONE timeframe.
export function planVotesOn(planSets, tf) {
  const out = { long: 0, short: 0, total: 0, labels: [] };
  if (!planSets) return out;
  for (const id of PLAN_IDS) {
    const set = planSets[id];
    const p = set && Array.isArray(set.plans) ? set.plans.find(x => x.tf === tf) : null;
    if (!p || !p.ok) continue;
    out.total++;
    if (p.direction === 'LONG') out.long++; else if (p.direction === 'SHORT') out.short++;
    out.labels.push({ id, dir: p.direction });
  }
  return out;
}

const upper = (tf) => String(tf).toUpperCase();
const list = (arr) => arr.map(upper).join(' · ');

export function buildConsensus({ summary, planSets, staged, forecast, focusTf }) {
  const bias = summary && summary.reliable && !summary.conflict && (summary.direction === 'Bullish' || summary.direction === 'Bearish') ? summary.direction : null;
  const want = wantOf(bias);
  const issues = [];   // { level: 'hard' | 'soft', text }
  const counterTfs = [], splitTfs = [];
  const perTf = [];

  // 1) Method plans per timeframe against the bias
  const tfs = planSets && planSets.smc && Array.isArray(planSets.smc.plans) ? planSets.smc.plans.map(p => p.tf) : [];
  tfs.sort((a, b) => tfMinutes(a) - tfMinutes(b));
  for (const tf of tfs) {
    const v = planVotesOn(planSets, tf);
    if (v.total < 2) { perTf.push({ tf, ...v, state: 'few' }); continue; }
    let state = 'agree';
    if (want) {
      const withB = want === 'LONG' ? v.long : v.short;
      const against = v.total - withB;
      if (against > withB) state = 'against';
      else if (against > 0) state = 'split';
    } else if (v.long > 0 && v.short > 0) state = 'split';
    perTf.push({ tf, ...v, state });
    if (state === 'against') counterTfs.push(tf);
    else if (state === 'split') splitTfs.push(tf);
  }
  const focus = perTf.find(x => x.tf === focusTf) || null;
  if (focus && (focus.state === 'against' || focus.state === 'split')) {
    const sideTxt = `${focus.long} long · ${focus.short} short`;
    if (want) issues.push({ level: focus.state === 'against' ? 'hard' : 'soft', text: `${upper(focusTf)} method plans (SMC / ICT / Fibonacci): ${sideTxt}. ${focus.state === 'against' ? 'Most of them point against the bias.' : 'They are not all with the bias.'}` });
    else issues.push({ level: 'soft', text: `${upper(focusTf)} method plans disagree: ${sideTxt}.` });
  }

  // 2) Smart Entry vs bias, its own plans and the theory plans
  if (staged && staged.direction) {
    if (want && staged.direction !== want) issues.push({ level: 'hard', text: `Smart Entry says ${staged.direction} but the Final MTF bias is ${bias}.` });
    if (staged.contested && staged.contested.opposite > staged.contested.agree) issues.push({ level: 'hard', text: `Smart Entry ${upper(staged.entryTf)}: ${staged.contested.opposite} of ${staged.contested.total} plans (SMC / ICT / Fibonacci / Forecast) point the other way.` });
    if (staged.theories && staged.theories.opposite > staged.theories.same) issues.push({ level: 'soft', text: `Theory plans on ${upper(staged.entryTf)}: ${staged.theories.same} same way · ${staged.theories.opposite} against.` });
  }

  // 3) Forecast
  if (forecast && forecast.ok && forecast.overall) {
    const lean = forecast.overall.lean;
    if (want) {
      if ((want === 'LONG' && lean === 'Bearish lean') || (want === 'SHORT' && lean === 'Bullish lean')) issues.push({ level: 'hard', text: `Forecast leans ${lean === 'Bearish lean' ? 'down' : 'up'}, against the ${bias} bias.` });
      else if (lean !== 'Bullish lean' && lean !== 'Bearish lean') issues.push({ level: 'soft', text: 'Forecast has no clear direction for the next candles.' });
    }
    const sg = forecast.overall.signal;
    if (sg && sg.action === 'WAIT' && want) issues.push({ level: 'soft', text: 'Forecast signal is WAIT (its gates are not met).' });
  }

  const hard = issues.filter(i => i.level === 'hard');
  const soft = issues.filter(i => i.level === 'soft');
  let state, headline, tone;
  if (!bias) { state = 'wait'; headline = 'No clear bias: wait'; tone = 'amber'; }
  else if (hard.length) { state = 'wait'; headline = `${bias} bias, but the methods disagree: wait`; tone = 'amber'; }
  else if (soft.length) { state = 'caution'; headline = `${bias} bias with warnings: only a small, careful trade`; tone = 'amber'; }
  else { state = 'clear'; headline = `${bias} bias and the methods agree`; tone = bias === 'Bullish' ? 'green' : 'red'; }
  // Smart Entry ENTER is the strictest check. If it says ENTER and nothing above objects, say so.
  const entering = !!(staged && typeof staged.action === 'string' && staged.action.startsWith('ENTER'));
  return { bias, want, state, headline, tone, issues, hard: hard.length, soft: soft.length, counterTfs, splitTfs, perTf, focus, entering };
}

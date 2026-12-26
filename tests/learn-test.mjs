import assert from 'node:assert/strict';
import { LESSONS, breakEven, lessonHtml, lessonOf, leverageText, listHtml, riskText } from '../public/js/learn.js';
import { MENU_ITEMS } from '../public/js/pages.js';
const bad = /NaN|undefined|Infinity|onclick=/;
assert.equal(LESSONS.length, 12); assert.equal(new Set(LESSONS.map(l => l.id)).size, 12);
assert(MENU_ITEMS.some(m => m.id === 'learn'));
LESSONS.forEach((l, i) => {
  assert(l.pic || l.lab, l.id); assert(l.a.length === 3 && l.a[l.r], l.id);
  const h = lessonHtml(i + 1); assert(!bad.test(h), l.id); assert(h.includes(l.q));
});
assert(!bad.test(listHtml())); assert(listHtml(new Set(LESSONS.map(l => l.id))).includes('12 / 12'));
assert.deepEqual(['#learn', '#learn?l=3', '#learn?l=0', '#learn?l=13', '#home?l=2'].map(lessonOf), [0, 3, 0, 0, 0]);
assert.deepEqual([1, 2, 3].map(r => Math.ceil(breakEven(r))), [50, 34, 25]);
assert(riskText({ bal: 1000, risk: 1, sl: 2 }).includes('-10.00 USDT')); assert(riskText({ bal: 1000, risk: 1, sl: 2 }).includes('(90%)'));
for (const bal of [100, 5000]) for (const risk of [.5, 10]) for (const sl of [.5, 10]) assert(!bad.test(riskText({ bal, risk, sl })));
assert(leverageText({ lev: 20 }).includes('4.5%')); for (let lev = 1; lev <= 50; lev++) assert(!bad.test(leverageText({ lev })));
for (const i of [0, 1, 2]) assert(LESSONS.filter(l => l.r === i).length === 4, 'right answers are spread');
assert.equal(LESSONS[1].a[LESSONS[1].r], '4'); assert.equal(LESSONS[9].a[LESSONS[9].r], '5% ක් විතර');
console.log('learn ok');

// ⛶ Full screen: the ways back, what survives when the page is built again, and heights
import assert from 'node:assert/strict';
const cls = () => { const s = new Set(); return { add: (...a) => a.forEach(x => s.add(x)), remove: (...a) => a.forEach(x => s.delete(x)), toggle: (x, v) => (v ?? !s.has(x) ? s.add(x) : s.delete(x)), contains: x => s.has(x) }; };
const el = (q = {}) => { const on = {}; return { classList: cls(), on, isConnected: true, clientHeight: 700, kids: [], addEventListener: (e, f) => { on[e] = f; }, querySelector: s => q[s] || null, closest: () => null, append(...a) { this.kids.push(...a); }, remove() { this.gone = true; }, focus() {}, firstChild: { focus() {} } }; };
const win = {}, doc = {}, steps = [null];
let to = null; globalThis.window = { scrollY: 240, scrollTo: o => { to = o.top; }, addEventListener: (e, f) => { win[e] = f; } }; globalThis.location = { hash: '#rsi' };
globalThis.history = { get state() { return steps.at(-1); }, pushState: s => steps.push(s), replaceState: s => { steps[steps.length - 1] = s; }, back: () => { steps.pop(); win.popstate(); } };
globalThis.requestAnimationFrame = f => f();
globalThis.document = { body: Object.assign(el(), {}), addEventListener: (e, f) => { doc[e] = f; }, getElementById: () => null, createElement: () => { const t = el({ b: { textContent: '' } }); return t; } };
const F = await import('../public/js/fullscreen.js');
const chart = (n = 0) => { const btn = el(), host = el({ '[data-cf]': btn }), box = el(); let draws = 0; F.fullFor({ host, box, redraw: () => { draws++; }, get: () => ({ pair: 'ETHUSDT', tf: '4H' }), buttons: () => '<b></b>', n }); return { btn, host, box, open: () => btn.on.click(), draws: () => draws }; };
const shown = c => c.box.classList.contains('cf-full') && F.isFull(c.box), free = () => !document.body.classList.contains('cf-on') && steps.length === 1;

const a = chart(); assert(!shown(a) && free());
a.open(); assert(shown(a) && document.body.classList.contains('cf-on') && steps.length === 2 && a.draws() === 1); a.open(); assert.equal(steps.length, 2, 'a second tap adds nothing');
F.stop(); assert(!shown(a) && free() && a.draws() === 2);                       // the Back button
a.open(); history.back(); assert(!shown(a) && free());                          // the phone's Back
a.open(); doc.keydown({ key: 'Escape' }); assert(!shown(a) && free());          // Esc
a.open(); const b = chart(), c = chart(1); assert(shown(b) && !shown(c), 'the same chart, built again, stays open; its neighbour does not open'); F.stop(); assert(!shown(b) && free());
b.open(); steps.push(null); location.hash = '#macd'; win.hashchange(); assert(!shown(b) && !document.body.classList.contains('cf-on') && steps.at(-1) === null, 'another page closes it and stays');

// heights: only the chart that is open grows
const canvas = { parentElement: a.box }; location.hash = '#rsi'; steps.length = 1; assert.equal(F.fullHeight(canvas, 220), 220); assert.equal(F.fullHeight(null, 220), 220);
a.open(); assert.equal(F.fullHeight(canvas, 220), 694); a.box.clientHeight = 90; assert.equal(F.fullHeight(canvas, 220), 160); F.stop();
let calls = 0; const done = F.onBack(() => { calls++; }); history.back(); assert.equal(calls, 1); done(); assert(calls === 1 && steps.length === 1);
const kit = await import('../public/js/m5kit.js'); assert.equal(kit.tall(330), 330); kit.setMore(200, 700); assert.equal(kit.tall(330), 530); kit.setMore(-900, 300); assert.equal(kit.tall(330), 300); kit.setMore(0); assert.equal(kit.tall(330), 330);
await new Promise(r => setTimeout(r, 120)); assert.equal(to, 240, 'the page is where it was');
console.log('fullscreen ok');

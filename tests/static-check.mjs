// Static guard (no browser needed): catches the class of bug where a module calls a function
// that is never defined or imported (e.g. the old `loadTrust` crash that broke the Scanner page).
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/js');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
const src = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));


// Blank out comments, strings, regex literals and the static text of template literals so only code remains.
function stripNonCode(code) {
  let out = ''; let i = 0; const n = code.length; const stack = []; // stack of template-expression brace depths
  let prevSig = '';
  while (i < n) {
    const ch = code[i], nx = code[i + 1];
    if (ch === '/' && nx === '/') { while (i < n && code[i] !== '\n') i++; continue; }
    if (ch === '/' && nx === '*') { i += 2; while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++; i += 2; continue; }
    if (ch === '"' || ch === "'") { const q = ch; i++; while (i < n && code[i] !== q) { if (code[i] === '\\') i++; i++; } i++; out += '""'; prevSig = '"'; continue; }
    if (ch === '`') {
      i++;
      while (i < n && code[i] !== '`') {
        if (code[i] === '\\') { i += 2; continue; }
        if (code[i] === '$' && code[i + 1] === '{') { stack.push(1); i += 2; out += ' ( '; break; }
        i++;
      }
      if (code[i] === '`') { i++; out += '""'; prevSig = '"'; }
      continue;
    }
    if (stack.length) {
      if (ch === '{') stack[stack.length - 1]++;
      else if (ch === '}') {
        stack[stack.length - 1]--;
        if (stack[stack.length - 1] === 0) {
          stack.pop(); out += ' ) '; i++;
          // resume template text
          while (i < n && code[i] !== '`') {
            if (code[i] === '\\') { i += 2; continue; }
            if (code[i] === '$' && code[i + 1] === '{') { stack.push(1); i += 2; out += ' ( '; break; }
            i++;
          }
          if (code[i] === '`') { i++; out += '""'; prevSig = '"'; }
          continue;
        }
      }
    }
    if (ch === '/' && /[(,=:\[!&|?{};]|^$/.test(prevSig) ) {
      let j = i + 1, inClass = false;
      while (j < n && code[j] !== '\n') { if (code[j] === '\\') { j += 2; continue; } if (code[j] === '[') inClass = true; else if (code[j] === ']') inClass = false; else if (code[j] === '/' && !inClass) break; j++; }
      if (code[j] === '/') { i = j + 1; while (/[a-z]/.test(code[i] || '')) i++; out += '0'; prevSig = '0'; continue; }
    }
    out += ch; if (!/\s/.test(ch)) prevSig = ch; i++;
  }
  return out;
}

// 1) every named import must exist as an export of the target module
const exportsOf = {};
for (const f of files) {
  const set = new Set();
  for (const m of src[f].matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class|var)\s+([A-Za-z0-9_$]+)/g)) set.add(m[1]);
  for (const m of src[f].matchAll(/export\s*\{([^}]+)\}/g)) m[1].split(',').forEach((x) => { const p = x.trim().split(/\s+as\s+/); if (p[0]) set.add((p[1] || p[0]).trim()); });
  exportsOf[f] = set;
}
for (const f of files) {
  for (const m of src[f].matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]\.\/([^'"?]+)['"]/g)) {
    assert.ok(exportsOf[m[2]], `${f} imports missing module ${m[2]}`);
    for (const n of m[1].split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
      assert.ok(exportsOf[m[2]].has(n), `${f} imports "${n}" which ${m[2]} does not export`);
    }
  }
}

// 2) every plain function call (name(...)) must be declared, imported or a known global
const GLOBALS = new Set(('if for while switch catch function return typeof new await async super import require ' +
  'Number String Boolean Array Object Math Date JSON Promise Map Set WeakMap Symbol Error RegExp parseInt parseFloat isNaN isFinite ' +
  'fetch setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame encodeURIComponent decodeURIComponent ' +
  'WebSocket AbortController URL URLSearchParams File Blob FormData Notification Image Intl TextEncoder structuredClone queueMicrotask alert confirm prompt ' +
  'AudioContext Float64Array Float32Array Uint8Array Int32Array ResizeObserver IntersectionObserver MutationObserver CustomEvent Event ' +
  'getComputedStyle matchMedia devicePixelRatio').split(/\s+/));
for (const f of files) {
  const s = stripNonCode(src[f]);
  const declared = new Set();
  for (const m of s.matchAll(/(?:function\*?|class)\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
  for (const m of s.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
  for (const m of s.matchAll(/\b(?:const|let|var)\s*[\{\[]([\s\S]*?)[\}\]]\s*=(?!=)/g)) m[1].split(',').forEach((x) => { const left = x.split('=')[0]; const n = left.split(':').pop().trim().replace(/^\.\.\./, ''); if (/^[A-Za-z_$][\w$]*$/.test(n)) declared.add(n); });
  for (const m of s.matchAll(/,\s*([A-Za-z_$][\w$]*)\s*=\s*(?=(?:async\s*)?(?:\([^()]*\)|[\w$]+)\s*=>)/g)) declared.add(m[1]);      // const a = 1, f = x => ...
  for (const m of s.matchAll(/import\s*\{([^}]+)\}/g)) m[1].split(',').forEach((x) => { const p = x.trim().split(/\s+as\s+/); declared.add((p[1] || p[0]).trim()); });
  for (const m of s.matchAll(/\(([^()]*)\)\s*=>/g)) m[1].split(',').forEach((x) => declared.add(x.split('=')[0].replace(/[{}\[\]\.\s]/g, '')));
  for (const m of s.matchAll(/\b([A-Za-z_$][\w$]*)\s*=>/g)) declared.add(m[1]);
  for (const m of s.matchAll(/function\*?\s*[A-Za-z_$]*\s*\(([^)]*)\)/g)) m[1].split(',').forEach((x) => declared.add(x.split('=')[0].replace(/[{}\[\]\.\s]/g, '')));
  for (const m of s.matchAll(/catch\s*\(([^)]*)\)/g)) declared.add(m[1].trim());
  // object-method shorthand: name(args) {   and destructured params
  for (const m of s.matchAll(/^\s*(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/gm)) declared.add(m[1]);
  for (const m of s.matchAll(/\(\{([^}]*)\}/g)) m[1].split(',').forEach((x) => declared.add(x.split(':').pop().split('=')[0].trim()));
  const missing = new Set();
  for (const m of s.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)) {
    const n = m[1];
    if (!declared.has(n) && !GLOBALS.has(n)) missing.add(n);
  }
  // spread of a name that is not there (`...NAME`) stops the whole page as well
  for (const m of s.matchAll(/\.\.\.([A-Z][A-Z0-9_]{2,})\b/g)) if (!declared.has(m[1])) missing.add(m[1]);
  assert.strictEqual([...missing].join(','), '', `${f}: calls undefined function(s): ${[...missing].join(', ')}`);
}
console.log('STATIC CHECK PASSED (imports/exports + undefined calls)');

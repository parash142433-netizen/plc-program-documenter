// revise_exact.js - apply a revision to an HTML document where every edit must land exactly once.
// Usage: node revise_exact.js <document.html> <ops.js> [--dry-run]
//
// <ops.js> exports { rep, slice, annotate, annotateSkip }:
//   rep:      [[oldText, newText], ...]          each oldText must occur exactly once
//   slice:    [[startMarker, endMarker, newText]] replaces from startMarker up to (not including) endMarker
//   annotate: { VW38: '10 s', VD64: '2.0', ... }  turns <code>VW38</code> into <code>VW38</code> = 10 s,
//             except where the address is already followed by "=", "×" or "÷" (formulas, explicit values)
// Nothing is written if any edit fails to match, so a half-applied revision never reaches the file.
// Run explicit replacements before annotation; to keep annotation out of a phrase, write "= value" yourself.
// plc-program-documenter (MIT License)
const fs = require('fs');
const path = require('path');
const [file, opsFile] = process.argv.slice(2);
const dry = process.argv.includes('--dry-run');
if (!file || !opsFile) { console.log('usage: node revise_exact.js <document.html> <ops.js> [--dry-run]'); process.exit(2); }
const ops = require(path.resolve(opsFile));
let h = fs.readFileSync(file, 'utf8');
const problems = [];
for (const [oldS, newS] of ops.rep || []) {
  const n = h.split(oldS).length - 1;
  if (n !== 1) problems.push(`rep matched ${n}x: ${oldS.slice(0, 100)}`);
  else h = h.replace(oldS, () => newS);
}
for (const [a, b, newS] of ops.slice || []) {
  const i = h.indexOf(a), j = i < 0 ? -1 : h.indexOf(b, i + a.length);
  if (i < 0 || j < 0) problems.push(`slice markers not found: ${a.slice(0, 60)} ... ${b.slice(0, 40)}`);
  else h = h.slice(0, i) + newS + h.slice(j);
}
let annotated = 0;
if (ops.annotate) {
  h = h.replace(/<code>([A-Z]{1,3}\d+(?:\.\d)?)<\/code>(?!\s*(?:=|×|÷))/g, (m, a) => (ops.annotate[a] ? (annotated++, `<code>${a}</code> = ${ops.annotate[a]}`) : m));
}
if (problems.length) {
  console.log('NOT WRITTEN. Problems:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log(`ok: ${(ops.rep || []).length} replacements, ${(ops.slice || []).length} slices, ${annotated} inline values`);
if (dry) console.log('dry run: file unchanged');
else fs.writeFileSync(file, h);

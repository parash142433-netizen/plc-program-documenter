// buildup-build.js - inline the PLC engine into the build-up page and check the result.
// Usage: node buildup-build.js <page.html> <engine.js> <out-artifact.html> <out-standalone.html>
// The artifact copy has no <!doctype>/<head> (the Artifact publisher adds them); the standalone copy opens in any browser.
// plc-program-documenter (MIT License)
const fs = require('fs');
const [pageFile, engineFile, outArtifact, outStandalone] = process.argv.slice(2);
if (!outStandalone) { console.log('usage: node buildup-build.js <page.html> <engine.js> <out-artifact.html> <out-standalone.html>'); process.exit(2); }
const page = fs.readFileSync(pageFile, 'utf8');
const engine = fs.readFileSync(engineFile, 'utf8').replace("if (typeof module !== 'undefined') module.exports = PLC;", '');
if (!page.includes('/*__ENGINE__*/')) throw new Error('placeholder /*__ENGINE__*/ missing from the page');
const html = page.replace('/*__ENGINE__*/', () => engine);
fs.writeFileSync(outArtifact, html);
fs.writeFileSync(outStandalone, '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n' + html + '\n</html>\n');
let bad = 0;
[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((m, i) => {
  try { new Function(m[1]); console.log(`script ${i} parses`); } catch (e) { bad++; console.log(`script ${i} SYNTAX ERROR: ${e.message}`); }
});
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const dup = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
console.log(`ids: ${ids.length}, duplicates: ${dup.length ? dup.join(', ') : 'none'}; size ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
if (bad || dup.length) process.exitCode = 1;

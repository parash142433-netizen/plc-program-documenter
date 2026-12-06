// Renders each <figure> SVG in the FDS page to a PNG with resvg (no browser).
// The page styles SVGs through CSS variables, so the light-theme values are
// resolved here and written into a <style> block inside each SVG.
// Usage: node render-figs.js <source.html> <outDir>
// Diagram rules must be written as ".d <selector>" and chart rules as ".c <selector>" (the FDS template's convention).
// plc-program-documenter (MIT License)
const fs = require('fs');
const path = require('path');
const { parse } = require('node-html-parser');
const { Resvg } = require('@resvg/resvg-js');

const [src, outDir] = process.argv.slice(2);
if (!src || !outDir) { console.log('usage: node render-figs.js <source.html> <outDir>'); process.exit(2); }
fs.mkdirSync(outDir, { recursive: true });
const SCALE = 3;
const html = fs.readFileSync(src, 'utf8');
const root = parse(html, { comment: false });
const css = root.querySelector('style').innerHTML;

// Light-theme tokens: the first bare :root block.
const rootBlock = css.match(/:root\{([^}]*)\}/)[1];
const tokens = {};
for (const m of rootBlock.matchAll(/--([\w-]+):([^;]+);/g)) tokens[m[1]] = m[2].trim();
tokens['f-head'] = '"Arial Narrow", Arial, sans-serif';
tokens['f-body'] = '"Segoe UI", Arial, sans-serif';
tokens['f-mono'] = 'Consolas, "Courier New", monospace';
const resolve = (s) => s.replace(/var\(--([\w-]+)\)/g, (_, k) => tokens[k] ?? '#000000')
  .replace(/transparent/g, 'none');

// Diagram (.d) and chart (.c) rules only.
const rules = [...css.matchAll(/(\.(?:d|c)\s[^{}]*)\{([^}]*)\}/g)]
  .filter(([, sel]) => !sel.includes('focus') && !sel.includes('[data-tip]'))
  .map(([, sel, decl]) => `${sel.trim()}{${resolve(decl)}}`).join('\n');

const manifest = [];
root.querySelectorAll('figure').forEach((fig, i) => {
  const n = i + 1;
  const svgEl = fig.querySelector('svg');
  let [x0, y0, w, h] = svgEl.getAttribute('viewBox').split(/\s+/).map(Number);
  let svg = svgEl.toString();
  let extra = '';
  // Fold an HTML legend above the chart into the image itself.
  const legend = fig.querySelector('.legend');
  if (legend) {
    let x = 16;
    legend.querySelectorAll('span').forEach((s) => {
      const color = resolve(s.querySelector('i').getAttribute('style').match(/background:([^;"]+)/)[1]);
      const label = s.text.trim();
      extra += `<rect x="${x}" y="${y0 - 24}" width="12" height="12" rx="2" fill="${color}"/>` +
        `<text x="${x + 18}" y="${y0 - 14}" style="font-family:'Segoe UI',Arial,sans-serif;font-size:12px;fill:${tokens['ink-2']}">${label}</text>`;
      x += 30 + label.length * 6.4;
    });
    y0 -= 32; h += 32;
  }
  svg = svg
    .replace(/viewBox="[^"]*"/, `viewBox="${x0} ${y0} ${w} ${h}"`)
    .replace(/^<svg /, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `)
    .replace(/>/, `><style>${rules}</style><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#ffffff"/>${extra}`);
  const png = new Resvg(svg, {
    fitTo: { mode: 'zoom', value: SCALE },
    font: { loadSystemFonts: true, defaultFontFamily: 'Segoe UI' },
  }).render().asPng();
  const file = `fig${n}.png`;
  fs.writeFileSync(path.join(outDir, file), png);
  manifest.push({ n, file, w, h });
  console.log(`fig${n}: ${w}x${h} -> ${png.length} bytes`);
});
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

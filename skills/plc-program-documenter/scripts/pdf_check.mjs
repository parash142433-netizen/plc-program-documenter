// pdf_check.mjs - inspect a PDF without a viewer: page count, pages that contain a text,
// and PNG renders of chosen pages to look at (the Read tool can open the PNGs).
// Usage: node pdf_check.mjs <file.pdf> [--find "text"] [--render 1,9] [--out <dir>] [--scale 1.4]
// Run from a short working folder: native modules refuse a working directory longer than the Win32 limit.
// plc-program-documenter (MIT License)
import fs from 'fs';
import path from 'path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const args = process.argv.slice(2);
const file = args[0];
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
if (!file) { console.log('usage: node pdf_check.mjs <file.pdf> [--find "text"] [--render 1,9] [--out dir]'); process.exit(2); }

const pdf = await getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise;
console.log('pages', pdf.numPages);
const find = opt('--find');
if (find) {
  const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  for (let n = 1; n <= pdf.numPages; n++) {
    const text = (await (await pdf.getPage(n)).getTextContent()).items.map((i) => i.str).join(' ');
    if (re.test(text)) console.log(`"${find}" on page ${n}`);
  }
}
const render = opt('--render');
if (render) {
  const { createCanvas } = await import('@napi-rs/canvas');
  const out = opt('--out', '.');
  fs.mkdirSync(out, { recursive: true });
  for (const n of render.split(',').map(Number)) {
    const page = await pdf.getPage(n);
    const vp = page.getViewport({ scale: Number(opt('--scale', '1.4')) });
    const canvas = createCanvas(vp.width, vp.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    const png = path.join(out, `page-${n}.png`);
    fs.writeFileSync(png, canvas.toBuffer('image/png'));
    console.log('rendered', png);
  }
}

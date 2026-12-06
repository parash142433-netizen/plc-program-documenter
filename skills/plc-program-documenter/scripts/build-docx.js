// Converts the FDS HTML page into a Word document, using the PNG renders of each figure.
// Usage: node build-docx.js <source.html> <figDir> <out.docx>
const fs = require('fs');
const path = require('path');
const { parse } = require('node-html-parser');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType,
  BorderStyle, AlignmentType, HeadingLevel, ImageRun, Header, Footer, PageNumber,
  TableOfContents, LevelFormat, HeightRule, PositionalTab, PositionalTabAlignment,
  PositionalTabRelativeTo, PositionalTabLeader,
} = require('docx');

const [src, figDir, out] = process.argv.slice(2);
const root = parse(fs.readFileSync(src, 'utf8'), { comment: false });
const manifest = JSON.parse(fs.readFileSync(path.join(figDir, 'manifest.json'), 'utf8'));

const PAGE_W = 11906, PAGE_H = 16838, MARGIN = 1134;
const CONTENT = PAGE_W - 2 * MARGIN;
const FONT = 'Arial', MONO = 'Consolas';
const C = {
  ink: '132029', ink2: '43545F', muted: '6A7B86', accent: '0A5566', rule: 'C3CED5',
  head: 'E9EEF1', grp: 'E1EEF1', box: 'F2F5F7', crit: 'A32222', ok: '006300', warn: '7A5200', info: '1C5CAB',
};
const BODY = 20, SMALL = 18, TABLE = 17;

// ---------- inline content ----------
const norm = (s) => s.replace(/\s+/g, ' ');
const chipColor = { gap: C.crit, trip: C.crit, high: C.crit, met: C.ok, partial: C.warn, med: C.warn, alloc: C.info, low: C.muted, asm: C.accent };

function push(lines, t, fmt) {
  if (!lines.length) lines.push([]);
  lines[lines.length - 1].push({ t, ...fmt });
}

function inline(node, fmt, lines = []) {
  for (const ch of node.childNodes) {
    if (ch.nodeType === 3) { const t = norm(ch.text); if (t) push(lines, t, fmt); continue; }
    if (ch.nodeType !== 1) continue;
    const tag = ch.rawTagName.toLowerCase();
    const cls = ch.classList;
    if (tag === 'br') { lines.push([]); continue; }
    if (cls.contains('sig-line')) continue;
    if (tag === 'span' && cls.contains('chip')) {
      const kind = Object.keys(chipColor).find((k) => cls.contains(k));
      const text = norm(ch.text).trim();
      if (kind === 'asm') push(lines, ' (assumed)', { ...fmt, italic: true, color: C.accent });
      else if (kind === 'trip') push(lines, ' TRIP', { ...fmt, bold: true, color: C.crit, mono: false });
      else if (kind === 'low' && text === 'protected') push(lines, ' (protected)', { ...fmt, italic: true, color: C.muted });
      else push(lines, text, { ...fmt, bold: true, color: chipColor[kind] || fmt.color });
      continue;
    }
    if (tag === 'code' || cls.contains('mono')) { inline(ch, { ...fmt, mono: true }, lines); continue; }
    if (tag === 'b' || tag === 'strong') { inline(ch, { ...fmt, bold: true }, lines); continue; }
    if (tag === 'i' || tag === 'em') { inline(ch, { ...fmt, italic: true }, lines); continue; }
    if (cls.contains('muted')) { inline(ch, { ...fmt, color: C.muted }, lines); continue; }
    inline(ch, fmt, lines);
  }
  return lines;
}

function clean(line) {
  const r = line.map((s) => ({ ...s }));
  for (let i = 1; i < r.length; i++) if (r[i - 1].t.endsWith(' ') && r[i].t.startsWith(' ')) r[i].t = r[i].t.slice(1);
  if (r.length) r[0].t = r[0].t.replace(/^\s+/, '');
  if (r.length) r[r.length - 1].t = r[r.length - 1].t.replace(/\s+$/, '');
  return r.filter((s) => s.t.length);
}

function textRuns(specs, size) {
  return specs.map((s) => new TextRun({
    text: s.t, bold: s.bold, italics: s.italic, color: s.color,
    font: s.mono ? MONO : undefined,
    size: s.mono ? Math.round((s.size || size) * 0.92) : (s.size || size),
  }));
}

function paras(lines, { size = BODY, after = 80, before, color, align, keepNext } = {}) {
  const res = [];
  for (const raw of lines) {
    const line = clean(raw);
    if (!line.length) continue;
    if (color) line.forEach((s) => { if (!s.color) s.color = color; });
    if (line[0].t.startsWith('•')) {
      line[0].t = line[0].t.replace(/^•\s*/, '');
      res.push(new Paragraph({ children: textRuns(line, size), numbering: { reference: 'bullets', level: 0 }, spacing: { after: 20 } }));
    } else {
      res.push(new Paragraph({ children: textRuns(line, size), spacing: { after, before }, alignment: align, keepNext }));
    }
  }
  return res;
}

// ---------- tables ----------
const border = { style: BorderStyle.SINGLE, size: 4, color: C.rule };
const borders = { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border };
const cellMargins = { top: 50, bottom: 50, left: 90, right: 90 };
const sum = (a) => a.reduce((x, y) => x + y, 0);

function cellsOf(tr) { return tr.childNodes.filter((n) => n.nodeType === 1 && /^(td|th)$/i.test(n.rawTagName)); }

function columnWidths(rows, ncols) {
  const st = Array.from({ length: ncols }, () => ({ sum: 0, n: 0, max: 0, word: 0 }));
  rows.forEach((tr) => {
    let c = 0;
    cellsOf(tr).forEach((cell) => {
      const span = +(cell.getAttribute('colspan') || 1);
      if (span === 1 && c < ncols) {
        const t = norm(cell.text).trim();
        const s = st[c];
        s.sum += t.length; s.n++; s.max = Math.max(s.max, t.length);
        s.word = Math.max(s.word, ...t.split(' ').map((w) => w.length));
      }
      c += span;
    });
  });
  const minW = st.map((s) => Math.min(2600, s.word * 100 + 220));
  const weight = st.map((s) => Math.max(6, Math.min(70, (s.n ? s.sum / s.n : 5) * 0.7 + Math.min(s.max, 60) * 0.3)));
  const total = sum(weight);
  let w = weight.map((x, i) => Math.max(minW[i], (x / total) * CONTENT));
  const over = sum(w) - CONTENT;
  if (over > 0) {
    const flex = w.map((x, i) => x - minW[i]);
    const fsum = sum(flex);
    w = fsum >= over ? w.map((x, i) => x - (over * flex[i]) / fsum) : w.map((x) => (x * CONTENT) / sum(w));
  } else {
    w = w.map((x) => (x * CONTENT) / sum(w));
  }
  w = w.map((x) => Math.floor(x));
  w[w.length - 1] += CONTENT - sum(w);
  return w;
}

function buildTable(tableEl) {
  const rows = tableEl.querySelectorAll('tr');
  const ncols = Math.max(...rows.map((tr) => sum(cellsOf(tr).map((c) => +(c.getAttribute('colspan') || 1)))));
  const widths = columnWidths(rows, ncols);
  const headText = norm(tableEl.querySelector('thead') ? tableEl.querySelector('thead').text : '');
  const signatures = headText.includes('Meaning of signature');
  const docRows = rows.map((tr) => {
    const isHead = tr.parentNode.rawTagName.toLowerCase() === 'thead';
    const isGrp = tr.classList.contains('grp');
    let c = 0;
    const cells = cellsOf(tr).map((cell) => {
      const span = +(cell.getAttribute('colspan') || 1);
      const width = sum(widths.slice(c, c + span));
      c += span;
      const mono = cell.classList.contains('id') || cell.classList.contains('addr');
      const fmt = isHead || isGrp
        ? { bold: true, color: isGrp ? C.accent : C.ink2, size: 16 }
        : { mono, size: TABLE };
      const lines = inline(cell, fmt);
      const align = cell.classList.contains('num') ? AlignmentType.RIGHT : undefined;
      const children = paras(lines, { size: TABLE, after: 0, align });
      return new TableCell({
        width: { size: width, type: WidthType.DXA },
        columnSpan: span > 1 ? span : undefined,
        margins: cellMargins,
        shading: isHead ? { type: ShadingType.CLEAR, fill: C.head, color: 'auto' }
          : isGrp ? { type: ShadingType.CLEAR, fill: C.grp, color: 'auto' } : undefined,
        children: children.length ? children : [new Paragraph({ children: [] })],
      });
    });
    return new TableRow({
      children: cells, tableHeader: isHead, cantSplit: true,
      height: signatures && !isHead ? { value: 680, rule: HeightRule.ATLEAST } : undefined,
    });
  });
  return [
    new Table({ width: { size: CONTENT, type: WidthType.DXA }, columnWidths: widths, borders, rows: docRows }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}

function boxTable(children, fill = C.box) {
  return [
    new Table({
      width: { size: CONTENT, type: WidthType.DXA }, columnWidths: [CONTENT], borders,
      rows: [new TableRow({ cantSplit: true, children: [new TableCell({
        width: { size: CONTENT, type: WidthType.DXA }, margins: { top: 100, bottom: 100, left: 160, right: 160 },
        shading: { type: ShadingType.CLEAR, fill, color: 'auto' }, children,
      })] })],
    }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}

function callout(div) {
  const warn = div.classList.contains('warn');
  const kids = [new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: div.querySelector('.lbl').text.trim().toUpperCase(), bold: true, size: 15, color: warn ? C.crit : C.accent, characterSpacing: 20 })] })];
  div.childNodes.filter((n) => n.nodeType === 1 && !n.classList.contains('lbl')).forEach((n) => kids.push(...blockEls(n)));
  return boxTable(kids);
}

function titleblock(dl) {
  const items = dl.querySelectorAll('div');
  const colW = Math.floor(CONTENT / 4);
  const widths = [colW, colW, colW, CONTENT - 3 * colW];
  const heavy = { style: BorderStyle.SINGLE, size: 12, color: C.ink };
  const rows = [];
  for (let r = 0; r < items.length; r += 4) {
    rows.push(new TableRow({ cantSplit: true, children: items.slice(r, r + 4).map((it, i) => new TableCell({
      width: { size: widths[i], type: WidthType.DXA }, margins: cellMargins,
      children: [
        new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: it.querySelector('dt').text.trim().toUpperCase(), size: 13, bold: true, color: C.muted, characterSpacing: 10 })] }),
        ...paras(inline(it.querySelector('dd'), { size: TABLE }), { size: TABLE, after: 0 }),
      ],
    })) }));
  }
  return [
    new Table({ width: { size: CONTENT, type: WidthType.DXA }, columnWidths: widths, rows,
      borders: { top: heavy, bottom: heavy, left: heavy, right: heavy, insideHorizontal: border, insideVertical: border } }),
    new Paragraph({ spacing: { after: 160 }, children: [] }),
  ];
}

function keypoints(div) {
  const widths = [2300, CONTENT - 2300];
  const rows = div.childNodes.filter((n) => n.nodeType === 1).map((item) => new TableRow({ cantSplit: true, children: [
    new TableCell({ width: { size: widths[0], type: WidthType.DXA }, margins: cellMargins, shading: { type: ShadingType.CLEAR, fill: C.box, color: 'auto' },
      children: [new Paragraph({ children: [new TextRun({ text: item.querySelector('b').text.trim(), bold: true, size: 22, color: C.ink })] })] }),
    new TableCell({ width: { size: widths[1], type: WidthType.DXA }, margins: cellMargins,
      children: paras(inline(item.querySelector('span'), { size: TABLE }), { size: TABLE, after: 0 }) }),
  ] }));
  return [
    new Paragraph({ spacing: { before: 120, after: 80 }, children: [new TextRun({ text: 'KEY FIGURES', bold: true, size: 15, color: C.accent, characterSpacing: 20 })] }),
    new Table({ width: { size: CONTENT, type: WidthType.DXA }, columnWidths: widths, borders, rows }),
    new Paragraph({ spacing: { after: 160 }, children: [] }),
  ];
}

// ---------- figures ----------
let figIndex = 0;
function figure(fig) {
  const m = manifest[figIndex++];
  const data = fs.readFileSync(path.join(figDir, m.file));
  const width = m.w >= 700 ? 640 : Math.round(m.w * 0.82);
  const height = Math.round((width * m.h) / m.w);
  const label = fig.querySelector('svg').getAttribute('aria-label') || `Figure ${m.n}`;
  const res = [new Paragraph({
    alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 160, after: 80 },
    children: [new ImageRun({ type: 'png', data, transformation: { width, height }, altText: { title: `Figure ${m.n}`, description: label, name: `figure-${m.n}` } })],
  })];
  const cap = fig.querySelector('figcaption');
  if (cap) res.push(...paras(inline(cap, { size: SMALL, color: C.ink2 }), { size: SMALL, after: 200 }));
  const data2 = fig.querySelector('details.data table');
  if (data2) {
    res.push(new Paragraph({ keepNext: true, spacing: { after: 60 }, children: [new TextRun({ text: `Data for Figure ${m.n}`, bold: true, size: SMALL, color: C.ink2 })] }));
    res.push(...buildTable(data2));
  }
  return res;
}

// ---------- blocks ----------
function heading(el, level) {
  if (level === 1) {
    const noEl = el.querySelector('.no');
    const no = noEl ? noEl.text.trim() : '';
    const title = norm(el.childNodes.filter((n) => n !== noEl).map((n) => n.text).join('')).trim();
    const text = no === '—' || !no ? title : /^[A-Z]$/.test(no) ? `Appendix ${no}   ${title}` : `${no}   ${title}`;
    return new Paragraph({
      heading: HeadingLevel.HEADING_1, pageBreakBefore: el.parentNode.getAttribute('id') === 's1' || el.parentNode.getAttribute('id') === 'appA',
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: C.ink, space: 4 } },
      children: [new TextRun({ text })],
    });
  }
  const lines = inline(el, {});
  return new Paragraph({ heading: level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3, children: textRuns(clean(lines.flat()), level === 2 ? 23 : 21) });
}

function blockEls(el) {
  if (el.nodeType !== 1) return [];
  const tag = el.rawTagName.toLowerCase();
  const cls = el.classList;
  switch (tag) {
    case 'h1': return [new Paragraph({ style: 'Title', children: [new TextRun({ text: norm(el.text).trim() })] })];
    case 'h2': return [heading(el, 1)];
    case 'h3': return [heading(el, 2)];
    case 'h4': return [heading(el, 3)];
    case 'p': {
      if (cls.contains('lede')) return paras(inline(el, {}), { size: 22, color: C.ink2, after: 200 });
      const size = cls.contains('small') ? SMALL : BODY;
      return paras(inline(el, { size }), { size, after: 100 });
    }
    case 'ul': case 'ol':
      return el.querySelectorAll('li').map((li) => new Paragraph({
        numbering: { reference: 'bullets', level: 0 }, spacing: { after: 40 },
        children: textRuns(clean(inline(li, {}).flat()), BODY),
      }));
    case 'dl': return cls.contains('titleblock') ? titleblock(el) : [];
    case 'figure': return figure(el);
    case 'footer': case 'details': case 'script': case 'style': return [];
    case 'div': {
      if (cls.contains('tbl')) return buildTable(el.querySelector('table'));
      if (cls.contains('callout')) return callout(el);
      if (cls.contains('keypoints')) return keypoints(el);
      if (cls.contains('eyebrow')) return [new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: el.text.trim().toUpperCase(), bold: true, size: 15, color: C.accent, characterSpacing: 20 })] })];
      return el.childNodes.flatMap(blockEls);
    }
    case 'section': {
      const res = [];
      if (el.getAttribute('id') === 's1') {
        res.push(new Paragraph({ pageBreakBefore: true, spacing: { after: 200 }, children: [new TextRun({ text: 'Contents', bold: true, size: 28, color: C.ink })] }));
        res.push(new TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-2' }));
      }
      return res.concat(el.childNodes.flatMap(blockEls));
    }
    default: return el.childNodes.flatMap(blockEls);
  }
}

const body = blockEls(root.querySelector('main'));

// Header text comes from the page's own title block, so the script works for any FDS built on the template.
const tb = {};
root.querySelectorAll('dl.titleblock div').forEach((d) => {
  const dt = d.querySelector('dt'), dd = d.querySelector('dd');
  if (dt && dd) tb[dt.text.trim().toLowerCase()] = norm(dd.text).trim();
});
const docNo = (tb['document no.'] || 'DOC').split(' ')[0];
const rev = (tb['revision'] || '?').split(/[ ,]/)[0];
const status = (tb['status'] || 'Draft').replace(/^[^A-Za-z]+/, '');
const docTitle = norm(root.querySelector('h1') ? root.querySelector('h1').text : 'Functional Design Specification').trim();
const headerLeft = `${docNo}  ·  ${docTitle}`;
const headerRight = `Rev ${rev}  ·  ${status}`;

const muted = { size: 15, color: C.muted };
const doc = new Document({
  title: `${docNo} ${docTitle}`,
  subject: `Functional Design Specification, Rev ${rev}`,
  description: `Functional design specification ${docNo}, revision ${rev}.`,
  keywords: 'FDS, PLC, 21 CFR Part 11, GAMP 5',
  styles: {
    default: { document: { run: { font: FONT, size: BODY, color: C.ink }, paragraph: { spacing: { after: 80, line: 264 } } } },
    paragraphStyles: [
      { id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', run: { size: 40, bold: true, color: C.ink }, paragraph: { spacing: { after: 120 } } },
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 28, bold: true, color: C.ink }, paragraph: { spacing: { before: 360, after: 140 }, keepNext: true, keepLines: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 23, bold: true, color: C.ink }, paragraph: { spacing: { before: 260, after: 100 }, keepNext: true, keepLines: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 21, bold: true, color: C.ink }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [{ reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 240 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: PAGE_W, height: PAGE_H }, margin: { top: 1300, bottom: 1200, left: MARGIN, right: MARGIN, header: 560, footer: 560 } } },
    headers: { default: new Header({ children: [new Paragraph({
      border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: C.rule, space: 4 } },
      children: [
        new TextRun({ text: headerLeft, ...muted }),
        new TextRun({ children: [new PositionalTab({ alignment: PositionalTabAlignment.RIGHT, relativeTo: PositionalTabRelativeTo.MARGIN, leader: PositionalTabLeader.NONE }), headerRight], ...muted }),
      ],
    })] }) },
    footers: { default: new Footer({ children: [new Paragraph({
      border: { top: { style: BorderStyle.SINGLE, size: 4, color: C.rule, space: 4 } },
      children: [
        new TextRun({ text: 'Uncontrolled when printed or copied', ...muted }),
        new TextRun({ children: [new PositionalTab({ alignment: PositionalTabAlignment.RIGHT, relativeTo: PositionalTabRelativeTo.MARGIN, leader: PositionalTabLeader.NONE }), 'Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES], ...muted }),
      ],
    })] }) },
    children: body,
  }],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(out, buf);
  console.log(`wrote ${out} (${buf.length} bytes, ${figIndex} figures, ${body.length} blocks)`);
});

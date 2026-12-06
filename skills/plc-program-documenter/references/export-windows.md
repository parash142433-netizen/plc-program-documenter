# Exporting the FDS to Word and PDF on Windows

Load before producing a .docx or .pdf. The pipeline avoids LibreOffice, pandoc and poppler, because none of them were installed. It uses Node, Microsoft Word (only for the contents page) and Microsoft Edge or Chrome.

## Contents
- One-time setup per job
- Commands, in order
- Known traps and why the scripts work this way
- Checking the output

## One-time setup per job

Work in a **short folder under `%TEMP%`**, never in the long session or scratchpad paths:

```
mkdir %TEMP%\plcdoc
copy <skill>\scripts\*.* %TEMP%\plcdoc
cd /d %TEMP%\plcdoc && npm install
```

- **Size:** the install is about 100 MB, so check free disk space first. A full system drive breaks every step, the app included.
- **Versions:** `package.json` pins the tested versions: docx 9.5.1, node-html-parser 7.0.1, @resvg/resvg-js 2.6.2, pdfjs-dist 5.4.149, @napi-rs/canvas 0.1.80.

## Commands, in order

1. **Figures to PNG.** `node render-figs.js <fds.html> figs`
   - Uses resvg, so no browser is needed. It resolves the page's light-theme CSS variables for the `.d` and `.c` SVG rules and folds an HTML legend into the image.
   - Look at two of the PNGs with the Read tool.
2. **Word file.** `node build-docx.js <fds.html> figs <out.docx>`
   - Maps the template components to Word: headings, tables with repeating header rows, callouts, chips as coloured text, figures with captions, and a contents field before section `s1`.
   - Header text comes from the title block; the footer shows "Page X of Y".
3. **Contents page.** `powershell -NoProfile -ExecutionPolicy Bypass -File word_update_toc.ps1 -Docx <out.docx>`
   - Word fills in the table of contents and saves, on a copy in a short folder, with a timeout.
4. **PDF.** `powershell -NoProfile -ExecutionPolicy Bypass -File print_pdf.ps1 -Html <fds.html> -Pdf <out.pdf> -HeaderText "DOC-001 · Rev A · DRAFT, not approved"`
5. **Check.** `node pdf_check.mjs <out.pdf> --find "Stored value" --render 1,9 --out check`, then look at the PNGs.

Name the files `<doc-no>_Rev<X>_<short-title>.docx/.pdf`, and keep earlier revisions next to them.

## Known traps and why the scripts work this way

| Symptom | Cause | What the scripts do |
|---|---|---|
| Edge exits immediately with code 21 and prints nothing | `--user-data-dir` under a long path; Edge hands off to the running browser | The profile goes inside the short work folder |
| "Current working directory has a path longer than allowed" | Native binaries refuse a cwd past the Win32 limit | Run from `%TEMP%\plcdoc` |
| Word: "Sorry, we couldn't find your file" | Word can't open files in some app-managed folders | Copy to a short folder, update there, copy back |
| Word PDF export never finishes (CPU busy, no file) | Word stalls exporting large, table-heavy documents, with or without PDF/A | The PDF comes from the HTML through Edge; Word is used only for the contents page |
| PDF shows "S7 200" instead of "S7-200" | Web fonts in the printed PDF lose the hyphen in some renderers | System fonts (Segoe UI, Consolas) are forced for printing |
| PDF has the file URL and date in its margins | Default browser header and footer | `--no-pdf-header-footer` plus `@page` margin boxes for the header and "Page X of Y" |
| The Read tool can't open the PDF ("pdftoppm is not installed") | poppler is missing | `pdf_check.mjs` renders pages to PNG with pdfjs |

## Checking the output

- **Word:** unzip the .docx and count `<w:tbl>`, `<pic:pic` and TOC entries against the HTML. The TOC entries should equal the number of level 1 and 2 headings, and the entry for section 1 should carry a page number.
- **PDF:** check the page count, that the header and "Page X of Y" appear on page 1, and that one figure page and one table page look right.
- **Say what you checked.** Report which pages you looked at; don't claim the whole document was reviewed.

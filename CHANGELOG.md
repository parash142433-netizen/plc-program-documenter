# Changelog

## 0.1.0 (2026-12-06)

First public release.

- Inventory of an S7-200 STL export (`awl_xref.py`): blocks, call graph, I/O, timers with presets, and checks for disabled calls, duplicate networks, self-moves, read-never-written and written-never-read addresses, outputs written twice, and Set/Reset counts outside 1–255.
- Decoder for the STEP 7-Micro/WIN project file (`mwp_decode.py`): version, CPU and firmware, symbol tables, data block values by page, and PID and network wizard records with their dates.
- Reading guide for S7-200 STL, and a structure for the plain-language program explanation.
- FDS method following GAMP 5: section outline, requirement IDs, IQ/OQ traceability, code findings with severity, and a clause-by-clause 21 CFR Part 11 assessment (met, partial, allocated, gap) with Part 211 and ALCOA+ mapping.
- The HTML structure the export scripts expect, documented in `references/fds-21cfr.md`.
- Word and PDF export on Windows without LibreOffice, pandoc or poppler: figures rendered with resvg, Word built with docx, contents page filled in by Word, PDF printed by Edge or Chrome, and pages checked with pdfjs.
- Exact-match revisions of an existing FDS (`revise_exact.js`), with a dry run.
- Method for an interactive build-up demo with a simulator, and `buildup-build.js` to assemble and check the page.

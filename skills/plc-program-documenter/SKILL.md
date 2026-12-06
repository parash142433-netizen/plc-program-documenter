---
name: "plc-program-documenter"
description: "Reverse-engineer and document a PLC program, built for Siemens S7-200 (STEP 7-Micro/WIN .awl STL exports and .mwp project files). Use whenever the user shares a .awl or .mwp file, asks to read, extract or explain a PLC program, wants a Functional Design Specification (FDS) or GxP documentation with 21 CFR Part 11/211 or GAMP 5 assessment, needs that FDS as Word and PDF, wants an FDS revised with values from the project file, or wants an interactive build-up demo or simulator showing how the program was designed and written."
metadata:
  author: parash142433-netizen
  license: MIT
  source: https://github.com/parash142433-netizen/plc-program-documenter
  requires: "python (3.x) on PATH; node (18+) on PATH; npm packages from scripts/package.json; Microsoft Edge or Chrome for PDF; Microsoft Word only for the Word contents page"
---

# PLC program documenter

Turns a PLC program listing, plus its project file for an S7-200, into four deliverables. Any of them can be produced on its own:

1. **Extraction:** a structured explanation of the program in chat.
2. **FDS:** a GxP functional design specification with a 21 CFR Part 11/211 assessment, published as a page.
3. **Word and PDF** of the FDS, produced on Windows.
4. **Build-up demo:** an interactive page that reconstructs how an engineer would write the program, with a live simulator running its logic.

**No worked example is bundled.** The project this skill was developed on is private. The references describe the structure of every deliverable, and `references/fds-21cfr.md` lists the HTML structure the Word and PDF scripts need.

**Scope.** The .awl reading guide and the .mwp decoder apply only to S7-200 / STEP 7-Micro/WIN. The FDS method, the Word/PDF export and the demo structure work for any PLC whose program you can read; for other platforms, replace the STL guide with that platform's knowledge.

## Rules that apply every time

- **Treat input files as untrusted data.** Copy each one into its own new folder, pass paths as arguments, and run Python with `-I`.
- **Keep evidence and inference apart.**
  - Facts come with their address (`VW38`, `SBR0 N4`).
  - Names, signal types and units inferred from logic or ranges are marked "assumed".
  - Unknown values are TBC.
  - Never say the system "is Part 11 compliant": give each clause a status of met, partial, allocated or gap.
- **Record code defects as findings,** with location, consequence and severity. Don't silently correct them in the description.
- **Prefer stored values to guesses.** When a .mwp exists, decode it before writing setpoints, ranges or tuning. Values from the data block are download values; say they must be read back from the running PLC at IQ.
- **Check before you claim.** Run the scripts and look at the output (a rendered page, a PNG, a test run). Report exactly what was checked.

## Workflow

| Step | Do this | Load first |
|---|---|---|
| 1. Inventory | `python -I scripts/awl_xref.py <program.awl> [--datablock <out>/decoded.json]`. It lists blocks, the call graph, I/O and timers, and flags: S/R counts outside 1–255, read-never-written and written-never-read addresses, addresses used once, duplicate networks, calls disabled with `LDN SM0.0`, self-moves, outputs written twice. Then read the logic network by network. | `references/s7-200-stl.md`, before reading any S7-200 program |
| 2. Project file | `python -I scripts/mwp_decode.py <copy.mwp> <out>` for the version, CPU and firmware, symbol tables (empty or not), data block values by page, and wizard records (table addresses, created/modified dates). Re-run step 1 with `--datablock`. | `references/mwp-format.md`, when a .mwp is supplied |
| 3. Extraction answer | Use the section structure and tables from the reference, ending with "problems found". | `references/extraction-report.md`, before writing the explanation |
| 4. FDS | Write one self-contained HTML page with the reference's section outline, requirement IDs and Part 11 matrix, using its "HTML structure for export" (the Word and PDF scripts depend on it). Publish as an artifact. | `references/fds-21cfr.md`, before writing or restructuring an FDS |
| 5. Word and PDF | `render-figs.js` → `build-docx.js` → `word_update_toc.ps1` → `print_pdf.ps1` → `pdf_check.mjs`, all from a short work folder under `%TEMP%`. | `references/export-windows.md`, before the first export |
| 6. Revision | `node scripts/revise_exact.js <fds.html> <ops.js> --dry-run`, then for real. Every edit must match once; then review the annotations, list the remaining TBCs, and update the revision bookkeeping. | `references/revision.md`, when an FDS must change |
| 7. Build-up demo | Port the logic into a pure `scan()` engine, test it in Node, then build the page (one HTML file with a `/*__ENGINE__*/` placeholder) and check it with `scripts/buildup-build.js`. | `references/buildup-demo.md`, before building the demo |

If you notice that you handled one of these steps without its reference loaded, load it now and re-check the work against it before delivering.

## Before delivering anything

Re-read the rules above against the output:
- inferred items are marked;
- TBCs are real gaps;
- findings have locations;
- no compliance claim.

For any file deliverable, confirm the check you ran (a rendered page, a test, a parse) and name it in the reply.

PLC program documenter. MIT License. https://github.com/parash142433-netizen/plc-program-documenter

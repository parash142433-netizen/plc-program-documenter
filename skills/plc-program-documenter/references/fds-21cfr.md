# Writing a GxP FDS with a 21 CFR Part 11 / Part 211 assessment

Load before writing or restructuring a Functional Design Specification. Write the FDS as one self-contained HTML page: the section outline and conventions below give the content, and "HTML structure for export" gives the markup the Word and PDF scripts depend on.

## Contents
- Non-negotiable honesty rules
- Section outline
- Conventions
- HTML structure for export
- Regulatory mapping (Part 211, Part 11, GAMP 5, ALCOA+)
- Figures and charts
- Publishing

## Non-negotiable honesty rules

- **Never call the system compliant.** Assess each Part 11 clause and give it a status:
  - **Met:** the PLC design provides it; verify in OQ.
  - **Partial:** partly provided.
  - **Allocated:** provided by the HMI, SCADA or procedures, so specified elsewhere.
  - **Gap:** not provided today; action needed.
- **Mark inferred names and functions** with an "assumed" chip. Unknown values are TBC until a source (data block, P&ID, URS) supplies them.
- **The PLC creates no durable records.** Part 11 records (trends, alarm and event logs, sanitisation records, parameter-change history) live in the HMI or SCADA. Say so, and allocate the controls there.
- **Code defects are findings with severity.** The FDS describes the code as found and never quietly fixes it.

## Section outline

| # | Section | Contents |
|---|---|---|
| — | Title block + key figures | Document number (assign in the DMS), revision, date, status chip, system, controller, source files, GAMP categories. Key figures: alarms (trips), PID loops, I/O points, Part 11 gaps, findings by severity |
| — | Document control | Approval table with a "Meaning of signature" column (§11.50(a)(3)) and blank signature lines; revision history |
| 1 | Introduction | Purpose (retrospective documentation), scope (in/out), conventions, basis and limitations callout, references, abbreviations |
| 2 | Regulatory basis | Table of regulations with where each is addressed; system classification (GxP impact, GAMP categories); compliance approach |
| 3 | System overview | Process description (assumed) with evidence; process figure; architecture figure; hardware table (CPU firmware, tool version, project history); software structure table; scan order note |
| 4 | I/O specification | Digital inputs, digital outputs (auto source, hand/command bits), analog inputs (range, likely signal, fail alarm), analog outputs |
| 5 | Operating modes | State diagram + FS-MOD requirements |
| 6 | Automatic operation | Timing diagram + FS-AUT requirements; level control figure + FS-LVL |
| 7 | Manual operation | Hand/command table, interlocks kept in hand + FS-MAN |
| 8 | Batch sequences | e.g. sanitisation timeline + FS-SAN, including the cleaning record (§211.182) |
| 9 | Closed-loop control | PID block diagram, loop table (wizard record, scaling, tuning) + FS-PID |
| 10 | Analog processing | Scaling chart, required vs coded formula, signal checks + FS-AI |
| 11 | Alarms and interlocks | Composition chart, life-cycle figure, FS-ALM, the full alarm list grouped by alarm byte |
| 12 | Parameters | Address, parameter, stored value, data page, proposed access level; fixed values in code |
| 13 | Interfaces | HMI writes and reads, time synchronisation, SCADA data map + FS-COM |
| 14 | Part 11 and data integrity | Applicability, record-flow figure, clause status chart, clause matrix, required controls FS-P11, ALCOA+ table |
| 15 | Failure behaviour | FS-FAIL table: event, PLC response, resulting state |
| 16 | Code findings | ID, severity, location, finding, required action |
| 17 | Verification and traceability | IQ-01..04, OQ-01..nn, PQ, each with the requirement IDs and regulation it covers |
| 18 | Assumptions and open items | O-nn with a status (closed / partly closed / open) and what each is needed for |
| A, B | Appendices | Timer list (type, preset, purpose); internal memory map |

## Conventions

- **Requirement IDs:** `FS-<AREA>-nn` (MOD, AUT, LVL, MAN, SAN, PID, AI, ALM, COM, P11, FAIL). Every requirement table has the columns ID, requirement ("shall"), PLC reference (block and network) and test (IQ/OQ id).
- **Use the HTML structure in the next section.** `render-figs.js` and `build-docx.js` read it element by element.
- **Findings severity:**
  - **High:** stops the code performing as intended; fix before OQ.
  - **Medium:** latent or limited impact; fix or justify.
  - **Low:** housekeeping.
  - Re-rate a finding when evidence changes, for example once real values show it is latent.

## HTML structure for export

`render-figs.js` and `build-docx.js` map these elements to Word. Anything else inside `<main>` is walked for its children, so unknown wrappers are harmless, but content in an unlisted element may lose its formatting.

- **Styles:** one `<style>` block. Its first bare `:root{...}` rule holds the light-theme colours as CSS variables, including `--ink-2`. Write diagram rules as `.d <selector>{...}` and chart rules as `.c <selector>{...}`: `render-figs.js` copies only those rules into each figure and resolves their `var(--name)` values from `:root`.
- **Page:** all content inside `<main>`; the document title is the one `<h1>`.
- **Title block:** `<dl class="titleblock">` made of `<div><dt>Label</dt><dd>Value</dd></div>` items, four per row in Word. Include `Document no.`, `Revision` and `Status`: the Word header is built from them.
- **Key figures:** `<div class="keypoints">`, each child holding `<b>value</b>` and `<span>what it counts</span>`.
- **Sections:** `<section id="s1">` … with `<h2><span class="no">1</span> Introduction</h2>`; `h3` and `h4` below it. Use `<span class="no">—</span>` for unnumbered sections, and single letters for appendices (they become "Appendix A"). `id="s1"` gets the contents page before it; `id="appA"` starts on a new page.
- **Text:** `p`, `p.lede` (intro paragraph), `p.small`, `ul`/`ol`, `div.eyebrow` (small caps label). Inline: `code` or `.mono`, `b`/`strong`, `i`/`em`, `br`.
- **Tables:** `<div class="tbl"><table>` with a `<thead>` (it repeats on each Word page). `tr.grp` is a group heading row; `td.id` and `td.addr` are set in monospace, `td.num` is right-aligned; `colspan` works.
- **Callouts:** `<div class="callout">` (or `callout warn` for a red one) whose first child is a `.lbl` label.
- **Chips:** `<span class="chip met">` with one of `met`, `partial`, `alloc`, `gap`, `trip`, `high`, `med`, `low`, `asm`. In Word they become coloured bold text; `asm` becomes "(assumed)" and `trip` becomes "TRIP".
- **Figures:** `<figure>` holding one inline `<svg class="d">` (diagram) or `<svg class="c">` (chart) with a `viewBox` and an `aria-label`, an optional `.legend` of `<span><i style="background:…"></i>Label</span>` items (folded into the PNG), a `<figcaption>`, and for charts the data in `<details class="data"><table>`.
- **Skipped in Word:** `footer`, `details` outside figures, `script`, `style`.

Run `render-figs.js` and `build-docx.js` on the first draft, before the content is finished, so a structure problem shows up early.

## Regulatory mapping

**Part 211** (state each item and where the FDS addresses it):
- 211.63 equipment design;
- 211.67 cleaning and maintenance;
- 211.68(a) calibration of automatic equipment;
- 211.68(b) authorised changes, input/output checks, backups;
- 211.100 procedures and deviations;
- 211.180 record retention;
- 211.182 equipment cleaning and use log.

**Part 11 clause matrix.** Assess every row. The typical allocation for a PLC with an HMI and SCADA:

| Clause | Requirement in brief | Usual status | Typical evidence or gap |
|---|---|---|---|
| 11.10(a) | Validation; ability to discern invalid or altered records | Gap until IQ/OQ is done and high findings are fixed | This FDS is the baseline |
| 11.10(b) | Accurate, complete copies (human-readable and electronic) | Allocated (SCADA) | The PLC holds no records |
| 11.10(c) | Protection and retrieval through retention | Allocated (archive) | |
| 11.10(d) | Access limited to authorised people | Usually a gap | The PLC accepts writes from any HMI or network client; the CPU password level is unknown |
| 11.10(e) | Secure, time-stamped audit trail | Usually a gap | Parameters change silently in V memory |
| 11.10(f) | Operational checks enforce sequencing | Met (PLC) | Permissives, timed steps, interlocks |
| 11.10(g) | Authority checks | Allocated (HMI roles) | |
| 11.10(h) | Device checks (validity of input source) | Partial (PLC) | Signal-fail detection, healthy and running feedbacks; list what is not covered |
| 11.10(i) | Training | Allocated (procedures) | |
| 11.10(j) | Accountability policy for e-signatures | Allocated (procedures) | |
| 11.10(k) | Documentation control | Partial | Comments, symbols, version stamp, project under version control? |
| 11.30 | Open-system controls | Allocated | Confirm network segregation (closed system) |
| 11.50, 11.70, 11.200 | Signature manifestation, signature/record linking, signature components | Allocated (SCADA) | If e-signatures are used |
| 11.100, 11.300 | E-signature general requirements; ID/password controls | Allocated | |

**FS-P11 controls to require:**
- unique login and roles on every write path, with no shared accounts;
- an audit trail of every write (user, time, item, old value, new value, reason);
- an audit trail that can't be edited or disabled, retained with the records;
- one time source;
- the CPU password and change-controlled downloads;
- a segregated network;
- e-signatures where the URS needs them;
- backup and restore of the PLC, HMI and SCADA projects;
- retention per 211.180;
- export of complete copies.

**GAMP 5 categories:**
- **Category 5:** the application program.
- **Category 4:** wizard-generated or configured blocks; the HMI and SCADA applications.
- **Category 3:** firmware.

**ALCOA+ table:** one row per attribute, with columns for the PLC's contribution and for the HMI/SCADA/procedure contribution.

**References:**
- 21 CFR Parts 11 and 211;
- FDA Part 11 Scope and Application guidance (2003);
- FDA Data Integrity Q&A (2018);
- ISPE GAMP 5, 2nd ed. (2022);
- for water systems, USP <1231> and <645> and the ISPE Baseline Guide Vol. 4.

## Figures and charts

Load the diagramming and charting guidance before drawing. Draw each figure as inline SVG with the template's `.d` / `.c` classes, so `render-figs.js` can rasterise it for Word. The set that worked:

1. Process topology (assumed, labelled with real ranges)
2. Control architecture with a dashed "Part 11 scope" band around the HMI and SCADA
3. Operating-state diagram
4. Start-sequence timing diagram (with real times once they are known)
5. Hysteresis loops for level control
6. Batch-stage timeline, drawn to scale
7. PID block diagram showing the PV/setpoint switching
8. 4–20 mA scaling chart (real numbers, hover tooltip)
9. Alarm composition chart (trip vs alarm-only per type)
10. Alarm life-cycle flow
11. Part 11 record-flow diagram (which clauses sit in which layer)
12. Clause status chart (met / partial / allocated / gap)

## Publishing

Publish the FDS as a page (Artifact): call quickstart with the `other` intent, write the HTML into the scratchpad, publish it, and republish the same path for later revisions. For Word and PDF, load `references/export-windows.md`.

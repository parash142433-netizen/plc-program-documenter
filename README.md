# PLC Program Documenter

By [parash142433-netizen](https://github.com/parash142433-netizen).

**Turn the PLC program on a legacy machine into a Functional Design Specification, written following GAMP 5.**

![Animated overview: a legacy PLC program is read, its stored values are decoded, findings are flagged, and a GAMP 5 FDS is written](docs/demo.gif)

`plc-program-documenter` is a [Claude skill](https://code.claude.com/docs/en/skills) that reads a Siemens S7-200 PLC program and writes the documentation the machine never had. Give it the program exported from STEP 7-Micro/WIN (`.awl`) and, if you have it, the project file (`.mwp`). It produces:

- **An explanation of the program** in plain language: operating modes, start-up sequences, alarms and interlocks, I/O, timers and control loops, ending with the problems found.
- **A Functional Design Specification (FDS)** written following GAMP 5: software categories, a risk-based approach, requirement IDs with traceability to IQ and OQ tests, and a 21 CFR Part 11 / Part 211 assessment.
- **Word and PDF** copies of the FDS, ready for your review and approval process.
- **An interactive build-up demo** (optional): a page that reconstructs how the program was designed, with a simulator running its logic.

Many regulated plants still run machines on PLCs that went out of production years ago. The machine works, but the FDS is missing or out of date, and the engineer who wrote the code has often moved on. That becomes a problem the moment you need to validate the machine, change it, or plan its replacement.

## Quick start

No programming is needed. You need [Claude Code](https://code.claude.com/docs/en/overview) (the desktop app or the terminal version), [Python](https://www.python.org/downloads/) 3 and [Node.js](https://nodejs.org/) 18 or newer. The Word and PDF export runs on Windows and also needs Microsoft Edge or Google Chrome, plus Microsoft Word for the contents page.

**1. Download the skill.** On this page, click the green **Code** button, then **Download ZIP**. Unzip the file.

**2. Install it.** In the unzipped folder, open `skills` and copy the `plc-program-documenter` folder into your personal Claude skills folder:

| System | Skills folder |
|---|---|
| Windows | `C:\Users\<your user name>\.claude\skills\` |
| macOS | `/Users/<your user name>/.claude/skills/` |

If the `skills` folder doesn't exist yet, create it. The `.claude` folder is hidden by default: in Windows File Explorer use **View → Show → Hidden items**, and in macOS Finder press **Cmd + Shift + .** to show it.

**3. Export the program.** In STEP 7-Micro/WIN, open the project and use **File → Export** to save the program as an STL text file (`.awl`). Make a new folder, and put the `.awl` file and a copy of the project file (`.mwp`) in it. Open that folder in Claude Code: in the desktop app, start a new Code session and choose the folder.

**4. Ask Claude.** For example:

> Explain what this PLC program does. The files are `machine.awl` and `machine.mwp`.

> Write an FDS for this machine following GAMP 5, with a 21 CFR Part 11 assessment, and export it to Word and PDF.

The skill loads by itself; there is no need to name it. Claude asks your permission before running commands. The first Word export installs about 100 MB of Node packages into a work folder under `%TEMP%`, so check that your system drive has free space.

**5. Review the result.** Start with the items marked "assumed", the values marked TBC, the code findings and the list of open items. These are the places where the program alone could not settle the answer.

## How it works

![How the skill works: your .awl and .mwp files, scripts take the inventory, Claude reads the logic, the FDS is written and exported](docs/how-it-works.svg)

**Claude reads the logic; Python and Node scripts do the bookkeeping.** Working out what a network is for needs judgement, so that part is Claude's. Counting addresses, decoding the project file and building the Word document are routine, so tested scripts do them the same way every time.

### 1. Taking the inventory

`awl_xref.py` lists every block, the call graph, the physical I/O and the timers with their presets. It also flags patterns that often point to a problem:

| Check | What it can mean |
|---|---|
| Calls disabled with `LDN SM0.0` | Logic that can never run |
| Duplicate networks | The same logic in two places; which copy is the real one? |
| Moves that copy an address onto itself | Instructions with no effect, often left over from commissioning |
| Addresses read but never written | Set from the HMI, or a bug |
| Outputs written in more than one network | The last write wins, whatever the earlier ones decided |
| Set/Reset counts outside 1–255 | An instruction that does nothing |

### 2. Decoding the project file

The `.mwp` file stores what the `.awl` export leaves out. `mwp_decode.py` unpacks it and reports:
- the Micro/WIN version, the CPU type and its firmware;
- the symbol tables;
- the data block values, page by page: the setpoints, ranges and parameters that were downloaded to the PLC;
- the wizard records for PID loops and network modules, with the dates they were created and changed.

The inventory is then run again with the decoded data block, so addresses that hold a stored value are marked as such instead of looking like bugs.

### 3. Claude reads the program

Claude reads the logic network by network, following the S7-200 STL guide in `references/s7-200-stl.md`. Three rules keep the result honest:
- **Facts carry their address,** such as `VW38` or `SBR0 N4`.
- **Inferences are marked "assumed".** Signal names, units and the process itself are often worked out from the logic and the ranges.
- **Unknowns are TBC** until a P&ID, URS or the running machine supplies them.

Code defects become findings, with their location, consequence and severity. The description never quietly "fixes" the code.

### 4. Writing the FDS

The FDS follows a fixed outline: a title block and key figures, document control with a "meaning of signature" column, then 18 sections from the introduction and regulatory basis through I/O, operating modes, sequences, closed-loop control, alarms, parameters, interfaces, Part 11 and data integrity, failure behaviour, code findings, verification and traceability, and assumptions and open items.

The GAMP 5 elements:
- **Software categories:** category 5 for the application program, 4 for wizard-generated blocks and the HMI and SCADA applications, 3 for firmware.
- **Risk-based approach:** findings are rated high, medium or low, and each Part 11 clause gets a status.
- **Requirement IDs** such as `FS-AUT-01`, each with its PLC reference and the IQ or OQ test that covers it.
- **Traceability:** a table from every test to the requirements and regulations it covers.

Each 21 CFR Part 11 clause is assessed as **met** (the PLC provides it), **partial**, **allocated** (to the HMI, SCADA or a procedure) or a **gap** to close. The FDS never calls the system compliant.

### 5. Word and PDF

`render-figs.js` turns the FDS diagrams into images, `build-docx.js` builds the Word file, and Word fills in the contents page. The PDF is printed from the same page by Edge or Chrome, with a header and "Page X of Y". `pdf_check.mjs` renders pages of the PDF to images so they can be checked. `references/export-windows.md` explains why each step works the way it does.

### 6. Revising the FDS

When new evidence arrives (values read back from the PLC, a P&ID, review comments), `revise_exact.js` applies the changes as exact search-and-replace edits. Every edit must match exactly once, and a dry run shows the result before anything is written.

## Outputs

| Output | What it is |
|---|---|
| Program explanation | In the chat: blocks, I/O, timers, modes, sequences, alarms, and the problems found |
| FDS page | One HTML page, published as a Claude artifact or saved as a file |
| `<doc-no>_Rev<X>_<title>.docx` | The FDS in Word, with a contents page, figures and tables whose header rows repeat on each page |
| `<doc-no>_Rev<X>_<title>.pdf` | The FDS as a PDF, with a header line (for example document number, revision and status) and "Page X of Y" |
| Build-up demo | An interactive page and a standalone HTML file, if you ask for one |

## Repository layout

```
skills/plc-program-documenter/
  SKILL.md        workflow Claude follows
  references/     S7-200 STL guide, .mwp format notes, FDS and Part 11 method,
                  extraction report, Word/PDF export, revisions, build-up demo
  scripts/        awl_xref.py, mwp_decode.py (Python, standard library only)
                  render-figs.js, build-docx.js, pdf_check.mjs, revise_exact.js,
                  buildup-build.js (Node; pinned packages in package.json)
                  word_update_toc.ps1, print_pdf.ps1 (PowerShell)
docs/             README diagram and animation
```

## Limitations

- **Built for the S7-200.** The STL guide and the `.mwp` decoder apply only to S7-200 and STEP 7-Micro/WIN. The FDS method, the Word and PDF export and the demo structure work for any PLC whose program can be read: replace the STL guide with that platform's knowledge.
- **The `.mwp` format is undocumented.** The decoder was worked out from a STEP 7-Micro/WIN 4.0 SP9 project. For other versions, check its output against the program.
- **Stored values are download values.** The data block holds what was last downloaded, not what the running PLC holds now. The FDS says they must be read back at IQ.
- **Inferences need confirming.** Signal names, units and process functions worked out from the code are marked "assumed" until a P&ID or URS confirms them.
- **Word and PDF export needs Windows,** with PowerShell, Microsoft Word and Edge or Chrome.
- **No worked example is included.** The project the skill was developed on is private.

## Disclaimer

The FDS is written retrospectively from the program code. It is a draft for review by qualified people, not a validated document, and it does not make any system compliant with 21 CFR Part 11 or any other regulation. Review and approve it under your own quality system before using it for validation, change control or operation.

Siemens, SIMATIC and STEP 7-Micro/WIN are trademarks of Siemens AG. This project is not affiliated with or endorsed by Siemens.

## License

MIT. See [LICENSE](LICENSE).

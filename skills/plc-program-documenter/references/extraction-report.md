# Writing the program extraction (chat answer)

Load before writing the first explanation of a program. The answer has to be useful to a PLC engineer who has the code open beside it, so state facts with addresses and keep inference visibly separate.

## Structure

Use these headings, in this order. Leave out a section only when the program has nothing for it.

1. **What the file is.** Controller family, editor, export type, block count, which blocks are protected. State what the file does *not* contain (symbols, comments, data block values), so the reader knows the meanings below are inferred.
2. **Hardware it implies.** CPU model (from the I/O used), expansion modules (from the address ranges and `ETHx` names), HMI type (from block names).
3. **Likely process.** One or two sentences, labelled as inference, with the evidence as bullets. Examples: rejection formulas suggest RO; minimum-flow, voltage and current feedback suggest EDI.
4. **Program blocks.** Table: block, name, what it does.
5. **I/O.** Tables for digital inputs (used for / alarm), digital outputs (auto condition, hand bits, interlocks), analog inputs (value address, scaling registers, use, fail alarm) and analog outputs.
6. **Sequences.** A numbered list of the automatic sequence, with timer presets. Then manual mode and any batch sequence (cleaning, sanitising).
7. **Closed-loop control.** Per PID loop: PV, setpoint, auto/manual, manual output, tuning registers, loop table address.
8. **Alarms.** Process alarms with conditions and delays. Mark the shutdown/trip group and describe alarm handling: latch, reset, horn, lamps, masking.
9. **Parameters.** HMI timers and setpoints by group, with stored values once a project file is decoded.
10. **Housekeeping and network.** Power-up logic, option bits, flashers, heartbeats, clock sync, SCADA data map.
11. **Problems found.** A numbered list, most serious first, each with its location (`SBR3 N4`), what happens, and the consequence. Use the bug checklist in `references/s7-200-stl.md` and the `awl_xref.py` findings.

## Style

- **Tables** for anything with three or more parallel items; prose only for sequences and reasoning.
- **Addresses in code format.** Real values only. Unknowns are TBC and inferred names are marked "inferred" or "likely".
- **Plain words for each finding.** For example: "the Low limit is ignored, so any channel with a non-zero Low limit reads wrong". Say how sure you are; don't wrap it in hedges.
- **End with one line offering the next deliverable** (an FDS, an I/O list as a spreadsheet, a build-up demo), not a list of options.

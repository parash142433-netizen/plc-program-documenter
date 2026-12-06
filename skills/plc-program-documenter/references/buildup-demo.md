# Building the interactive "build it from scratch" demo

Load before building a page that reconstructs how an engineer would write the program, with a simulator. The files:
- the page: one HTML file with a `/*__ENGINE__*/` placeholder where the engine goes;
- `engine.js`: the PLC logic engine, exported for Node;
- `engine-test.js`: a short headless test that loads the engine, runs scans and prints key events;
- `scripts/buildup-build.js`: inlines the engine and checks scripts and ids (`node buildup-build.js <page.html> <engine.js> <out-artifact.html> <out-standalone.html>`).

## Framing (say it on the page)

- **It is a reconstruction.** Say which files it is based on and which parts are evidence (code, data block, wizard dates) versus inference (signal names, units).
- **The simulator runs the real logic and real values.** The process (pumps, tank, pressures) is a simple model there only to make the program respond. Put a "what is real and what is modelled" box beside it.

## Narrative skeleton (17 steps in 4 phases)

**Understand**
1. The process and requirements (R1..Rn mapped to steps), the project timeline from wizard dates, evidence from the files.
2. The I/O list and hardware choice, fail-safe "healthy = 1" inputs, the expansion-module limit, real analog ranges.

**Plan**
3. The memory map: a clickable V-memory map with zones, why alarms are contiguous, a table of real commissioning values, unused values.
4. The program structure: requests → outputs → services layers, a "question each block answers" table, the scan-order lesson.

**Build** (one block or concept per step)
5. OB1 housekeeping
6. Analog scaling and signal checks
7. Auto permissives, seal-in and level hysteresis
8. The timed start sequence (timing diagram drawn to scale with the real times)
9. Manual and bumpless transfer
10. One place writes the outputs
11. PID wizard use
12. The batch sequence (why a DINT countdown instead of a timer)
13. The alarm pattern and horn
14. HMI and SCADA communication

**Prove**
15. Commissioning order and review findings as lessons
16. The full simulator
17. The robust-program checklist

**Each Build step contains:**
- the problem (lede);
- an "engineer's thinking" block of questions and answers;
- the real STL with notes per network;
- a "robustness habits" block;
- "pitfall" or "evidence" blocks where the project shows something.

## Widgets that teach well

- **4–20 mA scaling calculator** with real channel ranges and a Low-limit field that exposes the scaling bug.
- **Seal-in rung drawn as ladder (SVG)**, with power flow coloured as you press Start/Stop and toggle permissives.
- **Level hysteresis gauge** with the real setpoints and a "let the plant run" animation.
- **Bumpless hand/auto toggle**, with a "disable tracking" switch to show the bump.
- **One alarm end to end:** condition, enable, delay bar, latch, reset, horn.

## The engine

- **Structure:** a pure function `scan(P, dt)` with no DOM, exported for Node. Port the logic block by block in OB1's call order. Use helpers for TON/TOF semantics, latches (`set || (self && !reset)`) and hysteresis latches. Put the data block values in one `DB` object, and the analog channels as `[input, value address, high limit, signal]`.
- **Process model:** first-order lags, a tank balance, and fault flags (wire break, pressure spike, fouling, supply lost). PID in S7-200 form on normalised values: `MX += Kc·(Ts/60/Ti)·e`, `M = Kc·e + MX`.
- **Events:** watch key bits for rising and falling edges, and alarm bits for activation, with timestamps.
- **Test before any UI:** `node engine-test.js engine.js`. Check that the sequence times match the code's presets, that injected faults trip as the code says, and that batch stages count down. Fix model assumptions the test exposes. Example: the tank drained during a sanitise stage that recirculates.

## The page

- **Stepper:** a rail of steps grouped by phase, previous/next and arrow keys, a progress bar, the step id in the URL hash, and the last step remembered in localStorage (inside try/catch).
- **Deep links:** a link to `#step` makes the browser jump before the script hides the other steps, so reset the scroll on the first animation frame and again after `load`.
- **Simulator layout:** a controls row (HMI buttons, field signals, faults, temperature) above a full-width plant mimic. A side column shrinks the mimic's text until it can't be read.
- **Below the mimic:** output lamps, sequence chips, timers with progress bars, key bits, active alarms, and an event log in plant time. Speed choices are 1×, 10×, 60× and 600×. Grey means normal and colour means state, following ISA-101.
- **Code display:** highlight the STL from `textContent` (mnemonic, address, number). Escape `<` and `>` in the source.
- **Checks:**
  - Check element ids for clashes between widgets and the simulator; `buildup-build.js` reports duplicates.
  - Take one look at the simulator step in a headless screenshot or preview before publishing.
- **Deliverables:** publish the artifact copy, and give the user the standalone file.

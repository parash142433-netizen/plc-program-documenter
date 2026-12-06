# Decoding a STEP 7-Micro/WIN project (.mwp)

Load when the user supplies a `.mwp` file. The format is undocumented. Everything here was worked out from one STEP 7-Micro/WIN 4.0.9.25 (V4.0 SP9) project. For another version, run the script and check its output against the program before trusting it.

## Run it

```
python -I scripts/mwp_decode.py <copy-of-project.mwp> <out_dir>
python -I scripts/awl_xref.py <program.awl> --datablock <out_dir>/decoded.json
```

- **First command:** prints the project summary, the length-prefixed names, every data block value grouped by page, and the wizard records. It writes `project.raw`, `strings.txt` and `decoded.json`.
- **Second command:** marks which "read but never written" addresses are stored parameters rather than HMI commands or bugs.

## What the file holds

- **Header and compression:**
  - **Header:** starts with magic `GJK` and a version string (for example `R04.00`).
  - **Body:** one zlib stream (in the reference file at offset 0x38). The uncompressed size is the 4 bytes just before it.
  - The script searches the first 4 KB for a valid zlib header, so a moved stream is still found.
- **Project summary (in the body):** the Micro/WIN version (for example `4.0.9.25`), followed by the project name. Further in sits the CPU string, such as `CPU 226 REL 02.01`: CPU 226, firmware 02.01.
- **Length-prefixed names:** bytes `02 00 <len> 00 <name>`. They mark POUs, symbol tables (`USER1` is the default user table; `POU Symbols` is the system one), data block pages (default `Data Block`, plus user and wizard pages such as `PID0_DATA`, `ETH6_DATA`) and parameter names.
  - **Empty symbol table:** the script counts the printable strings stored under each name. `USER1 ... 0` means the user symbol table is empty, so the programmer used absolute addresses only.
  - **Default comments:** the texts "Network Title", "Network Comment", "PROGRAM COMMENTS" and "SUBROUTINE COMMENTS" mean nobody wrote comments. Search `strings.txt` for any other free text.
- **Data block records:** each record carries a size code (2 byte, 4 word, 8 double), area `0x10` (V memory), a 32-bit byte offset, a type (1 integer, 7 REAL) and the value.
  - **Restriction:** program code stores its operands in the same shape, so the script only accepts records after the last `POU Symbols` name (where the data block section starts).
  - **Pages:** each value is assigned to the nearest page name before it. A small user page can merge into the wizard page before it (in the reference file, `PIDA` merged into `PID0_DATA`); its values are still correct.
- **Wizard records:** text such as `PID Configuration for 1` or `ETH Configuration for 0`, followed by:
  - the data page and symbol names (`PID0_DATA`, `PID0_SYM`) and the generated subroutines (`PID1_INIT`, `PID_EXE`, `ETH6_CTRL` ...);
  - the V-memory table address (pattern `02 00 02 10 00 00 00 <u32>`): the PID loop table, the Ethernet configuration area;
  - two Windows SYSTEMTIME structures: when the configuration was created and when it was last modified;
  - float constants. For a PID loop, in order:
    - the setpoint range high (10.0, 9999.0 ...);
    - PV input scaling raw 6400 / 32000 (4–20 mA, unipolar with offset);
    - 0.1 and 0.9 (most likely the PV low/high alarm limits; not confirmed);
    - output scaling 32000 / 6400.
  - Ignore the large odd-looking floats: they are pointers, not constants.
- **PID loop table pages** (`PIDx_DATA`) also hold the autotune defaults: deviation 0.08, hysteresis 0.02, initial step 0.1, watchdog 7200 s. Their presence means the PID Tune Control Panel was usable.

## Reading the results

- **Download values, not live values.** Data block values are what Micro/WIN downloads. The running PLC may hold values since changed from the HMI, so a GxP document says "stored value, read back at IQ".
- **Cross-check before trusting.** Timer presets should give sensible times, scaling highs should fit the instrument, and alarm limits should sit inside their ranges.
- **Use the history.** The wizard dates give the project's history (for example "loop 2 added five years after loop 1"). That history often explains a program's structure: option bits, bolted-on blocks.
- **Pages are evidence of intent.** A page named after commissioning (here `COMM`) holds site-tuned setpoints. A page named `Version` holds a version stamp.
- **Unused values matter.** A value stored in the data block that the program never references is a finding: document its purpose or remove it.

## Not decoded yet

- **System block:** retentive ranges, outputs in STOP, the CPU password level. It sits near the CPU string. Read it in Micro/WIN and mark it as an open item.
- **Symbol table contents:** when not empty, the script only shows that strings exist. Extract names and comments from `strings.txt` by hand and confirm the layout before automating.
- **Status charts and HMI wizard configurations.**

If you decode one of these, add the method here and to `mwp_decode.py`, with the project version it was verified on.

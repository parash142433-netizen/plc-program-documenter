# Revising an FDS with new evidence (for example, values from the .mwp)

Load when an existing FDS must be updated: new values, a new source file, or review comments.

## Method

1. **Back up the current revision**, for example `fds.revA.bak.html`.
2. **Write an ops file** for `scripts/revise_exact.js`:
   - `rep`: `[old, new]` pairs. Each `old` must occur exactly once. Copy it from the file, never from memory.
   - `slice`: `[startMarker, endMarker, newContent]`, used to rewrite whole tables or sections.
   - `annotate`: `{ VW38: '10 s', VD64: '2.0', ... }`, which adds "= value" after every `<code>ADDR</code>` that isn't already followed by `=`, `×` or `÷`.
3. **Dry run first:** `node scripts/revise_exact.js fds.html ops.js --dry-run`. If any edit fails to match, nothing is written. Fix the ops, then run it for real.
4. **Review every annotation in context.** List each annotated address with its surrounding text and fix the awkward ones, such as "VW40 = 30 min minutes" or an example address in the conventions section:
   ```
   node -e "const h=require('fs').readFileSync(process.argv[1],'utf8');for(const m of h.matchAll(/<code>(V[WD]\d+)<\/code> = ([^<,;()]*)/g))console.log(h.slice(Math.max(0,m.index-45),m.index+m[0].length+35).replace(/<[^>]+>/g,'').replace(/\s+/g,' '))" fds.html
   ```
5. **Check what is still TBC:** `grep -n "TBC" fds.html`. Every remaining TBC must be something the new evidence can't answer.
6. **Revision bookkeeping:**
   - title block revision;
   - a revision history row saying what changed;
   - the key-figure counts;
   - the footer;
   - open items given a status (closed / partly closed / open);
   - each finding re-rated against the real values. Example: a scaling bug becomes latent when every stored Low limit is 0; an alarm-latch bug is confirmed by the real limits.
7. **Republish and re-export.** Republish the same file path (the link stays the same) and re-export Word and PDF with the new revision letter in the file names (`references/export-windows.md`).

## What new values usually change

- **Requirements** read with real numbers: "pump 1 starts VW38 = 10 s after running begins".
- **Captions** of timing and batch figures state the real durations.
- **The parameter table** gets "stored value" and "data page" columns, plus a group for stored-but-unused values (a new finding).
- **Signal descriptions** improve from the ranges. A function guessed earlier may need to be withdrawn, for example "divert valve" becoming "valve switched on a temperature, function TBC".
- **Hardware and history rows:** CPU firmware, tool version, wizard dates.

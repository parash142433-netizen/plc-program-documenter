#!/usr/bin/env python3
"""mwp_decode.py - unpack a STEP 7-Micro/WIN project (.mwp) and decode what it stores.

Usage:
    python -I mwp_decode.py <project.mwp> <out_dir>

Writes into <out_dir>:
    project.raw     the decompressed project body
    strings.txt     every printable run (offset, text) for manual review
    decoded.json    summary, data block pages, wizard records
and prints a readable summary.

What it finds (the format is undocumented; verified on a Micro/WIN 4.0 SP9 project):
  * header magic, Micro/WIN version, project name, CPU type and firmware
  * length-prefixed names: POUs, symbol tables, data block pages, wizard pages,
    with the count of printable strings stored under each (0 under a user
    symbol table means it is empty)
  * data block values: V-memory address, type and value, grouped by page
  * wizard records ("PID Configuration for 1", "ETH Configuration for 0", ...):
    V-memory table address, created/modified dates, float constants
Treat every decoded value as evidence to cross-check against the program logic,
not as ground truth: confirm a few values (timer presets, ranges) make sense.

plc-program-documenter (MIT License)
"""
import json
import os
import re
import struct
import sys
import zlib

LPN_RE = re.compile(rb'\x02\x00([\x01-\x3f])\x00([\x20-\x7e]+)')
REC_RE = re.compile(rb'\x02\x00([\x02\x04\x08])\x10\x00\x00\x00(....)\x01\x00\x00\x03\x01\x00{4}\x01\x00{4}\x01(.)(.)\x01', re.S)
WIZ_RE = re.compile(rb'([A-Z][A-Za-z0-9 ]{1,30}) Configuration for (\d+)')


def unpack(data):
    if data[:3] != b'GJK':
        print(f'warning: unexpected magic {data[:8]!r}; trying anyway')
    for off in range(8, min(len(data) - 2, 4096)):
        cmf, flg = data[off], data[off + 1]
        if cmf != 0x78 or (cmf * 256 + flg) % 31:
            continue
        try:
            raw = zlib.decompressobj().decompress(data[off:])
        except zlib.error:
            continue
        if len(raw) > 1024:
            expect = struct.unpack('<I', data[off - 4:off])[0] if off >= 4 else None
            return off, raw, expect
    raise SystemExit('no zlib stream found: not a Micro/WIN project, or a format this script does not know')


def names(raw):
    out = []
    for m in LPN_RE.finditer(raw):
        n, s = m.group(1)[0], m.group(2)
        if len(s) == n and n >= 3:
            out.append((m.start(), s.decode()))
    return out


def systemtimes(blk):
    found, i = [], 0
    while i + 16 <= len(blk):
        y, mo, dow, d, h, mi, s, ms = struct.unpack('<8H', blk[i:i + 16])
        if 1995 <= y <= 2100 and 1 <= mo <= 12 and dow <= 6 and 1 <= d <= 31 and h < 24 and mi < 60 and s < 60 and ms < 1000:
            found.append(f'{y:04d}-{mo:02d}-{d:02d} {h:02d}:{mi:02d}:{s:02d}')
            i += 16
        else:
            i += 1
    return found


def floats(blk):
    out = []
    for i in range(0, len(blk) - 3):
        v = struct.unpack('<f', blk[i:i + 4])[0]
        if v == v and 1e-3 <= abs(v) <= 1e6 and abs(round(v, 4) - v) < 1e-6 * max(1, abs(v)):
            out.append((i, round(v, 4)))
    return out


def main():
    if len(sys.argv) < 3:
        print(__doc__); sys.exit(2)
    src, outdir = sys.argv[1], sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    data = open(src, 'rb').read()
    off, raw, expect = unpack(data)
    open(os.path.join(outdir, 'project.raw'), 'wb').write(raw)
    runs = [(m.start(), m.group().decode('latin-1')) for m in re.finditer(rb'[\x20-\x7e]{4,}', raw)]
    with open(os.path.join(outdir, 'strings.txt'), 'w', encoding='utf-8') as f:
        for o, s in runs:
            f.write(f'{o:07x}  {s}\n')

    summary = {'zlib_offset': off, 'raw_bytes': len(raw), 'size_in_header': expect}
    ver = re.search(rb'\d+\.\d+\.\d+\.\d+', raw[:256])
    summary['microwin_version'] = ver.group().decode() if ver else None
    if ver:
        after = re.search(rb'[\x20-\x7e]{3,}', raw[ver.end():ver.end() + 128])
        summary['project_name'] = after.group().decode() if after else None
    cpu = re.search(rb'CPU \d{3}\w*\s+REL\s+\d\d\.\d\d', raw)
    summary['cpu'] = cpu.group().decode() if cpu else None

    lpn = names(raw)
    blocks = []
    for k, (o, n) in enumerate(lpn):
        end = lpn[k + 1][0] if k + 1 < len(lpn) else len(raw)
        inside = [s for so, s in runs if o + len(n) + 5 < so < end]
        blocks.append({'offset': o, 'name': n, 'strings_until_next_name': len(inside)})

    # data block values, grouped by the nearest preceding length-prefixed name
    # Program code stores operands in the same record shape, so only records after
    # the symbol tables (the last "POU Symbols" name) belong to the data block.
    start = max([o for o, n in lpn if n == 'POU Symbols'], default=0)
    summary['data_block_starts_at'] = start
    pages = {}
    order = []
    for m in REC_RE.finditer(raw, start):
        size = m.group(1)[0]
        addr_off = struct.unpack('<I', m.group(2))[0]
        typ = m.group(3)[0]
        v = raw[m.end():m.end() + 8]
        if typ == 7:
            addr, kind, val = f'VD{addr_off}', 'REAL', round(struct.unpack('<f', v[:4])[0], 6)
        elif size == 8:
            addr, kind, val = f'VD{addr_off}', 'DINT', struct.unpack('<i', v[:4])[0]
        elif size == 4:
            addr, kind, val = f'VW{addr_off}', 'INT', struct.unpack('<h', v[:2])[0]
        else:
            addr, kind, val = f'VB{addr_off}', 'BYTE', v[0]
        page = None
        for o, n in lpn:
            if o < m.start():
                page = n
            else:
                break
        if page not in pages:
            pages[page] = []; order.append(page)
        pages[page].append({'addr': addr, 'type': kind, 'value': val})

    wizards = []
    hits = list(WIZ_RE.finditer(raw))
    for k, m in enumerate(hits):
        end = hits[k + 1].start() if k + 1 < len(hits) else min(len(raw), m.start() + 512)
        blk = raw[m.start():end]
        tab = re.search(rb'\x02\x00\x02\x10\x00\x00\x00(....)', blk)
        subs = sorted({s.decode() for s in re.findall(rb'[A-Z][A-Z0-9]+_[A-Z0-9_]+', blk)})
        wizards.append({
            'record': m.group().decode(),
            'table_address': f'VB{struct.unpack("<I", tab.group(1))[0]}' if tab else None,
            'dates_created_modified': systemtimes(blk),
            'names': subs,
            'floats': floats(blk),
        })

    result = {'summary': summary, 'names': blocks,
              'pages': [{'name': p, 'values': pages[p]} for p in order], 'wizards': wizards}
    json.dump(result, open(os.path.join(outdir, 'decoded.json'), 'w'), indent=1)

    print('== Project')
    for k, v in summary.items():
        print(f'  {k}: {v}')
    print('\n== Length-prefixed names (POUs, symbol tables, pages; strings stored under each)')
    for b in blocks:
        print(f"  {b['offset']:07x}  {b['name']:<28} {b['strings_until_next_name']}")
    print('\n== Data block values')
    for p in order:
        vals = pages[p]
        print(f'  -- page {p!r}: {len(vals)} values')
        print('     ' + '  '.join(f"{x['addr']}={x['value']}" for x in vals))
    print('\n== Wizard records')
    for w in wizards:
        print(f"  {w['record']}: table {w['table_address']}, dates {w['dates_created_modified']}, names {w['names']}")
        print(f"     floats: {[v for _, v in w['floats']]}")
    print(f"\nwritten: {os.path.join(outdir, 'decoded.json')}")


if __name__ == '__main__':
    main()

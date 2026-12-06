#!/usr/bin/env python3
"""awl_xref.py - inventory and cross-reference an S7-200 STL export (.awl).

Usage:
    python -I awl_xref.py <program.awl> [--datablock datablock.json] [--json out.json]

Prints the block inventory, call graph, physical I/O, timers with presets, and
mechanical findings: zero/oversized S/R counts, addresses read but never written
by the program, addresses written but never read, addresses used exactly once,
duplicate networks, calls disabled with LDN SM0.0, self-moves, and outputs
written in more than one network. "Read but never written" is not automatically
a bug: HMI commands and data-block parameters look the same. Pass the JSON from
mwp_decode.py (decoded.json) to mark addresses that have a stored value.

plc-program-documenter (MIT License)
"""
import json
import re
import sys
from collections import defaultdict

ADDR_RE = re.compile(r'^(\*|&)?(SM|AIW|AQW|AC|HC|I|Q|V|M|S|L|T|C)(B|W|D)?(\d+)(?:\.(\d))?$')
SIZE = {None: 1, 'B': 1, 'W': 2, 'D': 4}
TIMER_RES = {}
for t in [32, 96]: TIMER_RES[t] = 0.001
for t in list(range(33, 37)) + list(range(97, 101)): TIMER_RES[t] = 0.01
for t in list(range(37, 64)) + list(range(101, 256)): TIMER_RES[t] = 0.1
TONR_RES = {}
for t in [0, 64]: TONR_RES[t] = 0.001
for t in list(range(1, 5)) + list(range(65, 69)): TONR_RES[t] = 0.01
for t in list(range(5, 32)) + list(range(69, 96)): TONR_RES[t] = 0.1

READ_ONLY_AREAS = {'SM', 'I', 'AIW', 'L', 'AC', 'HC'}
PHYSICAL_OUT = {'Q', 'AQW'}


def parse_addr(tok):
    m = ADDR_RE.match(tok.strip())
    if not m:
        return None
    ptr, area, size, num, bit = m.groups()
    if area in ('T', 'C'):
        return {'area': area, 'start': int(num), 'len': 1, 'bit': None, 'text': tok.strip(), 'ptr': bool(ptr)}
    if area in ('AIW', 'AQW'):
        return {'area': area, 'start': int(num), 'len': 2, 'bit': None, 'text': tok.strip(), 'ptr': bool(ptr)}
    return {'area': area, 'start': int(num), 'len': SIZE[size] if bit is None else 1,
            'bit': int(bit) if bit is not None else None, 'text': tok.strip(), 'ptr': bool(ptr)}


def overlaps(a, b):
    if a['area'] != b['area']:
        return False
    if a['start'] + a['len'] <= b['start'] or b['start'] + b['len'] <= a['start']:
        return False
    return a['bit'] is None or b['bit'] is None or a['bit'] == b['bit']


def parse(path):
    lines = open(path, encoding='latin-1').read().splitlines()
    blocks, cur, net = [], None, None
    section = None
    for raw in lines:
        line = raw.strip()
        m = re.match(r'^(ORGANIZATION_BLOCK|SUBROUTINE_BLOCK|INTERRUPT_BLOCK)\s+(\S+):(\S+)', line)
        if m:
            cur = {'kind': m.group(1).split('_')[0], 'name': m.group(2), 'id': m.group(3), 'params': [], 'networks': [], 'protected': False}
            blocks.append(cur); net = None; section = None
            continue
        if cur is None or not line:
            continue
        if line.startswith(('VAR_INPUT', 'VAR_OUTPUT', 'VAR_IN_OUT', 'VAR_TEMP', 'VAR')) and not line.startswith('VAR_') or line in ('VAR_INPUT', 'VAR_OUTPUT', 'VAR_IN_OUT', 'VAR_TEMP'):
            section = line
            continue
        if line == 'END_VAR':
            section = None
            continue
        if section:
            pm = re.match(r'^(\w+)\s*:\s*(\w+)', line)
            if pm and section in ('VAR_INPUT', 'VAR_OUTPUT', 'VAR_IN_OUT'):
                cur['params'].append((section, pm.group(1), pm.group(2)))
            continue
        if line.startswith(('TITLE=', 'BEGIN', 'END_')):
            continue
        nm = re.match(r'^Network\s+(\d+)', line)
        if nm:
            net = {'no': int(nm.group(1)), 'ins': []}
            cur['networks'].append(net)
            if 'password-protected' in line:
                cur['protected'] = True
            continue
        if line.startswith('//'):
            if 'password-protected' in line:
                cur['protected'] = True
            continue
        if net is None:
            continue
        im = re.match(r'^(\S+)\s*(.*)$', line)
        ops = [o.strip() for o in im.group(2).split(',')] if im.group(2) else []
        net['ins'].append((im.group(1), ops))
    return blocks


def access(mn, ops, sigs):
    """Return list of (operand, 'r'|'w'|'rw') for one instruction."""
    out = []
    a = lambda i, k: out.append((ops[i], k)) if i < len(ops) else None
    if mn in ('=', 'S', 'R', '=I', 'SI', 'RI'):
        a(0, 'w')
        if len(ops) > 1:
            a(1, 'r')
    elif re.match(r'^MOV[BWDR]$', mn) or mn in ('ITD', 'DTI', 'DTR', 'ROUND', 'TRUNC', 'BTI', 'ITB', 'ITS', 'DTS', 'RTS', 'BCDI', 'IBCD', 'SEG', 'DECO', 'ENCO', 'TODW'):
        a(0, 'r'); a(1, 'w')
    elif mn in ('BMB', 'BMW', 'BMD'):
        a(0, 'r'); a(1, 'w'); a(2, 'r')
    elif re.match(r'^[+\-*/][IDR]$', mn) or mn in ('MUL', 'DIV', 'ANDB', 'ANDW', 'ANDD', 'ORB', 'ORW', 'ORD', 'XORB', 'XORW', 'XORD'):
        a(0, 'r'); a(1, 'rw')
    elif re.match(r'^(INC|DEC|INV)[BWD]$', mn) or re.match(r'^(SL|SR|RL|RR)[BWD]$', mn) or mn == 'SWAP':
        a(0, 'rw')
        if len(ops) > 1:
            a(1, 'r')
    elif mn in ('TON', 'TOF', 'TONR', 'CTU', 'CTD', 'CTUD'):
        a(0, 'w'); a(1, 'r')
    elif mn == 'TODR':
        a(0, 'w')
    elif mn == 'CALL' and ops:
        params = sigs.get(ops[0], [])
        for i, op in enumerate(ops[1:]):
            kind = params[i][0] if i < len(params) else None
            out.append((op, {'VAR_INPUT': 'r', 'VAR_OUTPUT': 'w', 'VAR_IN_OUT': 'rw'}.get(kind, 'r')))
    else:
        for i in range(len(ops)):
            a(i, 'r')
    return out


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__); sys.exit(2)
    path = args[0]
    db = {}
    if '--datablock' in args:
        dbj = json.load(open(args[args.index('--datablock') + 1]))
        for page in dbj.get('pages', []):
            for rec in page['values']:
                db[rec['addr']] = (rec['value'], page['name'])
    blocks = parse(path)
    sigs = {b['id']: b['params'] for b in blocks}
    sigs.update({b['name']: b['params'] for b in blocks})

    refs = defaultdict(lambda: {'r': [], 'w': []})
    reads, writes = [], []
    timers, calls, findings = [], [], defaultdict(list)
    unknown = set()
    known_prefix = re.compile(r'^(LD|A|O|LDN|AN|ON|=|S|R|EU|ED|NOT|ALD|OLD|LPS|LRD|LPP|LDS|AENO|MOV|BM|[+\-*/][IDR]|INC|DEC|INV|SL|SR|RL|RR|TON|TOF|TONR|CTU|CTD|CTUD|CALL|ITD|DTI|DTR|ROUND|TRUNC|BTI|ITB|TODR|TODW|ATCH|DTCH|ENI|DISI|RETI|CRET|END|STOP|WDR|JMP|LBL|FOR|NEXT|MUL|DIV|AND|OR|XOR|SWAP|LD[BWDR]|A[BWDR]|O[BWDR]|SEG|DECO|ENCO|PID|NETR|NETW|XMT|RCV|HSC|PLS|FIFO|LIFO|FILL|FND|TBL|ATT)')
    for b in blocks:
        prev_sig = None
        seen = {}
        for net in b['networks']:
            sig = tuple((mn, tuple(ops)) for mn, ops in net['ins'])
            if sig and sig in seen:
                findings['duplicate network'].append(f"{b['id']} N{net['no']} repeats N{seen[sig]}")
            elif sig:
                seen[sig] = net['no']
            loc = f"{b['id']} N{net['no']}"
            for idx, (mn, ops) in enumerate(net['ins']):
                if not known_prefix.match(mn):
                    unknown.add(mn)
                if mn in ('S', 'R') and len(ops) > 1 and re.match(r'^\d+$', ops[1]):
                    n = int(ops[1])
                    if n == 0 or n > 255:
                        findings['S/R count outside 1-255'].append(f"{loc}: {mn} {', '.join(ops)}")
                if re.match(r'^MOV[BWDR]$', mn) and len(ops) == 2 and ops[0] == ops[1]:
                    findings['self-move (no effect)'].append(f"{loc}: {mn} {', '.join(ops)}")
                if mn == 'CALL':
                    calls.append((b['id'], ops[0], net['no']))
                    if idx > 0 and net['ins'][idx - 1] == ('LDN', ['SM0.0']):
                        findings['call disabled by LDN SM0.0'].append(f"{loc}: CALL {', '.join(ops)}")
                if mn in ('TON', 'TOF', 'TONR') and ops:
                    tn = int(re.sub(r'\D', '', ops[0]))
                    res = (TONR_RES if mn == 'TONR' else TIMER_RES).get(tn)
                    pt = ops[1] if len(ops) > 1 else '?'
                    secs = f"{int(pt.lstrip('+')) * res:g} s" if res and re.match(r'^\+?\d+$', pt) else (f"{pt} x {res:g} s" if res else pt)
                    timers.append((ops[0], mn, pt, secs, loc))
                for op, kind in access(mn, ops, sigs):
                    ad = parse_addr(op)
                    if not ad or ad['ptr']:
                        continue
                    for k in kind:
                        refs[ad['text']][k].append(loc)
                        (reads if k == 'r' else writes).append(ad)
    # --- report ---
    print('== Blocks')
    for b in blocks:
        p = ', '.join(f"{n}:{t}{'(in)' if s == 'VAR_INPUT' else '(out)' if s == 'VAR_OUTPUT' else '(in/out)'}" for s, n, t in b['params'])
        print(f"  {b['id']:<6} {b['kind']:<12} {b['name']:<22} networks={len(b['networks']):<4}{' PROTECTED' if b['protected'] else ''}{('  params: ' + p) if p else ''}")
    print('\n== Call graph')
    for caller, callee, n in calls:
        name = next((x['name'] for x in blocks if x['id'] == callee), '')
        print(f"  {caller} N{n} -> {callee} {name}")
    def io(area, bits=True):
        s = sorted({k for k in refs if parse_addr(k)['area'] == area}, key=lambda x: (parse_addr(x)['start'], parse_addr(x)['bit'] or 0))
        return s
    print('\n== Physical I/O used')
    for area, label in (('I', 'Digital inputs'), ('Q', 'Digital outputs'), ('AIW', 'Analog inputs'), ('AQW', 'Analog outputs')):
        s = io(area)
        print(f"  {label} ({len(s)}): {' '.join(s)}")
    print('\n== Timers (resolution from the timer number)')
    for t in sorted(timers, key=lambda x: int(re.sub(r'\D', '', x[0]))):
        print(f"  {t[0]:<5} {t[1]:<5} preset {t[2]:<8} = {t[3]:<14} {t[4]}")
    # cross-reference findings
    def covered(ad, pool):
        return any(overlaps(ad, w) for w in pool)
    rnw, wnr, once = [], [], []
    for text, rw in refs.items():
        ad = parse_addr(text)
        if ad['area'] in ('L',):
            continue
        n = len(rw['r']) + len(rw['w'])
        if rw['r'] and not covered(ad, writes) and ad['area'] not in READ_ONLY_AREAS and ad['area'] not in ('T', 'C'):
            note = f"  [data block {db[text][1]}: {db[text][0]}]" if text in db else ''
            rnw.append(f"{text:<8} read at {', '.join(sorted(set(rw['r']))[:4])}{note}")
        if rw['w'] and not covered(ad, reads) and ad['area'] not in PHYSICAL_OUT and ad['area'] not in ('T', 'C'):
            wnr.append(f"{text:<8} written at {', '.join(sorted(set(rw['w']))[:4])}")
        if n == 1 and ad['area'] not in READ_ONLY_AREAS:
            once.append(f"{text:<8} {('read' if rw['r'] else 'written')} only at {(rw['r'] or rw['w'])[0]}")
    for text, rw in refs.items():
        ad = parse_addr(text)
        if ad['area'] == 'Q':
            coil = [loc for loc in rw['w']]
            if len(set(coil)) > 1:
                findings['output written in more than one network'].append(f"{text}: {', '.join(sorted(set(coil)))}")
    # Stored parameters (they have a data-block value) are expected to be read-only: list them apart,
    # so the bits and words with no source of value stand out. Single-use bits are mostly HMI
    # commands, so the typo list keeps only bytes/words/doubles with no stored value.
    stored = [x for x in rnw if '[data block' in x]
    nosource = [x for x in rnw if '[data block' not in x]
    parsed = {k: parse_addr(k) for k in refs}
    def isolated(text):
        me = parsed[text]
        return not any(k != text and overlaps(me, other) for k, other in parsed.items())
    once = [x for x in once if parsed[x.split()[0]]['bit'] is None and x.split()[0] not in db and isolated(x.split()[0])]
    findings['read but never written, no stored value (HMI command, or bug)'] = sorted(nosource)
    findings['read-only parameters with a stored value'] = [' '.join(sorted(x.split()[0] for x in stored))] if stored else []
    findings['written but never read by the program (status for HMI/SCADA, or dead)'] = sorted(wnr)
    findings['word/byte addresses referenced exactly once, no stored value (check for typos)'] = sorted(once)
    print('\n== Findings')
    for k, v in findings.items():
        print(f"  -- {k}: {len(v)}")
        for x in v:
            print(f"     {x}")
    if unknown:
        print(f"\n== Mnemonics not classified (treated as read-only): {' '.join(sorted(unknown))}")
    if '--json' in args:
        out = {'blocks': [{k: b[k] for k in ('id', 'name', 'kind', 'protected')} | {'networks': len(b['networks']), 'params': b['params']} for b in blocks],
               'calls': calls, 'timers': timers, 'findings': findings,
               'io': {a: io(a) for a in ('I', 'Q', 'AIW', 'AQW')}}
        json.dump(out, open(args[args.index('--json') + 1], 'w'), indent=1)


if __name__ == '__main__':
    main()

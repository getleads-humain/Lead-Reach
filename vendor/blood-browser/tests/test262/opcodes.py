#!/usr/bin/env python3
"""Check the shared 7-bit register opcode space after merging compiler work."""
import re
from pathlib import Path

js = Path(__file__).resolve().parents[2] / 'pkg/engine/js'
ops = {}
for part in ['bytecode', 'generator', 'async', 'module', 'using', 'fast', 'lexical']:
    path = js / (part + '.blood')
    if not path.exists():
        continue
    for name, value in re.findall(r'^(?:priv )?const (\w+): u32 = (\d+)$', path.read_text(), re.M):
        n = int(value)
        if name in ('TOP_OPTIONAL', 'ENV_INLINE', 'ENV_FIRST'):
            continue
        # Opcodes above 90 live in several modules; smaller constants in
        # those modules are slots, suspension states or modes, not opcodes.
        if part not in ('bytecode', 'lexical') and n < 91:
            continue
        # From 128 on they share RARE, which has a byte for the number.
        if n >= 256:
            raise SystemExit(f'{name} does not fit in a byte: {n}')
        for code in range(n, n + (22 if name == 'BIN' else 1)):
            if code in ops:
                raise SystemExit(f'opcode {code} assigned to both {ops[code]} and {name}')
            ops[code] = name
print('unassigned opcodes:', sorted(set(range(128)) - ops.keys()))

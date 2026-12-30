"""Run the native mutation probe on AVIF files or IVF first packets.

A nonzero exit (including a trap), signal, or timeout fails the run. Replay
one AVIF case with: probe source.avif fuzz 1 INDEX. For raw AV1, pass the
first packet as a low-overhead OBU stream and use fuzz-av1.
"""
import subprocess
import sys
import tempfile
from pathlib import Path

probe, count, *inputs = sys.argv[1:]
if not inputs:
    raise SystemExit("usage: mutate.py PROBE COUNT FILE...")
with tempfile.TemporaryDirectory() as temp:
    for name in inputs:
        src = Path(name)
        print(src.name, flush=True)
        mode = 'fuzz'
        if src.suffix == '.ivf':
            packet = src.read_bytes()
            src = Path(temp) / 'packet.obu'
            src.write_bytes(packet[44:44+int.from_bytes(packet[32:36], 'little')])
            mode = 'fuzz-av1'
        subprocess.run([probe, src, mode, count], timeout=60, check=True)
print(f'{len(inputs)*int(count)} mutations completed')

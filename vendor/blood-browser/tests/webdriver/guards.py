"""Diagnose generic Puppeteer UnsupportedOperation failures in a separate run.

Never changes the all-case results. Check the same pinned client, binary,
test IDs and actual first throw site, rather than assuming CDP from a title.
"""
import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import signal
import sys
import tempfile
from types import SimpleNamespace

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('report',type=Path)
parser.add_argument('--evidence',type=Path)
args = parser.parse_args()
here = Path(__file__).parent.resolve()
suites = here.parent/'suites'
sys.path.insert(0,str(suites))
runner = runpy.run_path(str(suites/'run'))
signal.signal(signal.SIGTERM,runner['terminate'])
data = json.loads(args.report.read_text())
assert data['suite'] == 'puppeteer-native' and data['shard'].startswith('all ')
assert list(runner['PINS']['pp']) == data['upstream']
exe = Path(data['blood']['binary'])
assert hashlib.sha256(exe.read_bytes()).hexdigest() == data['blood']['sha256']
cases = {name for name,row in data['blood']['tests'].items()
         if data['chrome']['tests'][name]['status']=='passed' and row['error']=='UnsupportedOperation'}
assert cases, 'no ambiguous failures'
root = runner['prepare']('pp')
expr = '^(?:' + '|'.join(re.escape(k.split('::',1)[1]) for k in sorted(cases)) + ')$'
opt = SimpleNamespace(suite=data['suite'],key='pp',i=1,n=1,timeout=data['timeout'],grep=expr)
with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp)
    journal, log, evidence = [path/n for n in ('journal','log','evidence')]
    journal.touch()
    evidence.touch()
    env = dict(os.environ, BINARY=str(exe), JOURNAL=str(journal), GUARD_LOG=str(evidence))
    env.pop('CI',None)
    cmd = runner['javascript'](opt,root,env)
    cmd[cmd.index('--reporter')+1] = here/'guards.cjs'
    cmd[1:1] = ['--enable-source-maps','--import',suites/'native.mjs']
    rc = runner['watch'](cmd,root,env,log,journal,100)
    actual = runner['read_journal'](journal,'interrupted')
    found = {row['id']:row for row in map(json.loads,evidence.read_text().splitlines())}
    print(len(cases),'original,',len(actual),'diagnostic cases,',len(cases & found.keys()),'mapped throw sites')
    hits = Counter()
    proof = {}
    for name in sorted(cases):
        row = found.get(name)
        if not row or not row['gated'] or actual.get(name,{}).get('error') != 'UnsupportedOperation':
            print('not classified:', name, row and (row['file'],row['line']))
        else:
            hits[(row['file'],row['line'])] += 1
            proof[name] = f"{row['file']}:{row['line']}"
    if args.evidence:
        args.evidence.write_text(json.dumps(dict(sha256=data['blood']['sha256'],
                                                 upstream=data['upstream'], guards=proof),indent=2))
    print('explicit cdpSupported guards:',sum(hits.values()),hits)

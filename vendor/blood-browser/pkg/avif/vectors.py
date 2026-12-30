"""Download AOM public AV1 IVF vectors to a local directory. No Argon suite."""
import base64
import hashlib
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

REV = 'e0998479b3383b3e7f1cc62b5d8d44594e99287e'
DEST = Path(sys.argv[1])
DEST.mkdir(parents=True, exist_ok=True)

def fetch(url):
    return subprocess.check_output(['curl','--max-filesize','24000000','--max-time','25',
                                    '-fsSL','--retry','1',url],timeout=55)

def get(entry):
    digest, name = entry
    path = DEST / name
    if path.exists() and hashlib.sha1(path.read_bytes()).hexdigest()==digest:
        return
    data = fetch('https://storage.googleapis.com/aom-test-data/'+name)
    if hashlib.sha1(data).hexdigest()!=digest:
        raise ValueError(f'Bad fixture: {name}')
    path.write_bytes(data)

listing=base64.b64decode(fetch(f'https://aomedia.googlesource.com/aom/+/{REV}/test/test-data.sha1?format=TEXT'))
entries=re.findall(r'^([0-9a-f]{40}) \*(av1-[\w.-]+\.ivf)$',listing.decode(),re.M)
with ThreadPoolExecutor(max_workers=3) as pool:
    list(pool.map(get,entries))
print('Verified',len(entries),'IVF fixtures')

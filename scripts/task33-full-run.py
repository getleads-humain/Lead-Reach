#!/usr/bin/env python3
"""Full-run one campaign stream end-to-end and time every phase."""
import json, sys, time, http.client

COOKIE = open('/tmp/cookies.txt').read().strip()
cid = sys.argv[1]
enrich = int(sys.argv[2]) if len(sys.argv) > 2 else 3

conn = http.client.HTTPConnection('localhost', 3000, timeout=60)
t0 = time.time()
phase_times = {}
conn.request('POST', f'/api/campaigns/{cid}/stream', body=json.dumps({'enrichCount': enrich}),
             headers={'Content-Type': 'application/json', 'Accept': 'text/event-stream', 'Cookie': COOKIE})
resp = conn.getresponse()
print('HTTP', resp.status)
buf = ''
cur = None
leads = []
enriched = []
errors = []
last_phase = None
while True:
    chunk = resp.read1(65536)
    if not chunk:
        break
    buf += chunk.decode('utf-8', errors='replace')
    while '\n\n' in buf:
        block, buf = buf.split('\n\n', 1)
        ev, data = None, None
        for line in block.split('\n'):
            if line.startswith('event: '): ev = line[7:].strip()
            elif line.startswith('data: '):
                try: data = json.loads(line[6:])
                except Exception: pass
        if not ev: continue
        now = round(time.time() - t0, 1)
        if ev == 'pipeline_progress' and data:
            ph = data.get('phase')
            if ph != last_phase:
                phase_times[ph] = now
                print(f"[{now:>7}s] PHASE {ph}: {str(data.get('message'))[:100]}")
                last_phase = ph
        elif ev == 'lead_created':
            leads.append(data.get('companyName'))
        elif ev == 'lead_enriched':
            enriched.append((data.get('companyName'), data.get('dataCompleteness')))
            print(f"[{now:>7}s] ENRICHED {data.get('companyName')} completeness={data.get('dataCompleteness')}")
        elif ev == 'error':
            errors.append(str(data.get('message'))[:150])
            print(f"[{now:>7}s] ERROR {str(data.get('message'))[:130]}")
        elif ev == 'done':
            print(f"[{now:>7}s] DONE summary={json.dumps(data.get('summary'))}")
            print(f"\nTOTAL TIME: {now}s | leads={len(leads)} enriched={len(enriched)} errors={len(errors)}")
            sys.exit(0)
print('STREAM ENDED WITHOUT done EVENT — total', round(time.time()-t0, 1), 's')
print('leads:', len(leads), 'enriched:', len(enriched), 'errors:', errors[:5])

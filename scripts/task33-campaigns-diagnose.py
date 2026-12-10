#!/usr/bin/env python3
"""
Task 33 diagnostic: Campaigns e2e — discovery reliability across unique query types.

For each test campaign:
  1. POST /api/campaigns (create, autoRun=false)
  2. POST /api/campaigns/[id]/stream  (SSE)
  3. Read events until discovery completes (step_complete stepIndex=0) or
     `done`, then abort the stream (discovery-focus pass) — capture:
       - discovery query used
       - candidates found (from step_progress partialData)
       - lead_created count
       - any error events
  4. Record pipeline-status right after abort.

Usage: python3 scripts/task33-campaigns-diagnose.py [--full]
  --full  = don't abort after discovery; run the whole stream (enrichment
            included, enrichCount=1) and capture the final done summary.
"""
import json
import subprocess
import sys
import time
import urllib.request
import http.client
import ssl

BASE = 'http://localhost:3000'
COOKIE = open('/tmp/cookies.txt').read().strip()

TESTS = [
    {
        'label': 'niche-b2b-product',
        'body': {
            'name': 'Saffron Bulb Suppliers - High Yield Indoor Vertical Farming',
            'searchKeywords': 'saffron bulb suppliers',
            'targetIndustry': 'Agriculture',
            'targetLocation': 'Netherlands',
        },
    },
    {
        'label': 'local-service',
        'body': {
            'name': 'Vegan Bakeries in Austin',
            'targetIndustry': 'Food & Beverage',
            'targetLocation': 'Austin, TX, USA',
        },
    },
    {
        'label': 'unique-odd-query',
        'body': {
            'name': 'Fishing Net Recycling Companies',
            'searchKeywords': 'companies that recycle fishing nets',
            'targetLocation': 'Norway',
        },
    },
    {
        'label': 'generic-name-industry-only',
        'body': {
            'name': 'Test Campaign Alpha',
            'targetIndustry': 'Accounting',
            'targetLocation': 'Dubai, UAE',
        },
    },
    {
        'label': 'niche-service-real-estate',
        'body': {
            'name': 'Drone Photography for Real Estate',
            'searchKeywords': 'real estate drone photography services',
            'targetLocation': 'Dubai, UAE',
        },
    },
    {
        'label': 'bare-generic-name',
        'body': {
            'name': 'My Campaign',
        },
    },
]


def api(method, path, body=None, timeout=30):
    req = urllib.request.Request(
        BASE + path,
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={
            'Content-Type': 'application/json',
            'Cookie': COOKIE,
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode())


def stream_campaign(campaign_id, full=False, max_seconds=420):
    """Read the SSE stream. If full=False, abort after discovery completes."""
    conn = http.client.HTTPConnection('localhost', 3000, timeout=30)
    start = time.time()
    events = []
    summary = {
        'discoveryQuery': None,
        'candidates': 0,
        'relevant': None,
        'leadsCreated': [],
        'errors': [],
        'minedListicles': False,
        'endedBy': None,
        'doneSummary': None,
        'finalPhase': None,
    }
    try:
        conn.request(
            'POST',
            f'/api/campaigns/{campaign_id}/stream',
            body=json.dumps({'enrichCount': 1}),
            headers={
                'Content-Type': 'application/json',
                'Accept': 'text/event-stream',
                'Cookie': COOKIE,
            },
        )
        resp = conn.getresponse()
        if resp.status != 200:
            summary['endedBy'] = f'http_{resp.status}'
            return summary
        buf = ''
        cur_event = None
        while time.time() - start < max_seconds:
            chunk = resp.read1(65536)
            if not chunk:
                summary['endedBy'] = 'stream_closed'
                break
            buf += chunk.decode('utf-8', errors='replace')
            while '\n\n' in buf:
                block, buf = buf.split('\n\n', 1)
                ev, data = None, None
                for line in block.split('\n'):
                    if line.startswith('event: '):
                        ev = line[7:].strip()
                    elif line.startswith('data: '):
                        try:
                            data = json.loads(line[6:])
                        except Exception:
                            data = None
                if ev is None:
                    continue
                events.append((ev, data))
                if ev == 'stream_open' and data:
                    summary['discoveryQuery'] = data.get('discoveryQuery')
                elif ev == 'step_progress' and data and data.get('stepIndex') == 0:
                    pd = data.get('partialData') or {}
                    if pd.get('candidateCount'):
                        summary['candidates'] = max(summary['candidates'], pd['candidateCount'])
                    if 'filteredIrrelevant' in (pd or {}):
                        summary['relevant'] = pd.get('candidateCount')
                elif ev == 'step_progress' and data and 'mining' in str(data.get('message', '')).lower():
                    summary['minedListicles'] = True
                elif ev == 'lead_created' and data:
                    summary['leadsCreated'].append(data.get('companyName'))
                elif ev == 'pipeline_progress' and data:
                    summary['finalPhase'] = data.get('phase')
                    if data.get('phase') in ('error', 'complete'):
                        pass
                elif ev == 'error' and data:
                    summary['errors'].append(str(data.get('message'))[:160])
                elif ev == 'done' and data:
                    summary['doneSummary'] = data.get('summary')
                    summary['endedBy'] = 'done'
                    return summary
                # Discovery-only mode: abort after discovery step completes
                if not full and ev == 'step_complete' and data and data.get('stepIndex') == 0:
                    time.sleep(1.5)  # let lead_created events flush
                    summary['endedBy'] = 'aborted_after_discovery'
                    # drain briefly for trailing lead_created
                    conn.close()
                    return summary
        summary['endedBy'] = summary['endedBy'] or 'timeout'
    except Exception as e:
        summary['endedBy'] = f'exc:{type(e).__name__}:{str(e)[:80]}'
    finally:
        try:
            conn.close()
        except Exception:
            pass
    # re-scan events captured so far (in case of early exit paths)
    return summary


def main():
    full = '--full' in sys.argv
    results = []
    for t in TESTS:
        label = t['label']
        print(f"\n{'='*70}\n[{label}] create: {t['body'].get('name')!r}")
        try:
            camp = api('POST', '/api/campaigns', t['body'] | {'autoRun': False})
            cid = camp['id']
            print(f"  created {cid[:8]}… status={camp['status']}")
        except Exception as e:
            print(f"  CREATE FAILED: {e}")
            results.append({'label': label, 'error': str(e)})
            continue

        t0 = time.time()
        s = stream_campaign(cid, full=full)
        dur = round(time.time() - t0, 1)
        print(f"  query={s['discoveryQuery']!r}")
        print(f"  candidates={s['candidates']} leadsCreated={len(s['leadsCreated'])} "
              f"endedBy={s['endedBy']} ({dur}s)")
        if s['leadsCreated']:
            print(f"  leads: {s['leadsCreated'][:6]}")
        if s['errors']:
            print(f"  ERRORS: {s['errors'][:3]}")
        if s['doneSummary']:
            print(f"  doneSummary: {s['doneSummary']}")

        # DB truth a moment later
        time.sleep(1.0)
        try:
            st = api('GET', f'/api/campaigns/{cid}/pipeline-status')
            print(f"  status after: pipelineStatus={st['pipelineStatus']} "
                  f"leads={st['summary']['leadsFound']} "
                  f"stages={ {k: v['status'] for k, v in st['stages'].items()} }")
            camp_after = api('GET', '/api/campaigns')
            me = [c for c in camp_after if c['id'] == cid][0]
            print(f"  campaign.status={me['status']} leadsFound={me['leadsFound']}")
        except Exception as e:
            print(f"  status check failed: {e}")
        results.append({'label': label, 'cid': cid, **{k: v for k, v in s.items()}})

    print(f"\n{'='*70}\n=== SUMMARY ({'FULL' if full else 'DISCOVERY-ONLY'}) ===")
    for r in results:
        print(f"{r['label']:32} leads={len(r.get('leadsCreated', [])):3} "
              f"cands={r.get('candidates', 0):3} ended={r.get('endedBy')} "
              f"errs={len(r.get('errors', []))}")


if __name__ == '__main__':
    main()

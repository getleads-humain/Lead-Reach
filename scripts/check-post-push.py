#!/usr/bin/env python3
"""Check CI workflow runs + CodeQL alert #533 status after the push."""
import json
import urllib.request

def read_token():
    with open('.env') as f:
        for line in f:
            if line.startswith('GITHUB_TOKEN='):
                return line.split('=', 1)[1].strip()
    raise SystemExit('no token')

TOKEN = read_token()
REPO = 'getleads-humain/Lead-Reach'
HEADERS = {
    'Authorization': f'token {TOKEN}',
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'leadreach-ops',
}

def api(path):
    req = urllib.request.Request(f'https://api.github.com{path}', headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        return {'_http_error': e.code}

# 1. Recent workflow runs
runs = api(f'/repos/{REPO}/actions/runs?per_page=6')
print('=== recent workflow runs ===')
for run in runs.get('workflow_runs', []):
    print(f"{run['name'][:32]:32} | {run['head_sha'][:7]} | {run['status']:9} | {run['conclusion']}")

# 2. Open code scanning alerts
alerts = api(f'/repos/{REPO}/code-scanning/alerts?state=open&per_page=20')
print('\n=== OPEN code scanning alerts ===')
if isinstance(alerts, list):
    if not alerts:
        print('(none — all clear)')
    for a in alerts:
        rule = a.get('rule', {}).get('id', '?')
        loc = (a.get('most_recent_instance', {}).get('location', {}) or {}).get('path', '?')
        print(f"#{a['number']} | {rule} | {loc}")
else:
    print(alerts)

# 3. Specifically alert #533 history
a533 = api(f'/repos/{REPO}/code-scanning/alerts/533')
print('\n=== alert #533 ===')
if '_http_error' in a533:
    print(a533)
else:
    print(f"state: {a533.get('state')} | rule: {a533.get('rule', {}).get('id')} | "
          f"created: {a533.get('created_at')} | closed_at: {a533.get('closed_at')}")

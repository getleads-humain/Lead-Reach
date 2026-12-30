#!/usr/bin/env python3
"""Audit the six core tools' API surface with an authenticated session.

Dashboard / Prospect Discovery / ICP Builder / Campaigns / Leads / Agents.
GETs every primary endpoint, records status + payload health, exercises
minimal safe mutations where they are part of the tool's own loop.
"""
import json
import base64
import urllib.request
import urllib.error
import sys

BASE = 'http://localhost:3000'


def env_get(key: str) -> str:
    for line in open('.env'):
        line = line.strip()
        if line.startswith(key + '='):
            return line.split('=', 1)[1]
    return ''


REF = env_get('NEXT_PUBLIC_SUPABASE_URL').split('//')[1].split('.')[0]
SESSION = json.load(open('/tmp/audit-session.json'))
COOKIE = f"sb-{REF}-auth-token={base64.b64encode(json.dumps(SESSION).encode()).decode()}"


def call(method: str, path: str, body: dict | None = None, timeout: int = 30) -> tuple[int, dict | list | str]:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={
        'Cookie': COOKIE,
        'Content-Type': 'application/json',
        'apikey': env_get('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    })
    try:
        r = urllib.request.urlopen(req, timeout=timeout)
        raw = r.read().decode()
        try:
            return r.status, json.loads(raw)
        except Exception:
            return r.status, raw[:200]
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw[:200]
    except Exception as e:
        return 0, f'EXC {type(e).__name__}: {e}'


def health(status: int, payload) -> str:
    if status == 0:
        return 'TRANSPORT-FAIL'
    if 200 <= status < 300:
        if isinstance(payload, dict):
            if payload.get('success') is False:
                return 'OK-BUT-success:false'
            if payload.get('error'):
                return 'OK-BUT-error-field'
            return 'OK'
        if isinstance(payload, list):
            return 'OK(list)'
        return 'OK'
    return f'HTTP-{status}'


results: list[tuple[str, str, int, str]] = []


def probe(tool: str, method: str, path: str, body: dict | None = None, note: str = '', timeout: int = 30):
    status, payload = call(method, path, body, timeout)
    summary = ''
    if isinstance(payload, dict):
        keys = list(payload.keys())[:6]
        summary = f"keys={keys}"
        for k in ('error', 'message'):
            if payload.get(k):
                summary += f" {k}={str(payload[k])[:100]}"
    elif isinstance(payload, list):
        summary = f"items={len(payload)}"
    else:
        summary = str(payload)[:100]
    results.append((tool, f'{method} {path}', status, f'{health(status, payload)} | {summary} | {note}'))


# ── 1. Dashboard ──
probe('Dashboard', 'GET', '/api/dashboard/stats')
probe('Dashboard', 'GET', '/api/agents')
probe('Dashboard', 'GET', '/api/campaigns')
probe('Dashboard', 'GET', '/api/proactive-insights')

# ── 2. Prospect Discovery ──
probe('ProspectDiscovery', 'GET', '/api/prospect-discovery/health')
probe('ProspectDiscovery', 'GET', '/api/prospect-discovery/sessions')

# ── 3. ICP Builder ──
probe('ICP', 'GET', '/api/icp')
probe('ICP', 'GET', '/api/identity')  # ICP view references identity

# ── 4. Campaigns ──
probe('Campaigns', 'GET', '/api/campaigns')
probe('Campaigns', 'GET', '/api/campaigns/pipeline-status-batch')

# ── 5. Leads ──
probe('Leads', 'GET', '/api/leads')
probe('Leads', 'GET', '/api/lead-intelligence')

# ── 6. Agents (workforce) ──
probe('Agents', 'GET', '/api/workforce')
probe('Agents', 'GET', '/api/tokens')

# ── Auth/health baseline ──
probe('Baseline', 'GET', '/api/auth/profile')
probe('Baseline', 'GET', '/api/health')

print(f"{'TOOL':<18} {'ENDPOINT':<44} {'ST':>3}  RESULT")
print('-' * 140)
fails = 0
for tool, ep, st, res in results:
    flag = '' if res.startswith('OK') or 'HTTP-4' not in res else ' <<<'
    if not res.startswith('OK'):
        fails += 1
    print(f"{tool:<18} {ep:<44} {st:>3}  {res}{flag}")
print(f"\n{len(results)} probes, {fails} not-OK")

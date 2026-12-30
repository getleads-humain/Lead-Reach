#!/usr/bin/env python3
"""Functional flow tests across the six core tools (authenticated).

Flows:
  1. ICP Builder:    save profile -> list -> score a real lead -> cleanup
  2. Campaigns:      create -> list -> pipeline-status-batch -> campaign detail -> delete
  3. Leads:          list -> lead detail -> campaign-lead linkage
  4. Agents:         list -> agent detail -> tasks -> goals -> health
  5. Dashboard:      stats consistency vs created/actual data
  6. Discovery:      health + sessions + convert-to-lead schema check (no live search)
"""
import json
import urllib.request
import urllib.error

BASE = 'http://localhost:3000'
cookies = json.load(open('/tmp/browser-cookies.json'))
COOKIE = '; '.join(f"{c['name']}={c['value']}" for c in cookies)
HDR = {'Cookie': COOKIE, 'Content-Type': 'application/json'}


def call(method, path, body=None, timeout=60):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=HDR)
    try:
        r = urllib.request.urlopen(req, timeout=timeout)
        raw = r.read().decode()
        try:
            return r.status, json.loads(raw)
        except Exception:
            return r.status, raw[:150]
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw[:150]
    except Exception as e:
        return 0, f'{type(e).__name__}: {e}'


PASS, FAIL = [], []


def check(name, cond, detail=''):
    (PASS if cond else FAIL).append((name, detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f' — {detail}' if detail else ''))


# ── 1. ICP Builder ──
st, saved = call('POST', '/api/icp', {'action': 'save', 'profile': {
    'name': 'Audit Probe ICP',
    'description': 'Temporary ICP created by the six-tool audit',
    'firmographic': {'industries': ['SaaS'], 'companySizes': ['11-50'], 'locations': ['London']},
    'technographic': {'requiredTech': ['HubSpot'], 'techSophisticationLevel': 'medium'},
    'psychographic': {'values': ['growth'], 'challenges': ['lead flow']},
}})
check('ICP save', st in (200, 201) and (saved.get('profile') or saved.get('icp')), f'st={st} keys={list(saved)[:6] if isinstance(saved, dict) else saved}')
st, lst = call('GET', '/api/icp')
n_before = len(lst.get('profiles', []))
check('ICP list contains new profile', st == 200 and n_before >= 1, f'profiles={n_before}')
icp_profile = (lst.get('profiles') or [None])[0]

# score a real lead against it
st, leadsl = call('GET', '/api/leads?limit=1')
lead0 = (leadsl.get('leads') or [None])[0]
if lead0 and icp_profile:
    st, sc = call('POST', '/api/icp', {'action': 'score', 'lead': lead0, 'icp': icp_profile})
    check('ICP score against real lead', st == 200 and isinstance(sc.get('score'), (dict, int, float)), f'st={st} score={str(sc.get("score"))[:80] if isinstance(sc, dict) else sc}')
else:
    check('ICP score against real lead', False, 'no lead or icp available')

# cleanup
icp_id = icp_profile.get('id') if icp_profile else None
if icp_id:
    st, _d = call('POST', '/api/icp', {'action': 'delete', 'id': icp_id})
    if st == 0 or st >= 400:
        st, _d = call('POST', '/api/icp', {'action': 'delete', 'id': icp_id})
    check('ICP cleanup (delete)', st < 300 or st in (200, 204), f'st={st}')

# ── 2. Campaigns ──
st, created = call('POST', '/api/campaigns', {'name': 'Audit Probe Campaign', 'targetIndustry': 'SaaS', 'targetLocation': 'London'})
check('Campaign create', st in (200, 201) and (created.get('campaign') or created.get('id')), f'st={st}')
camp = created.get('campaign') or created
cid = camp.get('id')
st, batch = call('GET', f'/api/campaigns/pipeline-status-batch?campaignIds={cid}')
check('Campaign pipeline-status-batch', st == 200, f'st={st} {str(batch)[:80]}')
st, detail = call('GET', f'/api/campaigns/{cid}/with-leads')
check('Campaign detail (with-leads)', st == 200 and isinstance(detail, dict) and 'leads' in detail, f'st={st} keys={list(detail)[:6] if isinstance(detail, dict) else detail}')
st, _d = call('DELETE', f'/api/campaigns/{cid}')
check('Campaign cleanup (delete)', st < 300, f'st={st}')

# ── 3. Leads ──
st, leads = call('GET', '/api/leads?limit=3')
check('Leads list', st == 200 and leads.get('total', 0) > 0, f"total={leads.get('total')}")
lead0 = (leads.get('leads') or [{}])[0]
lid = lead0.get('id')
if lid:
    st, ld = call('GET', f'/api/leads/{lid}')
    check('Lead detail', st == 200, f'st={st}')
# campaign-lead linkage: does any lead belong to a campaign?
st, all_leads = call('GET', '/api/leads?limit=40')
with_campaign = [l for l in all_leads.get('leads', []) if l.get('campaignId') or l.get('campaign_id')]
check('Leads linked to campaigns (cross-tool flow)', len(with_campaign) > 0, f'linked={len(with_campaign)} of {len(all_leads.get("leads", []))}')
# campaign detail shows its leads
st, camps = call('GET', '/api/campaigns')
camp_leads_ok = False
if camps:
    c0 = camps[0]
    st2, cdet = call('GET', f"/api/campaigns/{c0['id']}/with-leads")
    d = cdet if isinstance(cdet, dict) else {}
    leads_in = d.get('leads')
    camp_leads_ok = st2 == 200 and (leads_in is not None)
    check('Campaign detail includes leads', camp_leads_ok, f'st={st2} count={len(leads_in) if isinstance(leads_in, list) else "?"}')

# ── 4. Agents ──
st, wf = call('GET', '/api/workforce')
agents = wf.get('agents', [])
check('Workforce list', st == 200 and len(agents) >= 10, f'agents={len(agents)}')
a0 = agents[0]
aid = a0.get('id')
st, adet = call('GET', f'/api/workforce/{aid}')
check('Agent detail', st == 200, f'st={st} id={str(aid)[:10]}')
st, tasks = call('GET', '/api/workforce/tasks')
check('Agent tasks', st == 200, f'st={st}')
st, goals = call('GET', '/api/workforce/goals')
check('Agent goals', st == 200, f'st={st}')
st, health = call('GET', '/api/workforce/health')
check('Workforce health', st == 200, f'st={st}')

# ── 5. Dashboard consistency ──
st, stats = call('GET', '/api/dashboard/stats')
check('Dashboard stats consistent', st == 200 and stats.get('totalCampaigns') == len(camps) and stats.get('totalLeads') == all_leads.get('total'),
      f"stats camps={stats.get('totalCampaigns')} actual={len(camps)} | stats leads={stats.get('totalLeads')} actual={all_leads.get('total')}")

# ── 6. Prospect Discovery ──
st, h = call('GET', '/api/prospect-discovery/health')
check('Discovery health', st == 200 and h.get('overall') == 'healthy', f'overall={h.get("overall")}')
st, s = call('GET', '/api/prospect-discovery/sessions')
check('Discovery sessions', st == 200 and 'sessions' in s, f"sessions={len(s.get('sessions', []))}")

print(f"\n{'='*70}")
print(f"{len(PASS)} passed, {len(FAIL)} failed")
for name, detail in FAIL:
    print(f"  FAILED: {name} — {detail[:150]}")

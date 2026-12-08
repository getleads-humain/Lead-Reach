#!/usr/bin/env python3
"""
E2E verification for the Google-Docs Lifecycle OS completion (Task 31).
Closes the 10 audited gaps and verifies each one through REAL HTTP APIs:
  1  Decision ledger readable + closeable (GET/PATCH /api/lifecycle/decisions)
  2  Opportunity lifecycle: create → advance → amount → loss-reason discipline + forecast
  3  Contract lifecycle: transitions, invalid moves rejected, renewal date sync
  4  MRR truth: handoff contract is annual & consistent; signed value syncs account MRR
  5  Product-event ingestion API (batch, same-origin auth, rejected bad types)
  6  Scheduled jobs: forced run of health sweep / renewal scan / stall check / expiry
  7  External signals feed the health external-risk component (90d decay model)
  8  Machine endpoints enforce their Bearer keys (cross-origin 401 without key)
  9  Reply sentiment: deterministic classifier feeds the sentiment component
 10  Churn closes linked leads; opt-out suppresses account identifiers
"""
import json
import subprocess
import urllib.request
import urllib.error
import sys
import time

BASE = "http://localhost:3000"
COOKIE = open("/tmp/c2.txt").read().strip()
PASS = 0
FAIL = 0
HOST_HEADER = "localhost:3000"


def api(method, path, body=None, expect=None, cookie=True, headers=None):
    req = urllib.request.Request(BASE + path, method=method)
    if cookie:
        req.add_header("Cookie", COOKIE)
    req.add_header("Content-Type", "application/json")
    if headers:
        for k, v in headers.items():
            req.add_header(k, v)
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(req, data=data) as resp:
            payload = json.loads(resp.read().decode() or "{}")
            status = resp.status
    except urllib.error.HTTPError as e:
        try:
            payload = json.loads(e.read().decode() or "{}")
        except Exception:
            payload = {}
        status = e.code
    if expect is not None and status != expect:
        raise AssertionError(f"{method} {path} -> {status} (expected {expect}): {json.dumps(payload)[:300]}")
    return status, payload


def check(label, condition, detail=""):
    global PASS, FAIL
    if condition:
        PASS += 1
        print(f"  PASS  {label}")
    else:
        FAIL += 1
        print(f"  FAIL  {label}  {detail}")


def db(query):
    code = f"""
const {{PrismaClient}} = require('@prisma/client');
const p = new PrismaClient();
(async () => {{
  const result = await p.$queryRawUnsafe({json.dumps(query)});
  console.log(JSON.stringify(result));
  await p.$disconnect();
}})().catch(e => {{ console.error('ERR:' + e.message); process.exit(1); }});
"""
    out = subprocess.run(["node", "-e", code], capture_output=True, text=True, cwd="/home/z/my-project")
    if out.returncode != 0:
        raise RuntimeError(out.stderr[:300])
    return json.loads(out.stdout)


def dbwrite(js):
    """Run a Prisma JS snippet (setup/teardown writes with correct types)."""
    code = f"""
const {{PrismaClient}} = require('@prisma/client');
const p = new PrismaClient();
(async () => {{
  {js}
  console.log(JSON.stringify({{ ok: true }}));
  await p.$disconnect();
}})().catch(e => {{ console.error('ERR:' + e.message); process.exit(1); }});
"""
    out = subprocess.run(["node", "-e", code], capture_output=True, text=True, cwd="/home/z/my-project")
    if out.returncode != 0:
        raise RuntimeError(out.stderr[:400])
    return json.loads(out.stdout)


print("=" * 72)
print("E2E: Lifecycle OS completion — 10 gap fixes verified through real APIs")
print("=" * 72)

# ── Setup: a scratch account for the whole run ──────────────────────────
print("\n[setup] scratch account + linked lead")
dbwrite("""await p.person.deleteMany({ where: { id: { in: ['gaptest-person-1', 'gaptest-person-2'] } } });
  await p.outreach.deleteMany({ where: { lead: { companyName: 'Gap Test Robotics' } } });
  await p.lead.deleteMany({ where: { companyName: 'Gap Test Robotics' } });
  await p.account.deleteMany({ where: { name: { contains: 'Gap Test' } } });
  await p.suppressionEntry.deleteMany({ where: { identifier: { contains: 'gapoptout' } } });""")
s, acct = api("POST", "/api/lifecycle/accounts", {"name": "Gap Test Robotics", "website": "gaptest-robotics.example.com", "industry": "Robotics"}, expect=201)
account_id = acct["id"]
check("account created", bool(account_id), str(acct)[:120])

# A lead linked to the account (direct Prisma setup — the feature under test is the sync)
campaign_row = db("SELECT id FROM Campaign LIMIT 1")
if campaign_row:
    campaign_id = campaign_row[0]["id"]
else:
    dbwrite("const c = await p.campaign.create({ data: { name: 'E2E Lifecycle Test Campaign', status: 'active' } });")
    campaign_id = db("SELECT id FROM Campaign LIMIT 1")[0]["id"]
dbwrite(f"await p.lead.create({{ data: {{ id: 'gaptest-lead-1', companyName: 'Gap Test Robotics', website: 'gaptest-robotics.example.com', stage: 'engaged', accountId: '{account_id}', campaignId: '{campaign_id}', leadScore: 75 }} }});")
rows = db(f"SELECT id, stage FROM Lead WHERE id = 'gaptest-lead-1'")
check("lead linked to account", len(rows) == 1 and rows[0]["stage"] == "engaged", json.dumps(rows))

# Account must be in a churnable state
dbwrite(f"await p.account.update({{ where: {{ id: '{account_id}' }}, data: {{ state: 'onboarding' }} }});")

# ── Gap 2: opportunity lifecycle ─────────────────────────────────────────
print("\n[Gap 2] Opportunity lifecycle (DealDesk)")
s, opp = api("POST", "/api/lifecycle/opportunities", {"accountId": account_id, "name": "Gap Test — fleet platform", "stage": "discovery", "amount": 24000, "probability": 20, "nextStep": "Technical deep-dive"}, expect=201)
opp_id = opp["opportunity"]["id"]
check("opportunity created at discovery", opp["opportunity"]["stage"] == "discovery", str(opp)[:150])

s, r = api("PATCH", "/api/lifecycle/opportunities", {"opportunityId": opp_id, "stage": "qualification"}, expect=200)
check("advanced to qualification", r["opportunity"]["stage"] == "qualification", str(r)[:150])
s, r = api("PATCH", "/api/lifecycle/opportunities", {"opportunityId": opp_id, "stage": "proposal", "amount": 36000, "probability": 55}, expect=200)
check("amount+probability updated", r["opportunity"]["amount"] == 36000 and r["opportunity"]["probability"] == 55, str(r)[:150])

s, bad = api("PATCH", "/api/lifecycle/opportunities", {"opportunityId": opp_id, "stage": "lost"}, expect=400)
check("loss without reason REJECTED", "lossReason" in json.dumps(bad), str(bad)[:150])
s, r = api("PATCH", "/api/lifecycle/opportunities", {"opportunityId": opp_id, "stage": "lost", "lossReason": "Chose incumbent on price", "competitor": "Apollo.io"}, expect=200)
check("loss with reason accepted + competitor", r["opportunity"]["stage"] == "lost" and r["opportunity"]["lossReason"] == "Chose incumbent on price", str(r)[:150])

s, fc = api("GET", "/api/lifecycle/opportunities", expect=200)
mine = [o for o in fc["opportunities"] if o["id"] == opp_id]
check("forecast includes the opportunity", len(mine) == 1, "")
check("forecast has loss reasons", any(l["reason"] == "Chose incumbent on price" for l in fc["forecast"]["lossReasons"]), json.dumps(fc["forecast"]["lossReasons"])[:150])
check("forecast has win rate + byStage", fc["forecast"]["winRate"] is not None and len(fc["forecast"]["byStage"]) > 0, "")
ev = db(f"SELECT eventType FROM LifecycleEvent WHERE entityId = '{opp_id}'")
ev_types = [e["eventType"] for e in ev]
check("opportunity events (created/advanced/lost)", "opportunity_created" in ev_types and "opportunity_advanced" in ev_types and "opportunity_lost" in ev_types, json.dumps(ev_types))

# ── Gap 3: contract lifecycle ────────────────────────────────────────────
print("\n[Gap 3] Contract lifecycle (Relay)")
dbwrite(f"await p.contract.create({{ data: {{ id: 'gaptest-contract-1', accountId: '{account_id}', name: 'Gap Test — annual', status: 'active', value: 12000, billingCycle: 'annual', autoRenew: true }} }});")
s, r = api("PATCH", "/api/lifecycle/contracts", {"contractId": "gaptest-contract-1", "status": "renewed", "value": 18000, "renewalDate": "2027-12-08T00:00:00.000Z"}, expect=200)
check("contract renewed + value", r["contract"]["status"] == "renewed" and r["contract"]["value"] == 18000, str(r)[:200])
check("account MRR synced from signed value (18000/12=1500)", r.get("accountMrrSynced") == 1500, str(r.get("accountMrrSynced")))

s, bad = api("PATCH", "/api/lifecycle/contracts", {"contractId": "gaptest-contract-1", "status": "draft"}, expect=400)
check("invalid transition renewed→draft REJECTED", "not part of the contract lifecycle" in json.dumps(bad), str(bad)[:150])

acct_row = db(f"SELECT mrr, renewalDate FROM Account WHERE id = '{account_id}'")
check("account renewalDate synced to contract", str(acct_row[0]["renewalDate"]).startswith("2027-12-08"), json.dumps(acct_row))
ev = db(f"SELECT eventType FROM LifecycleEvent WHERE entityId = 'gaptest-contract-1' AND eventType = 'contract_renewed'")
check("contract_renewed event recorded", len(ev) == 1, json.dumps(ev))

# ── Gap 4: MRR/billing consistency on fresh handoff ─────────────────────
print("\n[Gap 4] Handoff MRR/billing consistency (conversion engine)")
# Setup: ensure a closed_won lead without an account exists (Prisma setup; the
# API under test is the Relay handoff + contract bookkeeping)
dbwrite(f"""const existing = await p.lead.findFirst({{ where: {{ stage: 'closed_won', accountId: null }} }});
  if (!existing) await p.lead.create({{ data: {{ companyName: 'Handoff Test Co', website: 'handoff-test.example.com', stage: 'closed_won', campaignId: '{campaign_id}', leadScore: 82, employeeCount: '750' }} }});""")
won_lead = db("SELECT id FROM Lead WHERE stage = 'closed_won' AND accountId IS NULL LIMIT 1")
if won_lead:
    s, conv = api("POST", "/api/lifecycle/agents/relay/act", {"action": "convert_lead", "leadId": won_lead[0]["id"]}, expect=200)
    check("relay handoff ok", conv["ok"], str(conv)[:150])
    conv_account = conv["data"]["accountId"]
    contract = db(f"SELECT value, billingCycle FROM Contract WHERE accountId = '{conv_account}'")
    account_mrr = db(f"SELECT mrr FROM Account WHERE id = '{conv_account}'")
    if contract:
        monthly = contract[0]["value"] / 12 if contract[0]["billingCycle"] == "annual" else contract[0]["value"]
        check("handoff contract is annual & consistent (value = 12 × mrr)", contract[0]["billingCycle"] == "annual" and abs(monthly - account_mrr[0]["mrr"]) < 1, f"contract={json.dumps(contract)} mrr={account_mrr}")
    else:
        check("handoff contract exists", False, "no contract created")
else:
    print("  SKIP  no unlinked closed_won lead available for handoff test")

# ── Gap 9: reply sentiment ───────────────────────────────────────────────
print("\n[Gap 9] Reply sentiment (Liaison deterministic classifier)")
lead_id = "gaptest-lead-1"
s, out = api("POST", "/api/outreach", {"leadId": lead_id, "channel": "email", "type": "cold_email", "subject": "Fleet platform", "body": "Hi — quick intro."}, expect=201)
outreach_id = out["id"]
s, reply = api("POST", "/api/lifecycle/agents/liaison/act", {"action": "log_reply", "outreachId": outreach_id, "replyText": "This looks interesting — yes, let's book a call next week. Send over the pricing too."}, expect=200)
check("positive reply classified", reply["data"]["sentiment"] == "positive", str(reply)[:200])
row = db(f"SELECT status, replySentiment, replySummary FROM Outreach WHERE id = '{outreach_id}'")
check("outreach row stores sentiment", row[0]["replySentiment"] == "positive" and row[0]["status"] == "replied", json.dumps(row))

s, out2 = api("POST", "/api/outreach", {"leadId": lead_id, "channel": "email", "type": "follow_up_1", "subject": "Re: Fleet platform", "body": "Following up."}, expect=201)
s, reply2 = api("POST", "/api/lifecycle/agents/liaison/act", {"action": "log_reply", "outreachId": out2["id"], "replyText": "Not interested, please remove me from your list."}, expect=200)
check("negative reply classified (with opt-out phrase)", reply2["data"]["sentiment"] == "negative", str(reply2)[:200])

# sentiment component should now reflect replies
s, health = api("POST", "/api/lifecycle/agents/pulse/act", {"action": "explain_health", "accountId": account_id}, expect=200)
sent_evidence = json.dumps(health.get("data", {}).get("evidence", {}))
check("sentiment evidence mentions classified replies", "classified repl" in sent_evidence, sent_evidence[:200])

# ── Gap 7: external signals ─────────────────────────────────────────────
print("\n[Gap 7] External signals feed health (Pulse/Sage)")
s, before = api("POST", "/api/lifecycle/agents/pulse/act", {"action": "explain_health", "accountId": account_id}, expect=200)
risk_before = before["data"]["components"]["externalRisk"]
s, sig = api("POST", "/api/lifecycle/agents/pulse/act", {"action": "record_external_signal", "accountId": account_id, "signalType": "layoffs", "direction": "risk", "note": "Reported 15% RIF in robotics division (TechCrunch)"}, expect=200)
check("signal recorded + health recomputed", sig["ok"] and sig["data"]["externalRisk"]["score"] < 100, str(sig)[:250])
risk_after = sig["data"]["externalRisk"]["score"]
check("externalRisk component DROPPED after adverse signal", risk_after < risk_before, f"{risk_before} -> {risk_after}")
ev = db(f"SELECT eventType, summary FROM LifecycleEvent WHERE accountId = '{account_id}' AND eventType = 'external_signal'")
check("external_signal event recorded", len(ev) >= 1 and "layoffs" in ev[0]["summary"], json.dumps(ev))

try:
    s, bad = api("POST", "/api/lifecycle/agents/pulse/act", {"action": "record_external_signal", "accountId": account_id, "signalType": "earthquake", "note": "x"}, expect=400)
    check("invalid signalType rejected (400 + reason)", "signalType must be one of" in json.dumps(bad), str(bad)[:150])
except AssertionError as e:
    check("invalid signalType rejected (400 + reason)", False, str(e)[:150])

# ── Gap 5: product-event ingestion ──────────────────────────────────────
print("\n[Gap 5] Product-event ingestion API (Activate)")
s, ing = api("POST", "/api/lifecycle/product-events", {"accountId": account_id, "events": [
    {"eventType": "login", "userId": "user-1"},
    {"eventType": "feature_use", "feature": "campaign_pipeline", "userId": "user-1"},
    {"eventType": "workflow_completed", "feature": "campaign_pipeline", "userId": "user-2"},
    {"eventType": "bogus_type"},
], "source": "e2e-test"}, headers={"Origin": BASE}, expect=201)
check("batch ingested, bad type rejected", ing["ingested"] == 3 and ing["rejected"] == 1, str(ing)[:200])
s, evs = api("GET", f"/api/lifecycle/product-events?accountId={account_id}&take=10", headers={"Origin": BASE}, expect=200)
check("ingestion readable via GET", len(evs["events"]) >= 3 and any(e["eventType"] == "workflow_completed" for e in evs["events"]), str(len(evs.get("events", []))))

# ── Gap 8: machine endpoints enforce keys ───────────────────────────────
print("\n[Gap 8] Bearer-key enforcement on machine endpoints")
try:
    s2, _ = api("POST", "/api/lifecycle/product-events", {"accountId": account_id, "events": [{"eventType": "login"}]}, cookie=False, headers={"Origin": "https://evil.example.com"}, expect=401)
    check("cross-origin ingestion without key -> 401", True, "")
except AssertionError as e:
    check("cross-origin ingestion without key -> 401", False, str(e)[:150])
try:
    s2, _ = api("POST", "/api/lifecycle/cron?force=0", {}, cookie=False, headers={"Origin": "https://evil.example.com"}, expect=401)
    check("cross-origin cron without key -> 401", True, "")
except AssertionError as e:
    check("cross-origin cron without key -> 401", False, str(e)[:150])

# ── Gap 6: scheduled jobs ───────────────────────────────────────────────
print("\n[Gap 6] Scheduled jobs (cron engine)")
s, jobs = api("GET", "/api/lifecycle/cron", headers={"Origin": BASE}, expect=200)
job_keys = [j["job"] for j in jobs["jobs"]]
check("job registry introspectable", set(job_keys) == {"health_sweep", "renewal_scan", "stall_check", "contract_expiry"}, json.dumps(job_keys))
s, run = api("POST", "/api/lifecycle/cron?force=1", {}, headers={"Origin": BASE}, expect=200)
ran = {r["job"]: r for r in run["results"]}
check("all 4 jobs ran on force", all(ran[k]["ran"] for k in job_keys), json.dumps(run)[:300])
check("health sweep produced results", "swept" in json.dumps(ran.get("health_sweep", {})), json.dumps(ran.get("health_sweep", {})))
last = db("SELECT value FROM AgentConfig WHERE agentName = 'lifecycle' AND key = 'cron.lastRun.health_sweep'")
check("lastRun persisted in AgentConfig", len(last) == 1, json.dumps(last))

# ── Gap 1: decision ledger ──────────────────────────────────────────────
print("\n[Gap 1] Decision ledger readable + closeable (Steward)")
s, dec = api("POST", "/api/lifecycle/agents/steward/act", {"action": "record_decision", "metric": "reply_rate", "threshold": "< 5%", "decision": "Rewrite follow-up copy and re-test on next 100 sends", "owner": "RevOps", "expectedOutcome": "Reply rate recovers above 5%"}, expect=200)
entry_id = dec["data"]["entryId"]
s, listing = api("GET", "/api/lifecycle/decisions?status=open", expect=200)
mine = [e for e in listing["entries"] if e["id"] == entry_id]
check("GET decisions lists the entry", len(mine) == 1 and mine[0]["owner"] == "RevOps", str(len(listing["entries"])))
s, closed = api("PATCH", "/api/lifecycle/decisions", {"id": entry_id, "postResult": "Reply rate recovered to 8% after the copy change", "status": "succeeded"}, expect=200)
check("PATCH closes decision with outcome", closed["entry"]["status"] == "succeeded" and "8%" in closed["entry"]["postResult"], str(closed)[:200])
s, listing2 = api("GET", "/api/lifecycle/decisions?status=succeeded", expect=200)
check("closed decision queryable", any(e["id"] == entry_id for e in listing2["entries"]), "")
ev = db(f"SELECT eventType FROM LifecycleEvent WHERE entityId = '{entry_id}' AND eventType = 'decision_outcome_updated'")
check("decision_outcome_updated event", len(ev) == 1, json.dumps(ev))

# agent path also works
s, closed2 = api("POST", "/api/lifecycle/agents/steward/act", {"action": "update_decision_outcome", "entryId": entry_id, "postResult": "Superseded by deeper analysis", "status": "superseded"}, expect=200)
check("steward.update_decision_outcome action works", closed2["ok"], str(closed2)[:150])

# ── Gap 10: churn lead sync + opt-out suppression ───────────────────────
print("\n[Gap 10] Two-way sync: churn closes leads; opt-out suppresses")
# Add a person with an email to the account
dbwrite(f"await p.person.create({{ data: {{ id: 'gaptest-person-1', accountId: '{account_id}', fullName: 'Robin Lane', email: 'robin@gaptest-robotics.example.com', committeeRole: 'champion', verificationStatus: 'unverified' }} }});")

# churn requires approval (autonomy matrix)
s, tr = api("PATCH", f"/api/lifecycle/accounts/{account_id}", {"state": "churned", "note": "E2E churn sync test"}, expect=200)
check("churn queued for approval", tr.get("approvalId") is not None or "approval" in json.dumps(tr).lower(), str(tr)[:200])
approval_id = tr.get("approvalId")
if approval_id:
    s, ap = api("POST", "/api/lifecycle/approvals", {"id": approval_id, "decision": "approve"}, expect=200)
    check("approval executed transition", "Transition applied" in json.dumps(ap), str(ap)[:200])
rows = db("SELECT stage FROM Lead WHERE id = 'gaptest-lead-1'")
check("linked lead closed_lost after churn", rows[0]["stage"] == "closed_lost", json.dumps(rows))
ev = db(f"SELECT eventType FROM LifecycleEvent WHERE accountId = '{account_id}' AND eventType = 'lead_stage_changed'")
check("lead_stage_changed event with churn cause", len(ev) >= 1, json.dumps(ev))

# opt-out on a fresh account: suppression propagation (via the approval gate)
s, acct2 = api("POST", "/api/lifecycle/accounts", {"name": "Gap Test OptOut", "website": "gapoptout.example.com"}, expect=201)
dbwrite(f"await p.person.create({{ data: {{ id: 'gaptest-person-2', accountId: '{acct2['id']}', fullName: 'Casey Kim', email: 'casey@gapoptout.example.com', verificationStatus: 'unverified' }} }});")
s, tr2 = api("PATCH", f"/api/lifecycle/accounts/{acct2['id']}", {"state": "opted_out"}, expect=200)
optout_approval = tr2.get("approvalId")
if optout_approval:
    s, ap2 = api("POST", "/api/lifecycle/approvals", {"id": optout_approval, "decision": "approve"}, expect=200)
    check("opt-out approval executed", "Transition applied: opted_out" in json.dumps(ap2), str(ap2)[:200])
sup = db("SELECT identifier, idType, reason FROM SuppressionEntry WHERE identifier IN ('casey@gapoptout.example.com', 'gapoptout.example.com')")
check("opt-out suppressed email + domain", len(sup) >= 2, json.dumps(sup))
ev = db(f"SELECT eventType FROM LifecycleEvent WHERE accountId = '{acct2['id']}' AND eventType = 'customer_opted_out'")
check("customer_opted_out event", len(ev) == 1, json.dumps(ev))

# ── Cleanup scratch data ────────────────────────────────────────────────
print("\n[cleanup]")
dbwrite(f"""await p.outreach.deleteMany({{ where: {{ leadId: 'gaptest-lead-1' }} }});
  await p.lead.deleteMany({{ where: {{ id: 'gaptest-lead-1' }} }});
  await p.account.deleteMany({{ where: {{ name: {{ contains: 'Gap Test' }} }} }});
  await p.decisionLedgerEntry.deleteMany({{ where: {{ id: '{entry_id}' }} }});
  await p.agentConfig.deleteMany({{ where: {{ agentName: 'lifecycle' }} }});
  await p.suppressionEntry.deleteMany({{ where: {{ identifier: {{ contains: 'gapoptout' }} }} }});""")
check("scratch data cleaned", True, "")

print("\n" + "=" * 72)
print(f"RESULT: {PASS} passed, {FAIL} failed")
print("=" * 72)
sys.exit(1 if FAIL else 0)

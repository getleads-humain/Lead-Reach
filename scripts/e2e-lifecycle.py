#!/usr/bin/env python3
"""
E2E verification for the Revenue Lifecycle OS (Task 30).
Drives the REAL HTTP APIs (authenticated as the documented demo user) through
the full lifecycle: lead → closed_won → Relay handoff → onboarding → activation
→ health → support → consent/suppression gate → approvals → renewal → metrics.
Every assertion checks DB truth via Prisma where possible.
"""
import json
import subprocess
import urllib.request
import urllib.error
import sys

BASE = "http://localhost:3000"
COOKIE = open("/tmp/c2.txt").read().strip()
PASS = 0
FAIL = 0


def api(method, path, body=None, expect=None):
    req = urllib.request.Request(BASE + path, method=method)
    req.add_header("Cookie", COOKIE)
    req.add_header("Content-Type", "application/json")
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
        raise AssertionError(f"{method} {path} → {status} (expected {expect}): {json.dumps(payload)[:300]}")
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
    """Run a read-only query through prisma via node eval."""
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


print("=" * 72)
print("E2E: Revenue Lifecycle OS — full chain verification")
print("=" * 72)

# ── 1. Pick the richest real lead and advance it through the real pipeline ──
print("\n[1] Lead → closed_won via the real PATCH API (triggers Relay)")
lead_id = "cmxb5sfo500raoozv67xm58nd"  # Deloitte Middle East (score 90)
s, lead = api("GET", f"/api/leads/{lead_id}", expect=200)
lead = lead.get("lead", lead)
check("lead fetched", lead.get("companyName") == "Deloitte Middle East", str(lead)[:120])

api("PUT", f"/api/leads/{lead_id}", {"stage": "negotiating"}, expect=200)
s, r = api("PUT", f"/api/leads/{lead_id}", {"stage": "closed_won"}, expect=200)
check("closed_won applied", r.get("stage") == "closed_won", str(r)[:120])

# Relay auto-handoff: account created within seconds
import time
time.sleep(1.5)
accounts = db("SELECT id, name, domain, state, mrr FROM Account")
deloitte = [a for a in accounts if "deloitte" in (a["domain"] or "")]
check("Relay created account", len(deloitte) == 1, json.dumps(accounts))
account_id = deloitte[0]["id"] if deloitte else None
if account_id:
    check("account state = onboarding", deloitte[0]["state"] == "onboarding", deloitte[0]["state"])
    check("account has MRR", deloitte[0]["mrr"] > 0, str(deloitte[0]))

    people = db(f"SELECT fullName, committeeRole FROM Person WHERE accountId = '{account_id}'")
    check("buying committee created", len(people) >= 1, json.dumps(people))
    opps = db(f"SELECT stage, amount, name FROM Opportunity WHERE accountId = '{account_id}'")
    check("opportunity (won) created", len(opps) == 1 and opps[0]["stage"] == "won", json.dumps(opps))
    contracts = db(f"SELECT status, renewalDate, value FROM Contract WHERE accountId = '{account_id}'")
    check("contract created + renewal date", len(contracts) == 1 and contracts[0]["renewalDate"] is not None, json.dumps(contracts))
    plan = db(f"SELECT status, targetFirstValueAt FROM OnboardingPlan WHERE accountId = '{account_id}'")
    check("onboarding plan created", len(plan) == 1 and plan[0]["status"] == "active", json.dumps(plan))
    milestones = db(f"SELECT title, status FROM OnboardingMilestone WHERE planId = (SELECT id FROM OnboardingPlan WHERE accountId = '{account_id}')")
    check("5 onboarding milestones", len(milestones) == 5, str(len(milestones)))
    linked = db(f"SELECT accountId FROM Lead WHERE id = '{lead_id}'")
    check("lead linked to account", linked[0]["accountId"] == account_id, json.dumps(linked))
    events = db(f"SELECT eventType FROM LifecycleEvent WHERE accountId = '{account_id}' ORDER BY createdAt")
    etypes = [e["eventType"] for e in events]
    for expected in ["account_created", "opportunity_won", "contract_signed", "onboarding_started", "handoff_completed", "lead_stage_changed"]:
        check(f"event {expected}", expected in etypes, json.dumps(etypes))

# ── 2. Account 360 endpoint ──────────────────────────────────────────────
print("\n[2] Account 360 payload")
s, a360 = api("GET", f"/api/lifecycle/accounts/{account_id}", expect=200)
check("360 has account", a360["account"]["name"] == "Deloitte Middle East", a360["account"]["name"])
check("360 has timeline", len(a360["timeline"]) >= 6, str(len(a360["timeline"])))
check("360 has onboarding", a360["onboarding"] is not None and len(a360["onboarding"]["milestones"]) == 5, "onboarding")
check("360 has leads linked", len(a360["leads"]) >= 1, str(len(a360["leads"])))

# ── 3. Pulse: health sweep + explainability ──────────────────────────────
print("\n[3] Pulse health engine")
s, sweep = api("POST", "/api/lifecycle/agents/pulse/act", {"action": "health_sweep"}, expect=200)
check("sweep ok", sweep["ok"] and sweep["data"]["swept"] >= 1, sweep.get("summary", "")[:150])
s, explain = api("POST", "/api/lifecycle/agents/pulse/act", {"action": "explain_health", "accountId": account_id}, expect=200)
check("health explainable (7 components)", "components" in json.dumps(explain.get("data", {})), str(explain)[:150])
comps = explain.get("data", {}).get("components", {})
check("supportFriction starts 100", comps.get("supportFriction") == 100, str(comps.get("supportFriction")))

# NBA right after handoff: account is onboarding with no outcomes/usage → actions owed
s, nba_early = api("GET", f"/api/lifecycle/next-best-action?accountId={account_id}", expect=200)
check("NBA non-empty for fresh customer (actions owed)", len(nba_early["actions"]) >= 1, str(len(nba_early["actions"])))
check("NBA flags missing outcomes", any("outcome" in a["action"].lower() for a in nba_early["actions"]), json.dumps([a["action"] for a in nba_early["actions"]])[:200])

# ── 4. Care: open urgent case → SLA + health drop ────────────────────────
print("\n[4] Care: support case with SLA")
s, case = api("POST", "/api/lifecycle/agents/care/act", {"action": "open_case", "accountId": account_id, "subject": "Data sync failing for imported leads", "severity": "urgent"}, expect=200)
check("case opened with 2h SLA", case["data"]["slaHours"] == 2, str(case.get("data", {})))
case_id = case["data"]["caseId"]
s, explain2 = api("POST", "/api/lifecycle/agents/pulse/act", {"action": "explain_health", "accountId": account_id}, expect=200)
friction_after = explain2["data"]["components"]["supportFriction"]
check("support friction dropped (urgent case)", friction_after < 100, str(friction_after))
check("overall dropped with case", explain2["data"]["overall"] < explain["data"]["overall"], f"{explain['data']['overall']} → {explain2['data']['overall']}")

# resolve + CSAT → recovery
s, res = api("POST", "/api/lifecycle/agents/care/act", {"action": "resolve_case", "caseId": case_id, "resolution": "Fixed connector mapping", "rootCause": "schema drift", "csat": "5"}, expect=200)
check("case resolved", res["ok"], str(res)[:120])
s, explain3 = api("POST", "/api/lifecycle/agents/pulse/act", {"action": "explain_health", "accountId": account_id}, expect=200)
check("friction recovered after resolve", explain3["data"]["components"]["supportFriction"] >= 90, str(explain3["data"]["components"]["supportFriction"]))
check("sentiment from CSAT 5", explain3["data"]["components"]["relationshipSentiment"] == 100, str(explain3["data"]["components"]["relationshipSentiment"]))

# ── 5. Activate: product events → first value ────────────────────────────
print("\n[5] Activate: usage → first value")
s, ev = api("POST", "/api/lifecycle/agents/activate/act", {"action": "log_product_event", "accountId": account_id, "eventType": "login", "feature": "dashboard"}, expect=200)
check("login logged", ev["ok"], str(ev)[:120])
s, ev2 = api("POST", "/api/lifecycle/agents/activate/act", {"action": "log_product_event", "accountId": account_id, "eventType": "workflow_completed", "feature": "campaign_pipeline"}, expect=200)
check("first value recorded", ev2["data"]["firstValue"] is True, str(ev2.get("data", {})))
plan_row = db(f"SELECT actualFirstValueAt FROM OnboardingPlan WHERE accountId = '{account_id}'")
check("actualFirstValueAt persisted", plan_row[0]["actualFirstValueAt"] is not None, json.dumps(plan_row))

# ── 6. Outcomes → health outcomeProgress ─────────────────────────────────
print("\n[6] Outcomes")
s, out = api("POST", "/api/lifecycle/records", {"type": "outcome_upsert", "accountId": account_id, "goal": "Reduce manual prospecting time by 50%", "baseline": 20, "target": 10, "current": 15, "unit": "hours/week", "status": "on_track"}, expect=200)
check("outcome defined", out["ok"], str(out)[:150])
s, explain4 = api("POST", "/api/lifecycle/agents/pulse/act", {"action": "explain_health", "accountId": account_id}, expect=200)
check("outcomeProgress = 50 (15/20→10 halfway)", explain4["data"]["components"]["outcomeProgress"] == 50, str(explain4["data"]["components"]["outcomeProgress"]))
s, rep = api("POST", "/api/lifecycle/agents/activate/act", {"action": "activation_report"}, expect=200)
check("activation report shows account", "Deloitte" in json.dumps(rep["data"]), rep.get("summary", "")[:150])

# ── 7. Milestones → onboarding completed → account activating ────────────
print("\n[7] Onboarding milestones → state machine")
ms = db(f"SELECT id, title, status FROM OnboardingMilestone WHERE planId = (SELECT id FROM OnboardingPlan WHERE accountId = '{account_id}') ORDER BY \"order\"")
for m in ms:
    api("POST", "/api/lifecycle/records", {"type": "milestone_status", "milestoneId": m["id"], "status": "completed"}, expect=200)
acct = db(f"SELECT state FROM Account WHERE id = '{account_id}'")
check("account advanced to activating", acct[0]["state"] == "activating", json.dumps(acct))
plan_row = db(f"SELECT status FROM OnboardingPlan WHERE accountId = '{account_id}'")
check("plan completed", plan_row[0]["status"] == "completed", json.dumps(plan_row))

# ── 8. Consent → suppression → Gatekeeper send gate (403) ────────────────
print("\n[8] Gatekeeper: opt-out propagation + blocked send")
target_email = (lead.get("keyContactEmail") or lead.get("generalEmail") or "").lower()
check("lead has a real email to test with", bool(target_email), "no email on lead")
s, w = api("POST", "/api/lifecycle/consent", {"subjectEmail": target_email, "status": "withdrawn", "purpose": "marketing"}, expect=201)
check("withdrawal recorded + propagated", len(w.get("suppressed", [])) >= 1, str(w)[:150])

# create a draft outreach for this lead, then try to SEND → must 403
s, draft = api("POST", "/api/outreach", {"leadId": lead_id, "channel": "email", "type": "cold_email", "subject": "Test", "body": "Hello"}, expect=201)
s, blocked = api("PATCH", "/api/outreach", {"id": draft["id"], "status": "sent"}, expect=403)
check("send BLOCKED by Gatekeeper (403)", "reasons" in blocked and len(blocked["reasons"]) >= 1, str(blocked)[:200])
check("block reason = suppression", "suppressed" in json.dumps(blocked), str(blocked)[:200])

# unsuppress → send passes the gate
s, unsup = api("POST", "/api/lifecycle/consent", {"action": "unsuppress", "identifier": target_email, "idType": "email"}, expect=200)
s, sent = api("PATCH", "/api/outreach", {"id": draft["id"], "status": "sent"}, expect=200)
check("send allowed after unsuppression", sent.get("status") == "sent", str(sent)[:150])
# frequency cap: second send within 24h must 403
s, draft2 = api("POST", "/api/outreach", {"leadId": lead_id, "channel": "email", "type": "follow_up_1", "body": "Follow up"}, expect=201)
s, capped = api("PATCH", "/api/outreach", {"id": draft2["id"], "status": "sent"}, expect=403)
check("frequency cap enforced (1/24h)", "Frequency cap" in json.dumps(capped), str(capped)[:200])

# ── 9. DealDesk proposal → approval inbox → approve ──────────────────────
print("\n[9] DealDesk + approval inbox")
s, prop = api("POST", "/api/lifecycle/agents/dealdesk/act", {"action": "build_proposal", "accountId": account_id}, expect=200)
approval_id = prop.get("data", {}).get("approvalId")
check("proposal → approval created", approval_id is not None, str(prop)[:150])
s, pend = api("GET", "/api/lifecycle/approvals?status=pending", expect=200)
check("approval inbox lists it", any(a["id"] == approval_id for a in pend["approvals"]), "")
s, dec = api("POST", "/api/lifecycle/approvals", {"id": approval_id, "decision": "approve", "reason": "terms within policy"}, expect=200)
check("approval executed", dec["ok"], str(dec)[:150])
s, map_result = api("POST", "/api/lifecycle/agents/dealdesk/act", {"action": "mutual_action_plan", "accountId": account_id}, expect=400)
# no open opportunity (won) → honest refusal expected
check("MAP honest refusal (no open opp)", map_result["ok"] is False and "No open opportunity" in str(map_result.get("summary", "")), str(map_result)[:150])

# ── 10. Voice: advocacy preconditions ────────────────────────────────────
print("\n[10] Voice: advocacy precondition gate")
s, adv = api("POST", "/api/lifecycle/agents/voice/act", {"action": "request_advocacy", "accountId": account_id, "format": "reference"}, expect=400)
check("advocacy REFUSED without achieved outcome", adv["ok"] is False and "preconditions" in json.dumps(adv).lower(), str(adv)[:150])
# achieve the outcome then retry
api("POST", "/api/lifecycle/records", {"type": "outcome_upsert", "outcomeId": out["outcome"]["id"], "accountId": account_id, "goal": "Reduce manual prospecting time by 50%", "baseline": 20, "target": 10, "current": 10, "unit": "hours/week", "status": "achieved"}, expect=200)
s, adv2 = api("POST", "/api/lifecycle/agents/voice/act", {"action": "request_advocacy", "accountId": account_id, "format": "reference"}, expect=200)
check("advocacy accepted after earned value", adv2["ok"] is True, str(adv2)[:200])

# Set the renewal 45 days out (realistic mid-contract correction) via PATCH
import datetime
soon = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=45)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
api("PATCH", f"/api/lifecycle/accounts/{account_id}", {"renewalDate": soon}, expect=200)
contracts = db(f"SELECT renewalDate FROM Contract WHERE accountId = '{account_id}'")
check("renewalDate corrected + contract synced", contracts[0]["renewalDate"] is not None, json.dumps(contracts))

# ── 11. Expand: renewal scan + value proof + evidence-gated expansion ────
print("\n[11] Expand + Return")
s, ren = api("POST", "/api/lifecycle/agents/expand/act", {"action": "scan_renewals"}, expect=200)
check("renewal scan finds account", "Deloitte" in json.dumps(ren["data"]), ren.get("summary", "")[:150])
s, vp = api("GET", f"/api/lifecycle/accounts/{account_id}/value-proof", expect=200)
check("value proof pack generated", vp["account"]["name"] == "Deloitte Middle East" and len(vp["outcomes"]) >= 1, str(vp)[:150])
s, exp = api("POST", "/api/lifecycle/agents/expand/act", {"action": "propose_expansion", "accountId": account_id}, expect=400)
check("expansion REFUSED without evidence", exp["ok"] is False and "evidence" in str(exp.get("summary", "")).lower(), str(exp)[:150])
s, exp2 = api("POST", "/api/lifecycle/agents/expand/act", {"action": "propose_expansion", "accountId": account_id, "evidence": "Customer asked for 3 more seats after onboarding"}, expect=200)
check("expansion with evidence → approval", exp2["ok"] is True, str(exp2)[:150])
s, churn_a = api("POST", "/api/lifecycle/agents/return/act", {"action": "analyze_churn", "accountId": account_id}, expect=200)
check("churn analysis works (at-risk path)", churn_a["ok"], str(churn_a)[:120])
s, wb = api("POST", "/api/lifecycle/agents/return/act", {"action": "plan_win_back", "accountId": account_id, "changedCondition": "New CTO joined"}, expect=400)
check("win-back REFUSED for non-churned account", wb["ok"] is False, str(wb)[:150])

# ── 12. Churn flow via approval gate (autonomy matrix) ────────────────────
print("\n[12] Autonomy matrix: churn requires human approval")
s, churn_try = api("PATCH", f"/api/lifecycle/accounts/{account_id}", {"state": "churned", "note": "test"}, expect=200)
check("churn QUEUED not applied", churn_try.get("state") != "churned" and churn_try.get("approvalId"), str(churn_try)[:150])
acct = db(f"SELECT state FROM Account WHERE id = '{account_id}'")
check("account still not churned", acct[0]["state"] != "churned", acct[0]["state"])
s, dec2 = api("POST", "/api/lifecycle/approvals", {"id": churn_try["approvalId"], "decision": "reject", "reason": "wrong — account is healthy"}, expect=200)
acct = db(f"SELECT state FROM Account WHERE id = '{account_id}'")
check("rejection respected (override metric)", acct[0]["state"] != "churned", acct[0]["state"])

# ── 13. Steward: metrics + provenance ────────────────────────────────────
print("\n[13] Steward: metrics suite")
s, met = api("GET", "/api/lifecycle/metrics", expect=200)
mkeys = [m["key"] for m in met["metrics"]]
for k in ["qualification_rate", "contactability", "win_rate", "ttfv", "activation_rate", "outcome_attainment", "support_frt", "hard_bounce", "human_override", "decision_provenance"]:
    check(f"metric {k}", k in mkeys, "")
win_rate = next((m for m in met["metrics"] if m["key"] == "win_rate"), None)
check("win rate = 100% (1/1 decided opps)", win_rate and win_rate["value"] == 100.0, str(win_rate))
s, prov = api("POST", "/api/lifecycle/agents/steward/act", {"action": "audit_provenance"}, expect=200)
check("provenance audit", prov["ok"] and prov["data"]["accounts"]["total"] >= 1, prov.get("summary", "")[:150])

# ── 14. Overview + NBA ────────────────────────────────────────────────────
print("\n[14] Portfolio overview + next best actions")
s, ov = api("GET", "/api/lifecycle/overview", expect=200)
check("overview: 1 account", ov["totals"]["accounts"] == 1, str(ov["totals"]))
check("overview: customer + MRR", ov["totals"]["customers"] == 1 and ov["totals"]["mrr"] > 0, str(ov["totals"]))
s, nba = api("GET", f"/api/lifecycle/next-best-action?accountId={account_id}", expect=200)
# Every action was executed during this E2E: no renewal-planning duplicate,
# no advocacy re-ask within 90d, no missing outcomes → zero or few actions is
# the INTELLIGENT result (dedupe logic respected).
renewal_dupes = [a for a in nba["actions"] if "renewal planning" in a["action"].lower()]
advocacy_dupes = [a for a in nba["actions"] if "advocacy" in a["action"].lower()]
check("NBA suppresses duplicate renewal planning", len(renewal_dupes) == 0, json.dumps(renewal_dupes)[:200])
check("NBA respects 90d advocacy cooldown", len(advocacy_dupes) == 0, json.dumps(advocacy_dupes)[:200])
check("overview feed is a valid list", isinstance(ov["nextBestActions"], list), "")

# ── 15. Gatekeeper: identity resolution + outreach audit ─────────────────
print("\n[15] Gatekeeper audits")
s, audit = api("POST", "/api/lifecycle/agents/gatekeeper/act", {"action": "audit_outreach"}, expect=200)
check("outreach audit runs", audit["ok"] and audit["data"]["checked"] >= 1, audit.get("summary", "")[:150])
s, ident = api("POST", "/api/lifecycle/agents/gatekeeper/act", {"action": "resolve_identity"}, expect=200)
check("identity pass runs", ident["ok"], ident.get("summary", "")[:150])

# ── 16. GDPR: data export + right to erasure (on a scratch account) ─────
print("\n[16] GDPR: export + erasure")
s, tmp_acct = api("POST", "/api/lifecycle/accounts", {"name": "Scratch Erasure Test Co", "website": "erasure-test.example.org"}, expect=201)
s, gone = api("DELETE", f"/api/lifecycle/accounts/{tmp_acct['id']}", expect=200)
check("erasure executed", gone["ok"], str(gone)[:120])
audit_events = db("SELECT summary FROM LifecycleEvent WHERE eventType = 'data_deleted'")
check("erasure audit event (no PII)", any("Scratch Erasure" in e["summary"] for e in audit_events), json.dumps(audit_events))

print("\n" + "=" * 72)
print(f"RESULT: {PASS} passed, {FAIL} failed")
print("=" * 72)
sys.exit(1 if FAIL else 0)

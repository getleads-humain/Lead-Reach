# Operations Runbook

Health checks, incident playbooks, and recovery procedures — written from real incidents, all field-tested.

## Daily Health Check

```bash
# 1. Server alive?
curl -s -o /dev/null -w '%{http_code}\n' localhost:3000/api/health   # expect 200

# 2. Data sane? (campaigns / leads / agents)
python3 -c "
import sqlite3; c=sqlite3.connect('/home/z/my-project/db/custom.db')
print('campaigns:', c.execute('SELECT COUNT(*) FROM Campaign').fetchone()[0])
print('leads:',     c.execute('SELECT COUNT(*) FROM Lead').fetchone()[0])
print('workforce agents:', c.execute('SELECT COUNT(*) FROM WorkforceAgent').fetchone()[0])"

# 3. GitHub in sync?
cd /home/z/my-project && git fetch origin && git rev-list --count origin/main..main  # expect 0

# 4. Security panels zero?
TOKEN=$(grep '^GITHUB_TOKEN=' .env | cut -d= -f2)
curl -s -H "Authorization: token $TOKEN" \
  "https://api.github.com/repos/getleads-humain/Lead-Reach/dependabot/alerts?state=open" \
  | python3 -c "import json,sys; print('dependabot open:', len(json.load(sys.stdin)))"
```

## Incident Playbooks

### A. "Failed to fetch campaign with leads" (500 on with-leads)

**Signature**: campaigns UI errors right after creation; server log shows Prisma `P2022` (column does not exist).

**Root cause pattern**: the database file lags the schema (e.g. after a container rollback restored an old `db/custom.db`).

**Fix**:
1. Diff schema vs DB; `npx prisma db push --accept-data-loss` after handling any required-column-without-default (SQLite rejects non-constant defaults in `ALTER` — set a constant default first, then relax).
2. Restart the server so the Workforce bootstrap re-seeds if tables were missing ("auto-seeded and deployed 14 AI employees").
3. Verify: `GET /api/campaigns/[id]/with-leads` → 200.

**Prevention**: `platform.db_audit` ops job runs drift checks every cycle; `db/backups/` keeps snapshots.

### B. Leads are off-topic / main keywords ignored

**Signature**: leads match the industry label but not the campaign's main keywords.

**Diagnosis**: check the campaign's resolved discovery query (SSE `stream_open` event / server log). It must be `searchKeywords → name → industry` — see [[Keyword-Driven-Discovery]].

**Fix**: unit tests (`npx tsx scripts/test-campaign-query.ts`, 32 cases) pinpoint which stage regressed. All three entry points (stream, worker, run-pipeline) share `campaign-query.ts` — a divergence means someone bypassed the module.

### C. GitHub push pipeline down

**Signature**: `repo.git_sync` ops job fails every cycle ("could not read Username"); local commits queue up.

**Fix**: restore `GITHUB_TOKEN=<PAT with repo,workflow scopes>` in `.env`, then `bash scripts/git-push-now.sh` (rewires the credential store, commits pending, pushes with lease-guarded retry).

**Post-push**: verify ancestry (`git rev-list --count origin/main..main` → 0) — the platform auto-committer can race the push.

### D. Web search infra outage

**Signature**: SSE emits `cooldown` repeatedly, then an explicit error ("web search temporarily unavailable — no leads were invented…").

**Behavior by design**: the stream retries via the independent fallback chain (DDG-direct → Jina-DDG → SDK → Jina API) before erroring; it never fabricates leads. Retry the campaign in a few minutes; if persistent, run `node scripts/diag-search.js` to identify which engines are down.

### E. Container rollback (platform-level)

**Signature**: local git history resets; `.env` and credentials vanish; the auto-committer may force-push pre-incident history to origin.

**Recovery sequence**:
1. Recover credentials (PATs re-issued; owner restores Supabase/ZHIPU keys).
2. Check whether origin still has the latest commits (`git fetch`; API check for dangling commits).
3. If history was wiped on origin: reset local to the correct tip, cherry-pick any strays, `git push --force-with-lease`.
4. Rebuild DB schema if rolled back (playbook A), rebuild the app (`spawn-build.js`), restart (`spawn-server.js`).
5. Full smoke (below).

### F. Build produced broken CSS/JS on the deployed standalone

**Root cause**: a bare `next build` leaves `.next/standalone` without `.next/static`. **Fix**: always build via `node scripts/spawn-build.js` (runs the full `npm run build` including the asset sync). Symptom eliminated by design.

### G. Orphaned server processes

**Fix**: `spawn-server.js` kills the stale PID automatically (TERM → 3 s → KILL). Manual check: `ps aux | grep next-server`.

## E2E Smoke Test (authenticated, full user flow)

```bash
node scripts/make-test-session.js
COOKIE=$(cat /tmp/sb-cookie.txt)

# Create → stream → with-leads → list → delete, all expect 200:
curl -X POST -H "Cookie: $COOKIE" -H 'Content-Type: application/json' \
  -d '{"name":"Smoke Test Campaign","searchKeywords":"specialty coffee roasters",
       "targetIndustry":"Food & Beverage","targetLocation":"Melbourne"}' \
  localhost:3000/api/campaigns
# (capture id, then GET /api/campaigns/<id>/stream — expect stream_open →
#  lead_created events → done; then:)
curl -H "Cookie: $COOKIE" localhost:3000/api/campaigns/<id>/with-leads   # {campaign, leads}
curl -X DELETE -H "Cookie: $COOKIE" localhost:3000/api/campaigns/<id>
```

Quality bar for the run: discovery query = **"specialty coffee roasters in Melbourne"** (main keywords, never the industry label); leads 100% on-topic roasters; enrichment actually researches URLs (stage → `enriched`).

## Wiki Publishing (this documentation)

The wiki's source of truth is `docs/wiki/` in the main repo.

```bash
bash scripts/sync-wiki.sh   # clones the wiki git repo, syncs docs/wiki/*,
                            # commits and pushes (no-op when unchanged)
```

GitHub wikis cannot be initialized programmatically — the wiki git repo only exists after the **first page is saved in the web UI**. Once initialized, `sync-wiki.sh` is the only publishing path you need. Edit → run → done.

## Backup & Restore

| Asset | Mechanism |
|-------|-----------|
| Code | Git (origin + local); platform auto-commits every ~15 min |
| Database | `db/backups/` snapshots + pre-migration copies |
| Credentials | `.env` (owner-managed) + credential store (mode 600) |
| Wiki | `docs/wiki/` in the main repo (wiki is generated output) |

## Escalation Matrix

| Symptom | First responder | System |
|---------|-----------------|--------|
| CI red | DevOps & CI/CD Automator (workforce) | [[CI-CD-and-Quality-Gates]] |
| Security alert | Cyber-SRE & Intrusion Guardian + same-day human review | [[Security-Posture]] |
| Pipeline quality | Principal Core Architect / Feature Developer | [[Lead-Generation-Pipeline]] |
| Infra outage | Cyber-SRE; incident logged to WorkforceLog | OpsLoop |

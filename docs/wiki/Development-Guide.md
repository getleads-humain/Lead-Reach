# Development Guide

Everything a developer needs to run, build, and extend LeadReach locally.

## Prerequisites

| Tool | Version | Why |
|------|---------|-----|
| Node.js | **24.x** | Runtime + CI parity |
| npm | 10+ | Lockfile (`package-lock.json`) is canonical — never commit a different package manager's lock |
| Prisma CLI | via `npm run db:*` | Schema + migrations |

## Environment

Copy the required variables into `.env` (never committed; the repo ships `.env.example`):

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | SQLite path — runtime code uses the **absolute** path (`file:/…/db/custom.db`); Prisma resolves relative `file:` URLs against the schema dir, which broke the detached worker historically |
| `DIRECT_URL` | Direct DB connection (Supabase-style flows) |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client auth config (inlined into the build) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side Supabase admin ops |
| `ZHIPU_API_KEY` | z-ai SDK / LLM gateway credentials (GLM fallback tier) |
| `IFM_API_KEY` / `IFM_BASE_URL` / `IFM_MODEL` | **Primary** text-LLM provider (IFM K2-Horizon-375B-A23B, OpenAI-compatible) — tried first for every text task by the `callLLM` funnel |
| `ATOMICMAIL_API_SECRET` | Bearer guard for `/api/atomicmail/{provision,send,inbox}` machine endpoints (same-origin allowed when unset) |
| `ATOMICMAIL_BACKUP_KEY` | AES-256-GCM key material for the `AtomicMailBackup` credential-backup table (documented fallback when unset — see `src/lib/atomicmail/backup.ts`) |
| `EMAIL_CONSOLE_USERNAME` / `EMAIL_CONSOLE_PASSWORD` | Founder credentials for the `/email-ops` console (scrypt-hashed into `EmailOpsAdmin` on first login; documented defaults) |
| `EMAIL_OPS_LOOP_ENABLED` / `EMAIL_OPS_LOOP_INTERVAL_MS` | Agentic mail background loop (default on, 20-minute cadence) |
| `GITHUB_TOKEN` | PAT with `repo,workflow` scopes — powers the git_sync ops job and push scripts |
| `GH_PUSH_TOKEN` | Optional secondary push credential |

CI passes placeholders (`ci-placeholder-key`, `https://ci-placeholder.supabase.co`) for build-time variables — see `.github/workflows/ci.yml`.

## Setup

```bash
npm install                 # runs `prisma generate` via postinstall
cp .env.example .env        # then fill in real values
npm run db:push             # sync schema to db/custom.db
node scripts/spawn-build.js # production build (detached → /tmp/build.log)
node scripts/spawn-server.js# start standalone server on :3000
curl localhost:3000/api/health
```

A **test session** for authenticated E2E work:

```bash
node scripts/make-test-session.js    # uses the configured test account
                                    # (see scripts/make-test-session.js; do not
                                    # publish test credentials in public docs)
                                    # writes the session cookie to /tmp/sb-cookie.txt
```

## npm Scripts

| Script | Purpose |
|--------|---------|
| `dev` | Dev server on :3000 (webpack), logs to `dev.log` |
| `build` | `prisma generate` → `next build` → copy `.next/static` + `public` into `.next/standalone` |
| `start` / `start:detached` | Production server (foreground / detached) |
| `lint` | ESLint over the repo |
| `db:push` / `db:generate` / `db:migrate` / `db:reset` | Prisma lifecycle |
| `fix:security` | Supabase security posture fixer (`scripts/fix-supabase-security.ts`) |
| `knowledge:reindex` / `knowledge:gap` / `knowledge:embeddings` | Knowledge base maintenance |
| `agentic:evals` / `agentic:safety` / `agentic:smoke` | Eval suites (dry-run in CI; real LLM via `/admin/agents`) |

## The scripts/ Directory

| Script | Purpose |
|--------|---------|
| `spawn-build.js` | Detached production build (`npm run build`) → log at `/tmp/build.log`; ensures standalone assets are synced |
| `spawn-server.js` | Kills the stale PID from `/tmp/next-server.pid` (TERM → 3 s grace → KILL), then starts `node .next/standalone/server.js`; falls back to `next start` if standalone is missing |
| `git-push-now.sh` | Credential wiring from `.env` → commit pending → fetch → push (fast-forward, lease-guarded force retry) |
| `make-test-session.js` | Mint a Supabase session cookie for E2E |
| `ci-ratchet.mjs` | The CI quality ratchet (see [[CI-CD-and-Quality-Gates]]) |
| `test-campaign-query.ts` | 32 unit tests for query resolution + relevance filter |
| `test-enrichment-intent.ts` | Intent-classifier regression tests |
| `test-campaign-search.ts` | Search-path integration test |
| `workforce-snapshot.json` | Workforce state snapshot used by ops jobs |
| `fetch-dependabot-alerts.py`, `dismiss-stale-crawl4ai-alerts.py`, `audit-ranges.py`, `fix-requirements-floors.py`, `analyze-audit.py` | Security-ops tooling used to hold the 0-alert posture |
| `diag-*.js` | Focused diagnostics (search, LLM, auth, DB) |
| `atomicmail-provision.ts` | Register the 15 per-agent `@atomicmail.ai` inboxes (idempotent, budget-aware, resumable; mirrors credentials into the encrypted DB backup) |
| `atomicmail-selftest.ts` | PoW/JWT bridge self-test against the upstream fixtures (must stay 3/3) |
| `atomicmail-mail-loop-test.ts` | Cross-agent send → deliver → read → mark-seen verification |
| `atomicmail-route-smoke.ts` | API-route smoke harness for the atomicmail surface |
| `email-ops-seed.ts` | First-run console population: founder admin, mailbox states, live sync, one full autonomous mail cycle |
| `steward-rebuild-state.ts` | Rebuild `steward.state` from the append-only runs ledger (the DB state row occasionally gets clobbered) |
| `test-knowledge-steward.ts` | Forced steward cycle test (e.g. `npx tsx scripts/test-knowledge-steward.ts 1 0`) |

## Build & Server Lifecycle (production-grade)

1. `node scripts/spawn-build.js` — full build pipeline including the standalone asset sync (a bare `next build` produces a standalone bundle **missing `.next/static`** — broken CSS/JS when deployed; the script prevents that class of bug).
2. Watch progress: `tail -f /tmp/build.log`.
3. `node scripts/spawn-server.js` — stale-PID kill + standalone start + health check. The standalone server is the same artifact the deployment script uses.
4. Health: `curl localhost:3000/api/health` → 200.

## Database Management

- **Schema**: `prisma/schema.prisma` is the single source of truth. After edits: `npm run db:push` (dev) — CI regenerates the client with `db:generate` only.
- **SQLite ALTER limitation**: adding a required column without a default to a non-empty table fails; use the copy-preserving pattern (constant default in ALTER, then relax) — see the runbook in [[Operations-Runbook]].
- **Backups**: `db/backups/` holds snapshots; the `platform.db_audit` ops job watches for schema drift.
- **Data**: 56 tables; core stats visible via `sqlite3 db/custom.db`.

## Mini-Services (standalone)

`mini-services/{browser-service,gmaps-service,gmaps-scraper,scraper-service}` are independent packages with their own `package.json`, `node_modules`, and toolchains (puppeteer, express). They are **excluded from the root tsconfig** and never imported by the app — treat them as separate deployables. (This exclusion is also why CI's fresh checkout typechecks cleanly: those services' dependencies don't exist in CI, which once produced 13 phantom TS2307 errors — see [[CI-CD-and-Quality-Gates]].)

## Conventions

- **TypeScript**: strict mode; legacy debt is ratcheted (tsc 205 / lint 119 baselines) — never add a new error; ideally lower the baseline when you fix some.
- **Detached processes**: use `npx tsx` (bun was retired — it crashed silently mid-Prisma-call).
- **Paths**: runtime code needs absolute SQLite paths.
- **Docs**: product docs live in `src/lib/docs-content/`; this wiki's source is `docs/wiki/` — after editing, run `bash scripts/sync-wiki.sh` (see [[Operations-Runbook]]).
- **Commit style**: `type(scope): summary` — e.g. `fix(campaigns): keyword-driven lead discovery`.

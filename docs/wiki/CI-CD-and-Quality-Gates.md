# CI/CD & Quality Gates

How changes are validated, gated, and deployed — and how legacy debt is structurally prevented from growing.

## Workflows (`.github/workflows/`)

| Workflow | Trigger | What it does |
|----------|---------|--------------|
| **CI** (`ci.yml`) | Every push/PR to `main`, `develop` | Lint ratchet → Typecheck ratchet → **Build hard gate** (Node 24, `npm ci`, Prisma generate) |
| **CodeQL** (`codeql-analysis.yml`) | Push/PR | Semantic code analysis (security) |
| **Agentic Evals** (`agentic-evals.yml`) | Push/PR touching `src/lib/agentic-system/**`, `prospect-agent/**`, `vellum-core/**`, `agent-infrastructure/**`, `scripts/evals/**` | Eval suite in dry-run mode (~13 fixtures, <60 s, no LLM quota) |
| **Agentic Safety** (`agentic-safety.yml`) | Push/PR touching `src/lib/agentic-system/**` | Guardrail evals: SSRF, prompt injection, PII redaction, profanity — pure TS, <30 s, deterministic |
| **Pages build and deployment** | Push to `main` | Deploys https://getleads-humain.github.io/Lead-Reach/ (source: `main` /) |

All workflows: `permissions: contents: read` (least privilege), explicit timeouts, `npm ci` + Node 24.

## The Ratchet System (quality gates that actually gate)

**History**: CI originally ran lint/typecheck/build with `continue-on-error: true` on all three — CI gated *nothing*; any regression sailed through. The ratchet replaced that.

**Policy** (`.github/workflows/ci.yml` + `scripts/ci-ratchet.mjs` + `.github/baselines.json`):

| Check | Gate | Current baseline |
|-------|------|------------------|
| Build | **HARD** — any failure fails CI | 0 |
| Typecheck | **RATCHET** — at most `tsc` baseline errors | **205** |
| Lint | **RATCHET** — at most `lint` baseline errors | **119** |

How the one-way ratchet works:

- Count > baseline → **CI FAILS** ("N NEW errors introduced").
- Count == baseline → PASS ("at baseline").
- Count < baseline → PASS + a reminder to lower the baseline and lock in the gain.

The baselines are the **fresh-checkout truth** (measured on a clean `git archive` of the commit with CI's exact env), not a warm local machine — local runs can silently hide environment drift (a lesson learned the hard way; see below).

**Local run** (identical to CI):

```bash
DATABASE_URL=file:./db/ci.db node scripts/ci-ratchet.mjs lint
DATABASE_URL=file:./db/ci.db ZHIPU_API_KEY=ci-placeholder-key node scripts/ci-ratchet.mjs tsc
```

## Environment Parity — a Case Study

The ratchet's first real CI run failed with tsc **225 vs baseline 212** while local showed exactly 212. Root cause: the root `tsconfig` included `mini-services/**` (standalone services with their own `package.json`, whose `node_modules` exist locally but not in CI's fresh checkout → 13 phantom `TS2307` errors) plus an untracked sandbox file. Fixes:

1. `tsconfig.exclude += ["mini-services", "skills"]` — the root typecheck now scopes to the app only (standard monorepo practice; the app has zero imports from mini-services).
2. Baseline honestly lowered 212 → 205 (the excluded files carried 7 legacy errors with them).
3. Verified via `git archive <commit>` + node_modules simulation reproducing CI exactly.

**Lesson for contributors**: if CI counts disagree with your local counts, diff the *error lists*, not just the numbers — the delta names the environment difference.

## Dependency Policy

- `package-lock.json` is canonical. The lockfile must pin **patched** versions of every alerted package — a drift between local `node_modules` and the lockfile once let a stale lockfile reintroduce 11 advisories on the default branch.
- `overrides` in `package.json` enforce security floors for transitive deps (minimatch ≥11.0.7, effect ≥3.22.1, cross-spawn, dompurify, lodash, nanoid, esbuild, …).
- `npm audit` must stay at **0** — Dependabot alerts are treated as same-day work, not backlog.
- `xlsx` is pinned to the SheetJS CDN tarball (npm registry version is stale/insecure).

## Release / Deployment Flow

1. Work lands on `main` (fast-forward pushes; the platform auto-committer checkpoints every ~15 min, plus `bash scripts/git-push-now.sh` for immediate sync).
2. CI + CodeQL + Pages run on every push; Agentic workflows add path-scoped gates.
3. The production server is rebuilt locally via `node scripts/spawn-build.js` and restarted via `node scripts/spawn-server.js` (standalone artifact — same as what gets deployed).
4. GitHub Pages redeploys the public site from `main` root.

## Post-Merge Verification (standard checklist)

- CI / CodeQL conclusions green on the pushed SHA
- `GET /repos/…/dependabot/alerts?state=open` → 0
- `npm audit` → 0
- Server health 200; authenticated smoke: `/api/campaigns` and `/api/campaigns/[id]/with-leads` → 200
- Post-push ancestry check: `git rev-list --count origin/main..main` → 0 (guards against the auto-committer racing the push)

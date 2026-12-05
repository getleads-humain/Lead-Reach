# Architecture

LeadReach AI is a layered Next.js application with an embedded agent runtime, a real-operations workforce, and an internet-access tool bridge. This page documents the system as it actually runs today.

## Layered Design

```
┌─────────────────────────────────────────────────────────────┐
│                      USER INTERFACE                          │
│  Landing │ Dashboard │ Agents │ Campaigns │ Leads │ Outreach│
│  Reports │ Workforce │ Pricing (8 tiers) │ Docs │ Blog      │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│                       API LAYER                              │
│  /api/campaigns (CRUD, SSE stream, run-pipeline)             │
│  /api/leads │ /api/agents/execute │ /api/workforce           │
│  /api/ai │ /api/agent-reach │ /api/stripe/webhook            │
│  ~60 route groups total (see [[API-Reference]])              │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│                AGENT EXECUTION ENGINE                        │
│  Orchestrator dispatches to 8 specialist agents:             │
│  Prospect Discovery → Data Enrichment → Web Research →       │
│  Lead Qualification → Outreach Composer → Pipeline Manager → │
│  Report Generator  (codenames: Atlas, Scout, Augment,        │
│  Analyst, Judge, Scribe, Steward, Chronicler)                │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│              WORKFORCE / OPSLOOP (parallel)                  │
│  14 AI employees, one real job every 240 s                   │
│  Executive · Growth · Operations · Technology departments    │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│               AGENT-REACH TOOL BRIDGE                        │
│  webRead │ exaSearch │ linkedInSearchCompanies │ twitter     │
│  githubSearchRepos │ redditSearch │ youtubeSearch │ rssRead  │
│  discoverBusinesses │ enrichCompanyData  (17+ channels)      │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│        LLM GATEWAY + INTERNET SERVICES                       │
│  z-ai-web-dev-sdk (GLM models) │ Jina Reader/Search │ Exa    │
│  LinkedIn │ GitHub │ YouTube │ Reddit │ RSS │ regional sites │
└─────────────────────────────────────────────────────────────┘
```

Each layer talks only to its neighbors. The UI never calls the tool bridge directly; results flow back up with LLM structuring at each stage.

## Tech Stack

| Layer | Technology | Notes |
|-------|-----------|-------|
| Framework | **Next.js 16.5** (App Router), React 19, TypeScript 5 | Turbopack builds, 169 routes |
| UI | shadcn/ui (Radix), Tailwind CSS 4, framer-motion, recharts | Dark-mode, responsive |
| Database | **Prisma 6 + SQLite** (`db/custom.db`) | 56 tables; see data model below |
| Auth | **Supabase** (SSR cookie sessions) | `@supabase/ssr` + service-role for server ops |
| LLM | **z-ai-web-dev-sdk** (`glm-4.6v-flash` default per agent) | Chat + JSON extraction with retry ladder |
| Web search | z-ai SDK search + Agent-Reach bridge (17+ channels) | Layered fallbacks — see [[Keyword-Driven-Discovery]] |
| Payments | **Stripe 22** (webhook signature-verified) | 8 pricing tiers |
| Export | SheetJS (xlsx, CDN-pinned), papaparse | Client-side export |
| CI/CD | GitHub Actions (5 workflows), GitHub Pages | See [[CI-CD-and-Quality-Gates]] |

## Runtime Topology

- **Production build**: `npm run build` → Prisma generate → `next build` → static assets copied into `.next/standalone`. The server runs `node .next/standalone/server.js` (managed by `scripts/spawn-server.js`, which also kills stale PIDs from `/tmp/next-server.pid`).
- **Database**: single SQLite file. Prisma resolves relative `file:` URLs against the schema directory, so runtime code always uses **absolute paths** (`file:/home/z/my-project/db/custom.db`). Backups land in `db/backups/`.
- **Detached workers**: the campaign auto-run path spawns `npx tsx src/lib/workers/pipeline-worker.ts <campaignId>` as a detached process (bun was retired — it crashed silently mid-Prisma-call).
- **Standalone services**: `mini-services/` (browser-service, gmaps-service, gmaps-scraper, scraper-service) are self-contained packages with their own `package.json`; they are excluded from the root `tsconfig` and never imported by the app.

## Data Model (core tables)

| Model | Purpose | Key fields |
|-------|---------|-----------|
| `Campaign` | Targeting definition + run state | `name`, `searchKeywords`, `targetIndustry`, `targetLocation`, `targetCompanySize`, `status` |
| `Lead` | A discovered company (35+ fields) | company info, location, contacts, firmographics, digital presence, 5 score dimensions, `stage`, `sources` |
| `Outreach` | Messages per lead | channel, type, subject, body, status (draft → sent → opened → replied) |
| `AgentTask` | Agent execution record | agent name, task type, input/output JSON, progress 0–100, priority |
| `AgentProfile` | The 8 pipeline agents | persona, tone, expertise, channels, preferred/fallback model, temperature, rate limits |
| `WorkforceAgent` | The 14 ops employees | name, role, department, persona |
| `WorkforceTask` | OpsLoop job ledger (211+ tasks) | agent, task type, priority, status, input/output |
| `WorkforceDocument` / `WorkforceLog` / `WorkforceChatMessage` | Employee knowledge, activity logs, inter-agent chat | 229 docs / 417 logs / 141 messages |

Lead pipeline stages: `new → enriched → qualified → contacted → engaged → negotiating → closed_won | closed_lost | nurture` — defined in [[Lead-Generation-Pipeline]].

## Key Source Directories

```
src/
  app/                      # App Router pages + ~60 API route groups
  components/               # shadcn/ui + feature components (campaigns, leads…)
  lib/
    campaign-query.ts       # Keyword resolution + relevance filter (shared by ALL entry points)
    agent-executor.ts       # Agent runtime
    agent-reach-bridge.ts   # Internet channel bridge with fallbacks
    llm.ts                  # z-ai SDK wrapper + JSON extraction ladder
    workers/pipeline-worker.ts  # Detached auto-run pipeline
    workforce/              # OpsLoop engine: ops.ts, training.ts, …
    prospect-agent/         # Intent classification (intents.ts), actions
  lib/docs-content/         # In-app documentation content
mini-services/              # Standalone scrapers (own package.json)
scripts/                    # Build, server, push, CI, tests (see [[Development-Guide]])
docs/wiki/                  # ← source of this wiki
prisma/schema.prisma        # Single source of truth for the DB
```

## Design Principles

1. **Real data over invented data** — pipelines fail honestly rather than fabricate leads (see the honest-error policy in [[Lead-Generation-Pipeline]]).
2. **Layered fallbacks everywhere** — every external dependency has ≥2 fallbacks; the system degrades gracefully.
3. **Keywords are sacred** — the user's main keywords always drive search; industry labels are fallbacks only ([[Keyword-Driven-Discovery]]).
4. **Quality ratchets, never regressions** — CI debt can only shrink ([[CI-CD-and-Quality-Gates]]).
5. **Self-operating** — the Workforce runs real jobs continuously; the platform documents and heals itself ([[Workforce-and-OpsLoop]]).

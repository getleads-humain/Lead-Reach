# API Reference

LeadReach exposes ~60 API route groups under `/api`. This page documents the primary surfaces; the in-app docs (`src/lib/docs-content/`) mirror much of this for end users.

## Authentication

All business endpoints require a **Supabase SSR session cookie** (set by the auth flow at `/login`). Unauthenticated calls return 401. Server-side privileged operations use the service-role key and never run per-request from the client.

```bash
# Mint a test session with the configured test account and reuse it:
node scripts/make-test-session.js
COOKIE=$(cat /tmp/sb-cookie.txt)
curl -H "Cookie: $COOKIE" localhost:3000/api/campaigns
```

## Campaigns

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/campaigns` | GET | List campaigns with lead counts and status |
| `/api/campaigns` | POST | Create a campaign. Accepts `name`, `description`, `targetIndustry`, `targetLocation`, `targetCompanySize`, **`searchKeywords`** (main keywords that drive web search; empty → campaign name → industry), and `autoRun` |
| `/api/campaigns/[id]` | GET / PATCH / DELETE | Single campaign (PATCH accepts the same targeting fields, including `searchKeywords`) |
| `/api/campaigns/[id]/with-leads` | GET | `{ campaign, leads }` in one call — the shape the Campaigns UI renders after creation |
| `/api/campaigns/[id]/stream` | GET (SSE) | Live pipeline execution; event protocol below |
| `/api/campaigns/[id]/run-pipeline` | POST | Start the pipeline headlessly (uses the shared query module) |

### SSE event protocol (`/api/campaigns/[id]/stream`)

Emits `event: <name>` + JSON `data:` frames:

`stream_open` · `step_start` · `step_progress` · `step_complete` · `pipeline_progress` · `lead_created` · `enrichment_start` · `lead_enriched` · `agent_comm` · `agent_status` · `insight` · `thinking_start` · `thinking_tick` · `thinking_end` · `cooldown` · `data_update` · `done` · `error`

Terminal states: `done` (campaign → `completed`) or `error` with an honest, actionable message — the stream never fabricates results to fake success (see [[Lead-Generation-Pipeline]]).

## Leads

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/leads` | GET / POST | List (filterable, e.g. `?campaignId=`) and create leads |
| `/api/leads/[id]` | GET / PATCH / DELETE | Single lead — PATCH moves stages, edits fields |
| `/api/leads/export` | — | Export flows (xlsx via SheetJS CDN build, CSV via papaparse) |

Lead records carry 35+ fields across company info, location, contacts, key people, firmographics, digital presence, five score dimensions, and pipeline tracking — full schema in [[Architecture]].

## Agents & Execution

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/agents` | GET / POST | List agents / check status |
| `/api/agents/execute` | POST | Three modes: **single agent**, **all agents** (full pipeline), or **dispatch** — a natural-language request the Orchestrator plans and executes |
| `/api/ai` | POST | Natural-language chat with the agent system |
| `/api/agent-reach` | GET / POST | Channel health check and configuration |
| `/api/ai-assistant`, `/api/ai-activate` | POST | Assistant conversation and activation flows |

## Workforce

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/workforce` | GET | Agents, tasks, documents, chats, and ops summary |
| `/api/pipeline` | GET | Pipeline aggregate metrics |

OpsLoop job outcomes (`repo.git_sync`, `platform.db_audit`, …) surface through these — see [[Workforce-and-OpsLoop]] for the job registry.

## Enrichment & Research

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/enrichment` | POST | Enrich a lead (research_url classification → web research) |
| `/api/prospect-discovery` | POST | Discovery on demand |
| `/api/icp` | — | Ideal-customer-profile management |
| `/api/lead-intelligence`, `/api/sales-intelligence`, `/api/data-quality`, `/api/reports`, `/api/analytics`, `/api/revenue` | — | Intelligence, quality, and reporting surfaces |

## Channels & Data Sources

`/api/channels`, `/api/data-sources`, `/api/connectors`, `/api/datasets`, `/api/gmaps`, `/api/google-maps`, `/api/exa`, `/api/crawl4ai`, `/api/opensrc`, `/api/pygenleads`, `/api/scrapegraph`, `/api/agent-reach` — channel configuration, health, and raw search access.

## Billing & Account

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/stripe/webhook` | POST | Signature-verified Stripe events (secret from `STRIPE_WEBHOOK_SECRET` env — never a literal) |
| `/api/billing` | — | Subscription state, tiers |
| `/api/auth/*`, `/api/identity`, `/api/tokens` | — | Auth flows and token management |
| `/api/settings`, `/api/emails`, `/api/messaging`, `/api/bookings`, `/api/outreach` | — | User preferences, email/messaging infra, bookings, outreach records |

## System

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/health` | GET | Liveness (used by `spawn-server.js` and the route sweep) |
| `/api/seed` | POST | Seed sample data |
| `/api/security`, `/api/admin/*` | — | Security posture, admin dashboards |

## Rate Limits & Backpressure

- External search/LLM calls wrap providers with cooldowns; SDK 429 storms are retried with backoff (the `cooldown` SSE event surfaces this live).
- The stream path retries infra-level search failures through the independent exaSearch chain before erroring — see [[Keyword-Driven-Discovery]].

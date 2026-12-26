# Workforce & OpsLoop

LeadReach operates **two complementary AI systems**: the *pipeline agents* (8 specialists that execute lead generation) and the *Workforce* (15 AI employees that operate the platform itself, 24/7). This page documents both, the OpsLoop engine that drives them, and the agentic email system that gives every employee a real inbox.

## The Workforce — 15 AI Employees

Seeded automatically on first boot (self-healing: an empty WorkforceAgent table triggers the seed), organized in four departments:

### Executive
| Employee | Role |
|----------|------|
| **PROMETHEUS** | CEO Agent — top-level direction |
| **KRONOS** | Master Orchestrator & State Manager |

### Growth
| Employee | Role |
|----------|------|
| Market Intelligence & ICP Strategist | ICP refinement, market research |
| Multi-Channel Outbound Sales Engine | Outbound execution across channels |
| Performance Marketing & Media Buyer | Paid acquisition, media |
| Content Architect & Creative Director | Content strategy and creation |

### Operations
| Employee | Role |
|----------|------|
| CFO Ledger & Unit-Economics Agent | Revenue/cost tracking, unit economics |
| Regulatory Compliance & Legal General Counsel | Compliance, legal review |
| Synthetic HR & System Hygiene Agent | Workforce health, cleanup |

### Technology
| Employee | Role |
|----------|------|
| Principal Core Architect | Architecture stewardship |
| Feature Developer & Refactoring Engineer | Feature work, refactors |
| DevOps & CI/CD Deployment Automator | Builds, deploys, pipeline health |
| Automated QA & Performance Tester | QA sweeps, performance |
| Cyber-SRE & Intrusion Guardian | Security posture, incident response |
| **MNEMOSYNE** — Knowledge Steward | Auto-pilot knowledge base curation (12 h cadence, live-web research, gap authoring) |

Current footprint (2026-12-26): 15 agents live, 378 workforce documents, 215+ activity logs, 67 knowledge-steward runs (352 documents improved, 105k+ words added), 15 dedicated mailboxes with 68 email-ops ledger entries — every metric visible live in the portal and consoles.

## Agentic Email — every employee owns a real inbox

Each of the 15 agents has a **dedicated `@atomicmail.ai` account** (`lrx2-<name>` family) with fully independent rate limits (100 messages/day, 100 recipients/day, 100 MB storage per account). A background loop (`src/lib/email-ops/loop.ts`, 20-minute cadence) keeps every session warm, syncs all inboxes, and round-robins one agent per tick through its autonomous mail routine — the agent reads its own inbox, triages inbound mail, and sends its real operational email from its own account with per-subject/day de-duplication. Credentials are mirrored through a three-tier ladder (local file → AES-256-GCM `AtomicMailBackup` table → encrypted Supabase Storage mirror) so mailboxes survive even a full environment rebuild and local database reset without re-provisioning. The founder-only **Email Ops Console** (`/email-ops`) exposes every mailbox, quota meter, cached thread, and the full activity ledger. Full integration guide: `docs/atomic-mail-integration.md`.

## OpsLoop — the 24/7 Real-Ops Engine

`src/lib/workforce/ops.ts` starts with the server and executes **one real job every 240 seconds**, round-robin through the registry, each with full lifecycle (`WorkforceTask` created → executed → completed/failed, logged):

| Job | Department | What it does |
|-----|-----------|--------------|
| `repo.git_sync` | Technology | Commits pending changes, pushes to GitHub; reports queue depth |
| `platform.db_audit` | Technology | Schema drift checks vs Prisma schema, data integrity |
| `platform.repair_verify` | Technology | Verifies recent repairs are still holding |
| `platform.route_sweep` | Technology | Sweeps app routes for 500s / broken endpoints |
| `llm.health_probe` | Technology | Probes the LLM gateway, records latency/errors |
| `ops.training_session` | Operations | Continuous agent training; **skips cleanly** (ok, not failed) for fully-trained agents |
| `report.daily_brief` | Operations | Compiles the daily ops brief |
| `sales.pulse` | Growth | Pipeline metrics pulse |
| `growth.web_research` | Growth | Market/ICP research |
| `deliverability` | Growth | Outbound channel health |

Design details:

- **Cycle guard**: a busy flag prevents overlapping cycles; a cycle in progress skips gracefully (`cycle_already_running`).
- **Honest status**: training completion for an already-trained agent is a *skip*, not a failure — earlier this surfaced as false incidents in health metrics.
- **git_sync resilience**: push failures report the exact reason and remaining queue depth, then retry next cycle; lease-guarded force-push handles amended-history races with the platform auto-committer.

## The 8 Pipeline Agents

These are the specialist executors behind [[Lead-Generation-Pipeline]] (modeled in `AgentProfile`, codenames from the product narrative):

| Agent | Codename | Responsibility |
|-------|----------|----------------|
| Orchestrator | **Atlas** | Dispatches and sequences all specialists |
| Prospect Discovery | **Scout** | Multi-channel discovery, query execution |
| Data Enrichment | **Augment** | Fills missing data from web sources |
| Web Research | **Analyst** | Deep company research (research_url intent) |
| Lead Qualification | **Judge** | Five-dimension scoring, tiering |
| Outreach Composer | **Scribe** | Personalized message drafting |
| Pipeline Manager | **Steward** | Stage advancement, follow-ups |
| Report Generator | **Chronicler** | Campaign and pipeline reporting |

Each agent carries a persona, tone, expertise, channel list, preferred/fallback model (`glm-4.6v-flash` default), temperature, token budget, and per-minute rate limits — all persisted in `AgentProfile` and tunable via the Agents dashboard.

## Intent Classification (the router in front of the agents)

Natural-language requests (chat, enrichment messages, campaign commands) are routed by `src/lib/prospect-agent/intents.ts`:

1. **Fast rules first** — e.g. *URL anywhere in the message + a research verb* → `research_url` (0.92 confidence, no LLM call, ~5–15 s saved per lead). Bare URLs, ICP phrases, and other patterns each have dedicated rules.
2. **LLM fallback** for ambiguous requests.

This routing fixed a real bug: enrichment messages containing ICP trigger phrases (e.g. "target profile") were misclassified as `build_icp`, so leads were never researched — the pipeline showed "complete" while leads sat at stage `new` with score 0.

## Training Pipeline

`src/lib/workforce/training.ts` runs curriculum sessions per agent through the `ops.training_session` job. Completed curricula return `ok: true, skipped: true` (rendered as a skip in ops summaries) — the false-failure loop was eliminated so health metrics reflect reality.

## Observability

- **Server logs**: stdout of the standalone server (also `/tmp/next-prod.log` for the detached start variant).
- **Workforce data**: query `WorkforceTask` / `WorkforceLog` for the full history; the Workforce UI surfaces agents, tasks, documents, and chats.
- **Health**: `GET /api/health` (liveness) and the Workforce dashboard.

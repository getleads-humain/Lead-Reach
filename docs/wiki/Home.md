# Lead-Reach Wiki

**LeadReach AI** is a fully autonomous, agentic B2B lead-generation platform. A coordinated workforce of AI agents discovers, enriches, qualifies, and engages prospects across 17+ internet channels — turning raw web data into a scored, outreach-ready pipeline while you sleep.

This wiki is the authoritative documentation home for the platform. Every page is maintained in the repository under `docs/wiki/` and published here automatically (see [[Operations-Runbook]] for the sync workflow).

---

## Current Status (2026-12)

| Area | State |
|------|-------|
| CI (lint + typecheck ratchets, hard build gate) | ✅ Green on `main` |
| CodeQL security analysis | ✅ Clean |
| Dependabot alerts | ✅ **0 open** |
| Secret scanning alerts | ✅ **0 open** |
| `npm audit` | ✅ **0 vulnerabilities** |
| Production server | ✅ Standalone Next.js build, health-checked |
| Workforce OpsLoop | ✅ 15 AI employees, 24/7 real-ops engine |
| Agentic Email (Email Ops) | ✅ 15 dedicated `@atomicmail.ai` inboxes, JMAP, founder console at `/email-ops` |
| Knowledge Base Admin | ✅ 297-doc corpus, MNEMOSYNE auto-pilot (12 h cadence) at `/knowledge` |
| LLM inference layer | ✅ IFM K2-Horizon primary, GLM fallbacks |
| GitHub Pages | ✅ https://getleads-humain.github.io/Lead-Reach/ |

---

## Start Here

| Page | What it covers |
|------|----------------|
| [[Architecture]] | Layered system design, tech stack, data model, runtime topology |
| [[Lead-Generation-Pipeline]] | The core product: campaign → discovery → enrichment → qualification → outreach, stage by stage |
| [[Keyword-Driven-Discovery]] | How main keywords drive web search, the relevance filter, and fallback chains |
| [[Workforce-and-OpsLoop]] | The 15 AI employees, the 240-second ops cycle, the 8 pipeline agents, and the agentic email system |
| [[Development-Guide]] | Environment setup, every script, build & server lifecycle, database management |
| [[CI-CD-and-Quality-Gates]] | The ratchet system, hard gates, all five GitHub workflows |
| [[Security-Posture]] | Zero-alert security state, defense layers, secrets policy, disclosure |
| [[API-Reference]] | Every API surface: campaigns, leads, agents, workforce, knowledge, atomic mail, email-ops console, billing, SSE protocol |
| [[Operations-Runbook]] | Health checks, incident playbooks, recovery procedures, E2E smoke tests |

## The Platform in One Minute

1. **You define the target** — a campaign with a name or explicit *Search Keywords* ("saffron bulb suppliers"), an optional industry and location.
2. **Discovery agents search the real web** — the query is built from your **main keywords** (never a generic industry label), fanned out across multiple search channels with layered fallbacks.
3. **A keyword-relevance filter rejects noise** before anything is saved — off-topic results never become leads.
4. **Enrichment agents research each company** — real URL research, extracting contacts, firmographics, and digital presence.
5. **Qualification scores each lead** across five dimensions (firmographic, intent, reachability, strategic value, data completeness) into hot / warm / cold tiers.
6. **Outreach drafts personalized messages** and the pipeline advances leads through stages to closed-won.
7. **A 24/7 Workforce OpsLoop** runs one real operational job every 240 seconds — GitHub sync, DB audits, route sweeps, health probes, training, daily briefs.
8. **Every agent owns a real inbox** — 15 dedicated `@atomicmail.ai` mailboxes with independent per-agent quotas; agents autonomously read and send operational mail, observable from the founder-only Email Ops Console (`/email-ops`).
9. **The knowledge base curates itself** — the MNEMOSYNE steward refreshes the 297-document corpus on a 12-hour auto-pilot cycle with live-web research and fresh citations (`/knowledge`).

For the marketing-oriented overview, see the [README](https://github.com/getleads-humain/Lead-Reach#readme). For the truth about how every subsystem actually works, read the pages above.

## Repository

- **Source**: https://github.com/getleads-humain/Lead-Reach (public)
- **Deployed site**: https://getleads-humain.github.io/Lead-Reach/
- **Issues / security**: see [[Security-Posture]] for responsible disclosure.

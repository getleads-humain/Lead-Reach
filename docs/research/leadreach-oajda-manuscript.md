---
title: "An Autonomous Multi-Agent AI Workforce with Self-Renewing Knowledge Stewardship"
subtitle: "Architecture and Operational Evaluation of the LeadReach AI Platform for B2B Sales Development"
running_head: "Autonomous AI Workforce with Self-Renewing Knowledge"
author: "Dr. Falak Patel"
affiliation: "GetLeads Humain — LeadReach AI Platform"
orcid: "0009-0000-3925-4823"
correspondence: "【Corresponding author email】"
manuscript_type: "Original Research Article"
target_journal: "Open Access Journal of Data Science & Artificial Intelligence (ISSN 2996-671X)"
date: "December 2026"
---

## Abstract

Large language model (LLM) applications that reach production rarely fail on raw model capability; they decay quietly as the knowledge they depend on goes stale, as external quotas exhaust, and as concurrent writers corrupt shared state. This article presents LeadReach AI, a deployed platform for autonomous B2B sales development whose architecture treats knowledge renewal and operational reliability as first-class design concerns rather than afterthoughts. The platform organizes a workforce of 15 always-on LLM agents across executive, growth, technology, and operations departments, orchestrated by a 24/7 operations loop, and grounds them in a curated domain knowledge base of 291 markdown documents (~1.46 million words) spanning 22 categories and 188 sub-categories. A dedicated steward agent, MNEMOSYNE, autonomously renews this corpus: it scores every document by staleness, grade, and retrieval priority; researches the live web; rewrites dated evidence sections under a strict replace-not-append contract; and authors new documents whenever the taxonomy has gaps. We evaluate the system observationally over ten days using an append-only engine ledger. The ledger records 56 steward cycles (47 successful, 8 blocked by transient quota exhaustion, 1 failed), 303 document refreshes, +103,863 net words, +1,061 sections, and 1,266 fresh web sources; 97.3% of the corpus now carries a current refresh stamp, every one of 188 sub-categories is populated, and the codebase held at zero regressions under monotonic quality-ratchet gates. Fleet health remained 100/100 across all agents. We distill the engineering patterns that made this possible: staleness-scored selection, degraded-mode execution under rate limits, an event-sourced ledger as the single source of truth, budget-aware resumable sweeps, and self-healing taxonomies. The results suggest that continuous knowledge stewardship is a tractable, measurable property that autonomous agent platforms can maintain without human curation.

**Keywords:** large language models; multi-agent systems; retrieval-augmented generation; knowledge management; autonomous agents; software reliability; MLOps; B2B sales automation

## 1. Introduction

### 1.1 Background and motivation

The transformer architecture [1] and the subsequent scaling of instruction-tuned language models [2,3] have moved LLM-based systems from research demonstrations into business production. In parallel, a body of work on retrieval-augmented generation (RAG) [4] established that coupling a parametric model to an external, updatable knowledge store is the practical way to keep generated content grounded and current. Yet in deployed systems the harder problem is not retrieving from a knowledge base; it is keeping the knowledge base itself alive. Domain knowledge in business-to-business (B2B) sales — market structures, buyer roles, regulatory constraints, competitor movements, messaging playbooks — has a half-life measured in weeks. A retrieval system over a stale corpus is confidently wrong, and hallucination remains a well-documented failure mode of generation systems starved of grounding [5].

The second production problem is operational. Machine-learning systems in production accumulate technical debt along seams that classic software engineering does not expose: entangled data pipelines, monitoring gaps, and undeclared consumers of model outputs [6]. LLM agent platforms amplify this debt class because they add external dependencies — search APIs, model endpoints, key quotas — that fail in ways an application cannot control, and because autonomous loops write to shared state from multiple processes simultaneously. The engineering literature on making such systems survive their own autonomy is comparatively thin; most published agent research evaluates capability in controlled settings rather than reliability in sustained operation.

### 1.2 Research gap and contribution

This article addresses both problems in one artifact. We document LeadReach AI, a production platform that runs an autonomous multi-agent workforce for B2B sales development, and we report an observational evaluation of a ten-day campaign in which a dedicated knowledge-steward agent renewed essentially the entire knowledge corpus on its own. The contribution is threefold:

1. **A reference architecture** for an agentic business platform in which the knowledge base, its retrieval layer, and a stewardship engine are first-class subsystems, with 71 data models, 234 API route handlers, and 15 continuously running agents (Section 4).
2. **A knowledge-stewardship design**, embodied in the MNEMOSYNE agent, that combines staleness-scored document selection, live-web research, replace-not-append enrichment, gap authoring with a self-healing taxonomy, and an append-only ledger that makes every mutation measurable and reconstructable (Section 7).
3. **An operational reliability pattern set** — blocked-versus-failed error taxonomy, degraded execution modes under rate limits, resumable budget-aware sweeps, ledger-as-truth state reconstruction, and monotonic quality ratchets — validated by ten days of ledger data with zero quality regressions (Sections 8 and 9).

### 1.3 Evaluation approach

We deliberately evaluate the system the way an SRE evaluates a service: from its own durable telemetry. Every steward cycle appends a record to an append-only JSON-lines ledger, and every document mutation is measured (words before and after, sections added, sources cited). This gives exact, replayable numbers for corpus growth, evidence intake, run outcomes, and wall-clock cost, which we report verbatim in Section 9. We treat the absence of human expert grading of refreshed content as a limitation, and we state it as such rather than overclaim.

### 1.4 Paper structure

Section 2 situates the work in the literature on retrieval-augmented generation, LLM agents, and ML systems in production. Sections 3-5 describe the platform: requirements, layered architecture, and the agent workforce. Sections 6-7 present the knowledge base and the MNEMOSYNE stewardship engine. Section 8 covers reliability engineering, and Section 9 reports the operational evaluation. Section 10 discusses validity, ethics, and generalization; Section 11 concludes.

## 2. Related Work

### 2.1 Large language models and grounding

Scaling laws and emergent few-shot capabilities established modern LLMs as general-purpose text generators [2], and instruction tuning with human feedback made them steadily more usable as supervised components [3]. A parallel line of work quantified the failure mode that motivates grounding: survey evidence shows that hallucination — fluent output unsupported by facts — persists across model families and tasks [5]. Grounding via retrieval, introduced systematically as RAG [4], remains the dominant mitigation, and surveys now treat freshness of the retrieved corpus as a first-order design dimension [6]. Our platform follows this line: every agent consumes retrieved knowledge at prompt-construction time, and the platform's central investment is in keeping the corpus fresh rather than in fine-tuning models.

### 2.2 Retrieval, indexing, and freshness

Dense passage retrieval demonstrated that learned encoders can outperform lexical scoring on open-domain question answering [7], while the BM25 family remains a robust and hard-to-beat lexical baseline [8]. Sentence-level embeddings [9] made chunk-level semantic indexes practical. Follow-on work asked when retrieval itself should be conditional or corrective: Self-RAG trains the model to retrieve, critique, and reject evidence [10], and GraphRAG augments retrieval with corpus-level knowledge graphs for global questions [11]. LeadReach adopts the pragmatic hybrid position: an Okapi BM25 chunk index combined with cosine similarity over a 2048-dimensional embedding space, weighted 0.4 and 0.6 respectively. None of this literature, however, addresses who keeps the corpus current once it is deployed — the question this paper's stewardship engine takes up.

### 2.3 LLM agents and multi-agent systems

Chain-of-thought prompting [12] established decomposition as a prompting discipline; ReAct interleaved reasoning with tool calls [13]; Reflexion added verbal self-critique across episodes [14]; and Toolformer trained models to invoke external tools autonomously [15]. At the multi-agent level, generative agents demonstrated that a small society of role-specialized LLM agents can produce credible emergent behavior [16], and frameworks such as AutoGen [17] and CAMEL [18] formalized conversational orchestration patterns. Surveys of LLM-based autonomous agents now cover planning, memory, and tool use comprehensively [19], and the Model Context Protocol standardizes tool connectivity for agent runtimes [20]. LeadReach applies these ideas in an organizational metaphor — departments, job descriptions, an always-on ops loop — but its distinctive element is that one of the fifteen agents is a knowledge steward whose job is maintaining the shared memory the other fourteen consume.

### 2.4 Agents in business workflows

In the commercial domain, academic evaluation of agentic systems for sales development is sparse relative to the industry's deployment pace. The classic marketing literature supplies the funnel abstractions such systems automate — the hierarchy of effects from awareness to action [21] — but empirical studies of autonomous B2B outreach pipelines remain rare. This paper is therefore an architecture-and-operations contribution: it reports what a real system did, measured by its own ledger, rather than a benchmark comparison against baselines that do not yet exist in the open literature.

### 2.5 Machine-learning systems in production

Sculley et al. framed ML systems as carrying hidden technical debt: glue code, pipeline jungles, and undeclared consumers [6]. The decade since has produced MLOps practice — versioned data, monitoring, staged rollouts — largely focused on model training and serving. Our experience confirms the debt analysis and extends it to agentic systems: the sharpest debt sources we encountered were not model-side but side-effect-side — concurrent writers to a shared state row, quota exhaustion on external search, and long-running processes killed mid-write. Section 8 documents the countermeasures, which generalize the ledger/event-sourcing discipline familiar from database engineering to knowledge-corpus stewardship.

## 3. Platform Overview and Requirements

### 3.1 Application domain

LeadReach AI automates the full B2B sales-development cycle: discovering prospects across public internet channels, enriching their records with firmographic and technographic data, qualifying them against an ideal customer profile (ICP), composing personalized multi-channel outreach, and managing the resulting pipeline through nine stages (new, enriched, qualified, contacted, engaged, negotiating, closed-won, closed-lost, nurture). Discovery draws on more than seventeen internet channels — web search, LinkedIn and Twitter/X surfaces, GitHub, Reddit, YouTube, RSS feeds, and regional Chinese platforms among them — reached through multi-source fallback chains rather than single-provider integrations. Lead records carry a five-dimension score (firmographic, intent, reachability, strategic fit, data completeness) that composes to a 0-100 tier (hot, warm, cold). Around this core, the platform operates a customer-lifecycle operating system covering accounts, opportunities, contracts, consent, and suppression, an AI appointment-setter with A/B testing, and a metered billing subsystem.

### 3.2 Functional requirements

The functional surface, distilled from the deployed route inventory, comprises: (i) campaign management with keyword-driven discovery and server-sent-event progress streaming; (ii) lead management with AI-assisted scoring, search, and bulk enrichment from uploaded datasets; (iii) draft-first outreach composition across channels with delivery and reply tracking; (iv) a lifecycle operating system with an account state machine, consent ledger, and suppression list; (v) a natural-language prospect-discovery chat backed by query parsing, company verification, and deep crawling; (vi) an AI workforce console with per-agent workspaces, health telemetry, and office-style agent-to-agent communication; (vii) a knowledge base with an administrative console and an autonomous stewardship engine; and (viii) plan-gated billing with subscriptions and metered consumption records.

### 3.3 Non-functional requirements

Beyond function, six non-functional requirements shaped the architecture. *Freshness*: retrieved knowledge must reflect the current state of markets and regulations, not a static snapshot. *Autonomy*: the system must operate continuously — including its own knowledge maintenance — without a human operator in the loop. *Observability*: every autonomous mutation of shared state must be measured and reconstructable after the fact. *Resilience*: failures of external dependencies (search quotas, model endpoints) must degrade the system without corrupting it. *Cost discipline*: fallback chains and degraded modes must keep spend bounded under quota exhaustion. *Quality monotonicity*: the codebase must never regress past recorded quality baselines even while autonomous agents modify content and code. These requirements, more than any functional feature, determined the architectural decisions documented next.

## 4. System Architecture

### 4.1 Layered overview

The platform is a single TypeScript application organized in six layers (Figure 1). The presentation layer is a Next.js 16.5 [22] application using the App Router, React 19, Tailwind CSS 4, and the shadcn/Radix component system: 40 page components span public marketing, nine pricing pages, authentication and onboarding, a single platform workspace shell exposing 21 feature views, the Knowledge Base Admin console, and an internal admin console for the agentic system. The API layer exposes 234 route handlers, of which 232 live under `/api` and are grouped by first path segment (Table 1). The domain-services layer holds the 22 modules of `src/lib`, including the 2,745-line agent executor that dispatches queued tasks to agent handlers, the SOP-driven agentic system with a mixture-of-experts router, and the customer lifecycle engine. The agent-runtimes layer contains the two agent populations described in Section 5 and their execution fabric. The knowledge subsystem (Section 6) and the persistence layer complete the stack.

Table 1: Verified platform inventory (December 2026)

| Component | Count | Notes |
|---|---|---|
| Prisma data models | 71 | single schema, SQLite primary |
| API route handlers | 234 | 232 under /api, 2 service routes |
| UI page components | 40 | 21 in-app views in one shell |
| src/lib service modules | 22 directories | plus 43 top-level files |
| Operational scripts | 113 | diagnostics, seeds, evals, sweeps |
| Workforce agents | 15 | always-on, 4 departments |
| Core pipeline agents | 8 | functional lead-gen chain |
| Knowledge documents | 291 | markdown, 22 categories |
| CI workflows | 4 | build/evals/safety/CodeQL |
| Git commits | 823 | continuous development |

![Figure 1: Six-layer architecture of the LeadReach AI platform. Verified component counts are embedded in each layer.](figures/fig1-architecture.png)

### 4.2 Data model

The Prisma schema defines 71 models in one file, organized by domain: five core lead-generation models (Campaign, Lead, Outreach, AgentTask, AgentReachChannel); a fifteen-model customer lifecycle suite (Account with a ten-state lifecycle machine, Person, Opportunity, Contract, ConsentRecord, SuppressionEntry, LifecycleEvent, CustomerHealthSnapshot, OnboardingPlan and milestones, Outcome, ProductEvent, SupportCase, ApprovalRequest, DecisionLedgerEntry); an AI-setter and sub-account suite (five models); ICP profiles and follow-up sequences; agent infrastructure (sessions, logs, cron jobs, skills, plugins, profiles, typed configuration, keys, documentation); a six-model AI workforce suite; a ten-model agent runtime with a typed memory graph (nodes, edges, triggers) and Model Context Protocol server configuration; connector lifecycle and audit models; a platform token registry with per-token change audits; an autoresearch suite for iterative prompt experimentation; prospect reports, datasets and chunked dataset embeddings; and a four-model billing suite. The schema deliberately uses documented string fields rather than database-native enumerations, keeping the primary SQLite deployment portable across a Postgres migration path.

### 4.3 API surface

The 232 `/api` endpoints divide by first segment as follows: leads (20), lifecycle (19), workforce (14), vellum (13), agents (12), knowledge (10), campaigns (10), Google Maps (13 across two prefixes), scrapegraph (7), connectors (7), prospect-discovery (7), and 24 further groups of one to six endpoints. Thirty of these endpoints carry an `ai-` prefix in their paths (ai-score, ai-enrich, ai-compose, ai-forecast, and so on), constituting an AI-augmented CRUD surface generated from a route table by a scaffolding script. Campaign progress streams over server-sent events. A Next.js middleware (`src/proxy.ts`) refreshes authentication sessions, protects routes, and applies security headers on every request, while a database-free `/health` endpoint provides a liveness probe that cannot fail from datastore contention.

### 4.4 Execution model

The server boots through an instrumentation hook that installs global error handlers, re-seeds the workforce if its tables are empty (within eight seconds), starts the 24/7 operations loop (within twelve seconds), and launches the local crawler service (within two seconds). The operations loop runs one real job every four minutes from an eighteen-entry registry, reaching each job roughly every 72 minutes; entry 18 is the knowledge stewardship cycle described in Section 7, whose internal cadence gate releases the deep refresh on its own schedule. Long-running discovery executes in a separate worker process so that the web server's request path is never blocked by a crawl. This execution model is what makes the platform's autonomy claims literal: the stewards, health checks, and training routines are not cron jobs installed by an operator but behaviors the process acquires at boot.

### 4.5 Persistence and external integrations

Primary persistence is a SQLite database accessed through Prisma 6 [23,24]; a parallel Supabase Postgres path provides OAuth authentication, a PostgREST-compatible client for environments where direct database TCP is unreachable, and SQL migrations. Stripe handles billing across six seeded products. Two substantial open-source systems are vendored into the repository and bridged rather than consumed as services: OpenMausBot [25], an Apache-2.0 team-agent platform whose portable skill format, decision-routing model, and team packages are bridged into workforce skills and cron jobs through nine adapter modules; and Crawl4AI [26], an LLM-friendly crawler running as a local HTTP service (auto-started at boot) that supplies deep-crawl, extraction, and screenshot capabilities to the agents. Search and enrichment reach the wider internet through a fallback chain — provider SDK search, Jina reader endpoints, Exa neural search, direct DuckDuckGo queries, GitHub CLI, and Reddit's JSON API — with per-host cooldowns and exponential backoff.

## 5. The AI Workforce

### 5.1 Two agent populations

The platform runs two complementary agent populations. The first is the *core lead pipeline*: eight functionally named agents (Atlas the orchestrator, Scout for prospect discovery, Augment for enrichment, Analyst for web research, Judge for qualification, Scribe for outreach composition, Flow for pipeline management, and Chronicler for reporting) that execute the value chain of Section 3.1 as queued tasks. The second is the *organizational workforce*: fifteen always-on agents arranged in four departments — Executive, Growth, Technology, and Operations — each with a persona, skill and tool grants, MCP server scopes, retrieval sources, permissions, model configuration, and a schedule (Figure 2, Table 2). The two populations share the task queue, the knowledge base, and the health telemetry, and they are deliberately overlapping in roles: the pipeline's flow-management concerns are mirrored organizationally by the Technology department's steward agents, which is how knowledge maintenance became a staffed position rather than a background job.

![Figure 2: The 15-agent organizational workforce. Every agent recorded health score 100/100 in the December 2026 snapshot.](figures/fig2-workforce.png)

Table 2: The organizational workforce (from src/lib/workforce/definitions.ts)

| # | Agent | Department | Role | Model | Priority |
|---|---|---|---|---|---|
| 1 | PROMETHEUS | Executive | CEO agent | glm-4.6v-flash | critical |
| 2 | KRONOS | Executive | Master orchestrator and state manager | glm-4.6v-flash | critical |
| 3 | Market Strategist | Growth | Market intelligence and ICP strategy | glm-4.6v-flash | high |
| 4 | Content Architect | Growth | Content architecture and creative direction | glm-4.6v-flash | high |
| 5 | Media Buyer | Growth | Performance marketing and media buying | glm-4.6v-flash | high |
| 6 | Sales Engine | Growth | Multi-channel outbound sales engine | glm-4.6v-flash | critical |
| 7 | Core Architect | Technology | Principal platform architecture | glm-4.6v-flash | critical |
| 8 | Feature Developer | Technology | Feature development and refactoring | glm-4.6v-flash | critical |
| 9 | QA Tester | Technology | Automated QA and performance testing | glm-4.6v-flash | high |
| 10 | DevOps Automator | Technology | CI/CD and deployment automation | glm-4.6v-flash | critical |
| 11 | Cyber Guardian | Technology | Cyber-SRE and intrusion defense | glm-4.6v-flash | critical |
| 12 | MNEMOSYNE | Technology | Knowledge base steward (auto-pilot curator) | glm-4.7-flash | high |
| 13 | CFO Ledger | Operations | Finance ledger and unit economics | glm-4.6v-flash | critical |
| 14 | Compliance Legal | Operations | Regulatory compliance and legal counsel | glm-4.6v-flash | high |
| 15 | Synthetic HR | Operations | System hygiene and agent lifecycle | glm-4.6v-flash | high |

### 5.2 Health and performance model

Fleet health is not a vanity metric; it is computed by a windowed, SRE-style formula over the trailing 24 hours. Each agent's health score starts at 100 and subtracts: up to 50 points for the windowed failure ratio of *real* failures — failures caused by blocked external dependencies are excluded by design; 20 points if the agent's status is error; 5 or 15 points for an idle heartbeat older than 6 or 24 hours; and up to 10 points for unresolved incidents. A separate performance score weights task success (40), 95th-percentile latency (20), result freshness (20), capacity headroom (10), and throughput (10). In the December 2026 workforce snapshot, all fifteen agents held health scores of 100/100 with 4,900 cumulative completed tasks; the raw task ledgers also record 1,598 failed tasks, dominated by external-dependency blocks during search-quota exhaustion windows — precisely the failure class the health formula excludes, and the same class Section 8 teaches the steward to treat as blocked rather than failed.

### 5.3 Task execution and observability

Workforce tasks carry one of twelve task types, a priority, incremental progress, per-step records, token accounting, and a relation to the business entity they serve. Logs are time-partitioned by year, month, day, and hour, which keeps the hot tables small. A workforce snapshot — fifteen agent states, 364 workforce documents, and 200 log entries — is exported to a version-controlled JSON file and re-imported at boot, making the trained fleet state itself a code artifact. The workforce console renders per-agent health bars (the health score rendered as a filled percentage), department averages, and fleet KPIs (mean health, 24-hour success rate, throughput, and 95th-percentile duration), refreshed from a dedicated health endpoint.

## 6. The Domain Knowledge Base

### 6.1 Corpus and taxonomy

The knowledge base is a corpus of 291 markdown files (roughly 1.46 million words, of which 1,452,347 fall in the 21 content categories) rooted in a version-controlled `knowledge/` directory. Each document carries YAML frontmatter with title, category, tags, priority, version, authorship, last-reviewed dates in two conventions, and a steward note; 184 documents additionally carry an editorial letter grade (A-D) assigned by an earlier grading rubric. The corpus is organized into 22 top-level directories, of which 21 are content categories; the taxonomy is a two-level manifest of 19 categories and 188 sub-categories (for example, *industries* has 24 sub-categories from SaaS and fintech to AI/ML and MarTech; *regions* has eight including North America and Europe & GDPR; *domain* has 14 including pipeline management and revenue operations). A document belongs to a sub-category when any of its tags contains the sub-category name, its title contains it, or its path contains the kebab-cased form — a deliberately simple three-way rule that the administrative user interface, the retrieval layer, and the stewardship engine all import from one shared module, so that classification cannot drift between subsystems. As of the evaluation date, every one of the 188 sub-categories is populated and no document is unclassified: properties we verify with an audit script that replicates the matcher exactly (Table 3, Figure 3).

Table 3: Knowledge corpus by category (December 2026)

| Category | Documents | Steward-stamped | Sub-categories | Words |
|---|---|---|---|---|
| industries | 43 | 43 | 24 | 260,400 |
| regions | 37 | 37 | 8 | 173,333 |
| playbooks | 27 | 27 | 10 | 121,526 |
| domain | 22 | 22 | 14 | 99,258 |
| methodologies | 14 | 14 | 14 | 72,498 |
| product | 13 | 13 | 6 | 43,655 |
| kpis | 12 | 12 | 12 | 88,834 |
| integrations | 11 | 11 | 9 | 24,744 |
| case-studies | 10 | 10 | 7 | 48,542 |
| competitive-intel | 10 | 10 | 10 | 63,451 |
| technologies | 10 | 10 | 10 | 67,718 |
| agents | 9 | 8 | 9 | 20,346 |
| templates | 9 | 9 | 9 | 51,260 |
| tools | 9 | 9 | — | 28,817 |
| buyer-intel | 8 | 8 | 8 | 43,191 |
| compliance | 8 | 8 | 7 | 43,422 |
| datasets | 8 | 8 | 7 | 40,992 |
| sales-ops | 8 | 8 | 8 | 61,655 |
| training-data | 8 | 8 | 8 | 15,819 |
| vertical-playbooks | 8 | 8 | 8 | 69,298 |
| gap-reports | 4 | 0 | — | 13,588 |
| **Total** | **291** | **283** | **188** | **1,452,347** |

Notes: the two unstamped *agents* files and four *gap-reports* files are excluded from stewardship by design (the steward's own manual and its audit artifacts); root-level README and contribution files are excluded from the table. The eight *training-data* documents are curated companion guides to eight raw JSONL corpora in the same directory.

![Figure 3: Documents per knowledge category. The top three categories (industries, regions, playbooks) hold 37% of the corpus.](figures/fig4-corpus-distribution.png)

### 6.2 Retrieval

Retrieval is hybrid and chunk-level. An index walks the corpus (skipping internal artifacts), splits documents at their first- and second-level headings into sections of at least 30 characters, tokenizes with stop-word removal, and builds an in-memory Okapi BM25 index (k1 = 1.5, b = 0.75). When embeddings are enabled, chunks are batched through a 2048-dimensional embedding model and cached on disk, and query-time scoring becomes 0.4 · normalized BM25 plus 0.6 · cosine similarity. A separate TF-IDF loader serves the core pipeline agents with document-level context and system-prompt augmentation, and a retrieval analytics pipeline logs queries to a rotating JSONL store for corpus-use analysis. The design follows the hybrid-retrieval evidence base: lexical scoring remains strong for entity-anchored queries while dense embeddings capture paraphrase [7,8,9].

## 7. MNEMOSYNE: Autonomous Knowledge Stewardship

### 7.1 Design rationale

Section 6 describes a corpus; this section describes the agent that keeps it alive. MNEMOSYNE (slug `knowledge-steward`) is the fifteenth workforce agent, staffed in the Technology department, and its single mandate is to keep every document in the corpus as deep and as fresh as possible on a fully automatic cycle. The design premise is that knowledge maintenance is a standing job, not a project: markets, regulations, and competitor landscapes change continuously, so the corpus must be continuously re-scored, re-researched, and rewritten. Three operating rules encode the mandate: never fabricate URLs, statistics, or dates — every claim in refreshed sections must trace to a live-web source; replace, do not bloat — superseded content is rewritten rather than accumulated; and blocked is not failed — quota exhaustion is a recorded, retried condition, not an error state.

### 7.2 The stewardship cycle

Figure 4 presents one cycle. The engine gates entry (a running flag, a pause switch, and a next-run timestamp), then executes five phases: selection, research, enrichment, gap authoring, and persistence. A cycle refreshes between one and twelve documents — a hard cap that bounds per-run LLM spend and blast radius — and authoring of brand-new documents is separately budgeted at zero to five per run.

![Figure 4: The MNEMOSYNE stewardship cycle. Fifty-six cycles are recorded in the ledger; totals shown are from the December 2026 evaluation window.](figures/fig3-steward.png)

### 7.3 Selection scoring

Selection ranks every eligible document by a composite score that trades off staleness, editorial weakness, retrieval importance, and fairness:

!EQ score(d) = min(stalenessDays(d), 365) + P(grade(d)) + priority(d)/10 − R(d)        (1)

where stalenessDays is the whole days since the document's most recent review date (999 when undated), P is the grade penalty with P(A) = 0, P(B) = 15, P(C) = 30, P(D) = 45, and P(ungraded) = 60; priority is the frontmatter retrieval priority defaulting to 50; and R is a stewardship-recency penalty, R(d) = 6 · max(0, 30 − daysSinceLastStewardship), reaching 180 points for a document refreshed yesterday. The recency term is the fairness mechanism that turns a sequence of greedy runs into a round-robin over the whole corpus: the moment a document is refreshed it sinks to the back of the queue, so a standing 12-document-per-run cycle sweeps the entire library from most-stale to least-stale with no repeats. Eligibility requires a markdown file with at least 40 words of body, excluding the steward's own manual, gap-report artifacts, and raw JSONL corpora (an exclusion introduced after the incident described in Section 8.3). The engine sorts descending, over-selects twice the budget to survive per-document failures, and truncates to the twelve-document cap.

### 7.4 Research and enrichment

For each selected document the steward first researches the live web through a two-query ladder — one query oriented to industry trends and statistics, one to latest developments, phrased per category (regions, for example, use a business-news phrasing) — executed through the platform's multi-engine search chain with fallback to direct search. Research results and the document's existing section headings are packed into a strict output contract: the model must return exactly two fenced blocks, a *Latest Developments* section of five to eight dated, source-cited bullets and one *Deep Dive* section on a dimension the document currently lacks. The merge step then removes the document's previous *Latest Developments* section entirely and inserts the new one before the references — the replace-not-append rule, which is why the ledger's word deltas can be negative (eleven runs in the evaluation window were) — and rewrites frontmatter: version increments, both review-date conventions update, and a steward note records the measured delta (for example, "MNEMOSYNE auto-pilot refresh 2026-12-23 (+419 words, 6 sources)"). When research engines are unavailable, the cycle degrades to an LLM-only mode that reorganizes and deepens existing content with zero external sources, and the ledger records the mode per document so degraded output is never mistaken for researched output.

### 7.5 Gap authoring and the self-healing taxonomy

Beyond refreshing existing documents, each cycle scans for two kinds of coverage gaps. Baseline gaps compare the corpus against a catalog of 95 expected industry, region, and playbook dimensions. Sub-category gaps apply the Section 6 matcher across all 19 × 188 taxonomy cells and detect any that are empty. For each gap found (within the per-run budget), the steward authors a new research-backed document of 900 to 1,600 words on the live-web evidence for that topic, with a canonical collision-guarded path and tags that guarantee the matcher will classify it into the triggering sub-category. The practical consequence is that taxonomy completeness becomes a self-healing property: deleting any document leaves its sub-category empty only until the next cycle refills it. This mechanism was validated functionally — a sub-category was deliberately emptied, the next cycle detected it and authored a replacement, and the original was restored after the test.

### 7.6 Ledger, state, and scheduling

Every cycle appends one JSON line to a ledger file recording the run identifier, trigger, start time, duration, outcome, per-document updates (path, words before and after, delta, sections, sources, engine, mode), authored documents, remaining gap candidates, and the next scheduled run. A separate document-state map tracks, per document, the last steward run, timestamp, refresh count, and cumulative word delta; it doubles as the fairness map that feeds R(d). The ledger rotates at two megabytes and is strictly append-only, which makes it an event-sourced log of every knowledge mutation in the system. Engine state (enabled flag, cadence, budgets, cumulative totals) persists in a typed database row, but the ledger remains the authority: when a read-modify-write race between the application server and a sweep script was observed to drop totals from the state row (Section 8.3), state was rebuilt from the ledger, not the reverse. Scheduling is two-level: the 24/7 operations loop reaches the steward's job roughly every 72 minutes, and the engine's internal cadence gate (configurable 1 to 168 hours, run at 12 to 24) releases the deep refresh. A stale *running* flag — the residue of a killed process — self-clears after 30 minutes, and an operator script can clear it immediately.

### 7.7 Control surface

The steward exposes a REST surface (status, configuration, and run history) and an administrative user interface — the Auto-Pilot tab of the Knowledge Base Admin console — that renders the engine's status, a next-run countdown, cadence controls, five cumulative improvement cards (runs, documents improved, words added, sections added, sources cited), and a full run-history feed with per-document delta chips, polling every 30 seconds. The console is how a human supervises an autonomous process without intervening in it.

## 8. Reliability and Quality Engineering

### 8.1 Failure taxonomy: blocked is not failed

The single most consequential engineering decision in the platform's autonomy stack is the separation of *blocked* from *failed*. A blocked run is one that could not proceed because an external dependency — the search API's daily quota, the model endpoint — was unavailable; it is recorded with its reason, counted in a consecutive-blocks counter, and retried on schedule. A failed run is one whose own logic broke. The distinction changes the failure semantics of the whole fleet: quota exhaustion produces a pause, not an error cascade, and health scoring (Section 5.2) excludes blocked-external failures so that the fleet does not mark itself sick because the internet was closed. In the evaluation window, the eight blocked steward runs were all transient quota events; all recovered on schedule without human intervention.

### 8.2 Rate-limit-aware execution

The LLM client applies a minimum interval between calls, insertion of cooldown buffers, host-level cooldowns when the model provider returns 429, per-model health tracking with a 30-second cooldown after three consecutive 429s, and exponential backoff with retries. The search chain applies the same discipline per host. At the orchestration level, corpus-wide sweeps are driven by a resumable script that accepts a time budget and a documents-per-run parameter, loops forced steward cycles with gated retries (three attempts with 30-second waits against stale locks), detects stalls (two consecutive runs with no new documents or non-ok outcomes), and exits cleanly when the budget is spent — with all progress banked in the ledger and document state, so the next invocation resumes where the last stopped rather than restarting. Sweeps were executed in foreground chunks of bounded wall time precisely because long-lived background processes in the hosting environment are reclaimed; the budget parameters absorb that environmental constraint.

### 8.3 Two incidents and their repairs

Two incidents during the evaluation window are worth recording because they shaped the design. First, the *multi-writer race*: the 24/7 application server and an operator-driven sweep script both read-modify-wrote the same engine-state row, and under interleaving the row's cumulative totals lost increments (the state briefly claimed 12 runs where the durable ledger held 22). The repair was architectural rather than defensive: totals are now rebuilt from the append-only ledger, which cannot lose updates because it never rewrites them. Second, the *corpus-format collision*: an early sweep pass wrote markdown frontmatter into eight raw JSONL training corpora in the training-data directory, which the retrieval parser then rejected, silently dropping all eight corpora from the index. The repairs were to exclude non-markdown paths from selection, to harden the JSONL parser with per-line defensive parsing, and to byte-restore the damaged files from version control. Both incidents are visible in the ledger and were disclosed here deliberately: a reliability paper that reports only its successes is an advertisement.

### 8.4 Quality gates and ratchets

Code quality is enforced by four CI workflows: a build gate, an agentic-evals workflow, a safety workflow, and CodeQL static analysis with custom sanitizer models that teach the scanner the platform's SSRF-guarding functions. The distinctive mechanism is the ratchet: a baseline file records the count of pre-existing TypeScript (191) and ESLint (119) errors, and CI fails only when a change introduces errors *above* the baseline; when counts drop, the baseline is lowered to lock in the gain. Legacy error count is therefore monotone non-increasing across the project's life. Content-level safety is separately tested by a 14-case suite covering prompt injection, PII leakage, SSRF, output length caps, and profanity, alongside a 13-fixture agentic eval suite (intent classification, SOP selection, output quality) and a three-fixture smoke check, all runnable on demand from the admin console and in CI. The build gate, evals, safety suite, and ratchets held at zero regressions throughout the evaluation window (Table 5).

Table 5: Quality gates during the evaluation window

| Gate | Mechanism | Observed result |
|---|---|---|
| TypeScript ratchet | baseline 191 errors; fail on increase | 191 / 191, zero new |
| ESLint ratchet | baseline 119 errors; fail on increase | 119 / 119, zero new |
| Production build | full Next.js standalone build | green throughout |
| Agentic evals | 13 fixtures, dry-run, CI + console | passing |
| Safety suite | 14 cases (injection, PII, SSRF, caps, profanity) | passing |
| CodeQL | weekly, custom sanitizer models | no open alerts |
| Taxonomy audit | matcher-replicating script | 0 empty, 0 unclassified |

## 9. Operational Evaluation

### 9.1 Method and data sources

The evaluation is observational and telemetry-based. All figures derive from four durable artifacts: the append-only steward ledger (`.knowledge-steward/runs.jsonl`, 56 records), the per-document state map (288 tracked documents), the exported workforce snapshot (15 agents, exported 2026-12-23), and a statistics script that recomputes corpus counts from the files themselves. Every number reported below was recomputed from these sources at writing time rather than copied from dashboards; where a dashboard and the ledger disagreed historically (Section 8.3), the ledger was treated as authoritative. The evaluation window spans the ten days from the first recorded steward run (2026-12-14 13:03 UTC) to the last (2026-12-23 14:56 UTC).

### 9.2 Corpus renewal results

Table 4 and Figure 5 summarize the ledger. Fifty-six run records comprise 48 executed runs (47 successful, 1 failed) and 8 blocked attempts, all of the latter transient search-quota exhaustion. Executed runs refreshed 303 document instances (some documents more than once across the window), added 1,061 sections, cited 1,266 fresh web sources, and produced a net +103,863 words against a pre-campaign corpus of roughly 1.35 million — an aggregate 7.7% net growth in evidenced content, achieved by rewriting rather than appending. One document was newly authored by the gap engine during the window. As of the window's close, 283 of 291 documents (97.3%) carry a current steward stamp; the eight exceptions are exactly the by-design exclusions (the steward's own manual, the gap-report artifacts, and root-level meta files). Executed runs consumed 7.7 hours of engine wall time, averaging 9.9 minutes per run with one long sweep chunk of 3.2 hours. The document-state map records 344 cumulative refresh events and a +102,963 cumulative word delta, cross-checking the ledger to within 1%.

Table 4: Steward ledger outcomes by trigger (2026-12-14 to 2026-12-23)

| Trigger | Executed runs | Documents refreshed | Net words added | Sources cited |
|---|---|---|---|---|
| freshness-sweep | 18 (+1 failed) | 202 | +90,108 | 1,212 |
| ops-cycle | 17 | 72 | +6,477 | 42 |
| manual (Run Now) | 10 | 26 | +5,888 | 0 |
| selfheal-test | 2 | 2 | +847 | 6 |
| functional test | 1 | 1 | +543 | 6 |
| **Total** | **48 (+8 blocked)** | **303** | **+103,863** | **1,266** |

![Figure 5: Cumulative corpus growth (left) and fresh evidence intake (right) across the 48 executed steward runs.](figures/fig5-steward-campaign.png)

The trigger mix itself is informative. The sweep driver — the resumable, budget-bounded loop of Section 8.2 — delivered 87% of the renewal volume in 19 invocations, deliberately front-loading the campaign so that the standing cadence would inherit a nearly-current corpus. The ops-cycle trigger, the unattended 24/7 loop, then maintained freshness at its designed rate: 17 autonomous runs refreshing 72 documents with live sources while no operator was involved. Manual triggers were few, short, and contributed no sources — they were human curiosity clicks against the console, not curation.

### 9.3 Engine reliability

Of the eight blocked runs, all recorded external-dependency unavailability, and every one was followed by a successful run at the next scheduled attempt; the block counter never reached the alerting threshold. The single failed run (2026-12-16) crashed on a defensive-parsing gap when a document's frontmatter tags were not an array — the class of defect repaired the same day (Section 8.3). Per-document engine attribution shows 210 document updates executed through the primary search SDK, one through the direct-search fallback after the primary's IP block, and 91 in the degraded LLM-only mode; the ledger's mode field makes the degraded fraction visible rather than hidden, which is exactly the property a supervisor of an autonomous system needs. Net-negative word deltas occurred in eleven runs, bounded at -943 words: the replace-not-append contract pruning superseded claims, not an error condition.

### 9.4 Fleet health and quality gates

Across the same window, the workforce snapshot shows all fifteen agents at health 100/100 with the cumulative task ledger at 4,900 completed tasks. The CI ratchets reported 191/191 TypeScript and 119/119 ESLint counts on every change introduced during the window — including changes authored by the steward's gap engine and the taxonomy repairs — meaning content autonomy never cost code quality. The taxonomy audit script reported 0 empty sub-categories and 0 unclassified documents across all 19 categories and 188 sub-categories at every run.

### 9.5 Human effort

Supervision, not curation, is the right measure of human cost. During the window, human interventions were: clicking Run Now during a visible quota-exhaustion event (the runs were blocked and correctly so), re-launching the sweep in budgeted chunks as quotas recovered, and rebuilding engine state from the ledger after the multi-writer race. No human wrote, graded, or pruned any knowledge document.

### 9.6 Limitations

Four limitations bound the interpretation of these results. First, quality of the refreshed content is measured by proxy — words, sections, sources, and stamps — not by expert rubric grading; the platform records evidence intake but does not yet score it. Second, the study is a single deployment in a single environment; quota windows and process-reclamation behavior are environmental constants here, and a different hosting profile would shift the blocked-run statistics. Third, there is no comparative baseline: no static-corpus control arm was run, so the freshness benefit is argued from design and telemetry rather than contrast. Fourth, source citation counts measure intake, not verification; the never-fabricate rule constrains the generator, and spot checks were performed, but systematic post-hoc link validation is future work. We state these plainly because the paper's claim is engineering feasibility with measured side effects, not editorial superiority.

## 10. Discussion

### 10.1 Principal findings

Three findings generalize beyond this platform. First, *knowledge stewardship is schedulable*: a staleness-plus-fairness scoring function (Eq. 1) turns greedy per-run selection into a corpus-wide round-robin, which is what allowed 85% of a 282-document corpus to be materially refreshed in a single day and the remainder to be swept automatically thereafter. Second, *degraded modes preserve integrity under quota exhaustion*: separating blocked from failed, and recording the mode of every update, let the system continue operating — with visible, honest markers — through dependency outages that would otherwise have halted or corrupted an autonomous pipeline. Third, *an append-only ledger is the cheapest reliability insurance available*: it resolved a real multi-writer race, provides replayable evaluation data, and converts every knowledge mutation into a measurable event.

### 10.2 Threats to validity

*Internal validity*: the evaluation window was selected by platform history, not sampling; we report all records in the window rather than a chosen subset. *Construct validity*: net words added is a volume proxy and can in principle reward verbosity; the replace-not-append contract and per-section accounting bound this, but expert grading remains the missing construct. *External validity*: the platform targets B2B sales development; the patterns (scoring, ledger, degraded modes, ratchets) are domain-agnostic, but the corpus taxonomy and channel set are domain-specific.

### 10.3 Ethics and data governance

The knowledge corpus is compiled from public-domain web research with per-claim source attribution; it contains no personal datasets. The platform's business layer implements consent and suppression as first-class database entities — a GDPR-style consent ledger recording purpose, channel, legal basis, and evidence, and a normalized do-not-contact registry — and compliance knowledge (GDPR, CCPA/CPRA, CAN-SPAM/CASL) is itself a maintained corpus category. The safety suite tests for prompt injection, PII leakage, and SSRF on every change to the agent core. Autonomous outreach remains draft-first: nothing is sent without passing the suppression check and the platform's plan-gated sending rules.

### 10.4 Generalization

The stewardship pattern applies wherever a retrieval corpus has a decay function: internal documentation, support knowledge, regulatory watchlists, competitive intelligence, medical guidelines. The requirements are a per-document review date, a per-category set of expected dimensions, and a ledger. The agent organization metaphor (a staffed knowledge steward inside the workforce) proved useful operationally because it gave the steward a health bar, a task ledger, and a place in the ops loop — the same observability as every other agent — rather than a hidden cron job.

## 11. Conclusion and Future Work

We presented LeadReach AI, a production platform that runs a 15-agent autonomous workforce for B2B sales development on a self-renewing knowledge base, and reported a ten-day operational evaluation from its append-only ledger: 56 steward cycles, 303 document refreshes, +103,863 net words, 1,266 fresh sources, a 97.3% current corpus, zero quality regressions, and a fleet at full health. The platform demonstrates that the freshness of a retrieval corpus — the variable that quietly governs the accuracy of every downstream generation — can be maintained as an autonomous, measurable, self-healing property of the system itself.

Future work proceeds on four fronts: expert rubric grading of refreshed content to convert proxy metrics into validated ones; automated post-hoc verification of cited sources (link liveness and claim-to-source entailment); multi-tenant stewardship with per-tenant corpora and quota accounting; and a public benchmark for knowledge-corpus freshness, which the field currently lacks.

## Declarations

**Funding:** This research received no specific grant from any funding agency in the public, commercial, or not-for-profit sectors.

**Conflicts of interest:** The author declares no conflict of interest.

**Data availability:** All quantitative claims derive from the platform's internal ledger, document-state map, and workforce snapshot, which are contained in the LeadReach AI codebase repository; aggregate metrics are available from the corresponding author on reasonable request.

**Author contributions:** F.P. conceived and designed the platform and its stewardship engine, directed the implementation, performed the operational evaluation, and wrote the manuscript.

**Ethics approval:** This study involved no human participants or personal data and required no ethics-board approval.

**Use of AI tools:** AI-assisted tools were used in drafting this manuscript and in the platform's own operation; the author reviewed all content and takes full responsibility for the integrity of the reported results.

## References

[1] Vaswani A, Shazeer N, Parmar N, Uszkoreit J, Jones L, Gomez AN, et al. Attention is all you need. In: Advances in Neural Information Processing Systems 30 (NeurIPS 2017). 2017. p. 5998-6008.

[2] Brown TB, Mann B, Ryder N, Subbiah M, Kaplan J, Dhariwal P, et al. Language models are few-shot learners. In: Advances in Neural Information Processing Systems 33 (NeurIPS 2020). 2020. p. 1877-1901.

[3] Ouyang L, Wu J, Jiang X, Almeida D, Wainwright C, Mishkin P, et al. Training language models to follow instructions with human feedback. In: Advances in Neural Information Processing Systems 35 (NeurIPS 2022). 2022. p. 27730-27744.

[4] Lewis P, Perez E, Piktus A, Petroni F, Karpukhin V, Goyal N, et al. Retrieval-augmented generation for knowledge-intensive NLP tasks. In: Advances in Neural Information Processing Systems 33 (NeurIPS 2020). 2020. p. 9459-9474.

[5] Ji Z, Lee N, Frieske R, Yu T, Su D, Xu Y, et al. Survey of hallucination in natural language generation. ACM Computing Surveys. 2023;55(12):1-38.

[6] Sculley D, Holt G, Golovin D, Davydov E, Phillips T, Ebner D, et al. Hidden technical debt in machine learning systems. In: Advances in Neural Information Processing Systems 28 (NeurIPS 2015). 2015. p. 2503-2511.

[7] Karpukhin V, Oguz B, Min S, Lewis P, Wu L, Edunov S, et al. Dense passage retrieval for open-domain question answering. In: Proceedings of the 2020 Conference on Empirical Methods in Natural Language Processing (EMNLP). 2020. p. 6769-6781.

[8] Robertson S, Zaragoza H. The probabilistic relevance framework: BM25 and beyond. Foundations and Trends in Information Retrieval. 2009;3(4):333-389.

[9] Reimers N, Gurevych I. Sentence-BERT: Sentence embeddings using Siamese BERT-networks. In: Proceedings of the 2019 Conference on Empirical Methods in Natural Language Processing (EMNLP-IJCNLP). 2019. p. 3982-3992.

[10] Asai A, Wu Z, Wang Y, Sil A, Hajishirzi H. Self-RAG: Learning to retrieve, generate, and critique through self-reflection. In: The Twelfth International Conference on Learning Representations (ICLR). 2024.

[11] Edge D, Trinh H, Cheng N, Bradley J, Chao A, Mody A, et al. From local to global: A graph RAG approach to query-focused summarization. arXiv preprint arXiv:2404.16130. 2024.

[12] Wei J, Wang X, Schuurmans D, Bosma M, Ichter B, Xia F, et al. Chain-of-thought prompting elicits reasoning in large language models. In: Advances in Neural Information Processing Systems 35 (NeurIPS 2022). 2022. p. 24824-24837.

[13] Yao S, Zhao J, Yu D, Du N, Shafran I, Narasimhan K, et al. ReAct: Synergizing reasoning and acting in language models. In: The Eleventh International Conference on Learning Representations (ICLR). 2023.

[14] Shinn N, Cassano F, Gopinath A, Narasimhan K, Yao S. Reflexion: Language agents with verbal reinforcement learning. In: Advances in Neural Information Processing Systems 36 (NeurIPS 2023). 2023. p. 8634-8652.

[15] Schick T, Dwivedi-Yu J, Dessi R, Raileanu R, Lomeli M, Zettlemoyer L, et al. Toolformer: Language models can teach themselves to use tools. In: Advances in Neural Information Processing Systems 36 (NeurIPS 2023). 2023. p. 68539-68551.

[16] Park JS, Popowski L, Cornell C, Sommerfeld E, Zhou K, Morris MR, et al. Generative agents: Interactive simulacra of human behavior. In: Proceedings of the 36th ACM Symposium on User Interface Software and Technology (UIST). 2023. p. 1-22.

[17] Wu Q, Bansal G, Zhang J, Wu Y, Li B, Zhu E, et al. AutoGen: Enabling next-gen LLM applications via multi-agent conversation. arXiv preprint arXiv:2308.08155. 2023.

[18] Li G, Hammoud H, Itani H, Khizbullin D, Ghanem B. CAMEL: Communicative agents for "mind" exploration of large language model society. In: Advances in Neural Information Processing Systems 36 (NeurIPS 2023). 2023. p. 53991-54016.

[19] Wang L, Ma C, Feng X, Zhang Z, Yang H, Zhang J, et al. A survey on large language model based autonomous agents. Frontiers of Computer Science. 2024;18(6):186345.

[20] Anthropic. Model Context Protocol [Internet]. San Francisco: Anthropic; 2024. Available from: https://modelcontextprotocol.io.

[21] Lavidge RJ, Steiner GA. A model for predictive measurements of advertising effectiveness. Journal of Marketing. 1961;25(6):59-62.

[22] Vercel. Next.js: The React framework for the web [Internet]. Available from: https://nextjs.org.

[23] Prisma. Prisma ORM: Next-generation Node.js and TypeScript ORM [Internet]. Available from: https://www.prisma.io/orm.

[24] SQLite. SQLite: A lightweight SQL database engine [Internet]. Available from: https://www.sqlite.org.

[25] OpenMausBot contributors. OpenMausBot: Open-source team AI agent platform [Internet]. GitHub repository, Apache-2.0 license. Available from: https://github.com/milind-soni/OpenMausBot.

[26] Unclecode. Crawl4AI: LLM-friendly web crawler and scraper [Internet]. GitHub repository. Available from: https://github.com/unclecode/crawl4ai.

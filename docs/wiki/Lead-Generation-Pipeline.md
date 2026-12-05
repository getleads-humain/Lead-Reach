# Lead Generation Pipeline

The core product flow: a campaign goes from raw targeting definition to scored, outreach-ready leads. This page documents both execution paths, every stage, and the wire protocol.

## Two Execution Paths

| Path | Trigger | Runtime | Character |
|------|---------|---------|-----------|
| **SSE stream** | Campaign creation from the UI ("Start Campaign") | `GET /api/campaigns/[id]/stream` — in-process orchestrator | Live: streams every event to the browser in real time |
| **Auto-run worker** | Campaign created with `autoRun: true` (API) | Detached `npx tsx src/lib/workers/pipeline-worker.ts <id>` | Headless: survives page close; same stages, batch-oriented |

Both paths share the exact same query construction (`src/lib/campaign-query.ts`) and the same relevance filter, so lead quality is identical regardless of entry point.

## Stage Flow

```
CAMPAIGN DEFINITION
   name / searchKeywords / industry / location / company size
        │
        ▼
┌──────────────────────────────────────────────────────────┐
│ 1. QUERY RESOLUTION  (campaign-query.ts)                  │
│    searchKeywords → campaign name → targetIndustry        │
│    (generic names like "Q1 Outreach" fall back to         │
│     industry; specific names drive the search)            │
└──────────────────────────────────────────────────────────┘
        │  discoveryQuery, e.g. "saffron bulb suppliers"
        ▼
┌──────────────────────────────────────────────────────────┐
│ 2. MULTI-CHANNEL DISCOVERY                                │
│    Stream: 4 web-search passes with query variations      │
│    Worker: 7 channels — discoverBusinesses, exaSearch,    │
│    linkedInSearchCompanies, githubSearchRepos,            │
│    twitterSearch, redditSearch, youtubeSearch             │
│    (each channel has its own fallback chain)              │
└──────────────────────────────────────────────────────────┘
        │  raw search results (title / url / snippet)
        ▼
┌──────────────────────────────────────────────────────────┐
│ 3. KEYWORD-RELEVANCE FILTER  (pre-save!)                  │
│    Results matching NONE of the main keywords are         │
│    rejected before ever becoming leads.                   │
│    See [[Keyword-Driven-Discovery]] for the algorithm.    │
└──────────────────────────────────────────────────────────┘
        │  on-topic candidates only
        ▼
┌──────────────────────────────────────────────────────────┐
│ 4. COMPANY EXTRACTION (LLM)                               │
│    "Extract ONLY companies explicitly named with a real   │
│     website URL; NEVER invent to reach a count."          │
│    + save-time dedup: normalized company name & URL       │
│      origin (Ltd/Inc/LLC stripped, case/punct-insensitive)│
└──────────────────────────────────────────────────────────┘
        │  Lead rows created — stage: new
        ▼
┌──────────────────────────────────────────────────────────┐
│ 5. ENRICHMENT  (Web Research agent)                       │
│    Each lead: "Research the company at <url>" →           │
│    classified research_url intent (rule-based, 0.92       │
│    confidence) → real webpage research → contacts,        │
│    firmographics, digital presence.                       │
│    Stage: enriched.                                       │
└──────────────────────────────────────────────────────────┘
        ▼
┌──────────────────────────────────────────────────────────┐
│ 6. QUALIFICATION  (Lead Qualification agent)              │
│    Five-dimension scoring → composite 0–100 → tier:       │
│    hot ≥70 │ warm 40–69 │ cold <40.  Stage: qualified.    │
└──────────────────────────────────────────────────────────┘
        ▼
┌──────────────────────────────────────────────────────────┐
│ 7. OUTREACH  (Outreach Composer agent)                    │
│    Personalized drafts per hot/warm lead (channel-aware). │
│    Stage: contacted. Draft → sent → opened → replied.     │
└──────────────────────────────────────────────────────────┘
        ▼
   PIPELINE MANAGEMENT (Steward) → reporting (Chronicler)
   engaged → negotiating → closed_won / closed_lost / nurture
```

## Scoring Engine (Qualification)

| Dimension | Max | Measures |
|-----------|-----|----------|
| Firmographic fit | 25 | Industry, size, geography, tech-stack alignment with the ICP |
| Intent signals | 25 | Hiring patterns, funding, expansion, adoption signals |
| Reachability | 25 | Direct email / phone / active LinkedIn availability |
| Strategic value | 25 | Market position, growth trajectory, LTV indicators |
| Data completeness | 10 | How much of the 35-field schema is populated |

Composite (normalized to 0–100) sets the tier: **hot ≥ 70**, **warm 40–69**, **cold < 40**. Tiers drive outreach priority and nurture placement.

## SSE Event Protocol (stream path)

The stream endpoint emits named events (`event: <name>\ndata: <json>\n\n`). Clients (the Campaigns UI) use them for the live pipeline view:

| Event | Meaning |
|-------|---------|
| `stream_open` | Connection established; campaign enters `active` |
| `step_start` / `step_progress` / `step_complete` | Per-stage lifecycle with progress |
| `pipeline_progress` | Overall 0–100 progress (derived from AgentTask rows) |
| `lead_created` | A lead was saved (post-relevance-filter) |
| `enrichment_start` / `lead_enriched` | Enrichment lifecycle per lead |
| `agent_comm` / `agent_status` | Inter-agent messages and agent state changes |
| `thinking_start` / `thinking_tick` / `thinking_end` | LLM reasoning stream |
| `insight` | Noteworthy findings surfaced to the UI |
| `cooldown` | Rate-limit backoff engaged (SDK 429s) |
| `data_update` | Bulk data refresh (campaign row / leads) |
| `done` | Pipeline finished; campaign → `completed` |
| `error` | Terminal failure with an honest message |

## Honest-Failure Policy

The pipeline never fakes success:

- **Infrastructure outage** (all search engines down / cooldown): the stream retries via the independent fallback chain first; if that fails too, it ends with an explicit error — *"web search temporarily unavailable — no leads were invented to fill the gap, retry in a few minutes"* — and the AgentTask is marked `failed`. The misleading "No candidates found, try refining your query" was removed.
- **Extraction honesty**: the LLM prompt forbids inventing companies to reach a count; a smaller, truthful result set always beats a fabricated one.
- **Dedup integrity**: discovered/saved counts reflect distinct leads — origin-normalization duplicates no longer inflate counts or waste enrichment slots.

## Stage Transitions

| Stage | Set by | Meaning |
|-------|--------|---------|
| `new` | Discovery | Raw lead, minimal data |
| `enriched` | Web Research | Detailed data from real research |
| `qualified` | Lead Qualification | Scored and tiered by ICP fit |
| `contacted` | Outreach Composer | Message composed/sent |
| `engaged` | Pipeline Manager | Response or interest shown |
| `negotiating` | Pipeline Manager | Active deal discussion |
| `closed_won` / `closed_lost` | Pipeline Manager | Terminal outcomes |
| `nurture` | Pipeline Manager | Not ready now; future potential |

Even if enrichment or qualification fails for an individual lead, the pipeline auto-advances it so a single bad lead can never stall a campaign.

## Worked Example (real E2E run)

Campaign *"Craft Breweries"* — location Wellington, no explicit keywords:

- Subject resolved from the name: `craft breweries` (head tokens: craft, brewery)
- 7 channels → 130 raw results → relevance filter kept 123
- Honest extraction: 15 companies, zero fabrications
- On-topic sub-queries (nano breweries, brewpubs, taprooms) widened coverage
- 14 leads saved — all genuine Wellington craft breweries (Garage Project, Parrotdog, Kereru, Behemoth, Boneface, Mean Doses…)
- Stages progressed new → enriched → qualified (3 warm) → contacted (3 outreach drafted)
- Campaign status `completed`; `with-leads` API returned 200

More case studies (including the saffron campaign that motivated the keyword overhaul) live in [[Keyword-Driven-Discovery]].

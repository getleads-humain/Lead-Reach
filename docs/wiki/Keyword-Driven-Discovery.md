# Keyword-Driven Discovery

How LeadReach turns a campaign definition into a **precise web-search query**, and how it decides which search results deserve to become leads. This subsystem was rebuilt from scratch after a real production failure — the story below is the "why".

## The Problem This Solves

**Before:** the discovery query was built as `targetIndustry || campaign.name`. The industry field is a broad dropdown category. A campaign named *"Saffron Bulb Suppliers — High Yield Indoor Vertical Farming"* with industry *"Agriculture"* searched for the single word **"Agriculture"** and saved 100% junk leads — USDA pages, "QS World University Rankings for Agriculture", farming magazines, "12 Types of Agriculture" listicles. Zero saffron suppliers. The user's main keywords were completely ignored, and minor/secondary keywords dominated every result.

**Now:** main keywords always win. One shared module (`src/lib/campaign-query.ts`) governs **every** pipeline entry point — the SSE stream, the auto-run worker, and the run-pipeline route — so the behavior can never drift between paths again.

## Search Subject Resolution

Priority order, first non-empty wins:

```
1. searchKeywords   — explicit main keywords typed by the user in the
                      Create Campaign dialog ("main keywords drive the
                      web search; empty = campaign name")
2. campaign name    — users type their real intent here, e.g.
                      "Tech Startups in Singapore" — UNLESS the name is
                      generic (see below)
3. targetIndustry   — broad fallback for label-style names only
```

### Generic-name detection

A name consisting only of non-targeting words (plus numbers) is a *label*, not a *targeting statement*:

> Generic vocabulary: campaign, test, demo, sample, draft, outreach, pipeline, project, plan, task, lead(s), leadgen, new, my, the, temp, copy, try, sandbox, scratch, backup, untitled, campaign1…

- *"Task23 Test Campaign"* → generic → falls back to industry ✅
- *"Vegan Bakeries in Austin"* → specific → the name drives the search ✅
- *"Q1 Outreach"* → generic → industry drives ✅

### Location handling

Location is appended to the query **only when its primary token is not already part of the subject** — so *"Accounting Firms in Dubai"* + location *"Dubai, UAE"* produces `accounting firms in Dubai`, not `accounting firms in Dubai in Dubai, UAE`.

### Query variations

Additional discovery passes use variations built from the **same subject core** with different angles (e.g. "list of …", niche sub-queries) — never a different subject, never re-appended location/industry. This widens coverage without diluting precision.

## The Keyword-Relevance Filter

Every search result is scored **before** it can be saved as a lead:

```
Subject profile (built once per campaign):
  headTokens    → first distinctive tokens of the subject — the MAIN
                  keywords — weight 2 each
  allTokens     → all distinctive tokens — weight 1 each
  (light stemming + prefix matching: tech ≈ technology,
   brewery ≈ brewing)

A search result scores:
  +2  for each head-token match (in title / URL / snippet)
  +1  for each other subject-token match
   0  for location-only matches (a location match alone never counts)

ACCEPT if score ≥ 2      → the result mentions at least one main keyword
REJECT if score < 2      → noise, never becomes a lead
```

Fail-open policy: if the subject has no distinctive tokens at all (rare), the filter steps aside rather than reject everything.

The filter runs at **three layers** in the worker path: on raw search results, again after LLM company extraction, and once more on the DuckDuckGo fallback — so there is no path by which an off-topic result reaches the database.

## Search Channel Fallback Chains

Each discovery channel degrades gracefully through independent sources:

| Channel | Chain |
|---------|-------|
| Web search (stream) | z-ai SDK search → (on infra failure) independent exaSearch chain: **DDG-direct → Jina-DDG → SDK → Jina API** (no shared cooldown state) |
| Exa semantic search | mcporter (if binary present) → Jina Search API |
| LinkedIn | mcporter → Exa semantic (public index) → Jina Search |
| Twitter/X | bird CLI → Exa semantic → Jina Search |
| GitHub | `gh search repos` (public, zero config) |
| Reddit | Reddit public JSON API → Jina Reader |
| YouTube | yt-dlp (`--dump-json`, subtitles) → Jina Reader |
| Any webpage | Jina Reader (`r.jina.ai`) — zero config |

mcporter availability is cached after the first ENOENT so a missing binary doesn't spawn-and-fail noisily on every pass.

## Case Studies (all real runs)

| Campaign | Query before fix | Query after | Result quality |
|----------|-----------------|-------------|----------------|
| Saffron Bulb Suppliers (industry: Agriculture) | `Agriculture` | `saffron bulb suppliers crocus sativus` | 11 leads, 100% on-target: Sativus.com, Dutch Grown, Roco Saffron, Holland Bulb Farms, saffronbulbs.co.za, ADR Bulbs… |
| Specialty Coffee Roasters (Melbourne) | `Food & Beverage` | `specialty coffee roasters in Melbourne, Australia` | 13 leads, 100% roasters: Market Lane, Seven Seeds, ONA, Zest, Criteria… |
| Craft Breweries (Wellington) | `Food & Beverage` | `craft breweries` | 14 leads, all genuine breweries: Garage Project, Parrotdog, Kereru, Behemoth, Boneface… |
| Accounting Firms in Dubai | `Accounting in Dubai, UAE` (duplicated location) | `accounting firms in Dubai` | Clean query, no location duplication |

The saffron run also proved the enrichment fix: enrichment messages are classified as `research_url` intent by a fast rule (URL present + research verb, checked **before** ICP trigger phrases), so leads actually get researched — one run enriched Sativus.com to stage `enriched`, score 54, with a real contact email.

## Where the Code Lives

| File | Role |
|------|------|
| `src/lib/campaign-query.ts` | Subject resolution, generic-name detection, query construction, variations, relevance filter — the single shared module |
| `src/app/api/campaigns/[id]/stream/route.ts` | SSE discovery passes using the shared query |
| `src/lib/workers/pipeline-worker.ts` | 7-channel worker; per-channel subject-driven queries; 3-layer filter |
| `src/lib/prospect-agent/intents.ts` | Rule-based intent classifier (research_url fast rule) |
| `scripts/test-campaign-query.ts` | 32 unit tests — subject resolution, fallbacks, dedupe, and the real junk leads as fixtures |

## Testing

`npx tsx scripts/test-campaign-query.ts` — 32/32 passing, including regression tests built from the **actual junk leads** the old query produced (USDA and university-ranking pages must be REJECTED; Sativus.com and Roco Saffron must be ACCEPTED; a BBQ joint must be rejected for a *Vegan Bakeries* campaign even on a location-only match).

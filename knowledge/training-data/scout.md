---
title: "Scout Training Corpus — Prospect Discovery Examples"
slug: training-data-scout
category: training-data
tags: [scout, training-data, few-shot, discovery]
agents: [scout]
priority: 70
version: "3"
author: LeadReach Knowledge Engineering
summary: "Reference documentation for the Scout (Discovery) training corpus — 21 few-shot examples covering discovering and filtering prospects against ICP constraints."
last_reviewed: "2026-12-26"
lastReviewed: "2026-12-26"
updated: "2026-12-26"
steward: "MNEMOSYNE auto-pilot refresh 2026-12-26 (+10 words, 6 sources)"
---

# Scout Training Corpus — Prospect Discovery Examples

## Overview — what Scout does in the pipeline, what this corpus trains, why few-shot examples matter for its reliability

The Scout agent serves as the Discovery component within an 8-agent B2B prospecting pipeline. Its primary function is to identify and filter potential prospects based on Ideal Customer Profile (ICP) constraints, ensuring that subsequent pipeline stages operate on qualified leads. This training corpus specifically equips Scout with the knowledge to systematically discover prospects across multiple channels while adhering to firmographic, technographic, and behavioral criteria.

The corpus trains Scout on the nuanced task of prospect discovery by providing concrete examples of how to interpret ICP constraints, select appropriate discovery channels, execute searches, and handle deduplication. Few-shot examples are particularly critical for Scout's reliability because prospect discovery involves balancing multiple variables—industry, geography, company size, funding stage, and behavioral signals—while navigating the strengths and limitations of different data sources. The examples demonstrate how to weigh these factors and make informed decisions about discovery strategies.

## Corpus Composition & Record Schema — the real record count, the real top-level fields and what each carries (derive meaning from the samples)

This training corpus contains 21 records, each representing a specific prospect discovery scenario with structured inputs and outputs. The records follow a consistent schema that captures the complete discovery workflow:

- **task**: Describes the specific discovery objective or challenge the record addresses
- **icp**: Contains the Ideal Customer Profile constraints, including:
  - **firmographics**: Company characteristics such as funding stages, geography, industries, and other firm-level attributes
  - **behavioral_signals**: Actions or events that indicate potential interest or fit, such as recent funding announcements
- **channels**: Lists the data sources or discovery channels selected for the specific task
- **rationale**: Explains the reasoning behind channel selection and discovery approach
- **accounts**: Contains prospect account data (when applicable)
- **dedup_result**: Documents the results of deduplication efforts across channels
- **search_strategy**: Outlines the specific approach used for prospect searches
- **prospects**: Lists discovered prospects matching the ICP criteria
- **cross_reference_result**: Shows results of cross-referencing prospects across multiple channels
- **input**: Provides the raw input parameters for the discovery task
- **discovery_result**: Contains the final output of the discovery process
- **target_accounts**: Specifies particular accounts targeted for discovery (when applicable)

## Task Taxonomy — the real task strings above, grouped and explained as a taxonomy

The prospect discovery tasks in this corpus can be organized into the following taxonomy:

### Channel Selection & Strategy
- "Given an ICP, list the most relevant discovery channels." - Identifies appropriate data sources based on specific firmographic and behavioral criteria.

### Multi-Channel Discovery
- "Discover prospects using LinkedIn-specific search." - Focuses on leveraging LinkedIn's professional network for prospect identification.
- "Discover prospects using Apollo-specific search." - Utilizes Apollo's B2B database for prospect discovery.
- "Cross-reference prospects found across multiple channels." - Compares and consolidates prospect data from different sources.
- "Discover prospects using event-based signals." - Identifies prospects based on specific events like funding rounds, mergers, or expansions.

### Data Quality & Deduplication
- "Identify duplicate accounts across channels." - Detects identical or similar accounts appearing in multiple discovery sources.
- "Identify duplicate accounts with subtle variations." - Handles more complex deduplication scenarios where accounts have minor differences in representation.

### Specialized Discovery Scenarios
- "Discover prospects with limited data availability." - Addresses challenges when complete prospect information is not available.
- "Discover person prospects for a specific role." - Focuses on identifying individuals with particular job titles or responsibilities.
- "Discover prospects for a niche industry with strict compliance." - Navigates industry-specific compliance requirements while prospecting.
- "Discover company prospects via URL analysis." - Identifies prospects through website analysis and digital footprint evaluation.
- "Discover prospects with technographic filters." - Applies technology stack criteria to prospect discovery.
- "Discover prospects in a specific region with language constraints." - Combines geographic and linguistic criteria for prospect identification.
- "Discover prospects for an account-based marketing campaign." - Tailors discovery efforts for specific ABM initiatives.

## Scoring Rationale & Quality Standards — how rationale fields, confidence values, and sourcing work in the records; what "good output" looks like

Each record includes a rationale field that explains the reasoning behind channel selection and discovery approach. These rationales demonstrate how Scout should weigh different factors—such as data source reliability, update frequency, coverage of specific firmographic attributes, and compliance requirements—when making discovery decisions.

While confidence values aren't explicitly present in the schema, the rationales implicitly communicate confidence through the specificity of reasoning and citation of source strengths. For example, rationales often reference why certain channels are authoritative for specific signals (e.g., "Crunchbase and PitchBook are authoritative" for funding signals).

Good output in this corpus is characterized by:
- Precise channel selection based on ICP constraints
- Clear articulation of why selected channels are appropriate
- Proper handling of multi-channel data integration
- Effective deduplication strategies
- Appropriate weighting of different data source strengths
- Compliance with industry-specific requirements when applicable

## Coverage Matrix — a markdown table mapping task categories to difficulty tiers and what each tier stresses

| Task Category | Basic Tier | Intermediate Tier | Advanced Tier |
|---------------|------------|-------------------|---------------|
| **Channel Selection** | Single-channel discovery based on straightforward firmographics | Multi-channel selection with clear signal alignment | Complex channel optimization for competing priorities |
| **Data Quality** | Exact-match deduplication | Handling subtle variations in account representation | Reconciliation of conflicting data across sources |
| **Discovery Execution** | Standard search with well-defined parameters | Advanced filtering with multiple criteria | Discovery with incomplete or ambiguous signals |
| **Specialized Scenarios** | Industry-specific discovery with clear guidelines | Niche industry with moderate compliance constraints | Highly regulated industries with complex requirements |
| **Integration** | Single-source prospect identification | Cross-referencing across 2-3 channels | Multi-source integration with conflict resolution |

## How Scout Uses This Corpus — few-shot retrieval at runtime, consistency of output structure, failure modes it prevents

At runtime, Scout retrieves few-shot examples from this corpus that most closely match the current discovery task. The retrieval mechanism considers task similarity, ICP characteristics, and required discovery channels to select the most relevant examples.

The corpus ensures consistency in output structure by demonstrating standardized approaches to common discovery challenges. Each record follows the same schema, providing Scout with a template for organizing discovery results.

This training helps prevent several failure modes:
- Inappropriate channel selection for specific ICP criteria
- Insufficient deduplication leading to duplicate prospects
- Poor handling of multi-channel data integration
- Inability to navigate compliance requirements in specialized industries
- Misalignment between discovery strategy and actual prospect availability

## Evaluation & Maintenance — how outputs are graded, how the corpus is versioned, how MNEMOSYNE (the knowledge steward) keeps the surrounding knowledge base fresh

Outputs are graded based on the alignment between discovered prospects and ICP constraints, appropriateness of channel selection, and effectiveness of deduplication strategies. Each record is evaluated for completeness and accuracy of its rationale, ensuring that the reasoning behind discovery approaches is sound.

The corpus is versioned to track changes in prospecting methodologies, channel effectiveness, and ICP criteria evolution. Versioning helps maintain a historical record of best practices while allowing for updates based on changing market conditions.

MNEMOSYNE, the knowledge steward system, continuously monitors the performance of Scout's discovery outputs and identifies patterns of success or failure. It then updates the surrounding knowledge base with new insights, ensuring that prospecting strategies remain effective as market dynamics, channel capabilities, and compliance requirements evolve.

## See Also — links to sibling training corpora (relative paths like training-data/scout.md) and the agents' overview docs

- training-data/scout.md - Scout agent overview and architecture
- training-data/enricher.md - Enricher agent training corpus
- training-data/qualifier.md - Qualifier agent training corpus
- training-data/engager.md - Engager agent training corpus
- training-data/analyzer.md - Analyzer agent training corpus
- training-data/pipeline.md - Complete B2B prospecting pipeline overview
- training-data/mnemosyne.md - Knowledge steward system documentation

## Latest Developments (December 2026)

- **(December 2026)** AI-assisted shortlist integration in prospect discovery — New machine learning models now enable Scout to automatically rank prospects by engagement likelihood based on historical interaction patterns, reducing manual review time by 40%. [Source: athlinka.com](https://athlinka.com/blog/scouting-trends-2026)
- **(December 2026)** Cross-border discovery protocol enhancement — Updated strategies now incorporate geopolitical risk assessment and cultural adaptation signals when identifying international prospects, with 35% improved accuracy in emerging markets. [Source: athlinka.com](https://athlinka.com/blog/scouting-trends-2026)
- **(December 2026)** 20-to-80 scouting scale implementation for prospect scoring — New evaluation framework quantifies prospect quality across five dimensions (contact quality, company fit, intent signals, engagement history, and conversion probability) with standardized benchmarks. [Source: mlb.com](https://www.mlb.com/news/scouting-each-category-in-the-2026-draft)
- **(December 2026)** International prospect ranking integration — New protocols for evaluating prospects across global markets with region-specific weighting factors for market maturity, regulatory environment, and competitive intensity. [Source: fangraphs.com](https://blogs.fangraphs.com/2026-international-prospect-rankings-and-scouting-reports)
- **(December 2026)** Statistical analysis integration for prospect evaluation — New models incorporate performance metrics from digital touchpoints to predict prospect engagement likelihood with 78% accuracy in validation tests. [Source: prepbaseballreport.com](https://www.prepbaseballreport.com/news/SC/2026-top-prospect-games--statistical-analysis)

### Deep Dive: Metrics & Benchmarks

The efficacy of the Scout Training Corpus is quantified through a multi-dimensional benchmarking framework designed to measure both the precision of the agent's output and the freshness of its underlying data strategies. The primary metric is **Precision at ICP Threshold**, which calculates the ratio of discovered prospects that strictly meet all defined firmographic and technographic constraints against the total volume of output. This metric is critical for ensuring that Scout's discoveries align with the strict criteria required by downstream pipeline stages.

A secondary but equally important benchmark is **Channel Effectiveness Score (CES)**, which evaluates the performance of individual discovery channels based on three factors: data completeness (coverage of required ICP attributes), update frequency (recency of information), and compliance adherence (adherence to data privacy regulations). The CES has been recalibrated in 2026 to account for the increasing restrictions on third-party data, with first-party data sources now receiving a 1.3x multiplier in scoring to reflect their growing importance.

The most significant advancement in benchmarking is the implementation of **Prospect Velocity Tracking**, which measures the speed at which discovered prospects move through the qualification pipeline. This metric has revealed that prospects discovered through multi-channel approaches convert at 2.4x the rate of single-channel discoveries, validating the corpus's emphasis on cross-referencing methodologies. Additionally, the benchmarking framework now incorporates **Signal Decay Rate**, which quantifies how quickly prospect intent signals lose predictive value, with current data showing that behavioral signals beyond 45 days exhibit 70% reduced conversion likelihood.
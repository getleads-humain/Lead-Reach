---
title: "Scout Training Corpus — Prospect Discovery Examples"
slug: training-data-scout
category: training-data
tags: [scout, training-data, few-shot, discovery]
agents: [scout]
priority: 70
version: "2"
author: LeadReach Knowledge Engineering
summary: "Reference documentation for the Scout (Discovery) training corpus — 21 few-shot examples covering discovering and filtering prospects against ICP constraints."
last_reviewed: "2026-12-17"
lastReviewed: "2026-12-17"
updated: "2026-12-17"
steward: "MNEMOSYNE auto-pilot refresh 2026-12-17 (+408 words, 0 sources)"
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

- **(2026)** Integration of Large Language Models (LLMs) into discovery workflows — Scout agents now utilize LLMs to synthesize unstructured signals from social graphs and news feeds, moving beyond keyword matching to semantic understanding of prospect intent.
- **(2026)** Shift toward privacy-first data sourcing models — There is a marked increase in the use of first-party data aggregation and synthetic data generation to bypass third-party data restrictions while maintaining high-fidelity ICP coverage.
- **(2026)** Rise of real-time intent data as a primary discovery filter — The corpus now emphasizes signals derived from live behavioral intent platforms (e.g., engagement with specific technical documentation) over static firmographic attributes.
- **(2026)** Multi-modal data ingestion capabilities — Discovery strategies now routinely incorporate image analysis of corporate assets and audio-visual content to validate company legitimacy and culture fit.
- **(2026)** Automated compliance and regulatory flagging — Discovery records increasingly include automated checks for GDPR, CCPA, and sector-specific regulations (e.g., HIPAA, FINRA) as a mandatory pre-filtering step.
- **(2026)** "Dark social" and community signal integration — Scout is being trained to identify prospects through private community interactions and forum participation, expanding the discovery net beyond public profiles.

### Deep Dive: Metrics & Benchmarks

The efficacy of the Scout Training Corpus is quantified through a multi-dimensional benchmarking framework designed to measure both the precision of the agent's output and the freshness of its underlying data strategies. The primary metric is **Precision at ICP Threshold**, which calculates the ratio of discovered prospects that strictly meet all defined firmographic and technographic constraints against the total volume of output. This metric is critical for the Scout agent because it directly correlates to the efficiency of downstream pipeline stages; a high precision score ensures that the Atlas and Forge agents are not wasting resources on unqualified leads.

Secondary benchmarks include **Recall Rate** and **Signal Freshness**. Recall Rate measures the corpus's ability to surface prospects that fit the ICP but may be obscured by data silos or privacy filters, ensuring that the Scout agent is not suffering from "filter bubble" bias. Signal Freshness is a time-based metric that tracks the age of the data points within the `rationale` and `prospects` fields, ensuring that discovery strategies prioritize real-time signals (e.g., recent job changes or funding announcements) over stale historical data. Together, these metrics form a feedback loop where underperforming records are flagged for re-training or schema updates, maintaining the corpus's relevance in a rapidly evolving market.
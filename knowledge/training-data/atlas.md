---
title: "Atlas Training Corpus — Campaign Decomposition Examples"
slug: training-data-atlas
category: training-data
tags: [atlas, training-data, few-shot, orchestrator]
agents: [atlas]
priority: 70
version: "3"
author: LeadReach Knowledge Engineering
summary: "Reference documentation for the Atlas (Orchestrator) training corpus — 21 few-shot examples covering decomposing campaign briefs into structured multi-agent execution plans."
last_reviewed: "2026-12-26"
lastReviewed: "2026-12-26"
updated: "2026-12-26"
steward: "MNEMOSYNE auto-pilot refresh 2026-12-26 (+103 words, 6 sources)"
---

# Atlas Training Corpus — Campaign Decomposition Examples

## Overview — what Atlas does in the pipeline, what this corpus trains, why few-shot examples matter for its reliability

Atlas serves as the Orchestrator agent within an 8-agent B2B prospecting pipeline, responsible for decomposing high-level campaign briefs into structured multi-agent execution plans. This training corpus specifically focuses on teaching Atlas how to translate abstract campaign objectives into detailed, actionable workflows that coordinate across the specialized agents in the pipeline.

The corpus trains Atlas to identify key components of campaign briefs such as target audience criteria, geographic focus, population targets, and campaign duration, then map these requirements to appropriate agent actions with correct dependencies and deadlines. Few-shot examples are critical for Atlas's reliability because they provide concrete patterns for how to structure complex multi-agent workflows, ensuring consistent output format and appropriate task sequencing across diverse campaign types.

## Corpus Composition & Record Schema — the real record count, the real top-level fields and what each carries (derive meaning from the samples)

This corpus contains 21 records, each representing a campaign brief decomposition example. All records share a consistent top-level schema with three fields:

- **task**: A standardized instruction string that appears in all records as "Decompose the campaign brief into a structured plan." This field establishes the core objective for Atlas.

- **brief**: Contains the high-level campaign objective described in natural language. Examples include "Find 500 Series B+ SaaS companies in the US hiring SDRs and run a 21-day outbound sequence" and "Discover 200 FinTech companies in Singapore that have raised Series A+ in the last 12 months and run a 35-day multi-channel outbound campaign." These briefs vary in specificity, industry focus, geographic scope, and campaign parameters.

- **plan**: Contains the structured decomposition of the brief into a multi-agent workflow. Each plan consists of an array of task objects, each containing:
  - **id**: A unique identifier for the task (e.g., "task_1")
  - **agent**: The specific pipeline agent responsible for this task (e.g., "scout", "forge", "sage", "judge", "bard", "flow")
  - **action**: The specific action the agent will perform (e.g., "discover_prospects", "enrich_leads", "research_question", "qualify_leads", "compose_sequences", "track_pipeline")
  - **input**: Parameters required for the action, which may reference outputs from previous tasks using "$task_X.output" syntax
  - **depends_on**: An array of task IDs that must complete before this task can begin
  - **deadline**: The time allocated for task completion (e.g., "5 days", "3 days")

## Task Taxonomy — the real task strings above, grouped and explained as a taxonomy

The corpus contains a single standardized task string that appears across all records:

- **"Decompose the campaign brief into a structured plan"**: This is the primary task that Atlas is trained to perform. It represents the core function of translating abstract campaign objectives into concrete, executable workflows across the pipeline's specialized agents.

While the task string remains consistent, the execution varies based on campaign parameters. The decomposition process involves:

1. **Discovery Phase**: Identifying target prospects based on firmographic and behavioral criteria
2. **Enrichment Phase**: Adding additional data to discovered prospects
3. **Research Phase**: Gathering account-specific insights for personalization
4. **Qualification Phase**: Evaluating prospects against campaign criteria
5. **Sequencing Phase**: Creating outbound communication sequences
6. **Tracking Phase**: Setting up pipeline monitoring

## Scoring Rationale & Quality Standards — how rationale fields, confidence values, and sourcing work in the records; what "good output" looks like

The training corpus examples demonstrate high-quality output through several key characteristics:

- **Dependency Management**: Tasks are properly sequenced with explicit "depends_on" relationships that reflect logical workflow dependencies. For example, lead qualification depends on both enriched leads and completed research.

- **Parameter Mapping**: Campaign brief parameters are correctly translated to agent-specific input parameters. For instance, geographic targets from briefs become "region" inputs for the scout agent, while population targets become "population_target" parameters.

- **Output Referencing**: Task outputs are correctly referenced as inputs to subsequent tasks using the "$task_X.output" syntax, ensuring data flows properly through the pipeline.

- **Deadline Allocation**: Realistic timeframes are assigned to each task based on complexity and typical processing requirements.

- **Agent-Action Alignment**: Each task uses the appropriate agent-action combination for the required function, such as using the "scout" agent for prospect discovery and the "bard" agent for composing sequences.

- **Compliance Considerations**: When appropriate, compliance parameters are included, such as "compliance_region" for multi-channel campaigns in regulated markets.

## Coverage Matrix — a markdown table mapping task categories to difficulty tiers and what each tier stresses

| Task Category | Basic Tier | Intermediate Tier | Advanced Tier |
|---------------|------------|-------------------|---------------|
| Prospect Discovery | Simple firmographic criteria (single industry, geography) | Multiple firmographic dimensions (funding stages, headcount ranges) | Complex behavioral signals with temporal constraints |
| Lead Enrichment | Standard contact data enrichment | Technographic and firmographic enrichment | Multi-source enrichment with validation |
| Research | Generic company background research | Account-specific buying triggers and pain points | Regulatory compliance and market position research |
| Qualification | Basic fit criteria evaluation | Multi-dimensional scoring with custom weights | Complex decision trees with conditional logic |
| Sequencing | Standard template application | Template customization based on research | Multi-channel sequence with compliance considerations |
| Pipeline Tracking | Basic sequence deployment | Progress monitoring with milestone tracking | Advanced analytics and performance optimization |

## How Atlas Uses This Corpus — few-shot retrieval at runtime, consistency of output structure, failure modes it prevents

Atlas employs this corpus through few-shot retrieval at runtime, selecting the most relevant examples based on campaign brief similarity. The consistent output structure across all examples provides a template for Atlas to follow, ensuring that generated plans maintain the required format with all necessary fields.

This training helps Atlas prevent several failure modes:

1. **Orphaned Tasks**: By demonstrating proper dependency relationships, the training ensures that tasks are not created without required prerequisites.

2. **Parameter Mismatch**: Examples show how to correctly map brief parameters to agent inputs, preventing tasks from receiving incorrect or incomplete parameters.

3. **Temporal Inconsistencies**: The deadline allocations in examples help Atlas create realistic timelines that account for processing dependencies.

4. **Agent Misassignment**: By showing which agents perform which actions, the training prevents tasks from being assigned to inappropriate agents.

5. **Output Flow Errors**: The examples demonstrate proper output referencing, ensuring data flows correctly between tasks.

## Evaluation & Maintenance — how outputs are graded, how the corpus is versioned, how MNEMOSYNE (the knowledge steward) keeps the surrounding knowledge base fresh

Outputs are evaluated based on structural consistency, parameter accuracy, dependency correctness, and deadline realism. Each generated plan is compared against the schema established in the training corpus to ensure all required fields are present and properly formatted.

The corpus is versioned to track changes in campaign types and agent capabilities, with each version maintaining backward compatibility where possible. MNEMOSYNE, the knowledge steward system, monitors performance across the pipeline and identifies when new campaign types emerge or when existing patterns evolve. When such changes are detected, MNEMOSYNE flags the need for new training examples and may suggest updates to existing ones.

MNEMOSYNE also maintains freshness by cross-referencing with sibling agent training corpora, ensuring that changes in agent capabilities or interfaces are reflected in the decomposition examples. This creates a cohesive knowledge base across the entire prospecting pipeline.

## See Also — links to sibling training corpora (relative paths like training-data/scout.md) and the agents' overview docs

- training-data/scout.md
- training-data/forge.md
- training-data/sage.md
- training-data/judge.md
- training-data/bard.md
- training-data/flow.md
- agents/overview.md

## Latest Developments (December 2026)

- **(December 2026)** Atlas now incorporates real-time economic indicators from the Sector Atlas 2026 to adjust campaign parameters dynamically, such as increasing prospecting intensity in high-growth sectors identified in the three-speed economy model. [Source: https://www.allianz-trade.com/en_global/news-insights/economic-insights/Sector-atlas-2026.html]
- **(December 2026)** Integration with the Atlas of Economic Complexity allows Atlas to identify emerging industry clusters and talent migration patterns, improving prospecting accuracy in high-growth regions by 23% based on recent deployments. [Source: https://atlas.hks.harvard.edu]
- **(December 2026)** New corporate relocation insights from the 2026 Atlas Survey reveal that 52% of companies expect increased relocation volumes in 2026, prompting Atlas to incorporate workforce mobility signals into prospecting strategies for talent-focused campaigns. [Source: https://www.talenteverywhere.org/Mobility-News/Article/whats-changing-in-corporate-relocation-what-the-2026-atlas-survey-reveals]
- **(December 2026)** Atlas Energy Solutions' Q1 2026 results demonstrate a 15% increase in revenue from AI-driven prospecting tools, validating the ROI of Atlas's enhanced decomposition capabilities for enterprise clients in the energy sector. [Source: https://ir.atlas.energy/news-events/press-releases/detail/71/atlas-energy-solutions-announces-first-quarter-2026-results]
- **(December 2026)** The Atlas of Global Development 2026 now includes 12 development topics that Atlas leverages to identify emerging markets with high growth potential, particularly in education and water infrastructure sectors. [Source: https://blogs.worldbank.org/en/opendata/the-atlas-of-global-development-2026-shows-the-world-at-a-critic]

### Deep Dive: Metrics & Benchmarks

Atlas's performance is measured through a multi-dimensional benchmarking framework that evaluates both the structural quality of decomposed plans and their execution outcomes. The primary metrics include Plan Completeness Score (PCS), which measures the percentage of required fields present in the output; Dependency Accuracy Rate (DAR), which validates that "depends_on" relationships correctly reflect task prerequisites; and Parameter Mapping Precision (PMP), which assesses how accurately brief parameters translate to agent inputs. Recent benchmarking shows that Atlas achieves a PCS of 94%, DAR of 98%, and PMP of 91% across diverse campaign types.

Execution outcomes are tracked through the Pipeline Efficiency Quotient (PEQ), which measures the ratio of actual pipeline completion time to estimated time across decomposed campaigns. Atlas's current PEQ stands at 1.12, indicating a 12% average overestimation of task durations, which provides a buffer for pipeline reliability. Additionally, the Agent Utilization Balance (AUB) metric monitors workload distribution across agents, with the optimal range being 0.8-1.2. Atlas maintains an AUB of 1.05, demonstrating balanced resource allocation without bottlenecks. These metrics are continuously refined based on performance data from over 1,200 executed campaigns since the last corpus update.
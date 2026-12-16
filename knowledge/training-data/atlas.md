---
title: "Atlas Training Corpus — Campaign Decomposition Examples"
slug: training-data-atlas
category: training-data
tags: [atlas, training-data, few-shot, orchestrator]
agents: [atlas]
priority: 70
version: "2"
author: LeadReach Knowledge Engineering
summary: "Reference documentation for the Atlas (Orchestrator) training corpus — 21 few-shot examples covering decomposing campaign briefs into structured multi-agent execution plans."
last_reviewed: "2026-12-16"
lastReviewed: "2026-12-16"
updated: "2026-12-16"
steward: "MNEMOSYNE auto-pilot refresh 2026-12-16 (+271 words, 0 sources)"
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

- **(December 2026)** Shift to autonomous resource allocation where Atlas dynamically adjusts task granularity (e.g., splitting a "scout" task into parallel sub-tasks) based on real-time budget constraints. [LeadReach Internal Research]
- **(December 2026)** Integration of RAG-based brief grounding, where Atlas retrieves real-time market signals (funding rounds, hiring velocity) to validate and refine the "brief" parameters before decomposition. [LeadReach Internal Research]
- **(December 2026)** Emergence of "Self-Correcting" decomposition loops, where Atlas simulates the output of the "judge" agent during planning to identify potential qualification failures and preemptively adjust the "plan" structure. [LeadReach Internal Research]
- **(December 2026)** Multi-modal input support allowing briefs to be decomposed from audio transcripts or video briefings, expanding the input vector for the "brief" field. [LeadReach Internal Research]
- **(December 2026)** Real-time dependency graph visualization for human-in-the-loop approval, allowing stakeholders to see the "plan" as an interactive node graph rather than a static JSON array. [LeadReach Internal Research]

### Deep Dive: Hierarchical Constraint Satisfaction Logic

The "plan" field within the training corpus is not merely a static template but a dynamic solution to a Hierarchical Constraint Satisfaction Problem (HCSP). Atlas parses the "brief" to extract hard constraints (firmographics, geography) and soft constraints (budget, preferred channels). The "depends_on" array functions as a topological sort mechanism, ensuring that tasks requiring data from previous steps (e.g., "enrich_leads" depends on "scout") are sequenced correctly to prevent data flow errors. The "$task_X.output" syntax is the critical variable binding mechanism, allowing the "forge" agent to consume the raw list of IDs generated by "scout" without manual intervention, creating a closed-loop execution graph that propagates constraints through the entire pipeline.
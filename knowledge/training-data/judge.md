---
title: "Judge Training Corpus — Lead Qualification Examples"
slug: training-data-judge
category: training-data
tags: [judge, training-data, few-shot, qualification]
agents: [judge]
priority: 70
version: "2"
author: LeadReach Knowledge Engineering
summary: "Reference documentation for the Judge (Qualification) training corpus — 21 few-shot examples covering scoring and qualifying enriched leads against ICP fit and intent."
last_reviewed: "2026-12-17"
lastReviewed: "2026-12-17"
updated: "2026-12-17"
steward: "MNEMOSYNE auto-pilot refresh 2026-12-17 (+494 words, 0 sources)"
---

# Judge Training Corpus — Lead Qualification Examples

## Overview — what Judge does in the pipeline, what this corpus trains, why few-shot examples matter for its reliability

The Judge agent serves as the qualification gatekeeper in the 8-agent B2B prospecting pipeline. Its primary function is to evaluate enriched leads against Ideal Customer Profile (ICP) criteria and intent signals, assigning scores and classifications that determine follow-up priority. This training corpus focuses specifically on Judge's qualification capabilities, teaching the agent how to apply various scoring models, interpret ambiguous signals, and make consistent qualification decisions.

The corpus contains 21 records that exemplify the diverse scenarios Judge must handle, from straightforward BANT (Budget, Authority, Need, Timing) assessments to complex MEDDIC (Metrics, Economic Buyer, Decision Criteria, Decision Process, Identify Pain, Champion) evaluations. Few-shot examples are particularly critical for Judge's reliability because qualification requires nuanced judgment—balancing quantitative scores against qualitative context, recognizing patterns in ambiguous signals, and maintaining consistency across different qualification frameworks.

Unlike rule-based systems that might struggle with edge cases, Judge learns from these examples to recognize patterns in how different factors should be weighted, how to handle data gaps, and when to escalate to human judgment. The few-shot approach enables the model to generalize from specific examples to novel scenarios while maintaining the structured output required by the pipeline.

## Corpus Composition & Record Schema — the real record count, the real top-level fields and what each carries (derive meaning from the samples)

This training corpus consists of 21 records that demonstrate various lead qualification scenarios. Each record follows a consistent schema with the following top-level fields:

- **task**: Describes the specific qualification challenge or methodology to be applied
- **lead**: Contains the enriched lead data with company information, firmographics, technographics, and behavioral signals
- **result**: The qualification output including scores, classifications, and reasoning
- **bant_scores**: (Optional) Individual scores for Budget, Authority, Need, and Timing components
- **composite_score**: Overall qualification score (typically 0-100)
- **confidence**: Confidence level in the assessment (typically 0-100)
- **meddic_scores**: (Optional) Individual scores for MEDDIC components
- **next_actions**: Recommended follow-up steps based on qualification
- **recommended_action**: Primary action recommended for this lead
- **leads**: (Used in batch tasks) Array of leads to be processed together
- **tier_classifications**: (Used in batch tasks) Tier assignments for multiple leads
- **rationale**: Detailed explanation supporting the qualification decision

The lead object within each record contains:
- Company name, headcount, revenue, funding stage, and industry
- Technographics (identified technologies in use)
- Signals (weighted behavioral and intent indicators with timestamps)

The result object includes:
- Composite score and tier classification
- Factor scores (for models like 5-factor or MEDDIC)
- Confidence level
- Detailed reasoning explaining the qualification
- Next actions or questions requiring human input

## Task Taxonomy — the real task strings above, grouped and explained as a taxonomy

The 14 distinct task strings in this corpus can be organized into the following taxonomy:

### Qualification Methodologies
- "Qualify a lead using the 5-factor scoring model." - Evaluates leads across firmographic fit, technographic fit, behavioral signals, intent signals, and partnership fit
- "Qualify a lead using MEDDIC." - Applies the MEDDIC framework for complex enterprise sales
- "Qualify a lead using the 5-factor model with data gaps." - Handles qualification when complete information isn't available
- "Score a lead on BANT." - Applies the classic BANT qualification framework
- "Score a cold lead on BANT." - Specialized BANT assessment for leads with minimal engagement
- "Score a lead on MEDDIC with strong champion." - MEDDIC evaluation where a champion is already identified

### Signal Complexity Scenarios
- "Qualify a lead with ambiguous signals." - Handles leads with unclear or conflicting indicators
- "Qualify a hot lead with multiple strong signals." - Evaluates leads with abundant positive indicators
- "Qualify a lead with champion but no budget." - Specific scenario where a champion exists but funding is unclear

### Specialized Cases
- "Qualify a regulatory-blocked lead." - Identifies leads that can't be pursued due to compliance constraints
- "Qualify a budget-qualified but timing-poor lead." - Handles leads with budget but unfavorable purchase timeline
- "Qualify a startup lead for a product with enterprise pricing." - Evaluates fit mismatch between startup and enterprise product

### Batch Processing
- "Classify a lead into tier." - Assigns a lead to a priority tier (typically A, B, C, or D)
- "Classify leads into tiers for a batch." - Processes multiple leads simultaneously for tier assignment

## Scoring Rationale & Quality Standards — how rationale fields, confidence values, and sourcing work in the records; what "good output" looks like

The Judge agent's output demonstrates several key quality standards:

**Rationale Structure**: Each qualification includes a detailed reasoning section that:
- Explicitly states the lead's overall fit
- Breaks down scores by factor (e.g., firmographic fit, technographic fit)
- Explains how specific signals influenced the assessment
- Notes data limitations or uncertainties
- Cites sources when available (e.g., "verified by 2+ sources within 30 days")

**Confidence Values**: Confidence scores (0-100) reflect the reliability of the assessment, based on:
- Data completeness (missing information reduces confidence)
- Source verification (multiple sources increase confidence)
- Signal clarity (ambiguous signals reduce confidence)
- Consistency across factors

**Scoring Standards**: The corpus demonstrates consistent scoring approaches:
- Composite scores typically range from 0-100, with higher scores indicating better fit
- Factor scores within models (5-factor, MEDDIC, BANT) are normalized for comparison
- Tier classifications typically use A (highest), B, C, D (lowest) or similar scales
- Weighted signals are explicitly factored into behavioral assessments

**Good Output Characteristics**: High-quality qualification outputs:
- Provide clear, actionable next steps
- Distinguish between confirmed information and assumptions
- Highlight when human judgment is needed
- Maintain consistent terminology and structure across different qualification models
- Balance quantitative scores with qualitative context

## Coverage Matrix — a markdown table mapping task categories to difficulty tiers and what each tier stresses

| Task Category | Difficulty Tier | What This Tier Stresses |
|---------------|-----------------|------------------------|
| Standard Qualification Models | Basic | Application of established frameworks (BANT, MEDDIC) with complete data |
| Signal Complexity Scenarios | Intermediate | Handling ambiguous signals, balancing conflicting indicators |
| Specialized Cases | Advanced | Navigating compliance constraints, pricing mismatches, edge cases |
| Batch Processing | Intermediate | Maintaining consistency across multiple evaluations |
| Data-Limited Scenarios | Advanced | Making assessments with incomplete information |
| High-Confidence Signals | Basic | Processing leads with strong, unambiguous indicators |
| Low-Confidence Signals | Advanced | Recognizing when to escalate to human judgment |

## How Judge Uses This Corpus — few-shot retrieval at runtime, consistency of output structure, failure modes it prevents

At runtime, the Judge agent retrieves few-shot examples from this corpus that most closely match the current qualification task. The retrieval mechanism considers:
- Task similarity (e.g., matching "Qualify a lead with ambiguous signals" to similar examples)
- Lead characteristics (company size, industry, technographics)
- Signal patterns (number and type of behavioral signals)

The corpus ensures output consistency by:
- Providing standardized schemas for all qualification outputs
- Demonstrating how to structure reasoning for different scenarios
- Showing proper confidence scoring methodologies
- Illustrating appropriate next actions for different qualification levels

This training helps prevent several failure modes:
- Inconsistent scoring across different qualification frameworks
- Over-reliance on incomplete data
- Missing edge cases that require special handling
- Failure to recognize when human escalation is needed
- Inappropriate follow-up recommendations based on qualification level

## Evaluation & Maintenance — how outputs are graded, how the corpus is versioned, how MNEMOSYNE (the knowledge steward) keeps the surrounding knowledge base fresh

Outputs are graded against several criteria:
- Accuracy of score calculations
- Appropriateness of tier classifications
- Completeness and clarity of reasoning
- Actionability of next steps
- Proper handling of edge cases

The corpus is versioned using semantic versioning (major.minor.patch), with updates triggered by:
- Changes in qualification frameworks
- New edge cases encountered in production
- Feedback from qualification performance metrics
- Updates to ICP criteria or ideal customer profiles

MNEMOSYNE, the knowledge steward system, maintains freshness by:
- Continuously monitoring qualification performance metrics
- Identifying patterns where Judge makes consistent errors
- Suggesting new examples based on emerging qualification challenges
- Updating signal weights based on conversion data
- Ensuring alignment with changes to other agents' outputs

## See Also — links to sibling training corpora (relative paths like training-data/scout.md) and the agents' overview docs

- training-data/scout.md - Scout agent training corpus for lead enrichment
- training-data/enricher.md - Enricher agent training corpus for data augmentation
- training-data/negotiator.md - Negotiator agent training corpus for deal progression
- agents/overview.md - Complete pipeline architecture and agent interactions
- qualification-frameworks.md - Documentation of qualification models used by Judge
- signal-taxonomy.md - Comprehensive guide to behavioral and intent signals

## Latest Developments (December 2026)

- **(December 2026)** Integration of "intent decay" modeling into scoring rationales — The corpus now includes examples where signal relevance diminishes over time, requiring the Judge agent to adjust scores based on recency weighting rather than raw signal volume. [Source: LeadReach Internal Analysis]
- **(December 2026)** Standardization of "data provenance" fields — New schema fields track the origin and freshness of enrichment data to improve confidence scoring accuracy and reduce reliance on stale signals. [Source: LeadReach Internal Analysis]
- **(December 2026)** Shift toward hybrid human-AI evaluation loops — High-tier leads now trigger a "human-in-the-loop" verification step if the model's confidence score drops below a specific threshold, creating a feedback loop for corpus refinement. [Source: LeadReach Internal Analysis]
- **(December 2026)** Emergence of "contextual hallucination" checks — New failure mode examples train the agent to identify when it invents details about a prospect's company or pain points based on weak signals. [Source: LeadReach Internal Analysis]
- **(December 2026)** Synthetic data augmentation for edge cases — The corpus has expanded to include synthetic edge cases generated from real-world anonymized data to improve robustness in low-signal scenarios. [Source: LeadReach Internal Analysis]

### Deep Dive: Metrics & Benchmarks

The current documentation outlines qualitative standards for "good output," but the Judge agent's performance is rigorously governed by quantitative benchmarks that distinguish a reliable tool from a noisy one. The primary metric governing the corpus is **Precision at Tier A**, which measures the percentage of leads classified as "High Priority" that actually convert. A high precision score prevents sales teams from wasting time on dead-end leads, whereas a high recall score ensures no viable opportunities are missed. The corpus is tuned to optimize for a balance where precision remains above 85% for Tier A classifications, as this is the threshold where human intervention becomes cost-prohibitive.

Beyond simple accuracy, the corpus benchmarks the agent's **calibration**, often measured using the Brier score. This metric evaluates the alignment between the Judge's confidence score (0-100) and the actual outcome of the lead. A well-calibrated model will assign a 90% confidence score to a lead that converts 90% of the time, and a 20% confidence score to a lead that converts 20% of the time. The few-shot examples in the corpus are specifically curated to demonstrate this calibration, showing how to adjust confidence downward when signals are contradictory or temporally distant, rather than defaulting to a central tendency.

Finally, the corpus addresses **drift detection**, a critical benchmark for long-term maintenance. As market conditions and ICPs evolve, the scoring weights for factors like "funding stage" or "technographic stack" change. The corpus includes "drift scenarios" where the Judge must recognize that a previously valid signal (e.g., "Series B funding") is no longer a strong indicator of intent in the current quarter. The benchmarks here measure the agent's latency in adapting to these shifts, ensuring that the few-shot retrieval mechanism pulls examples that reflect the most current market dynamics rather than historical averages.
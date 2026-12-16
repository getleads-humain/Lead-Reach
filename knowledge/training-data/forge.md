---
title: "Forge Training Corpus — Lead Enrichment Examples"
slug: training-data-forge
category: training-data
tags: [forge, training-data, few-shot, enrichment]
agents: [forge]
priority: 70
version: "1"
author: LeadReach Knowledge Engineering
summary: "Reference documentation for the Forge (Enrichment) training corpus — 20 few-shot examples covering enriching leads with technographics, verification, and cross-referenced attributes."
last_reviewed: "2026-12-16"
lastReviewed: "2026-12-16"
updated: "2026-12-16"
---
# Forge Training Corpus — Lead Enrichment Examples

## Overview — what Forge does in the pipeline, what this corpus trains, why few-shot examples matter for its reliability

Forge serves as the enrichment agent in an 8-agent B2B prospecting pipeline, responsible for enhancing raw lead data with additional attributes, verification, and cross-referenced information. This training corpus specifically prepares Forge to handle technographic enrichment, email verification, news discovery, and data cross-referencing tasks that form the backbone of comprehensive lead profiling.

The corpus consists of 20 carefully curated examples that demonstrate the full spectrum of enrichment scenarios Forge is designed to handle. These few-shot examples are particularly critical for Forge's reliability because enrichment tasks require nuanced understanding of data sources, confidence thresholds, and resolution strategies when conflicting information arises. By training on diverse examples including enterprise accounts, startups, international companies, and ambiguous verification scenarios, Forge develops the contextual awareness needed to make consistent, high-quality enrichment decisions across different lead types and data quality levels.

## Corpus Composition & Record Schema — the real record count, the real top-level fields and what each carries (derive meaning from the samples)

The training corpus contains exactly 20 records, each representing a distinct enrichment scenario. Each record follows a consistent schema while varying in complexity and specificity based on the task type.

The top-level fields present across the corpus include:

- `task`: The specific enrichment instruction being performed
- `account`: Company information including name and domain
- `technographics`: Technology stack details with names, categories, sources, and confidence scores
- `rationale`: Explanation of the enrichment approach and reasoning behind results
- `email`: Email address being verified
- `verification`: Email validation results with validity status, confidence, reason, and source
- `date_range`: Time period for data retrieval
- `news`: Recent company news findings
- `data_point`: Specific attribute being cross-referenced
- `sources`: Multiple data sources consulted for enrichment
- `result`: Final enrichment outcome
- `firmographics`: Company demographic and descriptive attributes
- `completeness_score`: Quantitative assessment of data completeness
- `data_gaps`: Identified missing information areas
- `social_profiles`: Professional social media presence details
- `key_executives`: Leadership team information
- `funding_data`: Investment and financial backing details
- `signal_analysis`: Assessment of data quality and relevance
- `conflicting_data`: Points where sources disagree
- `resolution`: Strategy for reconciling conflicting information
- `recommended_next_steps`: Suggested follow-up enrichment actions

## Task Taxonomy — the real task strings above, grouped and explained as a taxonomy

The enrichment tasks in this corpus can be categorized into four main taxonomies:

**Technographic Enrichment**
- "Enrich an account with technographics."
- "Enrich a startup account with minimal footprint."
- "Enrich an enterprise account with deep data."
- "Enrich an international company with data in non-English sources."

These tasks focus on identifying and validating the technology stack used by target accounts, with variations based on company size, data availability, and geographic considerations.

**Verification Tasks**
- "Verify an email address."
- "Verify an email address with ambiguous result."
- "Verify an email with role-based mailbox."

These tasks validate email address deliverability and ownership, with special handling for ambiguous cases and role-based addresses which require different verification logic.

**Information Discovery**
- "Find recent news about an account."
- "Find recent news about a private company."

These tasks focus on retrieving current information about target accounts, with specific approaches for public versus private companies.

**Data Cross-Referencing & Conflict Resolution**
- "Cross-reference a data point across sources."
- "Cross-reference revenue data with conflicting sources."
- "Enrich an account and resolve data conflicts between sources."

These tasks involve comparing information from multiple sources and developing strategies for reconciling discrepancies, particularly important for critical business metrics.

## Scoring Rationale & Quality Standards — how rationale fields, confidence values, and sourcing work in the records; what "good output" looks like

Each enrichment record includes a `rationale` field that explains the methodology and reasoning behind the enrichment results. This rationale typically covers the sources consulted, the approach taken, and any special considerations that influenced the outcome.

Confidence values are expressed as percentages (e.g., 95, 92, 90) and reflect the reliability of the specific data point based on source credibility, recency, and verification method. For example, in email verification, a confidence of 92% with "smtp_ok" indicates the email address is deliverable but cannot confirm active monitoring. In technographic enrichment, confidence varies by source and detection method, with BuiltWith and HG Insights representing different detection approaches.

Sourcing is transparently documented, with each data point attributed to specific sources like "BuiltWith" or "HG Insights" for technographics, or "internal_smtp_probe" for verification. This allows for traceability and assessment of data provenance.

Good output demonstrates:
- Clear, concise rationales that explain the enrichment approach
- Appropriate confidence levels that reflect actual verification certainty
- Transparent sourcing that allows data provenance tracking
- Structured resolution of conflicting data when present
- Actionable recommendations for further enrichment

## Coverage Matrix — a markdown table mapping task categories to difficulty tiers and what each tier stresses

| Task Category | Basic Tier | Intermediate Tier | Advanced Tier |
|---------------|------------|-------------------|---------------|
| **Technographic Enrichment** | Standard detection of common technologies (e.g., CRM, marketing automation) | Startup-specific challenges with minimal digital footprint | Enterprise complexity with deep technology stacks and international data sources |
| **Verification Tasks** | Standard email format validation and basic deliverability checks | Handling ambiguous results requiring additional validation | Role-based and system-generated email addresses requiring specialized detection |
| **Information Discovery** | Recent news retrieval for well-documented public companies | News discovery for private companies with limited public information | International companies requiring non-English source processing |
| **Data Cross-Referencing** | Simple data point verification across multiple sources | Revenue data reconciliation when sources disagree | Complex conflict resolution across multiple data types with strategic recommendations |

## How Forge Uses This Corpus — few-shot retrieval at runtime, consistency of output structure, failure modes it prevents

During runtime, Forge retrieves few-shot examples from this corpus that match the current enrichment task most closely. This contextual retrieval ensures that Forge applies the most relevant patterns and approaches to each specific scenario.

The corpus maintains strict consistency in output structure, with all records following the same schema regardless of task complexity. This consistency ensures that downstream agents in the prospecting pipeline can reliably consume enrichment outputs without requiring specialized parsing for different scenarios.

By training on this corpus, Forge prevents several common failure modes:
- Incomplete enrichment that misses critical data points
- Overconfidence in unverified data
- Inconsistent handling of conflicting information
- Insufficient differentiation between data sources with varying reliability
- Inappropriate application of verification methods across different email types

## Evaluation & Maintenance — how outputs are graded, how the corpus is versioned, how MNEMOSYNE (the knowledge steward) keeps the surrounding knowledge base fresh

Outputs generated by Forge are evaluated against the training examples using a combination of automated checks for structural consistency and manual review for content quality. The evaluation focuses on three dimensions: accuracy of enrichment results, appropriateness of confidence scores, and quality of rationale explanations.

The corpus is versioned using semantic versioning, with updates triggered by:
- New enrichment scenarios not covered in existing examples
- Changes in data source reliability or availability
- Evolution of business requirements for lead enrichment
- Feedback from downstream agents in the prospecting pipeline

MNEMOSYNE, the knowledge steward system, maintains the freshness of this corpus by continuously monitoring:
- Performance metrics of enrichment outputs
- Changes in the lead enrichment landscape
- New data sources and verification methodologies
- Emerging patterns in lead enrichment requirements

When significant changes are detected, MNEMOSYNE proposes updates to the corpus, which are then reviewed and incorporated by the knowledge engineering team.

## See Also — links to sibling training corpora (relative paths like training-data/scout.md) and the agents' overview docs

- training-data/scout.md - Scout training corpus for initial lead identification
- training-data/qualifier.md - Qualifier training corpus for lead assessment
- training-data/negotiator.md - Negotiator training corpus for deal structuring
- agents/overview.md - Complete B2B prospecting pipeline agent overview
- agents/forge.md - Detailed Forge agent specification and capabilities

---
title: "Sage Training Corpus — Research & Intelligence Examples"
slug: training-data-sage
category: training-data
tags: [sage, training-data, few-shot, research]
agents: [sage]
priority: 70
version: "1"
author: LeadReach Knowledge Engineering
summary: "Reference documentation for the Sage (Research) training corpus — 21 few-shot examples covering answering research questions with sourced, dated, scored findings."
last_reviewed: "2026-12-16"
lastReviewed: "2026-12-16"
updated: "2026-12-16"
---
# Sage Training Corpus — Research & Intelligence Examples

## Overview — what Sage does in the pipeline, what this corpus trains, why few-shot examples matter for its reliability

Sage serves as the Research agent within an 8-agent B2B prospecting pipeline, specializing in answering research questions with sourced, dated, and scored findings. This training corpus consists of 21 records that demonstrate how Sage should respond to various research tasks with high-quality, well-cited intelligence.

The corpus trains Sage to provide accurate, context-aware research responses with proper attribution. Each record models how to synthesize information from multiple sources, evaluate confidence levels, and identify follow-up questions. Few-shot examples are particularly critical for Sage's reliability because they demonstrate the expected structure, depth, and citation standards required for different research scenarios.

By training on these examples, Sage learns to distinguish between different research depths (standard vs. deep), prioritize information from various source tiers, and maintain consistent output formats. This consistency is essential for downstream agents in the pipeline that consume Sage's outputs and rely on their structure and reliability.

## Corpus Composition & Record Schema — the real record count, the real top-level fields and what each carries (derive meaning from the samples)

The Sage Research corpus contains 21 records that model various research tasks and responses. Each record follows a consistent schema with the following top-level fields:

- **task**: The specific research task being performed, such as answering a question or synthesizing findings.
- **question**: The research question being addressed, which may include context about the account or person being researched.
- **context**: Additional contextual information relevant to the research, such as account name or specific individuals.
- **depth**: The research depth required, with examples showing "standard" and "deep" levels.
- **answer**: The synthesized response to the research question, incorporating information from multiple sources.
- **citations**: An array of source citations, each containing:
  - **url**: The source URL
  - **snippet**: A relevant excerpt from the source
  - **date**: The publication date of the source
  - **tier**: A quality or reliability tier for the source
- **confidence**: A confidence score (0-100) indicating the reliability of the answer based on available sources.
- **follow_up_questions**: Suggested questions that could further the research based on the findings.
- **findings**: (Present in some records) Individual findings extracted from sources before synthesis.
- **synthesis**: (Present in some records) The process of combining multiple findings into a coherent response.
- **consolidated_citations**: (Present in some records) A deduplicated list of citations after synthesis.

The schema demonstrates a research workflow that begins with identifying relevant sources, extracting specific findings, evaluating source quality, synthesizing information, and finally providing a well-cited answer with confidence assessment and follow-up questions.

## Task Taxonomy — the real task strings above, grouped and explained as a taxonomy

The Sage corpus demonstrates four primary task types, which can be organized into the following taxonomy:

1. **Basic Research Tasks**
   - "Answer a research question with cited sources."
   - This fundamental task involves researching a specific question and providing a response with proper citations to the sources used.

2. **Synthesis Tasks**
   - "Synthesize multiple research findings."
   - This task requires combining information from multiple sources to create a comprehensive understanding of a topic.

3. **Strategic Synthesis Tasks**
   - "Synthesize multiple research findings into a competitive positioning brief."
   - A more advanced synthesis task focused on creating strategic intelligence for competitive positioning.

4. **Strategic Application Tasks**
   - "Synthesize findings for a go-to-market strategy recommendation."
   - The most complex task type, requiring synthesis of research findings to inform strategic business decisions.

This taxonomy demonstrates a progression from basic information retrieval to strategic synthesis, reflecting the increasing complexity of research tasks Sage may encounter in the prospecting pipeline.

## Scoring Rationale & Quality Standards — how rationale fields, confidence values, and sourcing work in the records; what "good output" looks like

Sage's outputs include several quality indicators that assess the reliability and completeness of research findings:

**Confidence Values**: Each record includes a confidence score (0-100) that reflects the reliability of the answer based on available sources. In the sample records, confidence scores range from 88-95, indicating high confidence in the findings. These scores are determined by factors such as source quality, recency, and consistency across multiple sources.

**Source Tiering**: Citations are assigned tier values (1-4 in the samples) that indicate source quality or reliability. Lower numbers appear to represent higher quality sources (e.g., tier 1 for TechCrunch vs. tier 4 for LinkedIn posts). This tiering helps evaluate the strength of supporting evidence.

**Citation Standards**: Good output includes properly formatted citations with URLs, relevant snippets, publication dates, and tier ratings. Citations should directly support the claims made in the answer and provide enough context for verification.

**Answer Quality**: Well-crafted answers are concise yet comprehensive, synthesizing information from multiple sources rather than relying on a single source. They address the specific question asked while providing relevant context and acknowledging limitations when appropriate.

**Follow-up Questions**: High-quality research identifies areas for further investigation, suggesting relevant follow-up questions that could deepen understanding or address related concerns.

## Coverage Matrix — a markdown table mapping task categories to difficulty tiers and what each tier stresses

| Task Category | Difficulty Tier | What This Tier Stresses |
|---------------|-----------------|------------------------|
| Basic Research | Standard | Factual accuracy, proper citation of primary sources, direct answers to specific questions |
| Basic Research | Deep | Comprehensive information gathering, synthesis of multiple sources, identification of trends or patterns |
| Synthesis | Standard | Combining information from 2-3 sources, identifying key points, maintaining source attribution |
| Synthesis | Deep | Integration of 4+ sources, identification of contradictions or gaps, nuanced analysis of complex topics |
| Strategic Synthesis | Standard | Creating structured briefs with clear sections, competitive differentiation points, source-backed claims |
| Strategic Synthesis | Deep | Advanced competitive analysis, prediction of competitor moves, strategic recommendations based on research |
| Strategic Application | Standard | Practical application of research to go-to-market elements, alignment with business objectives |
| Strategic Application | Deep | Innovative strategy development, anticipating market changes, recommendation implementation pathways |

## How Sage Uses This Corpus — few-shot retrieval at runtime, consistency of output structure, failure modes it prevents

At runtime, Sage retrieves few-shot examples from this corpus that match the research task type and depth requirements. These examples serve as templates for structure, style, and citation standards, ensuring consistent output across different research queries.

The corpus helps Sage maintain consistency in output structure by demonstrating the expected format for answers, citations, and confidence scores. This consistency is crucial for downstream agents that consume Sage's outputs and rely on predictable data structures.

The training corpus helps prevent several failure modes:
1. **Poor source attribution** by modeling proper citation standards
2. **Overconfidence in findings** by demonstrating confidence score assessment
3. **Inadequate research depth** by showing the difference between standard and deep research
4. **Unstructured responses** by modeling consistent output formats
5. **Missing context** by demonstrating how to incorporate relevant contextual information

## Evaluation & Maintenance — how outputs are graded, how the corpus is versioned, how MNEMOSYNE (the knowledge steward) keeps the surrounding knowledge base fresh

Outputs from Sage are evaluated based on accuracy, completeness, source quality, and adherence to the expected output structure. Evaluation metrics include:
- Confidence score accuracy (how well the assigned confidence reflects the actual reliability)
- Citation quality (relevance, recency, and tier appropriateness)
- Answer completeness (whether all aspects of the question are addressed)
- Source diversity (use of multiple sources rather than relying on a single one)

The corpus is versioned to track changes over time, with each version corresponding to specific pipeline iterations or improvements in research capabilities. Versioning helps maintain a record of how Sage's performance standards have evolved.

MNEMOSYNE, the knowledge steward system, keeps the surrounding knowledge base fresh by:
1. Identifying emerging research patterns or new source types that should be incorporated
2. Flagging outdated examples that no longer reflect current research standards
3. Suggesting new task types as the prospecting pipeline evolves
4. Monitoring changes in source reliability and updating tiering standards accordingly
5. Ensuring diversity in the corpus across different industries, company sizes, and research scenarios

## See Also — links to sibling training corpora (relative paths like training-data/scout.md) and the agents' overview docs

- training-data/scout.md - Scout training corpus for initial prospect identification
- training-data/analyzer.md - Analyzer training corpus for lead qualification
- training-data/messenger.md - Messenger training corpus for outreach personalization
- training-data/negotiator.md - Negotiator training corpus for deal structuring
- agents/overview.md - Complete overview of all 8 agents in the B2B prospecting pipeline
- knowledge/mnemossyne.md - Documentation of the knowledge steward system

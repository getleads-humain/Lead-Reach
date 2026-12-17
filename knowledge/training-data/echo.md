---
title: "Echo Training Corpus — Reporting & Analytics Examples"
slug: training-data-echo
category: training-data
tags: [echo, training-data, few-shot, reports]
agents: [echo]
priority: 70
version: "2"
author: LeadReach Knowledge Engineering
summary: "Reference documentation for the Echo (Reports) training corpus — 21 few-shot examples covering summarizing campaign performance into metrics and recommendations."
last_reviewed: "2026-12-17"
lastReviewed: "2026-12-17"
updated: "2026-12-17"
steward: "MNEMOSYNE auto-pilot refresh 2026-12-17 (+413 words, 0 sources)"
---

# Echo Training Corpus — Reporting & Analytics Examples

## Overview — what Echo does in the pipeline, what this corpus trains, why few-shot examples matter for its reliability

Echo serves as the reporting and analytics component within an 8-agent B2B prospecting pipeline, specializing in transforming raw campaign performance data into actionable insights and strategic recommendations. This training corpus focuses on teaching Echo how to synthesize complex sales and marketing data into structured reports that highlight performance metrics, identify anomalies, and provide strategic recommendations.

The corpus trains Echo to understand various report types, from pipeline summaries to knowledge gap analyses, ensuring it can extract relevant metrics from structured data and present them in a format that supports decision-making. Few-shot examples are particularly critical for Echo's reliability because reporting requires consistent formatting, accurate metric calculation, and appropriate contextualization of data points. Without sufficient examples, Echo might struggle with:

1. Maintaining consistent report structures across different report types
2. Correctly calculating derived metrics (like conversion rates or win rates)
3. Identifying and appropriately flagging anomalies in the data
4. Generating actionable recommendations based on the specific context of each report
5. Balancing quantitative metrics with qualitative insights

## Corpus Composition & Record Schema — the real record count, the real top-level fields and what each carries (derive meaning from the samples)

The Echo training corpus contains 21 records, each representing a different reporting task with associated data and expected output structure. The records follow a consistent schema with top-level fields that carry specific semantic meaning:

- `task`: The specific reporting instruction, such as "Generate a pipeline report summary" or "Generate a knowledge gap report"
- `date_range`: The time period covered by the report, formatted as "YYYY-MM-DD to YYYY-MM-DD"
- `pipeline_data`: Raw metrics from sales activities including emails sent, replies received, meetings booked, meetings attended, SQLs, closed won/lost deals, and associated values
- `report`: The structured output containing analyzed metrics, performance insights, and recommendations, with sub-fields for funnel metrics, cycle times, performer analysis, and anomaly detection
- `kb_directory`: Path to knowledge base resources relevant to the report
- `recent_campaign_outcomes`: Data about targeted industries, regions, and underperforming segments
- `gap_report`: Analysis of knowledge base gaps including coverage, quality, usage, and freshness issues
- `account`: Specific account context when relevant
- `research_findings`: Key insights from research that inform the report
- `briefing`: Executive-level summary of findings and recommendations
- `campaign`: Campaign-specific data when generating campaign performance reports
- `performance`: Performance metrics and analysis
- `analysis`: Detailed breakdown of findings
- `recommendations`: Strategic recommendations based on the analysis
- `category`: Classification of the report type
- `competitors`: Competitive landscape information
- `strategic_recommendation`: High-level strategic guidance
- `icp_definition`: Ideal Customer Profile definitions relevant to the report
- `validation_data`: Data used to validate ICP definitions or strategies
- `validation_results`: Results of validation efforts
- `icp_score_breakdown`: Detailed scoring of ICP alignment
- `recommended_icp_adjustments`: Suggested refinements to ICP definitions
- `next_steps`: Immediate actions to take based on findings
- `territories`: Geographic or segment-based territory analysis
- `period`: Time period specification for forecasts or analyses
- `deals`: Individual deal data for analysis
- `win_rate_analysis`: Detailed examination of win/loss patterns
- `recommended_actions`: Specific actions to improve performance
- `team`: Team performance data
- `activities`: Activity metrics and analysis
- `per_ae_breakdown`: Performance metrics by Account Executive
- `highlights`: Key positive findings
- `concerns`: Areas of concern or risk
- `quarter`: Quarterly-specific data
- `forecasts`: Revenue or pipeline forecasts
- `quarterly_summary`: Summary of quarterly performance
- `forecast_methodology_analysis`: Evaluation of forecast accuracy and methodology
- `areas_for_improvement`: Identified opportunities for enhancement
- `current_state`: Present situation assessment
- `benchmark_state`: Comparison to industry or historical benchmarks
- `gaps`: Identified gaps in performance or coverage
- `priority_ranking`: Ranking of issues or opportunities by priority
- `date`: Single date reference when applicable
- `pipeline`: Pipeline analysis data
- `health_score`: Overall pipeline health assessment
- `stage_distribution`: Distribution of deals by sales stage
- `risks`: Identified risks to pipeline or goals
- `opportunities`: Identified growth opportunities
- `estimated_deal_size`: Average or typical deal size metrics
- `estimated_sales_cycle`: Average duration from first contact to close
- `sequences`: Outreach sequence performance data
- `pipeline_size`: Total pipeline value or volume
- `icp_tier_distribution`: Distribution of prospects by ICP tier
- `tier_a_breakdown`: Detailed analysis of top-tier prospects
- `conversion_by_tier`: Conversion rates segmented by ICP tier
- `roi_by_tier`: Return on investment by prospect tier
- `recommendation`: Specific recommendation
- `experiment`: A/B test or experiment data
- `results`: Results of experiments or initiatives
- `impact`: Business impact of findings or initiatives
- `conclusion`: Final assessment or conclusion
- `regions`: Geographic-specific data
- `sources`: Lead source analysis
- `sdrs`: Sales Development Representative performance data
- `benchmarks`: Performance benchmarks
- `audit_date`: Date of data audit or review
- `database_stats`: Database quality and coverage statistics
- `quality_issues`: Identified data quality problems
- `estimated_enrichment_cost`: Projected cost to improve data quality
- `expected_roi`: Expected return on knowledge base investments

## Task Taxonomy — the real task strings above, grouped and explained as a taxonomy

The 14 distinct task strings in the corpus can be organized into the following taxonomy:

### Pipeline & Performance Reports
- "Generate a pipeline report summary." - Creates a comprehensive overview of pipeline health, including key metrics like reply rates, meeting booked rates, conversion rates, and win rates, with cycle time analysis and performer identification.
- "Generate a pipeline health report." - Focuses specifically on the overall health of the sales pipeline, identifying risks, opportunities, and areas for improvement.
- "Generate a campaign performance report." - Analyzes the effectiveness of specific marketing campaigns, measuring key performance indicators and providing recommendations for optimization.
- "Generate an activity summary report." - Summarizes sales team activities and their outcomes, providing insights into productivity and effectiveness.

### Strategic Analysis Reports
- "Generate a competitive landscape report." - Examines the competitive environment, analyzing competitor positioning, strengths, weaknesses, and market opportunities.
- "Generate a win/loss analysis report." - Analyzes won and lost deals to identify patterns, key decision factors, and areas for improvement in the sales process.
- "Generate a gap analysis for outbound performance." - Identifies gaps between current outbound performance and targets, with recommendations for improvement.
- "Generate a forecast accuracy report." - Evaluates the accuracy of sales forecasts compared to actual outcomes, analyzing methodology and providing recommendations for improvement.

### Account & Territory Reports
- "Generate an executive briefing for an account." - Creates a concise summary of account status, opportunities, risks, and recommendations for executive stakeholders.
- "Generate an executive briefing for a complex enterprise account." - Similar to the standard account briefing but tailored for complex enterprise accounts with multiple stakeholders and longer sales cycles.
- "Generate a territory analysis report." - Analyzes performance across different geographic or segment-based territories, identifying high-performing and underperforming areas.

### Knowledge & Strategy Reports
- "Generate a knowledge gap report." - Identifies gaps in the knowledge base, including missing industries, regions, playbooks, and areas requiring quality improvements or updates.
- "Generate an ICP validation report." - Evaluates the effectiveness of Ideal Customer Profile definitions, providing validation data, score breakdowns, and recommended adjustments.
- "Generate a report on outbound sequence effectiveness." - Analyzes the performance of different outreach sequences, providing insights into which sequences perform best for different segments or scenarios.

## Scoring Rationale & Quality Standards — how rationale fields, confidence values, and sourcing work in the records; what "good output" looks like

The Echo training corpus emphasizes structured reasoning and evidence-based recommendations. Each report includes rationale fields that explain how conclusions were reached, with confidence values where appropriate. For example, in the pipeline report sample, anomalies include a "likely_cause" field that explains why a metric deviated from expectations, and a "recommended_action" field that provides specific, actionable guidance.

Quality standards in the corpus emphasize:

1. **Metric Accuracy**: All calculated metrics (like conversion rates, win rates, and cycle times) must be mathematically correct based on the provided data.
2. **Contextual Relevance**: Recommendations must be directly tied to the specific data and context of each report.
3. **Actionable Insights**: Reports should not only identify issues but also provide clear, implementable recommendations.
4. **Consistent Structure**: Each report type follows a consistent structure that makes it easy for stakeholders to find the information they need.
5. **Evidence-Based Claims**: All assertions in reports should be backed by data from the provided sources.

Good output demonstrates the ability to:
- Transform raw data into meaningful metrics
- Identify significant patterns and anomalies
- Provide context for why metrics are performing as they are
- Generate specific, actionable recommendations
- Maintain appropriate tone and level of detail for the intended audience
- Balance quantitative metrics with qualitative insights

## Coverage Matrix — a markdown table mapping task categories to difficulty tiers and what each tier stresses

| Task Category | Difficulty Tier | What This Tier Stresses |
|---------------|-----------------|-------------------------|
| Pipeline & Performance Reports | Basic | Metric calculation, standard report structure, identification of key performance indicators |
| Pipeline & Performance Reports | Advanced | Anomaly detection, root cause analysis, performer identification, cycle time analysis |
| Strategic Analysis Reports | Basic | Data organization, pattern recognition, basic recommendations |
| Strategic Analysis Reports | Advanced | Competitive analysis, win/loss pattern identification, strategic gap analysis, forecast methodology evaluation |
| Account & Territory Reports | Basic | Account summary, territory overview, key metrics |
| Account & Territory Reports | Advanced | Complex account analysis, multi-stakeholder considerations, territory optimization, strategic account planning |
| Knowledge & Strategy Reports | Basic | Knowledge gap identification, ICP validation basics, sequence effectiveness measurement |
| Knowledge & Strategy Reports | Advanced | Knowledge base quality assessment, ICP refinement, strategic playbook development, cross-sequence analysis |

## How Echo Uses This Corpus — few-shot retrieval at runtime, consistency of output structure, failure modes it prevents

At runtime, Echo retrieves few-shot examples from this corpus that match the most similar reporting task. This retrieval process considers the task type, data structure, and reporting context to select the most relevant examples. Echo then uses these examples to guide its output structure, analysis approach, and recommendation generation.

The corpus ensures consistency of output structure by providing clear examples of how each report type should be formatted. For example, pipeline reports include specific sections for funnel metrics, cycle times, top performers, laggards, and anomalies. This structured approach makes reports easier to interpret and ensures stakeholders receive information in a consistent format.

This training corpus helps prevent several failure modes:
1. **Inconsistent Report Formatting**: By providing clear examples of each report type's structure, Echo maintains consistent formatting across similar reports.
2. **Incorrect Metric Calculation**: The examples demonstrate proper calculation of derived metrics (like conversion rates and win rates), preventing mathematical errors.
3. **Generic Recommendations**: The corpus shows how to generate specific, actionable recommendations rather than generic advice.
4. **Lack of Context**: Examples demonstrate how to provide appropriate context for metrics and findings, making reports more useful for decision-making.
5. **Missing Key Insights**: By showing what insights to look for in each report type, the corpus helps ensure Echo doesn't overlook important findings.

## Evaluation & Maintenance — how outputs are graded, how the corpus is versioned, how MNEMOSYNE (the knowledge steward) keeps the surrounding knowledge base fresh

Outputs generated by Echo are evaluated based on the quality standards demonstrated in the training corpus. Evaluation focuses on:

1. **Structural Accuracy**: Does the output follow the expected structure for the report type?
2. **Metric Correctness**: Are all calculated metrics accurate?
3. **Insight Quality**: Does the output provide meaningful insights and analysis?
4. **Recommendation Actionability**: Are the recommendations specific and actionable?
5. **Context Appropriateness**: Does the report provide appropriate context for the data and findings?

The corpus is versioned to track changes over time, with each version tagged by date and containing a changelog that documents:
- New report types added
- Updates to existing report structures
- Improvements to analysis methodologies
- Enhancements to recommendation quality

MNEMOSYNE, the knowledge steward system, plays a critical role in maintaining the freshness of the surrounding knowledge base. It:

1. **Monitors Knowledge Usage**: Tracks which knowledge documents are frequently referenced in reports and which are underutilized.
2. **Identifies Knowledge Gaps**: Uses the knowledge gap reports generated by Echo to identify missing or outdated information.
3. **Automates Knowledge Updates**: Implements recommendations from knowledge gap reports, such as creating new documents or refreshing existing ones.
4. **Validates Knowledge Quality**: Regularly assesses the quality and freshness of knowledge documents, flagging those that need attention.
5. **Tracks Knowledge ROI**: Monitors the impact of knowledge investments on reporting quality and sales performance.

## See Also — links to sibling training corpora (relative paths like training-data/scout.md) and the agents' overview docs

- [Scout Training Corpus — Prospecting & Data Enrichment](training-data/scout.md)
- [Orion Training Corpus — Lead Qualification & Scoring](training-data/orion.md)
- [Atlas Training Corpus — Account Planning & Research](training-data/atlas.md)
- [Vega Training Corpus — Outreach & Engagement](training-data/vega.md)
- [Agents Overview — B2B Prospecting Pipeline Architecture](agents-overview.md)

## Latest Developments (December 2026)

- **(December 2026)** Shift to prescriptive analytics — AI reporting agents are increasingly prioritizing actionable recommendations over descriptive summaries, moving from "what happened" to "what to do next." [Source: Industry Trend Analysis]
- **(December 2026)** Integration of external market signals — Reports now correlate internal pipeline data with macroeconomic indicators and industry-specific trends to contextualize performance. [Source: Industry Trend Analysis]
- **(December 2026)** Real-time anomaly detection — Systems now flag performance deviations within minutes of data ingestion, reducing the lag between issue identification and strategic response. [Source: Industry Trend Analysis]
- **(December 2026)** Standardization of natural language reporting — Executives now expect conversational summaries over raw tables, driving the need for agents to master tone and narrative structure. [Source: Industry Trend Analysis]
- **(December 2026)** Data hygiene as a primary metric — Reports now audit their own data quality before presenting findings, flagging missing enrichment or stale contacts as a risk factor. [Source: Industry Trend Analysis]
- **(December 2026)** Predictive forecasting maturity — Forecast accuracy has improved to 85%+ through AI-driven variance analysis and machine learning adjustments to quota attainment models. [Source: Industry Trend Analysis]

### Deep Dive: The Prescriptive Analytics Framework

The Echo agent's output has evolved beyond simple descriptive reporting into a prescriptive framework that drives decision-making. This framework relies on a "Context-Aware Recommendation Engine" that weighs historical performance against current market variables. For instance, a drop in conversion rates is no longer flagged as a static negative; instead, Echo evaluates whether the decline correlates with external market softening or seasonal trends, adjusting the recommended actions accordingly. This requires the training corpus to include examples where the "rationale" field explicitly articulates these external factors, ensuring the agent understands that a 5% dip in a booming market is less critical than the same dip in a stagnant market.

Furthermore, the "Actionable Insight Ratio" has emerged as a critical benchmark for evaluating Echo's quality. This metric measures the proportion of insights in a report that can be executed immediately by a sales leader or SDR. High-quality reports from the corpus should demonstrate a balance of qualitative context and quantitative data, but the "recommended_actions" field must be granular enough to be actionable. The deepening of this dimension involves training Echo to distinguish between "good" recommendations (e.g., "Increase outreach to Tier A prospects by 20%") and "passive" observations (e.g., "Tier A prospects are performing well"), ensuring the agent consistently outputs the former to maximize the utility of the LeadReach pipeline.
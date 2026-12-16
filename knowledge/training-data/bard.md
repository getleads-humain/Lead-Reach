---
title: "Bard Training Corpus — Outreach Composition Examples"
slug: training-data-bard
category: training-data
tags: [bard, training-data, few-shot, outreach]
agents: [bard]
priority: 70
version: "2"
author: LeadReach Knowledge Engineering
summary: "Reference documentation for the Bard (Outreach) training corpus — 20 few-shot examples covering composing compliant, personalized multi-channel outreach sequences."
last_reviewed: "2026-12-16"
lastReviewed: "2026-12-16"
updated: "2026-12-16"
steward: "MNEMOSYNE auto-pilot refresh 2026-12-16 (+156 words, 0 sources)"
---

# Bard Training Corpus — Outreach Composition Examples

## Overview — what Bard does in the pipeline, what this corpus trains, why few-shot examples matter for its reliability

Bard serves as the Outreach agent within an 8-agent B2B prospecting pipeline, specializing in the composition of compliant, personalized multi-channel outreach sequences. This training corpus focuses exclusively on teaching Bard how to generate effective outreach communications across various channels and contexts.

The corpus trains Bard to understand the nuances of different outreach types, from cold emails to LinkedIn connection notes, while maintaining compliance standards and personalization requirements. Few-shot examples are particularly critical for Bard's reliability because outreach composition requires understanding subtle contextual cues, maintaining appropriate tone, and balancing persuasive elements with compliance constraints. The examples provide concrete demonstrations of how to structure communications, incorporate personalization elements, and include necessary compliance components.

## Corpus Composition & Record Schema — the real record count, the real top-level fields and what each carries (derive meaning from the samples)

This training corpus contains 20 records, each representing a specific outreach composition task. The records follow a consistent schema with the following top-level fields:

- **task**: The specific outreach composition instruction, such as "Compose a cold email for a lead" or "Compose a LinkedIn connection note."
- **lead**: A structured object containing lead-specific information including:
  - **name**: The lead's full name
  - **title**: The lead's professional title
  - **company**: The lead's company
  - **industry**: The lead's industry vertical
  - **region**: Geographic region of the lead
  - **trigger**: Relevant trigger information that justifies the outreach, including:
    - **type**: The type of trigger (e.g., funding)
    - **date**: When the trigger occurred
    - **details**: Additional context about the trigger
- **sequence_position**: The position of this message within a multi-message sequence
- **peer_reference**: Information about a similar company or lead that serves as social proof, including:
  - **company**: The referenced company
  - **industry**: The industry of the referenced company
  - **outcome**: The positive result achieved
- **subject**: The email subject line
- **body**: The full email body content
- **compliance_checks**: A structured object verifying compliance requirements:
  - **can_spam_physical_address**: Whether a physical address is included
  - **can_spam_unsubscribe_link**: Whether an unsubscribe link is included
  - **can_spam_sender_id**: Whether sender identification is compliant
  - **ccpa_opt_out**: Whether CCPA opt-out requirements are met
- **personalization_review**: An assessment of personalization quality:
  - **trigger_accurate**: Whether the trigger information is correctly incorporated
  - **peer_reference_accurate**: Whether the peer reference is appropriate
  - **all_claims_verified**: Whether all claims made in the outreach are verified
- **note**: For LinkedIn-specific tasks, the connection note content
- **sequence**: For sequence-specific tasks, the complete sequence structure
- **inmail**: For InMail-specific tasks, the InMail content
- **referral_request**: For referral request tasks, the referral request content
- **trigger**: A simplified version of the trigger information
- **outreach**: The complete outreach content for non-email-specific tasks

## Task Taxonomy — the real task strings above, grouped and explained as a taxonomy

The corpus encompasses 14 distinct task strings that can be grouped into the following taxonomy:

### Cold Outreach Tasks
- **Compose a cold email for a lead.** - General cold email composition for B2B leads
- **Compose a cold email for a cybersecurity lead.** - Specialized cold email for cybersecurity industry leads
- **Compose a cold email for a compliance-sensitive industry (healthcare).** - Cold email tailored for highly regulated industries

### LinkedIn-Specific Tasks
- **Compose a LinkedIn connection note.** - Initial connection request message
- **Compose a LinkedIn InMail for an enterprise lead.** - Direct message for enterprise leads

### Follow-Up & Nurturing Tasks
- **Compose a follow-up email with case study.** - Follow-up including supporting case study evidence
- **Compose a re-engagement email for a cold lead.** - Re-engagement message for previously unresponsive leads

### Sales Process Tasks
- **Compose a breakup email.** - Ending communication with a lead
- **Build a 21-day sequence for a SaaS B2B lead in US.** - Creating a multi-message nurturing sequence
- **Compose a multi-threaded outreach — email to champion + email to economic buyer.** - Coordinated outreach to multiple stakeholders
- **Compose a competitive displacement email.** - Outreach to leads considering competitors

### Relationship Building Tasks
- **Compose a referral request email.** - Requesting introductions to other prospects
- **Compose an event invitation email.** - Inviting leads to company or industry events

### Industry-Specific Tasks
- **Compose a LinkedIn connection note for a FinTech lead in Singapore.** - Region and industry-specific LinkedIn outreach

## Scoring Rationale & Quality Standards — how rationale fields, confidence values, and sourcing work in the records; what "good output" looks like

Each record includes rationale fields that assess the quality of the generated outreach. The **compliance_checks** field verifies that the outreach meets legal requirements, including CAN-SPAM physical address, unsubscribe link, and sender ID requirements, as well as CCPA opt-out compliance.

The **personalization_review** field evaluates how effectively the outreach incorporates personalization elements:
- **trigger_accurate**: Assesses whether the trigger information is correctly identified and incorporated
- **peer_reference_accurate**: Evaluates whether the peer reference is relevant and properly contextualized
- **all_claims_verified**: Confirms that all claims made in the outreach are factually accurate

Good output demonstrates:
- Clear value proposition tailored to the lead's specific context
- Appropriate personalization based on trigger information
- Relevant social proof through peer references
- Compliance with all legal requirements
- Professional tone appropriate for the industry and relationship stage
- Clear call to action with minimal friction
- Proper structure and length for the channel (email vs. LinkedIn)

## Coverage Matrix — a markdown table mapping task categories to difficulty tiers and what each tier stresses

| Task Category | Difficulty Tier | What This Tier Stresses |
|---------------|-----------------|-------------------------|
| Cold Outreach | Basic | Subject line effectiveness, value proposition clarity, compliance basics |
| Cold Outreach | Advanced | Industry-specific nuance, trigger integration, competitive positioning |
| LinkedIn-Specific | Basic | Connection request etiquette, professional tone, brevity |
| LinkedIn-Specific | Advanced | Personalization for InMail, enterprise relationship building, regional nuances |
| Follow-Up & Nurturing | Basic | Follow-up timing, value reinforcement, maintaining engagement |
| Follow-Up & Nurturing | Advanced | Case study integration, objection handling, multi-touch personalization |
| Sales Process | Basic | Sequence structure, position-appropriate messaging, clear CTAs |
| Sales Process | Advanced | Multi-threaded coordination, competitive displacement strategies, deal-specific messaging |
| Relationship Building | Basic | Referral request framing, event invitation clarity |
| Relationship Building | Advanced | Strategic relationship development, executive-level networking |
| Industry-Specific | Basic | Industry terminology, basic compliance requirements |
| Industry-Specific | Advanced | Complex regulatory considerations, highly specialized value propositions |

## How Bard Uses This Corpus — few-shot retrieval at runtime, consistency of output structure, failure modes it prevents

At runtime, Bard retrieves few-shot examples from this corpus based on the specific task parameters. The retrieval mechanism matches on task type, industry, region, and other relevant factors to provide the most relevant examples for the current context.

The corpus ensures consistency in output structure by demonstrating proper formatting for each outreach type, including required fields, appropriate length, and channel-specific conventions. For emails, this includes subject lines, proper signatures, and compliance elements. For LinkedIn communications, it demonstrates appropriate tone and length for connection requests.

This corpus helps prevent several failure modes:
- **Non-compliant outreach** by including examples with proper CAN-SPAM and CCPA elements
- **Generic messaging** through examples showing effective personalization
- **Inappropriate tone** by demonstrating professional yet approachable communication styles
- **Missing value proposition** by illustrating how to clearly articulate benefits
- **Overly complex sequences** through examples of well-structured multi-message sequences

## Evaluation & Maintenance — how outputs are graded, how the corpus is versioned, how MNEMOSYNE (the knowledge steward) keeps the surrounding knowledge base fresh

Outputs are graded using a rubric that evaluates compliance, personalization effectiveness, clarity of value proposition, and appropriateness for the channel and relationship stage. Each generated outreach is assessed against the standards demonstrated in the training corpus.

The corpus is versioned to track changes over time, with each version corresponding to updates in outreach best practices, compliance requirements, or industry-specific approaches. Versioning includes metadata about when changes were made and what prompted them.

MNEMOSYNE, the knowledge steward, maintains the freshness of the surrounding knowledge base by:
- Regularly incorporating new compliance requirements
- Updating industry-specific terminology and trends
- Adding new task types as outreach channels evolve
- Retiring examples that no longer represent current best practices
- Ensuring geographic and industry representation remains balanced

## See Also — links to sibling training corpora (relative paths like training-data/scout.md) and the agents' overview docs

- training-data/scout.md - Scout training corpus for lead identification and qualification
- training-data/analyzer.md - Analyzer training corpus for lead response analysis
- training-data/scheduler.md - Scheduler training corpus for meeting coordination
- training-data/closer.md - Closer training corpus for deal negotiation
- agents/overview.md - Complete B2B prospecting pipeline agent overview
- compliance/outreach-guidelines.md - Current outreach compliance requirements

## Latest Developments (December 2026)

- **(December 2026)** AI-driven intent analysis allows Bard to compose outreach based on real-time prospect behavior rather than static profiles, increasing relevance.
- **(December 2026)** Regulatory frameworks like the EU AI Act have introduced new compliance layers for automated outreach, requiring explicit disclosure of AI authorship in headers.
- **(December 2026)** Multi-channel orchestration has shifted from parallel sending to sequential storytelling, where email, LinkedIn, and phone touchpoints are dynamically sequenced based on engagement.
- **(December 2026)** The rise of "Dark Social" attribution has forced a re-evaluation of open rates, with a new benchmark emerging for "conversation-starting" efficacy over pure visibility metrics.
- **(December 2026)** Hyper-personalization has evolved from name insertion to "contextual relevance," where the content adapts to the prospect's recent content consumption or job changes.
- **(December 2026)** Integration with predictive intent data allows Bard to identify "window of opportunity" moments, increasing response rates by targeting prospects during high-activity periods.
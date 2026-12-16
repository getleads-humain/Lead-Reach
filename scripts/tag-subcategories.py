#!/usr/bin/env python3
"""Tag pass: assign every knowledge file to its dedicated sub-category.

Adds sub-category tags to files that currently match NO sub-category in their
category (matching = tag/title/path contains the sub-category name, exactly
like the Knowledge Base Admin UI filter). Also fixes near-miss files whose
existing content clearly belongs to a sub-category but whose literals don't
match (e.g. slack-teams-integration.md -> 'Slack/Teams').

Only the `tags:` frontmatter line is modified — content is untouched.
"""
import re
import sys

# file path (relative to knowledge/) -> sub-category tag(s) to add
MAPPING = {
    # ── industry ──────────────────────────────────────────────────────
    'industries/agriculture-food-trade.md': ['Agriculture & AgTech'],
    'industries/agtech.md': ['Agriculture & AgTech'],
    'industries/ai-infrastructure.md': ['AI/ML'],
    'industries/automotive.md': ['Automotive & Mobility'],
    'industries/biotech.md': ['Biotech & Life Sciences'],
    'industries/construction.md': ['Construction & Real Estate'],
    'industries/gaming.md': ['Gaming & Media'],
    'industries/healthcare-life-sciences.md': ['Healthtech', 'Biotech & Life Sciences'],
    'industries/hospitality-travel.md': ['Hospitality & Travel'],
    'industries/hrtech.md': ['HR Tech'],
    'industries/logistics-supply-chain.md': ['Logistics & Supply Chain'],
    'industries/logistics.md': ['Logistics & Supply Chain'],
    'industries/martech.md': ['MarTech'],
    'industries/media-entertainment.md': ['Gaming & Media'],
    'industries/media.md': ['Gaming & Media'],
    'industries/proptech.md': ['Construction & Real Estate'],
    'industries/real-estate-construction.md': ['Construction & Real Estate'],
    'industries/real-estate.md': ['Construction & Real Estate'],
    'industries/travel.md': ['Hospitality & Travel'],
    # ── region ────────────────────────────────────────────────────────
    'regions/australia.md': ['APAC'],
    'regions/brazil.md': ['LATAM'],
    'regions/canada.md': ['North America'],
    'regions/colombia.md': ['LATAM'],
    'regions/eu-gdpr.md': ['Europe & GDPR'],
    'regions/european-union.md': ['Europe & GDPR'],
    'regions/indonesia.md': ['APAC'],
    'regions/israel.md': ['MENA'],
    'regions/mexico.md': ['LATAM'],
    'regions/new-zealand.md': ['APAC'],
    'regions/philippines.md': ['APAC'],
    'regions/taiwan.md': ['APAC'],
    'regions/uk.md': ['Europe & GDPR'],
    'regions/united-kingdom.md': ['Europe & GDPR'],
    'regions/united-states.md': ['North America'],
    'regions/us.md': ['North America'],
    # ── playbook ──────────────────────────────────────────────────────
    'playbooks/churn-recovery.md': ['Renewal'],
    'playbooks/community-led-growth.md': ['Inbound'],
    'playbooks/downsell-retention.md': ['Renewal'],
    'playbooks/executive-engagement.md': ['Deal Execution'],
    'playbooks/find-suppliers-in-country.md': ['ICP & Research'],
    'playbooks/icp-discovery.md': ['ICP & Research'],
    'playbooks/multi-threaded-selling.md': ['Deal Execution'],
    'playbooks/pricing-negotiation.md': ['Pricing & Negotiation'],
    'playbooks/procurement-playbook.md': ['Pricing & Negotiation'],
    'playbooks/product-led-growth.md': ['Inbound'],
    'playbooks/referral-program.md': ['Partner'],
    'playbooks/research-specific-company.md': ['ICP & Research'],
    'playbooks/sales-assisted-conversion.md': ['Inbound'],
    'playbooks/security-review-playbook.md': ['Deal Execution'],
    'playbooks/technical-proof-of-concept.md': ['Deal Execution'],
    # ── domain ────────────────────────────────────────────────────────
    'domain/account-based-marketing-methodology.md': ['Account-Based Marketing'],
    'domain/account-intelligence.md': ['Account-Based Marketing'],
    'domain/buyer-persona-development.md': ['ICP Design'],
    'domain/conversational-intelligence.md': ['Outreach'],
    'domain/customer-success-methodology.md': ['Customer Success'],
    'domain/deal-velocity-optimization.md': ['Pipeline Mgmt'],
    'domain/email-deliverability-domain.md': ['Outreach'],
    'domain/market-entry-strategy.md': ['Market Strategy'],
    'domain/pipeline-management-methodology.md': ['Pipeline Mgmt'],
    'domain/revenue-intelligence.md': ['Revenue Ops'],
    'domain/revenue-operations-framework.md': ['Revenue Ops'],
    'domain/sales-enablement-framework.md': ['Sales Enablement'],
    'domain/sales-operations-excellence.md': ['Revenue Ops'],
    'domain/sales-psychology-behavioral-economics.md': ['Sales Psychology'],
    # ── methodology ──────────────────────────────────────────────────
    'methodologies/forecasting-accuracy-methodology.md': ['Forecasting'],
    'methodologies/lead-scoring-deep-dive.md': ['Lead Scoring'],
    'methodologies/objection-handling-framework.md': ['Objection Handling'],
    'methodologies/prospecting-research-methodology.md': ['Prospecting & Research'],
    'methodologies/sales-playbook-design.md': ['Playbook Design'],
    'methodologies/snap-selling-methodology.md': ['SNAP Selling'],
    'methodologies/territory-planning-methodology.md': ['Territory Planning'],
    # ── agent ─────────────────────────────────────────────────────────
    'agents/mnemosyne.md': ['MNEMOSYNE'],
    # ── integration ───────────────────────────────────────────────────
    'integrations/api-reference.md': ['API'],
    'integrations/apollo-zoominfo-integration.md': ['Data Providers'],
    'integrations/data-provider-integration.md': ['Data Providers'],
    'integrations/slack-teams-integration.md': ['Slack/Teams'],
    'integrations/webhook-automation-integration.md': ['Webhooks'],
    'integrations/zapier-automation.md': ['Webhooks'],
    # ── compliance ────────────────────────────────────────────────────
    'compliance/ai-regulations-ethics.md': ['AI Ethics'],
    'compliance/can-spam-cas-law.md': ['CAN-SPAM/CASL'],
    'compliance/industry-specific-regulations.md': ['Industry Regulations'],
    'compliance/soc2-iso27001.md': ['SOC2/ISO27001'],
    # ── case-study ────────────────────────────────────────────────────
    'case-studies/ecommerce-dtc-growth.md': ['E-commerce'],
    'case-studies/edtech-university-selling.md': ['Education'],
    # ── product ──────────────────────────────────────────────────────
    'product/ai-agent-orchestration.md': ['Agent Pipeline'],
    'product/lead-scoring-engine.md': ['Analytics'],
    'product/onboarding-quickstart.md': ['Platform'],
    'product/outreach-automation.md': ['Agent Pipeline'],
    'product/release-notes.md': ['Platform'],
    # ── template ──────────────────────────────────────────────────────
    'templates/email-sequence-templates.md': ['Email Sequences'],
    'templates/outreach-cadence-templates.md': ['Cadences'],
    'templates/report-templates.md': ['Reports'],
    'templates/roi-calculator-templates.md': ['ROI Calculators'],
    # ── dataset ──────────────────────────────────────────────────────
    'datasets/firmographic-data-standards.md': ['Firmographics'],
    'datasets/industry-classification-codes.md': ['Industry Codes'],
    'datasets/intent-signal-taxonomy.md': ['Intent Signals'],
    'datasets/technographic-signals.md': ['Technographics'],
    # ── technology ───────────────────────────────────────────────────
    'technologies/analytics-bi-tools.md': ['Analytics/BI'],
    # ── buyer-intel ──────────────────────────────────────────────────
    'buyer-intel/buyer-persona-frameworks.md': ['Personas'],
    'buyer-intel/buying-committee-dynamics.md': ['Buying Committees'],
    'buyer-intel/c-suite-buyer-profiles.md': ['C-Suite Profiles'],
    'buyer-intel/champion-enablement-guide.md': ['Champions'],
    'buyer-intel/stakeholder-mapping-methodology.md': ['Stakeholders'],
    'buyer-intel/vp-director-buyer-profiles.md': ['VP/Director Profiles'],
}

def add_tags(path, new_tags):
    raw = open(path, encoding='utf-8').read()
    m = re.search(r'^tags:\s*\[(.*?)\]\s*$', raw, re.MULTILINE)
    if not m:
        print(f'  SKIP (no tags line): {path}')
        return False
    existing = [t.strip() for t in m.group(1).split(',') if t.strip()]
    merged = existing + [t for t in new_tags if t not in existing]
    # Keep tag style: kebab-lower for original tags, but sub-category tags keep
    # their display form so UI matching works; quote tags containing special chars.
    rendered = ', '.join(f'"{t}"' if ('&' in t or '/' in t) else t for t in merged)
    updated = raw[:m.start()] + f'tags: [{rendered}]' + raw[m.end():]
    open(path, 'w', encoding='utf-8').write(updated)
    return True

def main():
    ok = fail = 0
    for rel, tags in MAPPING.items():
        path = f'knowledge/{rel}'
        try:
            if add_tags(path, tags):
                ok += 1
        except FileNotFoundError:
            print(f'  MISSING: {rel}')
            fail += 1
    print(f'tagged: {ok} files, missing: {fail}')

if __name__ == '__main__':
    main()

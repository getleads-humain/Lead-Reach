#!/usr/bin/env python3
"""Analyze sub-category coverage in the knowledge base, replicating the UI
matching logic from src/app/knowledge/page.tsx (tags include OR title include
OR path include kebab-cased sub-category)."""
import json
import os
import re
import sys

KB = 'knowledge'

CATEGORY_META = {
    'industry': ['SaaS', 'Fintech', 'Healthtech', 'E-commerce', 'Manufacturing', 'Dev Tools', 'Cybersecurity', 'AI/ML', 'Legal', 'Education', 'Energy', 'Government', 'Nonprofit', 'Insurance', 'Telecom', 'Agriculture & AgTech', 'Automotive & Mobility', 'Biotech & Life Sciences', 'Construction & Real Estate', 'Gaming & Media', 'Hospitality & Travel', 'HR Tech', 'Logistics & Supply Chain', 'MarTech'],
    'region': ['North America', 'Europe & GDPR', 'APAC', 'LATAM', 'MENA', 'Africa', 'Nordics', 'DACH'],
    'playbook': ['Outbound', 'Inbound', 'Expansion', 'Competitive', 'Events', 'Partner', 'Renewal', 'ICP & Research', 'Deal Execution', 'Pricing & Negotiation'],
    'domain': ['Lead Generation', 'Data Enrichment', 'ICP Design', 'Qualification', 'Outreach', 'Pipeline Mgmt', 'Revenue Ops', 'Competitive Intel', 'Social Selling', 'Account-Based Marketing', 'Customer Success', 'Market Strategy', 'Sales Enablement', 'Sales Psychology'],
    'methodology': ['MEDDIC/MEDDPICC', 'Challenger Sale', 'SPIN Selling', 'Sandler', 'Value Selling', 'Consultative', 'Inbound', 'SNAP Selling', 'Forecasting', 'Lead Scoring', 'Objection Handling', 'Prospecting & Research', 'Playbook Design', 'Territory Planning'],
    'agent': ['Atlas', 'Scout', 'Forge', 'Sage', 'Judge', 'Bard', 'Flow', 'Echo', 'MNEMOSYNE'],
    'integration': ['CRM', 'Email', 'Calendar', 'Data Providers', 'Webhooks', 'Salesforce', 'HubSpot', 'Slack/Teams', 'API'],
    'compliance': ['GDPR', 'CCPA/CPRA', 'CAN-SPAM/CASL', 'AI Ethics', 'SOC2/ISO27001', 'Export Controls', 'Industry Regulations'],
    'case-study': ['SaaS', 'Fintech', 'E-commerce', 'Healthtech', 'Manufacturing', 'Enterprise', 'Education'],
    'product': ['Platform', 'Agent Pipeline', 'Security', 'Pricing', 'API', 'Analytics'],
    'template': ['Prompts', 'Email Sequences', 'ICP Scoring', 'Cadences', 'Qualification', 'Objections', 'ROI Calculators', 'Discovery', 'Reports'],
    'dataset': ['Few-Shot', 'Contact Attributes', 'Industry Codes', 'Technographics', 'Intent Signals', 'KPI Benchmarks', 'Firmographics'],
    'training-data': ['Atlas', 'Scout', 'Forge', 'Sage', 'Judge', 'Bard', 'Flow', 'Echo'],
    'kpi': ['Pipeline', 'Revenue', 'Activity', 'Efficiency', 'Customer', 'Marketing', 'Enablement', 'Data Quality', 'Outreach', 'SDR', 'Forecasting', 'Expansion'],
    'competitive-intel': ['ZoomInfo', 'Apollo', 'Lusha', 'Outreach', 'Salesloft', 'Gong', '6sense', 'Clearbit', 'Demandbase', 'Hunter'],
    'technology': ['CRM', 'Sales Engagement', 'Data Providers', 'Marketing Automation', 'Revenue Intel', 'AI/ML', 'Email Infra', 'Analytics/BI', 'Communication', 'Security'],
    'buyer-intel': ['C-Suite Profiles', 'VP/Director Profiles', 'Champions', 'Buying Committees', 'Personas', 'Procurement', 'Buying Signals', 'Stakeholders'],
    'vertical-playbook': ['SaaS', 'Fintech', 'Healthtech', 'E-commerce', 'Manufacturing', 'Government', 'Education', 'Nonprofit'],
    'sales-ops': ['Territory Planning', 'Compensation', 'Process Optimization', 'Data Governance', 'Tech Stack', 'RevOps', 'Forecasting', 'Analytics'],
}

def derive_category(rel):
    d = rel.split('/')[0]
    return {'industries': 'industry', 'regions': 'region', 'playbooks': 'playbook',
            'domain': 'domain', 'methodologies': 'methodology', 'agents': 'agent',
            'tools': 'tool', 'integrations': 'integration', 'compliance': 'compliance',
            'datasets': 'dataset', 'templates': 'template', 'training-data': 'training-data',
            'case-studies': 'case-study', 'product': 'product', 'kpis': 'kpi',
            'competitive-intel': 'competitive-intel', 'technologies': 'technology',
            'buyer-intel': 'buyer-intel', 'vertical-playbooks': 'vertical-playbook',
            'sales-ops': 'sales-ops', 'gap-reports': 'gap-report', '_reports': 'other'}.get(d, d)

def parse_frontmatter(raw):
    m = {}
    if not raw.startswith('---'):
        return m
    end = raw.find('\n---', 3)
    if end == -1:
        return m
    for line in raw[4:end].split('\n'):
        mm = re.match(r'^([A-Za-z_][\w-]*):\s*(.*)$', line)
        if mm:
            m[mm.group(1)] = mm.group(2).strip().strip('"').strip("'")
    return m

def parse_tags(raw, full_fm_text):
    """Handle both inline [a, b] and YAML block-list (tags:\n  - a) styles."""
    m = re.search(r'^tags:\s*\[(.*?)\]\s*$', full_fm_text, re.MULTILINE)
    if m:
        return [t.strip().strip('"').strip("'") for t in m.group(1).split(',') if t.strip()]
    m = re.search(r'^tags:\s*\n((?:\s+-\s+.*\n?)+)', full_fm_text, re.MULTILINE)
    if m:
        return [t.strip().strip('"').strip("'") for t in re.findall(r'-\s+(.+)', m.group(1))]
    return []

def file_matches_sub(f, sub):
    """Replicates page.tsx: tags include OR title include OR path include kebab."""
    s = sub.lower()
    kebab = re.sub(r'\s+', '-', s)
    if any(s in t.lower() for t in f['tags']):
        return True
    if s in f['title'].lower():
        return True
    if kebab in f['path'].lower():
        return True
    return False

def main():
    files = []
    for root, _, fnames in os.walk(KB):
        for fn in fnames:
            if not fn.endswith('.md'):
                continue
            rel = os.path.relpath(os.path.join(root, fn), KB)
            raw = open(os.path.join(root, fn), encoding='utf-8').read()
            fm = parse_frontmatter(raw)
            files.append({
                'path': rel,
                'category': derive_category(rel),
                'title': fm.get('title', fn),
                'tags': parse_tags(fm.get('tags', ''), raw),
            })

    report = {'empty': [], 'counts': {}, 'unclassified': {}}
    total_empty = 0
    for cat, subs in CATEGORY_META.items():
        cat_files = [f for f in files if f['category'] == cat]
        counts = {}
        empty = []
        for sub in subs:
            matched = [f['path'] for f in cat_files if file_matches_sub(f, sub)]
            counts[sub] = len(matched)
            if not matched:
                empty.append(sub)
        total_empty += len(empty)
        unclassified = [f['path'] for f in cat_files if not any(file_matches_sub(f, sub) for sub in subs)]
        report['counts'][cat] = counts
        if empty:
            report['empty'].append((cat, empty))
        if unclassified:
            report['unclassified'][cat] = unclassified

    print(f'TOTAL EMPTY SUB-CATEGORIES: {total_empty}')
    print()
    for cat, subs in report['empty']:
        print(f'  {cat}: {", ".join(subs)}')
    print()
    print('PER-CATEGORY COUNTS (0 = empty):')
    for cat, counts in report['counts'].items():
        zeros = {s: c for s, c in counts.items() if c == 0}
        total = sum(counts.values())
        print(f'  {cat}: files={len([f for f in files if f["category"] == cat])}, matched-sum={total}' + (f', EMPTY: {zeros}' if zeros else ' — all filled'))
    print()
    print('UNCLASSIFIED FILES (match no sub-category):')
    for cat, paths in report['unclassified'].items():
        print(f'  {cat} ({len(paths)}):')
        for p in sorted(paths):
            print(f'    {p}')
    json.dump({'files': files}, open('/tmp/kb-files.json', 'w'))

if __name__ == '__main__':
    main()

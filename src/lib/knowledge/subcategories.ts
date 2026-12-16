/**
 * Sub-Category Manifest — the single source of truth
 * ==================================================
 * Every knowledge category's sub-category taxonomy. Used by:
 *   - the Knowledge Base Admin UI (src/app/knowledge/page.tsx filters)
 *   - the MNEMOSYNE steward engine (sub-category gap detection + auto-authoring)
 *
 * A document belongs to a sub-category when (matching rules, mirrored in
 * page.tsx and the steward's gap scanner): any tag contains the sub-category
 * name (case-insensitive), OR the title contains it, OR the file path
 * contains its kebab-cased form.
 */

export const SUBCATEGORY_MANIFEST: Record<string, string[]> = {
  industry: ['SaaS', 'Fintech', 'Healthtech', 'E-commerce', 'Manufacturing', 'Dev Tools', 'Cybersecurity', 'AI/ML', 'Legal', 'Education', 'Energy', 'Government', 'Nonprofit', 'Insurance', 'Telecom', 'Agriculture & AgTech', 'Automotive & Mobility', 'Biotech & Life Sciences', 'Construction & Real Estate', 'Gaming & Media', 'Hospitality & Travel', 'HR Tech', 'Logistics & Supply Chain', 'MarTech'],
  region: ['North America', 'Europe & GDPR', 'APAC', 'LATAM', 'MENA', 'Africa', 'Nordics', 'DACH'],
  playbook: ['Outbound', 'Inbound', 'Expansion', 'Competitive', 'Events', 'Partner', 'Renewal', 'ICP & Research', 'Deal Execution', 'Pricing & Negotiation'],
  domain: ['Lead Generation', 'Data Enrichment', 'ICP Design', 'Qualification', 'Outreach', 'Pipeline Mgmt', 'Revenue Ops', 'Competitive Intel', 'Social Selling', 'Account-Based Marketing', 'Customer Success', 'Market Strategy', 'Sales Enablement', 'Sales Psychology'],
  methodology: ['MEDDIC/MEDDPICC', 'Challenger Sale', 'SPIN Selling', 'Sandler', 'Value Selling', 'Consultative', 'Inbound', 'SNAP Selling', 'Forecasting', 'Lead Scoring', 'Objection Handling', 'Prospecting & Research', 'Playbook Design', 'Territory Planning'],
  agent: ['Atlas', 'Scout', 'Forge', 'Sage', 'Judge', 'Bard', 'Flow', 'Echo', 'MNEMOSYNE'],
  integration: ['CRM', 'Email', 'Calendar', 'Data Providers', 'Webhooks', 'Salesforce', 'HubSpot', 'Slack/Teams', 'API'],
  compliance: ['GDPR', 'CCPA/CPRA', 'CAN-SPAM/CASL', 'AI Ethics', 'SOC2/ISO27001', 'Export Controls', 'Industry Regulations'],
  'case-study': ['SaaS', 'Fintech', 'E-commerce', 'Healthtech', 'Manufacturing', 'Enterprise', 'Education'],
  product: ['Platform', 'Agent Pipeline', 'Security', 'Pricing', 'API', 'Analytics'],
  template: ['Prompts', 'Email Sequences', 'ICP Scoring', 'Cadences', 'Qualification', 'Objections', 'ROI Calculators', 'Discovery', 'Reports'],
  dataset: ['Few-Shot', 'Contact Attributes', 'Industry Codes', 'Technographics', 'Intent Signals', 'KPI Benchmarks', 'Firmographics'],
  'training-data': ['Atlas', 'Scout', 'Forge', 'Sage', 'Judge', 'Bard', 'Flow', 'Echo'],
  kpi: ['Pipeline', 'Revenue', 'Activity', 'Efficiency', 'Customer', 'Marketing', 'Enablement', 'Data Quality', 'Outreach', 'SDR', 'Forecasting', 'Expansion'],
  'competitive-intel': ['ZoomInfo', 'Apollo', 'Lusha', 'Outreach', 'Salesloft', 'Gong', '6sense', 'Clearbit', 'Demandbase', 'Hunter'],
  technology: ['CRM', 'Sales Engagement', 'Data Providers', 'Marketing Automation', 'Revenue Intel', 'AI/ML', 'Email Infra', 'Analytics/BI', 'Communication', 'Security'],
  'buyer-intel': ['C-Suite Profiles', 'VP/Director Profiles', 'Champions', 'Buying Committees', 'Personas', 'Procurement', 'Buying Signals', 'Stakeholders'],
  'vertical-playbook': ['SaaS', 'Fintech', 'Healthtech', 'E-commerce', 'Manufacturing', 'Government', 'Education', 'Nonprofit'],
  'sales-ops': ['Territory Planning', 'Compensation', 'Process Optimization', 'Data Governance', 'Tech Stack', 'RevOps', 'Forecasting', 'Analytics'],
};

/** The directory each category's documents live in (for gap authoring). */
export const CATEGORY_DIRS: Record<string, string> = {
  industry: 'industries',
  region: 'regions',
  playbook: 'playbooks',
  domain: 'domain',
  methodology: 'methodologies',
  agent: 'agents',
  integration: 'integrations',
  compliance: 'compliance',
  'case-study': 'case-studies',
  product: 'product',
  template: 'templates',
  dataset: 'datasets',
  'training-data': 'training-data',
  kpi: 'kpis',
  'competitive-intel': 'competitive-intel',
  technology: 'technologies',
  'buyer-intel': 'buyer-intel',
  'vertical-playbook': 'vertical-playbooks',
  'sales-ops': 'sales-ops',
};

/** Whether a file (tags / title / path) belongs to the given sub-category. */
export function fileMatchesSubCategory(
  subCategory: string,
  file: { tags?: string[]; title: string; path: string },
): boolean {
  const s = subCategory.toLowerCase();
  const kebab = s.replace(/\s+/g, '-');
  if (Array.isArray(file.tags) && file.tags.some((t) => t.toLowerCase().includes(s))) return true;
  if (file.title.toLowerCase().includes(s)) return true;
  if (file.path.toLowerCase().includes(kebab)) return true;
  return false;
}

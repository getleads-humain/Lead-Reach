/**
 * Email Ops Console — presentation metadata for the 15 workforce agents.
 * Names/titles mirror src/lib/workforce/definitions.ts; colors are the
 * console's per-agent accent palette (display only).
 */

export interface AgentMeta {
  slug: string;
  name: string;
  title: string;
  department: string;
  initials: string;
  color: string;
}

const META: AgentMeta[] = [
  { slug: 'prometheus-ceo', name: 'PROMETHEUS', title: 'Chief Executive Agent', department: 'Executive', initials: 'PR', color: '#f59e0b' },
  { slug: 'kronos-orchestrator', name: 'KRONOS', title: 'Workflow Orchestrator', department: 'Operations', initials: 'KR', color: '#10b981' },
  { slug: 'market-strategist', name: 'Market Strategist', title: 'Market Intelligence & ICP Strategy', department: 'Marketing', initials: 'MS', color: '#38bdf8' },
  { slug: 'content-architect', name: 'Content Architect', title: 'Content Architecture & Creative', department: 'Marketing', initials: 'CA', color: '#a78bfa' },
  { slug: 'media-buyer', name: 'Media Buyer', title: 'Performance Marketing & Media Buying', department: 'Marketing', initials: 'MB', color: '#fb7185' },
  { slug: 'sales-engine', name: 'Sales Engine', title: 'Multi-Channel Outbound Sales', department: 'Revenue', initials: 'SE', color: '#f97316' },
  { slug: 'core-architect', name: 'Core Architect', title: 'Principal Architecture', department: 'Engineering', initials: 'AR', color: '#22d3ee' },
  { slug: 'feature-developer', name: 'Feature Developer', title: 'Feature Engineering', department: 'Engineering', initials: 'FD', color: '#818cf8' },
  { slug: 'qa-tester', name: 'QA Tester', title: 'Automated QA & Performance Testing', department: 'Engineering', initials: 'QA', color: '#4ade80' },
  { slug: 'devops-automator', name: 'DevOps Automator', title: 'DevOps & CI/CD Automation', department: 'Engineering', initials: 'DO', color: '#94a3b8' },
  { slug: 'cyber-guardian', name: 'Cyber Guardian', title: 'Cyber-SRE & Intrusion Defense', department: 'Security', initials: 'CG', color: '#ef4444' },
  { slug: 'cfo-ledger', name: 'CFO Ledger', title: 'Finance & Unit Economics', department: 'Finance', initials: 'CF', color: '#eab308' },
  { slug: 'compliance-legal', name: 'Compliance Legal', title: 'Regulatory Compliance & Legal Counsel', department: 'Legal', initials: 'CL', color: '#2dd4bf' },
  { slug: 'synthetic-hr', name: 'Synthetic HR', title: 'People Operations', department: 'People', initials: 'HR', color: '#e879f9' },
  { slug: 'knowledge-steward', name: 'MNEMOSYNE', title: 'Knowledge Steward', department: 'Knowledge', initials: 'MN', color: '#c084fc' },
];

export const AGENT_META: AgentMeta[] = META;

export const AGENT_META_MAP: Record<string, AgentMeta> = Object.fromEntries(
  META.map((m) => [m.slug, m]),
);

export function metaFor(slug: string): AgentMeta {
  return (
    AGENT_META_MAP[slug] ?? {
      slug,
      name: slug,
      title: 'Workforce Agent',
      department: 'Platform',
      initials: slug.slice(0, 2).toUpperCase(),
      color: '#64748b',
    }
  );
}

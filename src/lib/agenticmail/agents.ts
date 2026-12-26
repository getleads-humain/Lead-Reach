/**
 * AgenticMail — agent registry
 * ==============================
 * Maps every Lead-Reach workforce agent to its OWN dedicated AgenticMail
 * agent account (`lrxam-<name>` on the self-hosted server).
 *
 * DESIGN GUARANTEE — independent rate limits (mirrors
 * src/lib/atomicmail/agents.ts): each agent is a SEPARATE AgenticMail
 * account with its OWN ak_ API key. AgenticMail enforces rate limits and
 * activity per agent; there is no shared credential or shared bucket
 * between any two agents — an agent's SMS/voice capability is never
 * throttled by, or dependent on, another agent's usage.
 */

import { ACCOUNT_FAMILY } from './constants';

export interface AgentCommsSpec {
  /** Workforce agent slug (src/lib/workforce/definitions.ts). */
  slug: string;
  /** AgenticMail account name on the server (^[a-zA-Z0-9._-]+$, <= 64 chars). */
  name: string;
  /** What this agent uses SMS + voice calls for. */
  purpose: string;
}

function comms(slug: string, shortName: string, purpose: string): AgentCommsSpec {
  return { slug, name: `${ACCOUNT_FAMILY}-${shortName}`, purpose };
}

/** All 15 workforce agents — kept 1:1 with the Atomic Mail mailbox registry. */
export const AGENT_COMMS: AgentCommsSpec[] = [
  comms('prometheus-ceo', 'prometheus', 'Executive calls: board-level briefings, VIP prospect follow-ups, partner line calls'),
  comms('kronos-orchestrator', 'kronos', 'Coordination calls: task handoffs, cross-team syncs, scheduling confirmations'),
  comms('market-strategist', 'market', 'Market-intel calls: analyst inquiries, survey follow-ups, GTM interviews'),
  comms('content-architect', 'content', 'Editorial calls: publication coordination, guest-contributor arrangements'),
  comms('media-buyer', 'media', 'Vendor calls: placement negotiation, rate confirmations, campaign check-ins'),
  comms('sales-engine', 'sales', 'Sales calls: discovery calls, objection handling, closing conversations with prospects'),
  comms('core-architect', 'architect', 'Engineering calls: RFC discussions, design reviews, integration walkthroughs'),
  comms('feature-developer', 'developer', 'Development calls: patch review syncs, dependency escalations'),
  comms('qa-tester', 'qa', 'QA calls: release sign-offs, regression triage with stakeholders'),
  comms('devops-automator', 'devops', 'Ops calls: incident bridges, deploy confirmations, provider support lines'),
  comms('cyber-guardian', 'cyber', 'Security calls: advisory follow-ups, audit coordination, incident response'),
  comms('cfo-ledger', 'cfo', 'Finance calls: invoice queries, budget approvals, collections follow-ups'),
  comms('compliance-legal', 'compliance', 'Legal calls: regulatory correspondence, contract clarifications'),
  comms('synthetic-hr', 'hr', 'People-ops calls: onboarding coordination, verification callbacks'),
  comms('knowledge-steward', 'mnemosyne', 'Research calls: source verification, expert interviews'),
];

export const AGENT_COMMS_MAP: Record<string, AgentCommsSpec> = Object.fromEntries(
  AGENT_COMMS.map((spec) => [spec.slug, spec]),
);

/** Resolve a workforce slug to its AgenticMail account spec (null when unknown). */
export function commsForAgent(slug: string): AgentCommsSpec | null {
  return AGENT_COMMS_MAP[slug] ?? null;
}

/** All workforce slugs with comms capability. */
export const COMMS_AGENT_SLUGS: string[] = AGENT_COMMS.map((spec) => spec.slug);

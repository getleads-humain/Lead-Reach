/**
 * Revenue Lifecycle OS — shared types & taxonomy.
 * ==================================================================
 *
 * Single source of truth for lifecycle states, event types, health
 * components, playbook ids and lifecycle-agent slugs. Everything the
 * engines write to the DB is validated against these unions so the
 * customer graph stays consistent (doc §6 canonical data model).
 */

// ── Account lifecycle phases (state machine, doc §4.2) ──────────────────
export const ACCOUNT_STATES = [
  'prospect',      // discovered/enriching — pre-close
  'onboarding',    // contract signed, handoff in progress
  'activating',    // onboarding complete, pursuing first value
  'adopting',      // first value achieved, building the habit
  'value_delivered', // declared outcomes achieved
  'renewing',      // renewal accepted
  'expanded',      // expansion accepted
  'churned',       // customer lost (reason-coded)
  'opted_out',     // customer opted out of ALL communication
  'won_back',      // churned customer returned on changed conditions
] as const;
export type AccountState = (typeof ACCOUNT_STATES)[number];

// Which transitions a human must approve before the machine applies them
// (autonomy matrix, doc Gap 5). Key format: "from->to".
export const APPROVED_TRANSITIONS: ReadonlySet<string> = new Set([
  'value_delivered->churned',
  'adopting->churned',
  'activating->churned',
  'onboarding->churned',
  'renewing->churned',
  'expanded->churned',
  'adopting->expanded',
  'activating->expanded',
  'value_delivered->expanded',
  'renewing->expanded',
  'prospect->opted_out',
]);

export const ACCOUNT_STATE_LABELS: Record<AccountState, string> = {
  prospect: 'Prospect',
  onboarding: 'Onboarding',
  activating: 'Activating',
  adopting: 'Adopting',
  value_delivered: 'Value Delivered',
  renewing: 'Renewing',
  expanded: 'Expanded',
  churned: 'Churned',
  opted_out: 'Opted Out',
  won_back: 'Won Back',
};

// ── Customer health states (doc §8) ─────────────────────────────────────
export const HEALTH_STATES = [
  'healthy', 'monitor', 'at_risk', 'critical', 'recovering',
  'renewing', 'expanded', 'churned', 'opted_out',
] as const;
export type HealthState = (typeof HEALTH_STATES)[number];

export const HEALTH_COMPONENTS = [
  { key: 'outcomeProgress', weight: 0.25, label: 'Outcome Progress' },
  { key: 'adoptionDepth', weight: 0.20, label: 'Adoption Depth' },
  { key: 'stakeholderCoverage', weight: 0.15, label: 'Stakeholder Coverage' },
  { key: 'supportFriction', weight: 0.15, label: 'Support Friction (inverse)' },
  { key: 'relationshipSentiment', weight: 0.10, label: 'Relationship Sentiment' },
  { key: 'commercialStability', weight: 0.10, label: 'Commercial Stability' },
  { key: 'externalRisk', weight: 0.05, label: 'External Risk (inverse)' },
] as const;
export type HealthComponentKey = (typeof HEALTH_COMPONENTS)[number]['key'];

// ── Lifecycle event taxonomy (doc §6.2 event-first design) ─────────────
export const LIFECYCLE_EVENT_TYPES = [
  // identity & discovery
  'account_created', 'identity_merged', 'lead_linked',
  // consent
  'consent_granted', 'consent_withdrawn', 'consent_objected', 'customer_opted_out',
  // engagement
  'message_sent', 'message_replied', 'message_bounced', 'meeting_held',
  // opportunity & commercial
  'opportunity_created', 'opportunity_advanced', 'opportunity_won', 'opportunity_lost',
  'contract_signed', 'contract_renewed', 'handoff_completed',
  // onboarding & activation
  'onboarding_started', 'onboarding_milestone_completed', 'onboarding_stalled',
  'activation_achieved', 'first_value_recorded',
  // adoption
  'feature_adopted', 'product_event_logged', 'outcome_defined', 'outcome_updated', 'outcome_achieved',
  // support
  'support_case_opened', 'support_case_resolved', 'support_case_escalated',
  // health
  'health_changed',
  // external intelligence (Sage research / Pulse monitoring)
  'external_signal',
  // reply intelligence (Liaison)
  'reply_classified',
  // retention
  'renewal_planning_started', 'renewal_accepted', 'expansion_proposed', 'expansion_accepted',
  'advocacy_requested', 'advocacy_approved', 'churn_recorded', 'win_back_initiated', 'win_back_accepted',
  'feedback_collected',
  // governance
  'playbook_triggered', 'approval_requested', 'approval_decided', 'decision_recorded',
  'decision_outcome_updated',
  'value_proof_generated', 'data_exported', 'data_deleted',
  // pipeline (lead stage mirrors so the account timeline is complete)
  'lead_stage_changed', 'account_state_changed',
  // commercial record updates (DealDesk / Relay editors)
  'opportunity_updated', 'contract_updated',
] as const;
export type LifecycleEventType = (typeof LIFECYCLE_EVENT_TYPES)[number];

// ── Lifecycle agents (doc §5.2 — the 13 new agents) ─────────────────────
export const LIFECYCLE_AGENT_SLUGS = [
  'compass', 'gatekeeper', 'liaison', 'dealdesk', 'relay', 'welcome',
  'activate', 'care', 'pulse', 'expand', 'voice', 'return', 'steward',
] as const;
export type LifecycleAgentSlug = (typeof LIFECYCLE_AGENT_SLUGS)[number];

// ── Playbooks (doc §4.2 / launch checklist) ─────────────────────────────
export const PLAYBOOK_IDS = [
  'renewal_save', 'win_back', 'expansion_evidence', 'advocacy_request',
  'onboarding_recovery', 'activation_nudge', 'executive_alignment',
  'service_recovery', 'meeting_prep',
] as const;
export type PlaybookId = (typeof PLAYBOOK_IDS)[number];

// ── Consent ──────────────────────────────────────────────────────────────
export const CONSENT_STATUSES = ['granted', 'withdrawn', 'objected', 'expired'] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];
export const CONSENT_PURPOSES = ['marketing', 'sales_outreach', 'product_communications', 'research'] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];
export const CONSENT_CHANNELS = ['email', 'linkedin', 'phone', 'sms'] as const;
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];

// ── SLA matrix for support cases (first response) ────────────────────────
export const SUPPORT_SLA_HOURS: Record<string, number> = {
  low: 48, normal: 24, high: 8, urgent: 2,
};

// ── External risk signals (Sage research → Pulse health, doc §8 table) ──
export const EXTERNAL_SIGNAL_TYPES = [
  'funding_round', 'funding_stall', 'layoffs', 'leadership_change', 'acquisition',
  'competitor_move', 'regulatory', 'expansion_news', 'product_launch', 'other',
] as const;
export type ExternalSignalType = (typeof EXTERNAL_SIGNAL_TYPES)[number];

// Which signal types count as adverse for the (inverse) external-risk component.
export const ADVERSE_SIGNAL_TYPES: ReadonlySet<string> = new Set([
  'funding_stall', 'layoffs', 'leadership_change', 'acquisition', 'competitor_move', 'regulatory',
]);

// ── Opportunity stages (DealDesk, doc §4.2 Conversation→Commercial) ──────
export const OPPORTUNITY_STAGES = [
  'discovery', 'qualification', 'proposal', 'negotiation', 'won', 'lost',
] as const;
export type OpportunityStage = (typeof OPPORTUNITY_STAGES)[number];

// ── Contract statuses (Relay, doc §5.2 #5) ───────────────────────────────
export const CONTRACT_STATUSES = [
  'draft', 'active', 'renewing', 'renewed', 'expired', 'cancelled',
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

// ── Helper: normalize a website URL to a bare domain ─────────────────────
export function normalizeDomain(website: string | null | undefined): string | null {
  if (!website) return null;
  const trimmed = website.trim().toLowerCase();
  if (!trimmed) return null;
  try {
    const withProto = trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
    const url = new URL(withProto);
    const host = url.hostname.replace(/^www\./, '');
    return host || null;
  } catch {
    // Fall back to raw string cleanup for odd inputs ("deloitte.com/contact")
    const host = trimmed.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '');
    return host.includes('.') ? host : null;
  }
}

export function normalizeEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const e = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, '');
  return digits.length >= 7 ? digits : null;
}

// ── Shared result shape for agent actions ────────────────────────────────
export interface AgentActionResult {
  ok: boolean;
  agent: LifecycleAgentSlug;
  action: string;
  summary: string;
  /** Structured, JSON-serializable output of the action (evidence, records). */
  data?: Record<string, unknown>;
  /** Follow-up the user should take (next best action). */
  followUp?: string;
  error?: string;
}

/**
 * The 13 lifecycle agents (doc §5.2) — registry & real action dispatch.
 * ==================================================================
 *
 * Unlike prompt-only personas, every action below executes a REAL
 * pipeline against the customer graph (deterministic engines + real
 * LLM calls only for text artifacts, never for scores or state).
 *
 *   Compass    — ICP & GTM strategy           (campaign briefs, budgets)
 *   Gatekeeper — identity, consent, deliverability (the hard policy gate)
 *   Liaison    — conversation & meeting intelligence
 *   DealDesk   — opportunity, proposal & commercial ops
 *   Relay      — contract, billing & handoff (won lead → customer graph)
 *   Welcome    — onboarding & implementation
 *   Activate   — time-to-value & adoption
 *   Care       — support & service recovery
 *   Pulse      — customer health & risk
 *   Expand     — renewal, expansion & success planning
 *   Voice      — feedback, advocacy & community
 *   Return     — churn prevention & win-back
 *   Steward    — RevOps analytics & governance (decision ledger)
 */

import { db } from '@/lib/db';
import { callLLM } from '@/lib/llm';
import { recordEvent } from './events';
import { assertOutreachAllowed, auditOutreachCompliance } from './consent';
import { computeHealthSnapshot, sweepAllAccounts } from './health';
import { convertWonLead, backfillWonLeads } from './conversion';
import { generateValueProofPack } from './value-proof';
import { computeLifecycleMetrics } from './metrics';
import { triggerPlaybook } from './playbooks';
import { updateOpportunity, createOpportunity } from './opportunities';
import { updateContract } from './contracts';
import { classifySentiment } from './sentiment';
import {
  normalizeDomain, SUPPORT_SLA_HOURS, EXTERNAL_SIGNAL_TYPES, ADVERSE_SIGNAL_TYPES,
  type AgentActionResult, type LifecycleAgentSlug,
} from './types';

// ── Registry (drives the UI) ─────────────────────────────────────────────

export interface LifecycleActionDef {
  action: string;
  label: string;
  description: string;
  requiresAccountId: boolean;
  /** Extra params: name → placeholder hint */
  params?: Record<string, string>;
}

export interface LifecycleAgentDef {
  slug: LifecycleAgentSlug;
  name: string;
  role: string;
  icon: string;
  color: string;
  mission: string;
  actions: LifecycleActionDef[];
}

export const LIFECYCLE_AGENTS: LifecycleAgentDef[] = [
  {
    slug: 'compass', name: 'Compass', role: 'ICP & GTM Strategist', icon: 'Compass', color: '#8B5CF6',
    mission: 'Turns business objectives into versioned ICPs, segments, exclusions, value propositions, territories, campaign hypotheses and budget limits — preventing volume-without-fit campaigns.',
    actions: [
      {
        action: 'plan_campaign', label: 'Plan a campaign',
        description: 'Turn an objective into a structured campaign brief: ICP, exclusions, channels, budget guardrails, success criteria. Recorded in the decision ledger.',
        requiresAccountId: false,
        params: { objective: 'e.g. Win 5 mid-market logistics SaaS customers in EMEA this quarter' },
      },
    ],
  },
  {
    slug: 'gatekeeper', name: 'Gatekeeper', role: 'Identity, Consent & Deliverability', icon: 'ShieldCheck', color: '#EF4444',
    mission: 'Owns identity resolution, lawful basis, suppression, frequency caps and evidence. No outbound action executes without Gatekeeper clearance.',
    actions: [
      { action: 'audit_outreach', label: 'Audit outreach compliance', description: 'Scan every draft/sent message against the suppression ledger, consent records and frequency caps.', requiresAccountId: false },
      { action: 'check_permission', label: 'Check contact permission', description: 'Check one email/phone/domain against the suppression ledger before any send.', requiresAccountId: false, params: { email: 'person@company.com', domain: 'company.com' } },
      { action: 'resolve_identity', label: 'Resolve lead identities', description: 'Link unlinked leads to canonical accounts by website domain (deduplication pass).', requiresAccountId: false },
    ],
  },
  {
    slug: 'liaison', name: 'Liaison', role: 'Conversation & Meeting Intelligence', icon: 'MessagesSquare', color: '#F59E0B',
    mission: 'Prepares meeting briefs, captures commitments, extracts objections, detects buying signals and ensures every meeting produces an accountable follow-up.',
    actions: [
      { action: 'meeting_brief', label: 'Generate meeting brief', description: 'Real account/lead research turned into a meeting brief: attendees, context, talking points, objections, next steps.', requiresAccountId: true },
      { action: 'log_meeting', label: 'Log a meeting', description: 'Record a held meeting with its commitments so the account timeline stays complete.', requiresAccountId: true, params: { summary: 'What was discussed', commitments: 'Commitment 1; Commitment 2' } },
      { action: 'log_reply', label: 'Log & classify a reply', description: 'Record an inbound reply on an outreach message. The deterministic lexicon classifier labels it positive/neutral/negative and the sentiment health component updates immediately.', requiresAccountId: false, params: { outreachId: 'Outreach ID', replyText: 'The reply text' } },
    ],
  },
  {
    slug: 'dealdesk', name: 'DealDesk', role: 'Opportunity, Proposal & Commercial Ops', icon: 'FileText', color: '#3B82F6',
    mission: 'Builds mutual action plans, business cases, proposals, pricing options and forecast confidence. Never invents claims or approves commercial exceptions outside policy.',
    actions: [
      { action: 'mutual_action_plan', label: 'Build mutual action plan', description: 'Create a MAP for the account\u2019s open opportunity: sequenced steps with owners and dates, stored on the opportunity.', requiresAccountId: true },
      { action: 'build_proposal', label: 'Draft a proposal', description: 'Value case + pricing options built from real account evidence. Routes to the approval inbox (pricing needs a human).', requiresAccountId: true },
      { action: 'create_opportunity', label: 'Create an opportunity', description: 'Open a pipeline opportunity for this account at any stage (discovery → negotiation) with amount, probability and next step.', requiresAccountId: true, params: { name: 'Opportunity name', stage: 'discovery | qualification | proposal | negotiation', amount: 'e.g. 24000', probability: '0-100', nextStep: 'e.g. Security review call' } },
      { action: 'update_opportunity', label: 'Update an opportunity', description: 'Advance stage, set amount/probability, record competitor and loss reason. Won/lost discipline: losses require a reason (honest loss capture).', requiresAccountId: false, params: { opportunityId: 'Opportunity ID', stage: 'discovery | qualification | proposal | negotiation | won | lost', amount: 'e.g. 36000', probability: '0-100', competitor: 'e.g. Apollo.io', lossReason: 'Required when marking lost', nextStep: 'Next step' } },
    ],
  },
  {
    slug: 'relay', name: 'Relay', role: 'Contract, Billing & Handoff', icon: 'ArrowLeftRight', color: '#10B981',
    mission: 'Converts a won opportunity into the correct account, entitlements, contract, billing plan, implementation scope and customer-success handoff.',
    actions: [
      { action: 'convert_lead', label: 'Convert won lead → customer', description: 'Full handoff: account (identity-resolved), buying committee, opportunity, contract, onboarding plan.', requiresAccountId: false, params: { leadId: 'Lead ID from the Leads section' } },
      { action: 'backfill', label: 'Backfill all won leads', description: 'Scan every closed_won lead without an account and run the handoff. Safe to re-run (idempotent).', requiresAccountId: false },
      { action: 'update_contract', label: 'Update a contract', description: 'Status transitions (active → renewing → renewed/expired/cancelled), signed value, renewal date, billing cycle. Account MRR syncs to the signed value automatically.', requiresAccountId: false, params: { contractId: 'Contract ID', status: 'active | renewing | renewed | expired | cancelled', value: 'Signed value', renewalDate: 'YYYY-MM-DD', autoRenew: 'true | false' } },
    ],
  },
  {
    slug: 'welcome', name: 'Welcome', role: 'Onboarding & Implementation', icon: 'DoorOpen', color: '#06B6D4',
    mission: 'Creates a customer-specific onboarding plan from the signed scope, assigns owners, schedules milestones, tracks dependencies and detects stalled setup.',
    actions: [
      { action: 'generate_plan', label: '(Re)generate onboarding plan', description: 'Build a customer-specific milestone plan from the account\u2019s outcomes and contract scope.', requiresAccountId: true },
      { action: 'check_stalled', label: 'Check stalled onboarding', description: 'Portfolio scan: find overdue milestones and stalled plans, with recovery recommendations.', requiresAccountId: false },
    ],
  },
  {
    slug: 'activate', name: 'Activate', role: 'Time-to-Value & Adoption', icon: 'Zap', color: '#EAB308',
    mission: 'Defines the critical activation event, monitors completion, recommends enablement, and distinguishes logged-in from achieving the intended outcome.',
    actions: [
      { action: 'log_product_event', label: 'Log product usage', description: 'Ingest a product event (login / feature_use / workflow_completed). Completing the critical workflow records first value.', requiresAccountId: true, params: { eventType: 'login | feature_use | workflow_completed', feature: 'e.g. campaign_pipeline' } },
      { action: 'activation_report', label: 'Activation report', description: 'Time-to-value and activation status across the whole customer portfolio.', requiresAccountId: false },
    ],
  },
  {
    slug: 'care', name: 'Care', role: 'Support & Service Recovery', icon: 'LifeBuoy', color: '#EC4899',
    mission: 'Classifies requests, routes by entitlement and severity, drafts responses, detects recurrence and feeds root causes back into health data.',
    actions: [
      { action: 'open_case', label: 'Open a support case', description: 'Triage a request: severity drives the SLA clock (low 48h / normal 24h / high 8h / urgent 2h).', requiresAccountId: true, params: { subject: 'Issue summary', severity: 'low | normal | high | urgent' } },
      { action: 'resolve_case', label: 'Resolve a case', description: 'Record resolution + root cause + CSAT. Health recomputes immediately.', requiresAccountId: false, params: { caseId: 'Case ID', resolution: 'What fixed it', rootCause: 'Why it happened', csat: '1-5' } },
    ],
  },
  {
    slug: 'pulse', name: 'Pulse', role: 'Customer Health & Risk', icon: 'HeartPulse', color: '#F43F5E',
    mission: 'Transparent health model from adoption, outcomes, support friction, stakeholder coverage, sentiment, commercial stability and external risk. Recommends, never manipulates.',
    actions: [
      { action: 'health_sweep', label: 'Health sweep (all accounts)', description: 'Recompute the 7-component health model for every account, with evidence and recommended actions.', requiresAccountId: false },
      { action: 'explain_health', label: 'Explain this account\u2019s health', description: 'Latest snapshot with the full component breakdown and evidence strings.', requiresAccountId: true },
      { action: 'record_external_signal', label: 'Record an external signal', description: 'Log Sage research findings — funding, layoffs, leadership changes, acquisitions, competitor moves — feeding the external-risk health component with 90-day decay.', requiresAccountId: true, params: { signalType: 'funding_round | funding_stall | layoffs | leadership_change | acquisition | competitor_move | regulatory | expansion_news | product_launch | other', direction: 'risk | positive | info', note: 'What was observed', sourceUrl: 'https://…' } },
    ],
  },
  {
    slug: 'expand', name: 'Expand', role: 'Renewal, Expansion & Success Planning', icon: 'TrendingUp', color: '#22C55E',
    mission: 'Starts renewal planning early, packages proof of value, and distinguishes real customer need from quota-driven upsell.',
    actions: [
      { action: 'scan_renewals', label: 'Scan renewal window', description: 'Accounts with renewals due ≤ 90 days: risk, recommended motion, planning kickoff (recorded once).', requiresAccountId: false },
      { action: 'value_proof', label: 'Generate value proof pack', description: 'Customer-facing evidence package: outcomes, adoption, support, next opportunities.', requiresAccountId: true },
      { action: 'propose_expansion', label: 'Propose an expansion', description: 'Evidence-based expansion offer. Requires stated evidence of demand or verified unmet need; routes to approvals.', requiresAccountId: true, params: { evidence: 'Customer demand or verified unmet need' } },
    ],
  },
  {
    slug: 'voice', name: 'Voice', role: 'Feedback, Advocacy & Community', icon: 'Megaphone', color: '#A855F7',
    mission: 'Collects structured feedback (CSAT/NPS) and enforces permission + revocation for references, reviews and referrals.',
    actions: [
      { action: 'collect_feedback', label: 'Collect feedback', description: 'Record a CSAT/NPS response with an optional comment — feeds the sentiment health component.', requiresAccountId: true, params: { csat: '1-5', comment: 'Optional customer comment' } },
      { action: 'request_advocacy', label: 'Request advocacy', description: 'Permission-gated ask: requires health ≥ 75 AND at least one achieved outcome. Publishes nothing without approval.', requiresAccountId: true, params: { format: 'reference | review | referral | case_study' } },
    ],
  },
  {
    slug: 'return', name: 'Return', role: 'Churn Prevention & Win-back', icon: 'Undo2', color: '#64748B',
    mission: 'Explains why a customer is at risk or lost, chooses a respectful intervention, and re-engages only on credible changed conditions.',
    actions: [
      { action: 'analyze_churn', label: 'Analyze churn risk', description: 'Reason-coded analysis from health history, events and support record — for at-risk or churned accounts.', requiresAccountId: true },
      { action: 'plan_win_back', label: 'Plan a win-back', description: 'Cooldown-respecting (60 days from churn) and condition-gated: only re-engage on a credible changed condition.', requiresAccountId: true, params: { changedCondition: 'What changed since churn' } },
    ],
  },
  {
    slug: 'steward', name: 'Steward', role: 'RevOps Analytics & Governance', icon: 'Scale', color: '#0EA5E9',
    mission: 'Maintains metric definitions, attribution, the decision ledger, data-quality checks and cost controls.',
    actions: [
      { action: 'compute_metrics', label: 'Compute the metrics suite', description: 'Acquisition, customer and guardrail metrics with denominators and cohort windows (doc §9).', requiresAccountId: false },
      { action: 'record_decision', label: 'Record a decision', description: 'Add a decision-ledger entry: metric, threshold, decision, owner, expected outcome.', requiresAccountId: false, params: { metric: 'e.g. win_rate', threshold: 'e.g. < 20%', decision: 'What was decided', owner: 'Accountable person', expectedOutcome: 'What should happen' } },
      { action: 'update_decision_outcome', label: 'Close a decision with its outcome', description: 'Fill the post-result on a ledger entry (succeeded / failed / superseded) — the feedback loop the decision ledger was missing.', requiresAccountId: false, params: { entryId: 'Ledger entry ID', postResult: 'What actually happened', status: 'succeeded | failed | superseded' } },
      { action: 'audit_provenance', label: 'Audit data provenance', description: 'Coverage check: leads with source attribution, accounts with domains, verified people, decisions with provenance.', requiresAccountId: false },
    ],
  },
];

export function getLifecycleAgent(slug: string): LifecycleAgentDef | undefined {
  return LIFECYCLE_AGENTS.find((a) => a.slug === slug);
}

// ── LLM helpers for text artifacts (never for scores/state) ─────────────

async function safeLLMJson<T>(systemPrompt: string, userMessage: string): Promise<T | null> {
  const raw = await callLLM({ systemPrompt, userMessage, temperature: 0.3, maxTokens: 2048 });
  if (!raw) return null;
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try { return JSON.parse(match[0]) as T; } catch { return null; }
}

// ── Action dispatch ──────────────────────────────────────────────────────

export async function executeLifecycleAction(
  slug: string,
  action: string,
  params: Record<string, string>,
): Promise<AgentActionResult> {
  const agent = getLifecycleAgent(slug);
  if (!agent) return { ok: false, agent: slug as LifecycleAgentSlug, action, summary: 'Unknown agent', error: 'Unknown agent' };
  const actor = { actorType: 'agent' as const, actorId: slug };
  try {
    switch (`${slug}.${action}`) {
      // ── Compass ──────────────────────────────────────────────────────
      case 'compass.plan_campaign': {
        const objective = params.objective?.trim();
        if (!objective) return { ok: false, agent: 'compass', action, summary: 'Objective is required', error: 'Missing objective' };
        const brief = await safeLLMJson<{
          icp: string; segments: string[]; exclusions: string[]; valueProposition: string;
          channels: string[]; budgetGuidance: string; successCriteria: string[]; risks: string[];
        }>(
          'You are Compass, an ICP & GTM strategist. Return ONLY a JSON object with keys: icp (string), segments (string[]), exclusions (string[]), valueProposition (string), channels (string[]), budgetGuidance (string), successCriteria (string[]), risks (string[]). Be concrete and economical. Never invent market statistics.',
          `Business objective: ${objective}`,
        );
        const fallback = {
          icp: 'To be refined — run the ICP Builder for a full definition',
          segments: [], exclusions: ['Existing customers', 'Suppressed domains'],
          valueProposition: 'Derive from the objective above', channels: ['email', 'linkedin'],
          budgetGuidance: 'Set a hard cap before launch; review after the first 100 leads',
          successCriteria: ['Qualified meetings booked', 'Opportunities created'], risks: ['ICP too broad'],
        };
        const plan = brief ?? fallback;
        const entry = await db.decisionLedgerEntry.create({
          data: {
            metric: 'campaign_plan',
            threshold: null,
            observedValue: objective.slice(0, 300),
            decision: `Campaign plan drafted for: ${objective.slice(0, 120)}`,
            owner: params.owner ?? null,
            agentAction: 'compass.plan_campaign',
            expectedOutcome: plan.successCriteria.join('; ').slice(0, 500),
            status: 'open',
          },
        });
        await recordEvent({
          eventType: 'decision_recorded', entityType: 'decision', entityId: entry.id,
          actorType: 'agent', actorId: 'compass',
          summary: `Compass drafted a campaign plan for: ${objective.slice(0, 120)}`,
          payload: plan,
        });
        return {
          ok: true, agent: 'compass', action,
          summary: brief
            ? 'Campaign plan drafted and recorded in the decision ledger.'
            : 'LLM unavailable — recorded a starter plan skeleton (honest fallback).',
          data: { plan, ledgerEntryId: entry.id, usedLLM: Boolean(brief) },
          followUp: 'Review assumptions and exclusions, then create the campaign in the Campaigns section.',
        };
      }

      // ── Gatekeeper ───────────────────────────────────────────────────
      case 'gatekeeper.audit_outreach': {
        const audit = await auditOutreachCompliance();
        return {
          ok: true, agent: 'gatekeeper', action,
          summary: `Checked ${audit.checked} message(s): ${audit.compliant} compliant, ${audit.violations.length} violation(s).`,
          data: audit as unknown as Record<string, unknown>,
          followUp: audit.violations.length ? 'Resolve violations before the next send batch — suppressed contacts must never be messaged.' : undefined,
        };
      }
      case 'gatekeeper.check_permission': {
        const perm = await assertOutreachAllowed({
          email: params.email || null,
          domain: params.domain || null,
          phone: params.phone || null,
          channel: params.channel || 'email',
        });
        return {
          ok: true, agent: 'gatekeeper', action,
          summary: perm.allowed ? 'Cleared for outreach.' : `BLOCKED: ${perm.reasons.join(' ')}`,
          data: perm as unknown as Record<string, unknown>,
        };
      }
      case 'gatekeeper.resolve_identity': {
        const leads = await db.lead.findMany({
          where: { accountId: null, website: { not: null } },
          select: { id: true, website: true, companyName: true },
          take: 500,
        });
        let linked = 0;
        const merges: string[] = [];
        for (const lead of leads) {
          const domain = normalizeDomain(lead.website);
          if (!domain) continue;
          const account = await db.account.findUnique({ where: { domain } });
          if (account) {
            await db.lead.update({ where: { id: lead.id }, data: { accountId: account.id } });
            await recordEvent({
              eventType: 'lead_linked', accountId: account.id, entityType: 'lead', entityId: lead.id,
              actorType: 'agent', actorId: 'gatekeeper',
              summary: `Lead "${lead.companyName}" linked to account ${account.name} (domain match)`,
            });
            linked++;
            merges.push(`${lead.companyName} → ${account.name}`);
          }
        }
        return {
          ok: true, agent: 'gatekeeper', action,
          summary: `Identity pass complete: ${linked} lead(s) linked to canonical accounts (${leads.length} scanned).`,
          data: { linked, scanned: leads.length, merges },
        };
      }

      // ── Liaison ─────────────────────────────────────────────────────
      case 'liaison.meeting_brief': {
        const accountId = params.accountId;
        const account = await db.account.findUnique({
          where: { id: accountId },
          include: {
            people: true, outcomes: true,
            supportCases: { where: { status: { in: ['open', 'in_progress', 'escalated', 'waiting_customer'] } } },
            opportunities: { where: { stage: { notIn: ['won', 'lost'] } } },
            healthSnapshots: { orderBy: { computedAt: 'desc' }, take: 1 },
            leads: { select: { displayName: true, stage: true, notes: true, nextFollowUp: true }, take: 3 },
          },
        });
        if (!account) return { ok: false, agent: 'liaison', action, summary: 'Account not found', error: 'Account not found' };
        const context = {
          account: account.name, state: account.state, industry: account.industry,
          people: account.people.map((p) => `${p.fullName} (${p.jobTitle ?? 'role n/a'}, ${p.committeeRole ?? 'committee role n/a'})`),
          health: account.healthSnapshots[0] ? { overall: account.healthSnapshots[0].overall, state: account.healthSnapshots[0].state } : null,
          outcomes: account.outcomes.map((o) => `${o.goal} [${o.status}]`),
          openIssues: account.supportCases.map((c) => `${c.subject} (${c.severity}, ${c.status})`),
          openOpportunities: account.opportunities.map((o) => `${o.name} [${o.stage}]`),
          recentLeads: account.leads.map((l) => `${l.displayName ?? 'lead'} [${l.stage}]`),
        };
        const brief = await safeLLMJson<{
          headline: string; talkingPoints: string[]; likelyObjections: string[];
          commitmentsToRequest: string[]; risks: string[];
        }>(
          'You are Liaison, a meeting-intelligence agent. Using ONLY the account context provided, return ONLY a JSON object: headline (string), talkingPoints (string[]), likelyObjections (string[]), commitmentsToRequest (string[]), risks (string[]). If context is thin, say so inside the strings rather than inventing facts.',
          `Account context: ${JSON.stringify(context)}`,
        );
        const artifact = brief ?? {
          headline: `Meeting with ${account.name} — prepare from the account 360`,
          talkingPoints: [
            `Account state: ${account.state}; health: ${context.health ? `${context.health.overall} (${context.health.state})` : 'not yet computed'}`,
            context.openIssues.length ? `Open support issues to address first: ${context.openIssues.join('; ')}` : 'No open support issues — good foundation',
            context.outcomes.length ? `Outcome progress: ${context.outcomes.join('; ')}` : 'No outcomes defined yet — propose defining first value in this meeting',
          ],
          likelyObjections: context.openIssues.length ? ['Support friction may surface — prepare the recovery status'] : [],
          commitmentsToRequest: ['Agree the next milestone date', 'Confirm the buying-committee owner'],
          risks: brief ? [] : ['Brief generated without LLM (unavailable) — based on deterministic account facts only'],
        };
        await recordEvent({
          eventType: 'meeting_held', accountId, entityType: 'account', entityId: accountId,
          actorType: 'agent', actorId: 'liaison',
          summary: `Meeting brief prepared for ${account.name}`,
          payload: { brief: artifact, usedLLM: Boolean(brief) },
        });
        return {
          ok: true, agent: 'liaison', action,
          summary: `Meeting brief ready for ${account.name} (${artifact.talkingPoints.length} talking points).`,
          data: { brief: artifact, context, usedLLM: Boolean(brief) },
        };
      }
      case 'liaison.log_meeting': {
        const accountId = params.accountId;
        const account = await db.account.findUnique({ where: { id: accountId } });
        if (!account) return { ok: false, agent: 'liaison', action, summary: 'Account not found', error: 'Account not found' };
        const summary = params.summary?.trim() || 'Meeting held';
        const commitments = (params.commitments || '').split(';').map((c) => c.trim()).filter(Boolean);
        await recordEvent({
          eventType: 'meeting_held', accountId, entityType: 'account', entityId: accountId,
          actorType: 'user', actorId: 'liaison',
          summary: `Meeting held with ${account.name}: ${summary}`,
          payload: { commitments, nextSteps: commitments },
        });
        return {
          ok: true, agent: 'liaison', action,
          summary: `Meeting logged with ${commitments.length} commitment(s).`,
          data: { commitments },
          followUp: commitments.length ? 'Follow up on the commitments before the next meeting.' : 'Add commitments so follow-ups are accountable.',
        };
      }
      case 'liaison.log_reply': {
        const outreachId = params.outreachId?.trim();
        const replyText = params.replyText?.trim();
        if (!outreachId || !replyText) {
          return { ok: false, agent: 'liaison', action, summary: 'outreachId and replyText are required', error: 'Missing params' };
        }
        const outreach = await db.outreach.findUnique({ where: { id: outreachId }, include: { lead: { select: { accountId: true, companyName: true } } } });
        if (!outreach) return { ok: false, agent: 'liaison', action, summary: 'Outreach not found', error: 'Outreach not found' };
        const classification = classifySentiment(replyText);
        await db.outreach.update({
          where: { id: outreachId },
          data: {
            status: 'replied',
            repliedAt: outreach.repliedAt ?? new Date(),
            replySummary: replyText.slice(0, 500),
            replySentiment: classification.sentiment,
          },
        });
        await recordEvent({
          eventType: 'reply_classified',
          accountId: outreach.lead.accountId,
          entityType: 'lead',
          entityId: outreach.leadId,
          actorType: 'user',
          actorId: 'liaison',
          summary: `Reply from ${outreach.lead.companyName} classified ${classification.sentiment} (${classification.score > 0 ? '+' : ''}${classification.score})${classification.matched.length ? ` — matched: ${classification.matched.slice(0, 4).join(', ')}` : ''}`,
          payload: { outreachId, sentiment: classification.sentiment, score: classification.score, matched: classification.matched },
        });
        // Sentiment feeds health — recompute if the lead belongs to an account.
        if (outreach.lead.accountId) {
          await computeHealthSnapshot(outreach.lead.accountId, actor);
        }
        return {
          ok: true, agent: 'liaison', action,
          summary: `Reply recorded and classified ${classification.sentiment} (${classification.score > 0 ? '+' : ''}${classification.score}).${outreach.lead.accountId ? ' Sentiment health component recomputed.' : ''}`,
          data: { outreachId, sentiment: classification.sentiment, score: classification.score, matched: classification.matched },
          followUp: classification.sentiment === 'positive'
            ? 'Positive reply — propose the next step (meeting or demo) while intent is warm.'
            : classification.sentiment === 'negative'
              ? 'Negative reply — respect the signal; check the suppression ledger if they asked to stop.'
              : undefined,
        };
      }

      // ── DealDesk ────────────────────────────────────────────────────
      case 'dealdesk.mutual_action_plan': {
        const accountId = params.accountId;
        const account = await db.account.findUnique({
          where: { id: accountId },
          include: { opportunities: { where: { stage: { notIn: ['won', 'lost'] } }, take: 1 }, onboardingPlan: { include: { milestones: true } } },
        });
        if (!account) return { ok: false, agent: 'dealdesk', action, summary: 'Account not found', error: 'Account not found' };
        const opp = account.opportunities[0];
        if (!opp) {
          return { ok: false, agent: 'dealdesk', action, summary: 'No open opportunity for this account — create one or convert a won lead first', error: 'No open opportunity' };
        }
        const stepDefs: Array<{ title: string; owner: string; offsetDays: number }> = [
          { title: 'Success criteria agreed in writing', owner: 'Sales + Customer', offsetDays: 3 },
          { title: 'Technical/security review completed', owner: 'Customer IT', offsetDays: 10 },
          { title: 'Commercial terms validated', owner: 'DealDesk', offsetDays: 14 },
          { title: 'Signature and kickoff scheduled', owner: 'Sales', offsetDays: 21 },
          { title: 'Handoff package delivered to Welcome', owner: 'Relay', offsetDays: 24 },
        ];
        const map = stepDefs.map((s, i) => ({
          step: i + 1, title: s.title, owner: s.owner,
          dueDate: new Date(Date.now() + s.offsetDays * 86400000).toISOString().slice(0, 10),
          status: 'pending',
        }));
        await db.opportunity.update({ where: { id: opp.id }, data: { mutualActionPlan: JSON.stringify(map) } });
        await recordEvent({
          eventType: 'opportunity_advanced', accountId, entityType: 'opportunity', entityId: opp.id,
          actorType: 'agent', actorId: 'dealdesk',
          summary: `Mutual action plan created for "${opp.name}" (${map.length} steps)`,
          payload: { map },
        });
        return {
          ok: true, agent: 'dealdesk', action,
          summary: `Mutual action plan saved to opportunity "${opp.name}".`,
          data: { map },
          followUp: 'Share the MAP with the customer and confirm owners on their side.',
        };
      }
      case 'dealdesk.build_proposal': {
        const accountId = params.accountId;
        const account = await db.account.findUnique({
          where: { id: accountId },
          include: { outcomes: true, contracts: true, healthSnapshots: { orderBy: { computedAt: 'desc' }, take: 1 } },
        });
        if (!account) return { ok: false, agent: 'dealdesk', action, summary: 'Account not found', error: 'Account not found' };
        const evidence = {
          outcomes: account.outcomes.map((o) => ({ goal: o.goal, status: o.status })),
          adoptionHint: account.healthSnapshots[0]?.adoptionDepth ?? null,
          health: account.healthSnapshots[0] ? { overall: account.healthSnapshots[0].overall, state: account.healthSnapshots[0].state } : null,
          currentContract: account.contracts[0] ? { value: account.contracts[0].value, renewalDate: account.contracts[0].renewalDate, cycle: account.contracts[0].billingCycle } : null,
        };
        const proposal = await safeLLMJson<{ valueCase: string; pricingOptions: Array<{ name: string; price: string; includes: string[] }>; assumptions: string[] }>(
          'You are DealDesk. Build a proposal ONLY from the provided evidence. Return ONLY JSON: valueCase (string), pricingOptions (array of {name, price, includes[]}), assumptions (string[]). Never invent metrics — if evidence is missing, state it in assumptions.',
          `Account: ${account.name}. Evidence: ${JSON.stringify(evidence)}`,
        );
        const artifact = proposal ?? {
          valueCase: `Continue the partnership with ${account.name} based on recorded outcomes: ${evidence.outcomes.map((o) => `${o.goal} (${o.status})`).join('; ') || 'no outcomes recorded yet — define them before commercial conversations'}.`,
          pricingOptions: [{ name: 'Renew at current terms', price: `$${(account.contracts[0]?.value ?? 0).toLocaleString()}/yr`, includes: ['Current entitlements'] }],
          assumptions: ['LLM unavailable — proposal derived deterministically from contract and outcome records'],
        };
        const approval = await db.approvalRequest.create({
          data: {
            actionType: 'proposal',
            requestedBy: 'dealdesk',
            entityType: 'account',
            entityId: accountId,
            payload: JSON.stringify({ proposal: artifact, account: account.name }),
            riskLevel: 'high',
            policyRule: 'autonomy-matrix:pricing_requires_human',
          },
        });
        await recordEvent({
          eventType: 'approval_requested', accountId, entityType: 'approval', entityId: approval.id,
          actorType: 'agent', actorId: 'dealdesk',
          summary: `Proposal for ${account.name} needs human review (pricing)`,
          payload: { proposal: artifact },
        });
        return {
          ok: true, agent: 'dealdesk', action,
          summary: `Proposal drafted and sent to the approval inbox (pricing decisions stay human).`,
          data: { proposal: artifact, approvalId: approval.id, usedLLM: Boolean(proposal) },
          followUp: 'Review the proposal in the Approvals tab.',
        };
      }
      case 'dealdesk.create_opportunity': {
        const accountId = params.accountId;
        const name = params.name?.trim();
        if (!name) return { ok: false, agent: 'dealdesk', action, summary: 'An opportunity name is required', error: 'Missing name' };
        const result = await createOpportunity({
          accountId,
          name,
          problem: params.problem || null,
          stage: params.stage,
          amount: params.amount ? Number(params.amount) : null,
          probability: params.probability ? Number(params.probability) : null,
          competitor: params.competitor || null,
          nextStep: params.nextStep || null,
        }, actor);
        if (!result.ok || !result.opportunity) {
          return { ok: false, agent: 'dealdesk', action, summary: result.reason ?? 'Create failed', error: result.reason };
        }
        return {
          ok: true, agent: 'dealdesk', action,
          summary: `Opportunity "${result.opportunity.name}" created at ${result.opportunity.stage} ($${result.opportunity.amount.toLocaleString()}, ${result.opportunity.probability}%).`,
          data: { opportunity: result.opportunity },
          followUp: 'Track it in the Pipeline tab; advance stages as evidence accumulates.',
        };
      }
      case 'dealdesk.update_opportunity': {
        const opportunityId = params.opportunityId?.trim();
        if (!opportunityId) return { ok: false, agent: 'dealdesk', action, summary: 'opportunityId is required', error: 'Missing opportunityId' };
        const result = await updateOpportunity({
          opportunityId,
          ...(params.stage ? { stage: params.stage } : {}),
          ...(params.amount !== undefined && params.amount !== '' ? { amount: Number(params.amount) } : {}),
          ...(params.probability !== undefined && params.probability !== '' ? { probability: Number(params.probability) } : {}),
          ...(params.competitor !== undefined ? { competitor: params.competitor } : {}),
          ...(params.lossReason !== undefined ? { lossReason: params.lossReason } : {}),
          ...(params.nextStep !== undefined ? { nextStep: params.nextStep } : {}),
        }, actor);
        if (!result.ok || !result.opportunity) {
          return { ok: false, agent: 'dealdesk', action, summary: result.reason ?? 'Update failed', error: result.reason };
        }
        const opp = result.opportunity;
        return {
          ok: true, agent: 'dealdesk', action,
          summary: `${opp.name}: ${result.reason} — $${opp.amount.toLocaleString()}, ${opp.probability}%${opp.competitor ? `, competitor ${opp.competitor}` : ''}${opp.lossReason ? `, loss: ${opp.lossReason}` : ''}.`,
          data: { opportunity: opp },
          followUp: opp.stage === 'won'
            ? 'Won — run Relay convert/handoff so the customer graph is created.'
            : opp.stage === 'lost'
              ? 'Lost — loss reason recorded for honest win-back evaluation later.'
              : undefined,
        };
      }

      // ── Relay ───────────────────────────────────────────────────────
      case 'relay.convert_lead': {
        const leadId = params.leadId?.trim();
        if (!leadId) return { ok: false, agent: 'relay', action, summary: 'leadId is required', error: 'Missing leadId' };
        const result = await convertWonLead(leadId, actor);
        return {
          ok: result.ok, agent: 'relay', action,
          summary: result.ok
            ? `Handoff ${result.accountCreated ? 'created a new customer account' : 'linked to the existing account'}: ${result.created.join(', ') || 'all structures verified'}.`
            : (result.reason ?? 'Handoff failed'),
          data: result as unknown as Record<string, unknown>,
          error: result.ok ? undefined : result.reason,
        };
      }
      case 'relay.backfill': {
        const result = await backfillWonLeads(actor);
        return {
          ok: true, agent: 'relay', action,
          summary: `Backfill complete: ${result.converted}/${result.scanned} won lead(s) converted.`,
          data: result as unknown as Record<string, unknown>,
        };
      }
      case 'relay.update_contract': {
        const contractId = params.contractId?.trim();
        if (!contractId) return { ok: false, agent: 'relay', action, summary: 'contractId is required', error: 'Missing contractId' };
        const renewalDate = params.renewalDate?.trim();
        const result = await updateContract({
          contractId,
          ...(params.status ? { status: params.status } : {}),
          ...(params.value !== undefined && params.value !== '' ? { value: Number(params.value) } : {}),
          ...(renewalDate ? { renewalDate: new Date(renewalDate) } : {}),
          ...(params.autoRenew !== undefined && params.autoRenew !== '' ? { autoRenew: params.autoRenew === 'true' } : {}),
        }, actor);
        if (!result.ok || !result.contract) {
          return { ok: false, agent: 'relay', action, summary: result.reason ?? 'Update failed', error: result.reason };
        }
        const c = result.contract;
        return {
          ok: true, agent: 'relay', action,
          summary: `${c.name}: ${result.reason} — $${c.value.toLocaleString()} / ${c.billingCycle}, renews ${c.renewalDate ? new Date(c.renewalDate).toLocaleDateString() : 'n/a'}${result.accountMrrSynced != null ? `, account MRR synced to $${result.accountMrrSynced.toLocaleString()}/mo` : ''}.`,
          data: { contract: c, accountMrrSynced: result.accountMrrSynced ?? null },
          followUp: c.status === 'cancelled' || c.status === 'expired'
            ? 'Commercial relationship ended — consider the churn state transition (requires approval).'
            : c.status === 'renewing'
              ? 'Renewal window — generate the value proof pack and confirm terms.'
              : undefined,
        };
      }

      // ── Welcome ─────────────────────────────────────────────────────
      case 'welcome.generate_plan': {
        const accountId = params.accountId;
        const account = await db.account.findUnique({
          where: { id: accountId },
          include: { outcomes: true, onboardingPlan: { include: { milestones: true } } },
        });
        if (!account) return { ok: false, agent: 'welcome', action, summary: 'Account not found', error: 'Account not found' };
        const existing = account.onboardingPlan;
        const existingTitles = new Set(existing?.milestones.map((m) => m.title) ?? []);
        const goalSteps = account.outcomes.map((o) => ({
          title: `Outcome: ${o.goal}`,
          description: `Target: ${o.target ?? '?'}${o.unit ? ` ${o.unit}` : ''} (currently ${o.current ?? '?'})`,
          offsetDays: 21,
        }));
        const baseSteps = account.outcomes.length === 0
          ? [{ title: 'Define the first-value outcome with the customer', description: 'No outcomes on record — agree what success looks like first.', offsetDays: 5 }]
          : [];
        const newSteps = [...baseSteps, ...goalSteps].filter((s) => !existingTitles.has(s.title));
        if (!existing) {
          return {
            ok: false, agent: 'welcome', action,
            summary: 'No onboarding plan exists — run a Relay handoff first (the plan is created at handoff).',
            error: 'No onboarding plan',
          };
        }
        let added = 0;
        let order = existing.milestones.length;
        for (const s of newSteps) {
          await db.onboardingMilestone.create({
            data: {
              planId: existing.id, title: s.title, description: s.description,
              order: order++, owner: 'Welcome agent', status: 'pending',
              dueDate: new Date(Date.now() + s.offsetDays * 86400000),
            },
          });
          added++;
        }
        return {
          ok: true, agent: 'welcome', action,
          summary: added
            ? `Onboarding plan updated: ${added} outcome-driven milestone(s) added (total ${order}).`
            : `Onboarding plan already covers all declared outcomes (${existing.milestones.length} milestones).`,
          data: { added, total: order },
        };
      }
      case 'welcome.check_stalled': {
        const plans = await db.onboardingPlan.findMany({
          where: { status: 'active' },
          include: { milestones: true, account: { select: { id: true, name: true } } },
        });
        const stalled: Array<{ account: string; issue: string }> = [];
        for (const plan of plans) {
          const overdue = plan.milestones.filter((m) => m.status === 'pending' && m.dueDate && m.dueDate.getTime() < Date.now());
          if (overdue.length) {
            stalled.push({ account: plan.account.name, issue: `${overdue.length} milestone(s) overdue — next: "${overdue.sort((a, b) => (a.dueDate?.getTime() ?? 0) - (b.dueDate?.getTime() ?? 0))[0].title}"` });
            await recordEvent({
              eventType: 'onboarding_stalled', accountId: plan.account.id, entityType: 'onboarding', entityId: plan.id,
              actorType: 'agent', actorId: 'welcome',
              summary: `Onboarding stalled for ${plan.account.name}: ${overdue.length} overdue milestone(s)`,
              payload: { overdue: overdue.map((m) => m.title) },
            });
          }
        }
        return {
          ok: true, agent: 'welcome', action,
          summary: stalled.length
            ? `${stalled.length} account(s) have stalled onboarding: ${stalled.map((s) => s.account).join(', ')}`
            : `No stalled onboarding (${plans.length} active plan(s) checked).`,
          data: { stalled, checked: plans.length },
          followUp: stalled.length ? 'Run the Onboarding Recovery playbook on the affected accounts.' : undefined,
        };
      }

      // ── Activate ────────────────────────────────────────────────────
      case 'activate.log_product_event': {
        const accountId = params.accountId;
        const account = await db.account.findUnique({ where: { id: accountId }, include: { onboardingPlan: true } });
        if (!account) return { ok: false, agent: 'activate', action, summary: 'Account not found', error: 'Account not found' };
        const eventType = params.eventType?.trim() || 'feature_use';
        const allowed = ['login', 'feature_use', 'workflow_completed', 'outcome_event', 'integration_success', 'integration_failure'];
        if (!allowed.includes(eventType)) {
          return { ok: false, agent: 'activate', action, summary: `eventType must be one of: ${allowed.join(', ')}`, error: 'Invalid eventType' };
        }
        await db.productEvent.create({
          data: {
            accountId, eventType,
            feature: params.feature?.trim() || null,
            userIdentity: params.userIdentity?.trim() || null,
          },
        });
        await recordEvent({
          eventType: eventType === 'workflow_completed' ? 'feature_adopted' : 'product_event_logged',
          accountId, entityType: 'product_event', entityId: accountId,
          actorType: 'user', actorId: 'activate',
          summary: `Product event "${eventType}"${params.feature ? ` (${params.feature})` : ''} logged for ${account.name}`,
        });
        let firstValue = false;
        if (eventType === 'workflow_completed' && account.onboardingPlan && !account.onboardingPlan.actualFirstValueAt) {
          await db.onboardingPlan.update({
            where: { id: account.onboardingPlan.id },
            data: { actualFirstValueAt: new Date() },
          });
          firstValue = true;
          await recordEvent({
            eventType: 'first_value_recorded', accountId, entityType: 'onboarding', entityId: account.onboardingPlan.id,
            actorType: 'agent', actorId: 'activate',
            summary: `FIRST VALUE achieved for ${account.name} — critical workflow completed`,
          });
        }
        return {
          ok: true, agent: 'activate', action,
          summary: `Product event logged${firstValue ? ' — first value recorded!' : '.'}`,
          data: { eventType, firstValue },
          followUp: firstValue ? 'Run a Pulse health sweep to see the adoption component update.' : undefined,
        };
      }
      case 'activate.activation_report': {
        const plans = await db.onboardingPlan.findMany({
          include: { account: { select: { name: true, state: true } } },
          orderBy: { createdAt: 'asc' },
        });
        const rows = plans.map((p) => ({
          account: p.account.name,
          state: p.account.state,
          firstValue: p.actualFirstValueAt ? p.actualFirstValueAt.toISOString().slice(0, 10) : null,
          ttfvDays: p.actualFirstValueAt ? Math.round((p.actualFirstValueAt.getTime() - p.createdAt.getTime()) / 86400000) : null,
          targetDate: p.targetFirstValueAt?.toISOString().slice(0, 10) ?? null,
          status: p.actualFirstValueAt ? 'activated' : p.status,
        }));
        const activated = rows.filter((r) => r.firstValue).length;
        const avgTtfv = rows.filter((r) => r.ttfvDays != null).map((r) => r.ttfvDays as number);
        return {
          ok: true, agent: 'activate', action,
          summary: `${activated}/${rows.length} accounts activated${avgTtfv.length ? ` — avg time-to-value ${Math.round(avgTtfv.reduce((a, b) => a + b, 0) / avgTtfv.length)} days` : ''}.`,
          data: { rows, activated, total: rows.length },
        };
      }

      // ── Care ────────────────────────────────────────────────────────
      case 'care.open_case': {
        const accountId = params.accountId;
        const account = await db.account.findUnique({ where: { id: accountId } });
        if (!account) return { ok: false, agent: 'care', action, summary: 'Account not found', error: 'Account not found' };
        const subject = params.subject?.trim();
        if (!subject) return { ok: false, agent: 'care', action, summary: 'Subject is required', error: 'Missing subject' };
        const severity = ['low', 'normal', 'high', 'urgent'].includes(params.severity ?? '') ? params.severity! : 'normal';
        const slaHours = SUPPORT_SLA_HOURS[severity] ?? 24;
        const c = await db.supportCase.create({
          data: {
            accountId, subject, severity,
            category: params.category?.trim() || null,
            description: params.description?.trim() || null,
            status: 'open',
            slaDueAt: new Date(Date.now() + slaHours * 3600000),
          },
        });
        await recordEvent({
          eventType: 'support_case_opened', accountId, entityType: 'support_case', entityId: c.id,
          actorType: 'user', actorId: 'care',
          summary: `Support case opened for ${account.name}: "${subject}" (${severity}, SLA ${slaHours}h)`,
        });
        await computeHealthSnapshot(accountId, actor);
        return {
          ok: true, agent: 'care', action,
          summary: `Case opened (SLA due in ${slaHours}h) and health recomputed.`,
          data: { caseId: c.id, severity, slaHours },
        };
      }
      case 'care.resolve_case': {
        const caseId = params.caseId?.trim();
        if (!caseId) return { ok: false, agent: 'care', action, summary: 'caseId is required', error: 'Missing caseId' };
        const c = await db.supportCase.findUnique({ where: { id: caseId } });
        if (!c) return { ok: false, agent: 'care', action, summary: 'Case not found', error: 'Case not found' };
        const csatNum = params.csat ? parseInt(params.csat, 10) : null;
        await db.supportCase.update({
          where: { id: caseId },
          data: {
            status: 'resolved',
            resolvedAt: new Date(),
            firstResponseAt: c.firstResponseAt ?? new Date(),
            resolution: params.resolution?.trim() || null,
            rootCause: params.rootCause?.trim() || null,
            csat: csatNum && csatNum >= 1 && csatNum <= 5 ? csatNum : null,
          },
        });
        await recordEvent({
          eventType: 'support_case_resolved', accountId: c.accountId, entityType: 'support_case', entityId: caseId,
          actorType: 'user', actorId: 'care',
          summary: `Case resolved: "${c.subject}"${params.rootCause ? ` — root cause: ${params.rootCause}` : ''}`,
        });
        await computeHealthSnapshot(c.accountId, actor);
        return {
          ok: true, agent: 'care', action,
          summary: 'Case resolved; support-friction health component recomputed.',
          data: { caseId },
        };
      }

      // ── Pulse ───────────────────────────────────────────────────────
      case 'pulse.health_sweep': {
        const sweep = await sweepAllAccounts();
        return {
          ok: true, agent: 'pulse', action,
          summary: `Health sweep complete for ${sweep.swept} account(s): ${sweep.results.map((r) => `${r.account}=${r.state}(${r.overall})`).join(', ') || 'no accounts yet'}.`,
          data: sweep as unknown as Record<string, unknown>,
        };
      }
      case 'pulse.explain_health': {
        const accountId = params.accountId;
        const snap = await db.customerHealthSnapshot.findFirst({
          where: { accountId },
          orderBy: { computedAt: 'desc' },
        });
        if (!snap) {
          const account = await db.account.findUnique({ where: { id: accountId } });
          const computed = account ? await computeHealthSnapshot(accountId, actor) : null;
          if (computed) {
            return {
              ok: true, agent: 'pulse', action,
              summary: `First snapshot computed: ${computed.state} (${computed.overall}).`,
              data: computed as unknown as Record<string, unknown>,
            };
          }
          return { ok: false, agent: 'pulse', action, summary: 'Account not found', error: 'Account not found' };
        }
        let evidence: Record<string, string> = {};
        try { evidence = JSON.parse(snap.evidence ?? '{}') as Record<string, string>; } catch { /* empty */ }
        return {
          ok: true, agent: 'pulse', action,
          summary: `${snap.state} (${snap.overall}/100) — weakest: ${Object.entries(evidence).length ? 'see breakdown' : 'n/a'}.`,
          data: {
            overall: snap.overall, state: snap.state, prevState: snap.prevState,
            components: {
              outcomeProgress: snap.outcomeProgress, adoptionDepth: snap.adoptionDepth,
              stakeholderCoverage: snap.stakeholderCoverage, supportFriction: snap.supportFriction,
              relationshipSentiment: snap.relationshipSentiment, commercialStability: snap.commercialStability,
              externalRisk: snap.externalRisk,
            },
            evidence,
            recommendedAction: snap.recommendedAction,
            recommendedPlaybook: snap.recommendedPlaybook,
            computedAt: snap.computedAt.toISOString(),
          },
        };
      }
      case 'pulse.record_external_signal': {
        const accountId = params.accountId;
        const account = await db.account.findUnique({ where: { id: accountId } });
        if (!account) return { ok: false, agent: 'pulse', action, summary: 'Account not found', error: 'Account not found' };
        const signalType = params.signalType?.trim() || 'other';
        if (!EXTERNAL_SIGNAL_TYPES.includes(signalType as (typeof EXTERNAL_SIGNAL_TYPES)[number])) {
          return { ok: false, agent: 'pulse', action, summary: `signalType must be one of ${EXTERNAL_SIGNAL_TYPES.join(' | ')}`, error: 'Invalid signalType' };
        }
        const note = params.note?.trim();
        if (!note) return { ok: false, agent: 'pulse', action, summary: 'A note describing the observation is required (evidence-first)', error: 'Missing note' };
        const direction =
          params.direction === 'positive' ? 'positive' :
          params.direction === 'info' ? 'info' :
          params.direction === 'risk' ? 'risk' :
          (ADVERSE_SIGNAL_TYPES.has(signalType) ? 'risk' : 'info');
        await recordEvent({
          eventType: 'external_signal',
          accountId,
          entityType: 'account',
          entityId: accountId,
          actorType: actor.actorType,
          actorId: actor.actorId ?? 'pulse',
          summary: `External signal (${signalType}, ${direction}) for ${account.name}: ${note.slice(0, 180)}`,
          payload: { signalType, direction, note: note.slice(0, 500), sourceUrl: params.sourceUrl?.trim() || null },
        });
        const snapshot = await computeHealthSnapshot(accountId, actor);
        return {
          ok: true, agent: 'pulse', action,
          summary: `Signal recorded (${signalType}, ${direction}). Health recomputed: ${snapshot ? `${snapshot.state} (${snapshot.overall}) — external risk component: ${snapshot.components.externalRisk.score}` : 'n/a'}.`,
          data: {
            signalType, direction,
            externalRisk: snapshot ? { score: snapshot.components.externalRisk.score, evidence: snapshot.components.externalRisk.evidence } : null,
          },
          followUp: direction === 'risk' ? 'Risk signal — review the health breakdown and consider the save playbook before the renewal window.' : undefined,
        };
      }

      // ── Expand ──────────────────────────────────────────────────────
      case 'expand.scan_renewals': {
        const soon = new Date(Date.now() + 90 * 86400000);
        const accounts = await db.account.findMany({
          where: { renewalDate: { lte: soon, not: null }, state: { notIn: ['churned', 'opted_out'] } },
          include: { healthSnapshots: { orderBy: { computedAt: 'desc' }, take: 1 } },
          orderBy: { renewalDate: 'asc' },
        });
        const rows: Array<{ account: string; days: number; health: number | null; motion: string }> = [];
        for (const a of accounts) {
          const days = Math.round((a.renewalDate!.getTime() - Date.now()) / 86400000);
          const health = a.healthSnapshots[0]?.overall ?? null;
          const motion = days <= 30 ? 'URGENT: value proof pack + renewal conversation now'
            : (health ?? 0) < 60 ? 'At-risk renewal: remediate the weakest health component first'
            : 'Standard renewal: present the value proof pack';
          rows.push({ account: a.name, days, health, motion });
          await recordEvent({
            eventType: 'renewal_planning_started', accountId: a.id, entityType: 'account', entityId: a.id,
            actorType: 'agent', actorId: 'expand',
            summary: `Renewal planning started for ${a.name} — renewal in ${days} days`,
            payload: { days, health, motion },
          });
        }
        return {
          ok: true, agent: 'expand', action,
          summary: rows.length
            ? `${rows.length} account(s) in the renewal window: ${rows.map((r) => `${r.account} (${r.days}d)`).join(', ')}.`
            : 'No renewals due in the next 90 days.',
          data: { rows },
          followUp: rows.length ? 'Generate value proof packs for the closest renewals.' : undefined,
        };
      }
      case 'expand.value_proof': {
        const pack = await generateValueProofPack(params.accountId, actor);
        if (!pack) return { ok: false, agent: 'expand', action, summary: 'Account not found', error: 'Account not found' };
        return {
          ok: true, agent: 'expand', action,
          summary: `Value proof pack generated for ${pack.account.name}: ${pack.outcomes.length} outcome(s), ${pack.adoption.events30d} product events (30d), health ${pack.health?.overall ?? 'n/a'}.`,
          data: pack as unknown as Record<string, unknown>,
        };
      }
      case 'expand.propose_expansion': {
        const accountId = params.accountId;
        const evidenceText = params.evidence?.trim();
        if (!evidenceText) {
          return { ok: false, agent: 'expand', action, summary: 'Evidence of customer demand or a verified unmet need is REQUIRED (doc: never quota-driven upsell).', error: 'Missing evidence' };
        }
        const account = await db.account.findUnique({ where: { id: accountId } });
        if (!account) return { ok: false, agent: 'expand', action, summary: 'Account not found', error: 'Account not found' };
        const approval = await db.approvalRequest.create({
          data: {
            actionType: 'expansion_offer',
            requestedBy: 'expand',
            entityType: 'account',
            entityId: accountId,
            payload: JSON.stringify({ account: account.name, evidence: evidenceText }),
            riskLevel: 'medium',
            policyRule: 'expansion:requires_evidence_and_approval',
          },
        });
        await recordEvent({
          eventType: 'expansion_proposed', accountId, entityType: 'approval', entityId: approval.id,
          actorType: 'agent', actorId: 'expand',
          summary: `Expansion proposed for ${account.name} on evidence: ${evidenceText.slice(0, 150)}`,
          payload: { evidence: evidenceText },
        });
        return {
          ok: true, agent: 'expand', action,
          summary: 'Expansion offer drafted with evidence and routed to the approval inbox.',
          data: { approvalId: approval.id },
          followUp: 'Approve in the Approvals tab, then record expansion_accepted on acceptance.',
        };
      }

      // ── Voice ───────────────────────────────────────────────────────
      case 'voice.collect_feedback': {
        const accountId = params.accountId;
        const account = await db.account.findUnique({ where: { id: accountId } });
        if (!account) return { ok: false, agent: 'voice', action, summary: 'Account not found', error: 'Account not found' };
        const csatNum = params.csat ? parseInt(params.csat, 10) : null;
        if (!csatNum || csatNum < 1 || csatNum > 5) {
          return { ok: false, agent: 'voice', action, summary: 'A CSAT score of 1-5 is required', error: 'Invalid csat' };
        }
        await recordEvent({
          eventType: 'feedback_collected', accountId, entityType: 'account', entityId: accountId,
          actorType: 'user', actorId: 'voice',
          summary: `Feedback collected from ${account.name}: CSAT ${csatNum}/5${params.comment ? ` — "${params.comment.slice(0, 120)}"` : ''}`,
          payload: { csat: csatNum, comment: params.comment ?? null },
        });
        await computeHealthSnapshot(accountId, actor);
        return {
          ok: true, agent: 'voice', action,
          summary: `CSAT ${csatNum}/5 recorded — sentiment component updated.`,
          data: { csat: csatNum },
        };
      }
      case 'voice.request_advocacy': {
        const accountId = params.accountId;
        const account = await db.account.findUnique({
          where: { id: accountId },
          include: { outcomes: true, healthSnapshots: { orderBy: { computedAt: 'desc' }, take: 1 } },
        });
        if (!account) return { ok: false, agent: 'voice', action, summary: 'Account not found', error: 'Account not found' };
        const health = account.healthSnapshots[0]?.overall ?? 0;
        const achieved = account.outcomes.filter((o) => o.status === 'achieved');
        if (health < 75 || achieved.length === 0) {
          return {
            ok: false, agent: 'voice', action,
            summary: `Advocacy ask declined — preconditions not met (health ${health} < 75 or no achieved outcomes). Earned value first (doc: advocacy only after earned value).`,
            error: 'Preconditions not met',
            data: { health, achievedOutcomes: achieved.length },
          };
        }
        const approval = await db.approvalRequest.create({
          data: {
            actionType: 'advocacy_publish',
            requestedBy: 'voice',
            entityType: 'account',
            entityId: accountId,
            payload: JSON.stringify({
              account: account.name, format: params.format || 'reference',
              basis: `health ${health}, achieved outcomes: ${achieved.map((o) => o.goal).join('; ')}`,
            }),
            riskLevel: 'medium',
            policyRule: 'advocacy:permission_required',
          },
        });
        await recordEvent({
          eventType: 'advocacy_requested', accountId, entityType: 'approval', entityId: approval.id,
          actorType: 'agent', actorId: 'voice',
          summary: `Advocacy (${params.format || 'reference'}) requested for ${account.name} — pending customer permission`,
        });
        return {
          ok: true, agent: 'voice', action,
          summary: `Advocacy ask prepared (health ${health}, ${achieved.length} achieved outcome(s)) — awaiting permission & approval.`,
          data: { approvalId: approval.id },
        };
      }

      // ── Return ──────────────────────────────────────────────────────
      case 'return.analyze_churn': {
        const accountId = params.accountId;
        const account = await db.account.findUnique({
          where: { id: accountId },
          include: {
            supportCases: { orderBy: { createdAt: 'desc' }, take: 10 },
            healthSnapshots: { orderBy: { computedAt: 'asc' }, take: 20 },
            events: { where: { eventType: { in: ['churn_recorded', 'health_changed', 'support_case_escalated', 'onboarding_stalled', 'consent_withdrawn'] } }, orderBy: { createdAt: 'desc' }, take: 20 },
          },
        });
        if (!account) return { ok: false, agent: 'return', action, summary: 'Account not found', error: 'Account not found' };
        const trajectory = account.healthSnapshots.map((s) => `${s.computedAt.toISOString().slice(0, 10)}: ${s.state}(${s.overall})`);
        const churnEvent = account.events.find((e) => e.eventType === 'churn_recorded');
        const churnReason = churnEvent ? (JSON.parse(churnEvent.payload ?? '{}') as { reason?: string }).reason ?? churnEvent.summary : null;
        const openIssues = account.supportCases.filter((c) => c.status !== 'resolved' && c.status !== 'closed');
        const analysis = {
          account: account.name, state: account.state,
          churnedAt: churnEvent?.createdAt.toISOString() ?? null,
          churnReason,
          healthTrajectory: trajectory,
          signals: account.events.slice(0, 10).map((e) => `${e.createdAt.toISOString().slice(0, 10)} ${e.eventType}: ${e.summary}`),
          openIssues: openIssues.map((c) => c.subject),
          assessment: account.state === 'churned'
            ? (churnReason ? `Churned — recorded reason: ${churnReason}` : 'Churned — no reason recorded yet (add one for honest win-back evaluation)')
            : (account.healthSnapshots[account.healthSnapshots.length - 1]?.state === 'critical'
              ? 'CRITICAL — intervene now with the save playbook'
              : 'At risk — review the weakest health components'),
        };
        return {
          ok: true, agent: 'return', action,
          summary: `${analysis.assessment} Trajectory: ${trajectory.length ? trajectory[trajectory.length - 1] : 'no snapshots'}.`,
          data: analysis,
        };
      }
      case 'return.plan_win_back': {
        const accountId = params.accountId;
        const changedCondition = params.changedCondition?.trim();
        const account = await db.account.findUnique({ where: { id: accountId } });
        if (!account) return { ok: false, agent: 'return', action, summary: 'Account not found', error: 'Account not found' };
        if (account.state !== 'churned') {
          return { ok: false, agent: 'return', action, summary: `Account is "${account.state}", not churned — win-back applies to churned accounts only.`, error: 'Not churned' };
        }
        if (!changedCondition) {
          return { ok: false, agent: 'return', action, summary: 'A credible CHANGED CONDITION is required (doc: re-engage only when something changed).', error: 'Missing changedCondition' };
        }
        const churnEvent = await db.lifecycleEvent.findFirst({
          where: { accountId, eventType: 'churn_recorded' },
          orderBy: { createdAt: 'desc' },
        });
        if (churnEvent) {
          const daysSince = Math.round((Date.now() - churnEvent.createdAt.getTime()) / 86400000);
          if (daysSince < 60) {
            return {
              ok: false, agent: 'return', action,
              summary: `Cooldown active: churned ${daysSince} day(s) ago — respectful re-entry requires 60 days (doc: cooldown-respecting win-back).`,
              error: 'Cooldown active',
              data: { daysSinceChurn: daysSince },
            };
          }
        }
        const result = await triggerPlaybook('win_back', accountId, { actorType: 'user', actorId: 'return' });
        await recordEvent({
          eventType: 'win_back_initiated', accountId, entityType: 'account', entityId: accountId,
          actorType: 'user', actorId: 'return',
          summary: `Win-back initiated for ${account.name} on changed condition: ${changedCondition.slice(0, 150)}`,
          payload: { changedCondition },
        });
        return {
          ok: result.ok, agent: 'return', action,
          summary: result.ok
            ? `Win-back plan created (changed condition recorded) — offer pending human approval.`
            : (result.error ?? 'Win-back failed'),
          data: { changedCondition, approvalId: 'approvalId' in result ? result.approvalId : null },
        };
      }

      // ── Steward ─────────────────────────────────────────────────────
      case 'steward.compute_metrics': {
        const { metrics, computedAt } = await computeLifecycleMetrics();
        return {
          ok: true, agent: 'steward', action,
          summary: `Computed ${metrics.length} metrics with denominators (acquisition / customer / guardrails).`,
          data: { metrics, computedAt },
        };
      }
      case 'steward.record_decision': {
        const metric = params.metric?.trim();
        const decision = params.decision?.trim();
        if (!metric || !decision) {
          return { ok: false, agent: 'steward', action, summary: 'metric and decision are required', error: 'Missing params' };
        }
        const entry = await db.decisionLedgerEntry.create({
          data: {
            metric, threshold: params.threshold?.trim() || null,
            observedValue: params.observedValue?.trim() || null,
            decision, owner: params.owner?.trim() || null,
            agentAction: 'steward.record_decision',
            humanOverride: null,
            expectedOutcome: params.expectedOutcome?.trim() || null,
            accountId: params.accountId && params.accountId !== 'none' ? params.accountId : null,
            status: 'open',
          },
        });
        await recordEvent({
          eventType: 'decision_recorded', accountId: entry.accountId, entityType: 'decision', entityId: entry.id,
          actorType: 'user', actorId: 'steward',
          summary: `Decision recorded on metric "${metric}": ${decision.slice(0, 150)}`,
          payload: { metric, decision, owner: params.owner ?? null },
        });
        return {
          ok: true, agent: 'steward', action,
          summary: 'Decision recorded in the ledger.',
          data: { entryId: entry.id },
        };
      }
      case 'steward.update_decision_outcome': {
        const entryId = params.entryId?.trim();
        const postResult = params.postResult?.trim();
        const status = params.status?.trim() || 'succeeded';
        if (!entryId || !postResult) {
          return { ok: false, agent: 'steward', action, summary: 'entryId and postResult are required', error: 'Missing params' };
        }
        if (!['succeeded', 'failed', 'superseded', 'open'].includes(status)) {
          return { ok: false, agent: 'steward', action, summary: 'status must be succeeded | failed | superseded | open', error: 'Invalid status' };
        }
        const existing = await db.decisionLedgerEntry.findUnique({ where: { id: entryId } });
        if (!existing) return { ok: false, agent: 'steward', action, summary: 'Ledger entry not found', error: 'Not found' };
        const updated = await db.decisionLedgerEntry.update({
          where: { id: entryId },
          data: { postResult: postResult.slice(0, 1000), status },
        });
        await recordEvent({
          eventType: 'decision_outcome_updated',
          accountId: updated.accountId,
          entityType: 'decision',
          entityId: updated.id,
          actorType: 'user',
          actorId: 'steward',
          summary: `Decision outcome recorded on "${updated.metric}": ${status} — ${postResult.slice(0, 150)}`,
          payload: { status, postResult: postResult.slice(0, 500) },
        });
        return {
          ok: true, agent: 'steward', action,
          summary: `Decision on "${updated.metric}" closed as ${status}.`,
          data: { entryId: updated.id, status: updated.status },
          followUp: status === 'failed' ? 'Failed decision — record a corrective decision so the ledger shows what changed.' : undefined,
        };
      }
      case 'steward.audit_provenance': {
        const [totalLeads, leadsWithSources, totalAccounts, accountsWithDomain, totalPeople, verifiedPeople, events, decisions] = await Promise.all([
          db.lead.count(),
          db.lead.count({ where: { sources: { not: null } } }),
          db.account.count(),
          db.account.count({ where: { domain: { not: null } } }),
          db.person.count(),
          db.person.count({ where: { verificationStatus: 'verified' } }),
          db.lifecycleEvent.count(),
          db.decisionLedgerEntry.count(),
        ]);
        const pctFn = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : null);
        return {
          ok: true, agent: 'steward', action,
          summary: `Provenance: leads-with-source ${pctFn(leadsWithSources, totalLeads)}%, accounts-with-domain ${pctFn(accountsWithDomain, totalAccounts)}%, verified people ${pctFn(verifiedPeople, totalPeople)}%, ${events} lifecycle events, ${decisions} ledger decisions.`,
          data: {
            leads: { total: totalLeads, withSources: leadsWithSources },
            accounts: { total: totalAccounts, withDomain: accountsWithDomain },
            people: { total: totalPeople, verified: verifiedPeople },
            events, decisions,
          },
        };
      }

      default:
        return { ok: false, agent: agent.slug, action, summary: `Unknown action "${action}" for ${agent.name}`, error: 'Unknown action' };
    }
  } catch (error) {
    console.error(`[lifecycle] action ${slug}.${action} failed:`, error);
    return {
      ok: false, agent: agent.slug, action,
      summary: 'Action failed unexpectedly',
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

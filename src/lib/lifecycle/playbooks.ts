/**
 * Lifecycle playbooks (doc §7 phases, §13 launch checklist).
 * ==================================================================
 *
 * Playbooks are the executable form of lifecycle strategy: each has
 * entry criteria, a concrete step plan, an owning agent, and produces
 * a real artifact (plan + events + any required approval requests).
 * Triggering a playbook NEVER auto-sends anything customer-facing —
 * customer-impacting steps route through the approval inbox.
 */

import { db } from '@/lib/db';
import { recordEvent } from './events';
import type { PlaybookId } from './types';

export interface PlaybookDef {
  id: PlaybookId;
  name: string;
  agent: string;
  phase: string;
  description: string;
  steps: string[];
  exitCriteria: string;
}

export const PLAYBOOKS: PlaybookDef[] = [
  {
    id: 'renewal_save',
    name: 'Renewal Save',
    agent: 'expand',
    phase: 'Renewal',
    description: 'Start renewal planning early, package proof of value, surface risks before the renewal window closes.',
    steps: [
      'Generate the value proof pack (outcomes, adoption, support history)',
      'Review health components with the customer success owner',
      'Remediate the weakest health component before the renewal conversation',
      'Draft renewal terms (pricing exceptions require approval)',
      'Confirm renewal and record renewal_accepted',
    ],
    exitCriteria: 'Renewal accepted, or a reason-coded churn decision with approval.',
  },
  {
    id: 'win_back',
    name: 'Win-back',
    agent: 'return',
    phase: 'Win-back',
    description: 'Respectful re-entry for lost customers — only on a credible changed condition, cooldown-respecting.',
    steps: [
      'Analyze the reason-coded churn history',
      'Verify the changed condition (new need, product fix, team change)',
      'Respect the cooldown window — no re-entry inside 60 days of churn',
      'Draft the win-back offer (requires human approval)',
      'On acceptance: transition the account to won_back and restart onboarding',
    ],
    exitCriteria: 'Win-back accepted (account → won_back) or explicitly declined.',
  },
  {
    id: 'expansion_evidence',
    name: 'Evidence-based Expansion',
    agent: 'expand',
    phase: 'Expansion',
    description: 'Expand only on evidence of customer demand or a verified unmet need — never quota-driven.',
    steps: [
      'Verify usage breadth and outcome attainment support an expansion',
      'Identify the customer-requested or verified-unmet use case',
      'Build the expansion business case with usage evidence',
      'Route the expansion offer through the approval inbox',
      'On approval: present, then record expansion_accepted',
    ],
    exitCriteria: 'Expansion accepted, declined, or deferred with a re-check date.',
  },
  {
    id: 'advocacy_request',
    name: 'Advocacy Ask',
    agent: 'voice',
    phase: 'Advocacy',
    description: 'Ask for reviews, references or referrals only after earned value and with explicit permission.',
    steps: [
      'Precondition check: health ≥ 75 and at least one achieved outcome',
      'Select the advocacy format (reference, review, referral, case study)',
      'Request permission — never publish without explicit approval',
      'On approval: coordinate the advocacy artifact and record advocacy_approved',
    ],
    exitCriteria: 'Permissioned advocacy recorded, or a polite decline logged.',
  },
  {
    id: 'onboarding_recovery',
    name: 'Onboarding Recovery',
    agent: 'welcome',
    phase: 'Onboarding',
    description: 'Detect stalled setup, unblock dependencies, and re-commit the customer to first value.',
    steps: [
      'Identify the stalled milestone and its blocker',
      'Assign an owner and a new due date',
      'Communicate the recovery plan to the customer',
      'Track to completion — escalate if stalled > 14 days',
    ],
    exitCriteria: 'Onboarding plan back to active with milestones completing.',
  },
  {
    id: 'activation_nudge',
    name: 'Activation Nudge',
    agent: 'activate',
    phase: 'Activation',
    description: 'Move the customer from logged-in to achieving the intended outcome.',
    steps: [
      'Verify the activation milestone is defined',
      'Check product events for the critical workflow',
      'Send enablement guidance for the missing step (in-product or email)',
      'Confirm the first-value event and record actualFirstValueAt',
    ],
    exitCriteria: 'First value achieved and recorded.',
  },
  {
    id: 'executive_alignment',
    name: 'Executive Alignment',
    agent: 'liaison',
    phase: 'Adoption',
    description: 'Strengthen the champion and connect executives when stakeholder coverage is thin.',
    steps: [
      'Map missing committee roles (executive sponsor, economic buyer)',
      'Prepare the executive briefing with value evidence',
      'Request the introduction through the champion',
      'Log the meeting and its commitments',
    ],
    exitCriteria: 'Executive sponsor engaged and recorded in the buying committee.',
  },
  {
    id: 'service_recovery',
    name: 'Service Recovery',
    agent: 'care',
    phase: 'Support',
    description: 'Resolve escalated issues, protect trust, and feed root causes back into health.',
    steps: [
      'Acknowledge and triage the escalated case within SLA',
      'Assign a resolution owner and communicate honestly',
      'Resolve, capture root cause and CSAT',
      'If trust was damaged: propose service credits (requires approval)',
    ],
    exitCriteria: 'Case resolved with root cause recorded; CSAT collected.',
  },
  {
    id: 'meeting_prep',
    name: 'Meeting Prep',
    agent: 'liaison',
    phase: 'Conversation',
    description: 'Enter every customer conversation with a brief: attendees, context, commitments, objections.',
    steps: [
      'Pull the account 360 (health, outcomes, open issues, last commitments)',
      'Generate the meeting brief with talking points',
      'Capture commitments and next steps during the meeting',
      'Log the meeting and create follow-up tasks',
    ],
    exitCriteria: 'Meeting held with accountable next steps recorded.',
  },
];

export function getPlaybook(id: string): PlaybookDef | undefined {
  return PLAYBOOKS.find((p) => p.id === id);
}

/** Trigger a playbook on an account: records the trigger, creates the working
 *  plan as events, and creates any approval the playbook's autonomy matrix
 *  requires. Returns the executable plan. */
export async function triggerPlaybook(
  playbookId: PlaybookId,
  accountId: string,
  actor: { actorType: 'user' | 'agent' | 'system'; actorId?: string | null } = { actorType: 'user', actorId: null },
) {
  const def = getPlaybook(playbookId);
  if (!def) return { ok: false as const, error: `Unknown playbook "${playbookId}"` };
  const account = await db.account.findUnique({ where: { id: accountId } });
  if (!account) return { ok: false as const, error: 'Account not found' };

  await recordEvent({
    eventType: 'playbook_triggered',
    accountId,
    entityType: 'playbook',
    entityId: playbookId,
    actorType: actor.actorType,
    actorId: actor.actorId ?? def.agent,
    summary: `Playbook "${def.name}" triggered for ${account.name}`,
    payload: { steps: def.steps, owner: def.agent, phase: def.phase },
  });

  // Playbooks with customer-impacting commercial moves open an approval so a
  // human stays accountable (doc §11 human accountability).
  if (['win_back', 'expansion_evidence', 'advocacy_request'].includes(playbookId)) {
    const approval = await db.approvalRequest.create({
      data: {
        actionType: playbookId === 'win_back' ? 'win_back_offer' : playbookId === 'advocacy_request' ? 'advocacy_publish' : 'expansion_offer',
        requestedBy: def.agent,
        entityType: 'account',
        entityId: accountId,
        payload: JSON.stringify({ playbook: def.id, name: def.name, steps: def.steps }),
        riskLevel: 'medium',
        policyRule: `playbook:${def.id}`,
      },
    });
    await recordEvent({
      eventType: 'approval_requested',
      accountId,
      entityType: 'approval',
      entityId: approval.id,
      actorType: 'agent',
      actorId: def.agent,
      summary: `"${def.name}" playbook needs human approval before customer-facing steps`,
    });
    return { ok: true as const, def, approvalId: approval.id };
  }

  return { ok: true as const, def, approvalId: null };
}

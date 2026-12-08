/**
 * Account lifecycle state machine (doc §4.2 / Gap 1 / Gap 3).
 * ==================================================================
 *
 * Agents PROPOSE transitions; this policy-controlled state machine
 * decides whether a transition is valid, and whether it requires a
 * human approval first (autonomy matrix, doc Gap 5). Derived from the
 * nine-stage Flow pipeline: a Lead reaching closed_won hands off into
 * the customer lifecycle here.
 */

import { db } from '@/lib/db';
import { ACCOUNT_STATES, APPROVED_TRANSITIONS, type AccountState } from './types';
import { recordEvent } from './events';
import { upsertSuppression } from './consent';

export interface TransitionCheck {
  valid: boolean;
  requiresApproval: boolean;
  reason: string;
}

/** Policy check: is `from -> to` allowed, and does it need a human? */
export function checkTransition(from: string, to: string): TransitionCheck {
  if (!ACCOUNT_STATES.includes(to as AccountState)) {
    return { valid: false, requiresApproval: false, reason: `Unknown target state "${to}"` };
  }
  if (from === to) {
    return { valid: false, requiresApproval: false, reason: 'Account is already in this state' };
  }
  const key = `${from}->${to}`;
  if (APPROVED_TRANSITIONS.has(key)) {
    return {
      valid: true,
      requiresApproval: true,
      reason: `Transition ${key} is a customer-impacting decision (autonomy matrix) and requires human approval`,
    };
  }
  // Forward progression is agent-applicable; anything else (e.g. backwards)
  // is rejected — history is preserved via events, not by rewinding state.
  const forward: Record<string, string[]> = {
    prospect: ['onboarding', 'opted_out'],
    onboarding: ['activating', 'churned'],
    activating: ['adopting', 'churned'],
    adopting: ['value_delivered', 'churned'],
    value_delivered: ['renewing', 'churned'],
    renewing: ['expanded', 'churned', 'value_delivered'],
    expanded: ['renewing', 'churned', 'value_delivered'],
    churned: ['won_back'],
    won_back: ['onboarding', 'activating'],
    opted_out: [],
  };
  const allowed = forward[from] ?? [];
  if (allowed.includes(to)) {
    return { valid: true, requiresApproval: false, reason: 'Forward lifecycle transition' };
  }
  return {
    valid: false,
    requiresApproval: false,
    reason: `Transition ${key} is not part of the lifecycle state machine`,
  };
}

export interface ApplyTransitionResult {
  ok: boolean;
  state?: string;
  reason: string;
  approvalId?: string;
}

/**
 * Apply a lifecycle state transition. If the transition requires human
 * approval (churn, expansion, opt-out), an ApprovalRequest is created
 * instead and the state only changes once it is approved — at which point
 * the approval executor re-invokes this function with viaApproval=true so
 * the already-human-approved transition applies WITHOUT re-queueing itself
 * (fixes the approval → re-approval infinite loop).
 */
export async function applyAccountTransition(
  accountId: string,
  to: string,
  actor: { actorType: 'user' | 'agent' | 'system'; actorId?: string | null },
  note?: string,
  options: { viaApproval?: boolean } = {},
): Promise<ApplyTransitionResult> {
  const account = await db.account.findUnique({ where: { id: accountId } });
  if (!account) return { ok: false, reason: 'Account not found' };

  const check = checkTransition(account.state, to);
  if (!check.valid) return { ok: false, reason: check.reason };

  if (check.requiresApproval && !options.viaApproval) {
    const approval = await db.approvalRequest.create({
      data: {
        actionType: to === 'churned' ? 'stage_transition' : to === 'opted_out' ? 'data_deletion' : 'expansion_offer',
        requestedBy: actor.actorId ?? actor.actorType,
        entityType: 'account',
        entityId: accountId,
        payload: JSON.stringify({
          transition: `${account.state}->${to}`,
          accountName: account.name,
          note: note ?? null,
        }),
        riskLevel: 'high',
        policyRule: `autonomy-matrix:${account.state}->${to}`,
      },
    });
    await recordEvent({
      eventType: 'approval_requested',
      accountId,
      entityType: 'approval',
      entityId: approval.id,
      actorType: actor.actorType,
      actorId: actor.actorId ?? null,
      summary: `Transition ${account.state} → ${to} for ${account.name} requires human approval`,
      payload: { transition: `${account.state}->${to}`, note: note ?? null },
    });
    return {
      ok: true,
      state: account.state,
      reason: 'Transition queued for human approval (autonomy matrix)',
      approvalId: approval.id,
    };
  }

  await db.account.update({ where: { id: accountId }, data: { state: to } });
  const milestoneEvent =
    to === 'churned' ? 'churn_recorded' :
    to === 'won_back' ? 'win_back_accepted' :
    to === 'renewing' ? 'renewal_accepted' :
    to === 'expanded' ? 'expansion_accepted' :
    to === 'adopting' ? 'activation_achieved' :
    'account_state_changed';
  await recordEvent({
    eventType: milestoneEvent,
    accountId,
    entityType: 'account',
    entityId: accountId,
    actorType: actor.actorType,
    actorId: actor.actorId ?? null,
    summary: `Account ${account.name}: ${account.state} → ${to}${note ? ` (${note})` : ''}`,
    payload: { from: account.state, to },
  });

  // ── Two-way sync (doc Gap 10): the customer graph and the lead pipeline
  //    must never disagree. Churn closes linked leads; opt-out suppresses
  //    every known contact identifier immediately.
  if (to === 'churned') {
    const linkedLeads = await db.lead.findMany({
      where: {
        accountId,
        stage: { notIn: ['closed_won', 'closed_lost'] },
      },
      select: { id: true, companyName: true, stage: true },
    });
    for (const lead of linkedLeads) {
      await db.lead.update({ where: { id: lead.id }, data: { stage: 'closed_lost' } });
      await recordEvent({
        eventType: 'lead_stage_changed',
        accountId,
        entityType: 'lead',
        entityId: lead.id,
        actorType: 'system',
        actorId: 'state-machine',
        summary: `Lead "${lead.companyName}" ${lead.stage} → closed_lost (account churned)`,
        payload: { from: lead.stage, to: 'closed_lost', cause: 'account_churned' },
      });
    }
  }
  if (to === 'opted_out') {
    const [people, accountRow] = await Promise.all([
      db.person.findMany({ where: { accountId }, select: { email: true, phone: true } }),
      db.account.findUnique({ where: { id: accountId }, select: { domain: true } }),
    ]);
    const suppressed: string[] = [];
    for (const p of people) {
      if (p.email) { await upsertSuppression(p.email, 'email', 'opt_out', 'account-opt-out'); suppressed.push(p.email); }
      if (p.phone) { await upsertSuppression(p.phone, 'phone', 'opt_out', 'account-opt-out'); suppressed.push(p.phone); }
    }
    if (accountRow?.domain) {
      await upsertSuppression(accountRow.domain, 'domain', 'opt_out', 'account-opt-out');
      suppressed.push(accountRow.domain);
    }
    await recordEvent({
      eventType: 'customer_opted_out',
      accountId,
      entityType: 'account',
      entityId: accountId,
      actorType: 'system',
      actorId: 'state-machine',
      summary: `Account ${account.name} opted out — ${suppressed.length} identifier(s) suppressed globally`,
      payload: { suppressed },
    });
  }

  return { ok: true, state: to, reason: 'Transition applied' };
}

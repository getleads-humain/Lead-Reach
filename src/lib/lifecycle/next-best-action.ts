/**
 * Next-best-action engine (doc §4.3: "What is the next best action?").
 * ==================================================================
 *
 * Rules-driven, evidence-carrying recommendations. Every recommendation
 * states the evidence that triggered it, the owning agent and the
 * playbook (if any) that executes it. Deterministic — no LLM.
 */

import { db } from '@/lib/db';
import type { PlaybookId } from './types';

export interface NextBestAction {
  priority: number;            // 1 (highest) … 10
  account: string;
  accountId: string;
  action: string;
  evidence: string;
  agent: string;
  playbook: PlaybookId | null;
}

const DAY = 24 * 60 * 60 * 1000;

export async function computeNextBestActions(accountId?: string): Promise<NextBestAction[]> {
  const accounts = accountId
    ? await db.account.findMany({ where: { id: accountId } })
    : await db.account.findMany();
  const actions: NextBestAction[] = [];

  for (const account of accounts) {
    const [plan, latestHealth, contracts, openCases, recentEvents, outcomes] = await Promise.all([
      db.onboardingPlan.findUnique({ where: { accountId: account.id }, include: { milestones: true } }),
      db.customerHealthSnapshot.findFirst({ where: { accountId: account.id }, orderBy: { computedAt: 'desc' } }),
      db.contract.findMany({ where: { accountId: account.id } }),
      db.supportCase.findMany({ where: { accountId: account.id, status: { in: ['open', 'in_progress', 'waiting_customer', 'escalated'] } } }),
      db.productEvent.findMany({ where: { accountId: account.id, occurredAt: { gte: new Date(Date.now() - 14 * DAY) } }, select: { eventType: true } }),
      db.outcome.findMany({ where: { accountId: account.id } }),
    ]);

    const health = latestHealth?.overall ?? null;
    const healthState = latestHealth?.state ?? null;
    const renewalDates = contracts.map((c) => c.renewalDate).filter((d): d is Date => d != null);
    const daysToRenewal = renewalDates.length ? Math.min(...renewalDates.map((d) => (d.getTime() - Date.now()) / DAY)) : null;

    // ── Support SLA breach beats everything ──
    const breached = openCases.filter((c) => c.slaDueAt && c.slaDueAt.getTime() < Date.now());
    if (breached.length) {
      actions.push({
        priority: 1, account: account.name, accountId: account.id,
        action: `Resolve ${breached.length} SLA-breached support case(s) — trust is at stake`,
        evidence: `Case "${breached[0].subject}" breached its SLA ${Math.round((Date.now() - breached[0].slaDueAt!.getTime()) / DAY)}d ago`,
        agent: 'care', playbook: 'service_recovery',
      });
    }

    // ── Critical health ──
    if (healthState === 'critical' || healthState === 'at_risk') {
      actions.push({
        priority: 2, account: account.name, accountId: account.id,
        action: `Run the ${healthState === 'critical' ? 'save' : 'service-recovery'} playbook — health is ${healthState} (${health})`,
        evidence: latestHealth?.recommendedAction ?? 'Health snapshot evidence',
        agent: healthState === 'critical' ? 'return' : 'pulse',
        playbook: healthState === 'critical' ? 'win_back' : 'service_recovery',
      });
    }

    // ── Monitor state: schedule an adoption check-in before it degrades ──
    if (healthState === 'monitor') {
      actions.push({
        priority: 5, account: account.name, accountId: account.id,
        action: 'Schedule an adoption check-in — health is in the monitor band',
        evidence: latestHealth?.recommendedAction ?? `Health ${health ?? 'n/a'} (monitor)`,
        agent: 'pulse', playbook: 'activation_nudge',
      });
    }

    // ── Stalled onboarding ──
    if (plan && plan.status === 'active') {
      const overdue = plan.milestones
        .filter((m) => m.status === 'pending' && m.dueDate && m.dueDate.getTime() < Date.now())
        .sort((a, b) => (a.dueDate?.getTime() ?? 0) - (b.dueDate?.getTime() ?? 0));
      if (overdue.length) {
        actions.push({
          priority: 3, account: account.name, accountId: account.id,
          action: `Unblock onboarding milestone "${overdue[0].title}"`,
          evidence: `${overdue.length} milestone(s) overdue — first one was due ${overdue[0].dueDate!.toISOString().slice(0, 10)}`,
          agent: 'welcome', playbook: 'onboarding_recovery',
        });
      }
      if (plan.targetFirstValueAt && !plan.actualFirstValueAt && plan.targetFirstValueAt.getTime() < Date.now()) {
        actions.push({
          priority: 3, account: account.name, accountId: account.id,
          action: 'First value is past due — run the activation nudge',
          evidence: `Target first value was ${plan.targetFirstValueAt.toISOString().slice(0, 10)}`,
          agent: 'activate', playbook: 'activation_nudge',
        });
      }
    }

    // ── Renewal window ──
    if (daysToRenewal != null && daysToRenewal <= 90 && !['churned', 'opted_out'].includes(account.state)) {
      const alreadyPlanning = await db.lifecycleEvent.findFirst({
        where: { accountId: account.id, eventType: 'renewal_planning_started', createdAt: { gte: new Date(Date.now() - 30 * DAY) } },
      });
      if (!alreadyPlanning) {
        actions.push({
          priority: daysToRenewal <= 30 ? 2 : 4,
          account: account.name, accountId: account.id,
          action: `Start renewal planning — renewal in ${Math.round(daysToRenewal)} days`,
          evidence: `Renewal date ${renewalDates[0]?.toISOString().slice(0, 10)}; health ${health ?? 'not yet computed'}`,
          agent: 'expand', playbook: 'renewal_save',
        });
      }
    }

    // ── No usage in 14 days while in adoption phases ──
    if (['activating', 'adopting', 'value_delivered'].includes(account.state) && recentEvents.length === 0) {
      actions.push({
        priority: 5, account: account.name, accountId: account.id,
        action: 'No product usage in 14 days — send an activation nudge',
        evidence: `Account state ${account.state} but zero product events in the last 14 days`,
        agent: 'activate', playbook: 'activation_nudge',
      });
    }

    // ── Advocacy window ──
    if (outcomes.some((o) => o.status === 'achieved') && (health ?? 0) >= 75 && !['churned', 'opted_out'].includes(account.state)) {
      const askedRecently = await db.lifecycleEvent.findFirst({
        where: { accountId: account.id, eventType: 'advocacy_requested', createdAt: { gte: new Date(Date.now() - 90 * DAY) } },
      });
      if (!askedRecently) {
        actions.push({
          priority: 6, account: account.name, accountId: account.id,
          action: 'Ask for advocacy — value is proven and health is high',
          evidence: `${outcomes.filter((o) => o.status === 'achieved').length} outcome(s) achieved, health ${health}`,
          agent: 'voice', playbook: 'advocacy_request',
        });
      }
    }

    // ── Missing foundations ──
    if (outcomes.length === 0 && !['prospect', 'churned', 'opted_out'].includes(account.state)) {
      actions.push({
        priority: 7, account: account.name, accountId: account.id,
        action: 'Define the first-value outcome (no outcomes on record)',
        evidence: 'Health component "Outcome Progress" scores 0 without declared goals',
        agent: 'activate', playbook: null,
      });
    }
    if (account.state === 'prospect') {
      actions.push({
        priority: 8, account: account.name, accountId: account.id,
        action: 'Prospect account — advance the deal or verify it should be a customer',
        evidence: `Account state is "prospect"; link a won lead via Relay when the deal closes`,
        agent: 'relay', playbook: null,
      });
    }
  }

  return actions.sort((a, b) => a.priority - b.priority).slice(0, accountId ? 10 : 40);
}

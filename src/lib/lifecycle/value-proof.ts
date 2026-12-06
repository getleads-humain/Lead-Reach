/**
 * Value proof pack (doc §4.3, Phase G/H, Expand agent).
 * ==================================================================
 *
 * Customer-facing evidence package: outcomes achieved, adoption,
 * open issues, business impact, and next opportunities. Everything in
 * the pack is sourced from real records — nothing is invented. Used
 * for renewals and expansion conversations.
 */

import { db } from '@/lib/db';
import { recordEvent } from './events';
import { computeHealthSnapshot } from './health';

const DAY = 24 * 60 * 60 * 1000;

export interface ValueProofPack {
  account: { id: string; name: string; state: string; renewalDate: string | null };
  health: { overall: number; state: string; weakestComponent: string | null } | null;
  outcomes: Array<{ goal: string; status: string; progressPct: number | null; unit: string | null; evidence: string | null }>;
  adoption: { events30d: number; workflows30d: number; distinctFeatures: number; lastActivity: string | null };
  support: { open: number; resolved: number; avgCsat: number | null };
  commitments: string[];
  nextOpportunities: string[];
  generatedAt: string;
}

export async function generateValueProofPack(accountId: string, actor: { actorType: 'user' | 'agent' | 'system'; actorId?: string | null } = { actorType: 'agent', actorId: 'expand' }): Promise<ValueProofPack | null> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    include: {
      outcomes: true,
      contracts: { select: { renewalDate: true } },
      supportCases: { select: { status: true, csat: true } },
      people: { select: { fullName: true, committeeRole: true } },
    },
  });
  if (!account) return null;

  const since30 = new Date(Date.now() - 30 * DAY);
  const [events, health] = await Promise.all([
    db.productEvent.findMany({ where: { accountId, occurredAt: { gte: since30 } }, select: { eventType: true, feature: true, occurredAt: true }, orderBy: { occurredAt: 'desc' } }),
    computeHealthSnapshot(accountId, actor),
  ]);

  const outcomes = account.outcomes.map((o) => {
    let progressPct: number | null = null;
    if (o.baseline != null && o.target != null && o.current != null && o.target !== o.baseline) {
      progressPct = Math.max(0, Math.min(100, Math.round(((o.current - o.baseline) / (o.target - o.baseline)) * 100)));
    } else if (o.status === 'achieved') progressPct = 100;
    return { goal: o.goal, status: o.status, progressPct, unit: o.unit, evidence: o.evidence };
  });

  const openCases = account.supportCases.filter((c) => ['open', 'in_progress', 'waiting_customer', 'escalated'].includes(c.status));
  const resolvedCases = account.supportCases.filter((c) => c.status === 'resolved' || c.status === 'closed');
  const csatScores = resolvedCases.map((c) => c.csat).filter((c): c is number => c != null);

  const renewalDates = account.contracts.map((c) => c.renewalDate).filter((d): d is Date => d != null);
  const daysToRenewal = renewalDates.length ? Math.round((renewalDates[0].getTime() - Date.now()) / DAY) : null;

  const nextOpportunities: string[] = [];
  if (outcomes.some((o) => o.status === 'achieved')) {
    nextOpportunities.push('Outcomes achieved — a next-tier use case can build on proven value (evidence-based expansion).');
  }
  if (events.length > 20) {
    nextOpportunities.push(`Strong adoption (${events.length} product events in 30d) — additional seats or teams are a verified need candidate.`);
  }
  const missingRoles = ['champion', 'economic_buyer', 'decision_maker'].filter((r) => !account.people.some((p) => p.committeeRole === r));
  if (missingRoles.length) {
    nextOpportunities.push(`Committee gap: no ${missingRoles.join('/')} mapped — an executive-alignment motion strengthens the relationship.`);
  }
  if (nextOpportunities.length === 0) {
    nextOpportunities.push('No expansion signal yet — adoption and outcomes need strengthening first (honest assessment).');
  }

  const pack: ValueProofPack = {
    account: {
      id: account.id,
      name: account.name,
      state: account.state,
      renewalDate: renewalDates[0]?.toISOString() ?? null,
    },
    health: health
      ? {
          overall: health.overall,
          state: health.state,
          weakestComponent:
            (Object.entries(health.components).sort((a, b) => a[1].score - b[1].score)[0]?.[0]) ?? null,
        }
      : null,
    outcomes,
    adoption: {
      events30d: events.length,
      workflows30d: events.filter((e) => e.eventType === 'workflow_completed').length,
      distinctFeatures: new Set(events.map((e) => e.feature || e.eventType)).size,
      lastActivity: events[0]?.occurredAt.toISOString() ?? null,
    },
    support: {
      open: openCases.length,
      resolved: resolvedCases.length,
      avgCsat: csatScores.length ? Math.round((csatScores.reduce((a, b) => a + b, 0) / csatScores.length) * 10) / 10 : null,
    },
    commitments: [
      daysToRenewal != null && daysToRenewal <= 90
        ? `Renewal in ${daysToRenewal} days — present this pack in the renewal conversation.`
        : 'No near-term renewal — use this pack for the quarterly business review.',
    ],
    nextOpportunities,
    generatedAt: new Date().toISOString(),
  };

  await recordEvent({
    eventType: 'value_proof_generated',
    accountId,
    entityType: 'account',
    entityId: accountId,
    actorType: actor.actorType,
    actorId: actor.actorId ?? 'expand',
    summary: `Value proof pack generated for ${account.name} (health ${health?.overall ?? 'n/a'}, ${outcomes.length} outcome(s))`,
  });

  return pack;
}

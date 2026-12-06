import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { getAccountTimeline } from '@/lib/lifecycle/events';
import { applyAccountTransition } from '@/lib/lifecycle/state-machine';
import { computeNextBestActions } from '@/lib/lifecycle/next-best-action';

/**
 * GET    /api/lifecycle/accounts/[id] — the Account 360 payload (doc §4.3):
 *          profile, buying committee, opportunities, contract, onboarding,
 *          outcomes, support, health history, timeline, next best actions.
 * PATCH  /api/lifecycle/accounts/[id] — lifecycle state transition (policy-gated).
 * DELETE /api/lifecycle/accounts/[id] — right-to-erasure: deletes the customer
 *          graph for this account and records an audit event (doc §11).
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const account = await db.account.findUnique({
      where: { id },
      include: {
        people: { orderBy: { createdAt: 'asc' } },
        opportunities: { orderBy: { createdAt: 'desc' } },
        contracts: { orderBy: { createdAt: 'desc' } },
        onboardingPlan: { include: { milestones: { orderBy: { order: 'asc' } } } },
        outcomes: { orderBy: { createdAt: 'asc' } },
        supportCases: { orderBy: { createdAt: 'desc' } },
        healthSnapshots: { orderBy: { computedAt: 'desc' }, take: 30 },
        leads: { select: { id: true, displayName: true, stage: true, leadTier: true, leadScore: true, updatedAt: true }, orderBy: { updatedAt: 'desc' } },
        parent: { select: { id: true, name: true } },
        children: { select: { id: true, name: true } },
      },
    });
    if (!account) return NextResponse.json({ error: 'Account not found' }, { status: 404 });

    const [timeline, nba] = await Promise.all([
      getAccountTimeline(id, 150),
      computeNextBestActions(id),
    ]);

    const latestHealth = account.healthSnapshots[0];
    let healthEvidence: Record<string, string> = {};
    if (latestHealth?.evidence) {
      try { healthEvidence = JSON.parse(latestHealth.evidence) as Record<string, string>; } catch { /* empty */ }
    }

    return NextResponse.json({
      account: {
        id: account.id, name: account.name, domain: account.domain, industry: account.industry,
        country: account.country, city: account.city, employeeCount: account.employeeCount,
        state: account.state, tier: account.tier, mrr: account.mrr,
        renewalDate: account.renewalDate?.toISOString() ?? null,
        notes: account.notes, sourceLeadId: account.sourceLeadId,
        parent: account.parent, children: account.children,
        createdAt: account.createdAt.toISOString(), updatedAt: account.updatedAt.toISOString(),
      },
      people: account.people,
      opportunities: account.opportunities.map((o) => ({
        ...o,
        mutualActionPlan: o.mutualActionPlan ? safeParse(o.mutualActionPlan) : null,
      })),
      contracts: account.contracts.map((c) => ({ ...c, terms: c.terms ? safeParse(c.terms) : null })),
      onboarding: account.onboardingPlan
        ? {
            ...account.onboardingPlan,
            milestones: account.onboardingPlan.milestones,
          }
        : null,
      outcomes: account.outcomes,
      supportCases: account.supportCases,
      health: latestHealth
        ? {
            overall: latestHealth.overall, state: latestHealth.state, prevState: latestHealth.prevState,
            components: {
              outcomeProgress: latestHealth.outcomeProgress,
              adoptionDepth: latestHealth.adoptionDepth,
              stakeholderCoverage: latestHealth.stakeholderCoverage,
              supportFriction: latestHealth.supportFriction,
              relationshipSentiment: latestHealth.relationshipSentiment,
              commercialStability: latestHealth.commercialStability,
              externalRisk: latestHealth.externalRisk,
            },
            evidence: healthEvidence,
            recommendedAction: latestHealth.recommendedAction,
            recommendedPlaybook: latestHealth.recommendedPlaybook,
            computedAt: latestHealth.computedAt.toISOString(),
          }
        : null,
      healthHistory: account.healthSnapshots.map((s) => ({ overall: s.overall, state: s.state, computedAt: s.computedAt.toISOString() })).reverse(),
      leads: account.leads,
      timeline,
      nextBestActions: nba,
    });
  } catch (error) {
    console.error('[lifecycle/account 360] failed:', error);
    return NextResponse.json({ error: 'Failed to load account' }, { status: 500 });
  }
}

function safeParse(json: string): unknown {
  try { return JSON.parse(json); } catch { return json; }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = (await request.json()) as { state?: string; note?: string; tier?: string; mrr?: number; notes?: string; renewalDate?: string };
    const account = await db.account.findUnique({ where: { id } });
    if (!account) return NextResponse.json({ error: 'Account not found' }, { status: 404 });

    // Simple field updates (no state change)
    if (!body.state) {
      const update: Record<string, unknown> = {};
      if (body.tier != null) update.tier = body.tier;
      if (body.mrr != null) update.mrr = body.mrr;
      if (body.notes != null) update.notes = body.notes;
      if (body.renewalDate != null) {
        const parsed = new Date(body.renewalDate);
        if (Number.isNaN(parsed.getTime())) {
          return NextResponse.json({ error: 'renewalDate must be an ISO date string' }, { status: 400 });
        }
        update.renewalDate = parsed;
        // Keep the contract in sync so health/commercial views agree
        await db.contract.updateMany({ where: { accountId: id }, data: { renewalDate: parsed } });
      }
      if (Object.keys(update).length === 0) {
        return NextResponse.json({ error: 'Nothing to update — provide state, tier, mrr, renewalDate or notes' }, { status: 400 });
      }
      const updated = await db.account.update({ where: { id }, data: update });
      return NextResponse.json(updated);
    }

    const result = await applyAccountTransition(id, body.state, { actorType: 'user', actorId: null }, body.note);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (error) {
    console.error('[lifecycle/account PATCH] failed:', error);
    return NextResponse.json({ error: 'Failed to update account' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const account = await db.account.findUnique({ where: { id } });
    if (!account) return NextResponse.json({ error: 'Account not found' }, { status: 404 });

    const exportData = await db.account.findUnique({
      where: { id },
      include: { people: true, opportunities: true, contracts: true, outcomes: true, supportCases: true, onboardingPlan: { include: { milestones: true } } },
    });

    // Right to erasure: cascade deletes the graph; the audit event records
    // WHAT was deleted (aggregate counts only — no PII retained).
    await db.account.delete({ where: { id } });
    await db.lifecycleEvent.create({
      data: {
        eventType: 'data_deleted',
        entityType: 'account',
        entityId: null,
        actorType: 'user',
        actorId: null,
        summary: `Account "${account.name}" and its customer graph were deleted on request (right to erasure)`,
        payload: JSON.stringify({
          deleted: {
            people: exportData?.people.length ?? 0,
            opportunities: exportData?.opportunities.length ?? 0,
            contracts: exportData?.contracts.length ?? 0,
            outcomes: exportData?.outcomes.length ?? 0,
            supportCases: exportData?.supportCases.length ?? 0,
            milestones: exportData?.onboardingPlan?.milestones.length ?? 0,
          },
        }),
      },
    });
    return NextResponse.json({ ok: true, deleted: account.name });
  } catch (error) {
    console.error('[lifecycle/account DELETE] failed:', error);
    return NextResponse.json({ error: 'Failed to delete account' }, { status: 500 });
  }
}

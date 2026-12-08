import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { recordEvent } from '@/lib/lifecycle/events';

/**
 * GET  /api/lifecycle/decisions — the decision ledger (doc Gap 8 / §9).
 *        Filters: ?status=open|succeeded|failed|superseded|all  ?metric=<substr>
 * PATCH /api/lifecycle/decisions — close a decision with its outcome:
 *        { id, postResult, status: 'succeeded'|'failed'|'superseded' }
 *
 * The ledger was previously write-only (Compass/Steward could append, nothing
 * could read or close entries). This makes every material metric-driven
 * decision reviewable and accountable: metric → threshold → decision →
 * owner → expected outcome → post-result.
 */

const STATUSES = ['open', 'succeeded', 'failed', 'superseded'];

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') ?? 'all';
    const metric = searchParams.get('metric');

    const where: Record<string, unknown> = {};
    if (status !== 'all') where.status = status;
    if (metric) where.metric = { contains: metric };

    const [entries, counts] = await Promise.all([
      db.decisionLedgerEntry.findMany({
        where,
        include: { account: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      db.decisionLedgerEntry.groupBy({ by: ['status'], _count: true }),
    ]);

    return NextResponse.json({
      entries: entries.map((e) => ({
        id: e.id,
        metric: e.metric,
        threshold: e.threshold,
        observedValue: e.observedValue,
        decision: e.decision,
        owner: e.owner,
        agentAction: e.agentAction,
        expectedOutcome: e.expectedOutcome,
        postResult: e.postResult,
        status: e.status,
        account: e.account ? { id: e.account.id, name: e.account.name } : null,
        createdAt: e.createdAt.toISOString(),
        updatedAt: e.updatedAt.toISOString(),
      })),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
    });
  } catch (error) {
    console.error('[lifecycle/decisions GET] failed:', error);
    return NextResponse.json({ error: 'Failed to list decisions' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as { id?: string; postResult?: string; status?: string };
    const { id, postResult, status } = body;
    if (!id || !postResult?.trim()) {
      return NextResponse.json({ error: 'id and postResult are required' }, { status: 400 });
    }
    const nextStatus = status ?? 'succeeded';
    if (!STATUSES.includes(nextStatus)) {
      return NextResponse.json({ error: `status must be one of ${STATUSES.join('|')}` }, { status: 400 });
    }
    const existing = await db.decisionLedgerEntry.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: 'Ledger entry not found' }, { status: 404 });

    const updated = await db.decisionLedgerEntry.update({
      where: { id },
      data: { postResult: postResult.trim().slice(0, 1000), status: nextStatus },
    });

    await recordEvent({
      eventType: 'decision_outcome_updated',
      accountId: updated.accountId,
      entityType: 'decision',
      entityId: updated.id,
      actorType: 'user',
      actorId: null,
      summary: `Decision outcome recorded on "${updated.metric}": ${nextStatus} — ${postResult.trim().slice(0, 150)}`,
      payload: { status: nextStatus, postResult: postResult.trim().slice(0, 500) },
    });

    return NextResponse.json({ ok: true, entry: updated });
  } catch (error) {
    console.error('[lifecycle/decisions PATCH] failed:', error);
    return NextResponse.json({ error: 'Failed to update decision' }, { status: 500 });
  }
}

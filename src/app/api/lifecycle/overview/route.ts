import { db } from '@/lib/db';
import { NextResponse } from 'next/server';
import { computeNextBestActions } from '@/lib/lifecycle/next-best-action';
import { PLAYBOOKS } from '@/lib/lifecycle/playbooks';

/**
 * GET /api/lifecycle/overview — portfolio summary for the Lifecycle OS home:
 * account counts by state, health distribution, renewal window, pending
 * approvals, next-best-action feed and the playbook registry.
 */
export async function GET() {
  try {
    const [accounts, pendingApprovals, snapshots, renewalsSoon, events] = await Promise.all([
      db.account.findMany({
        include: { healthSnapshots: { orderBy: { computedAt: 'desc' }, take: 1 }, _count: { select: { leads: true, people: true, supportCases: true } } },
        orderBy: { updatedAt: 'desc' },
      }),
      db.approvalRequest.count({ where: { status: 'pending' } }),
      db.customerHealthSnapshot.findMany({ orderBy: { computedAt: 'desc' }, take: 300, distinct: ['accountId'] }),
      db.account.count({
        where: {
          renewalDate: { lte: new Date(Date.now() + 90 * 86400000), not: null },
          state: { notIn: ['churned', 'opted_out'] },
        },
      }),
      db.lifecycleEvent.count(),
    ]);

    const byState: Record<string, number> = {};
    for (const a of accounts) byState[a.state] = (byState[a.state] ?? 0) + 1;

    const healthMix: Record<string, number> = {};
    for (const s of snapshots) healthMix[s.state] = (healthMix[s.state] ?? 0) + 1;

    const customers = accounts.filter((a) => !['prospect', 'churned', 'opted_out'].includes(a.state));
    const mrr = customers.reduce((sum, a) => sum + a.mrr, 0);

    const nextBestActions = await computeNextBestActions();

    return NextResponse.json({
      totals: {
        accounts: accounts.length,
        customers: customers.length,
        mrr: Math.round(mrr * 100) / 100,
        pendingApprovals,
        renewalsSoon,
        lifecycleEvents: events,
      },
      byState,
      healthMix,
      accounts: accounts.slice(0, 12).map((a) => ({
        id: a.id, name: a.name, domain: a.domain, state: a.state, mrr: a.mrr,
        renewalDate: a.renewalDate?.toISOString() ?? null,
        health: a.healthSnapshots[0]
          ? { overall: a.healthSnapshots[0].overall, state: a.healthSnapshots[0].state, recommendedAction: a.healthSnapshots[0].recommendedAction }
          : null,
        leads: a._count.leads, people: a._count.people, openSupport: a._count.supportCases,
      })),
      nextBestActions: nextBestActions.slice(0, 12),
      playbooks: PLAYBOOKS.map((p) => ({ id: p.id, name: p.name, agent: p.agent, phase: p.phase, description: p.description, steps: p.steps.length })),
    });
  } catch (error) {
    console.error('[lifecycle/overview] failed:', error);
    return NextResponse.json({ error: 'Failed to load lifecycle overview' }, { status: 500 });
  }
}

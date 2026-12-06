import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sweepAllAccounts } from '@/lib/lifecycle/health';

/**
 * GET  /api/lifecycle/health — the health dashboard: latest snapshot per
 *        account, state distribution, and the at-risk/watchlists.
 * POST /api/lifecycle/health — Pulse sweep: recompute all accounts.
 */
export async function GET() {
  try {
    const accounts = await db.account.findMany({
      include: {
        healthSnapshots: { orderBy: { computedAt: 'desc' }, take: 1 },
        contracts: { select: { renewalDate: true } },
        _count: { select: { supportCases: { where: { status: { in: ['open', 'in_progress', 'escalated', 'waiting_customer'] } } } } },
      },
      orderBy: { name: 'asc' },
    });

    const distribution: Record<string, number> = {};
    const rows = accounts.map((a) => {
      const snap = a.healthSnapshots[0];
      if (snap) distribution[snap.state] = (distribution[snap.state] ?? 0) + 1;
      const renewalDates = a.contracts.map((c) => c.renewalDate).filter((d): d is Date => d != null);
      const daysToRenewal = renewalDates.length
        ? Math.round(Math.min(...renewalDates.map((d) => (d.getTime() - Date.now()) / 86400000)))
        : null;
      return {
        accountId: a.id, account: a.name, state: a.state,
        health: snap ? { overall: snap.overall, healthState: snap.state, recommendedAction: snap.recommendedAction, recommendedPlaybook: snap.recommendedPlaybook, computedAt: snap.computedAt.toISOString() } : null,
        openSupportCases: a._count.supportCases,
        daysToRenewal,
      };
    });

    const transitions = await db.lifecycleEvent.findMany({
      where: { eventType: 'health_changed' },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { accountId: true, summary: true, createdAt: true, payload: true },
    });

    return NextResponse.json({
      distribution,
      accounts: rows.sort((a, b) => (b.health?.overall ?? 0) - (a.health?.overall ?? 0)),
      recentTransitions: transitions.map((t) => ({
        accountId: t.accountId, summary: t.summary, createdAt: t.createdAt.toISOString(),
        change: safeParse(t.payload),
      })),
    });
  } catch (error) {
    console.error('[lifecycle/health GET] failed:', error);
    return NextResponse.json({ error: 'Failed to load health dashboard' }, { status: 500 });
  }
}

function safeParse(json: string | null): unknown {
  if (!json) return null;
  try { return JSON.parse(json); } catch { return json; }
}

export async function POST() {
  try {
    const sweep = await sweepAllAccounts();
    return NextResponse.json(sweep);
  } catch (error) {
    console.error('[lifecycle/health POST] failed:', error);
    return NextResponse.json({ error: 'Health sweep failed' }, { status: 500 });
  }
}

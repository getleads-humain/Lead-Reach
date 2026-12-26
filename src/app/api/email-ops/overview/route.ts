/**
 * GET /api/email-ops/overview — console statistics + the live activity
 * ledger ("what's cooking under the email hood").
 */

import { NextResponse } from 'next/server';

import { db } from '@/lib/db';
import { listMailboxStatuses } from '@/lib/email-ops/sync';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);

  const [mailboxes, activity, sendsToday, messagesToday, errorCount] = await Promise.all([
    listMailboxStatuses(),
    db.emailOpsLog.findMany({ orderBy: { createdAt: 'desc' }, take: 60 }),
    db.emailOpsLog.count({ where: { action: { in: ['send', 'compose'] }, status: 'ok', createdAt: { gte: dayStart } } }),
    db.cachedEmail.count({ where: { receivedAt: { gte: dayStart } } }),
    db.emailOpsLog.count({ where: { status: 'error', createdAt: { gte: dayStart } } }),
  ]);

  return NextResponse.json({
    stats: {
      mailboxes: mailboxes.length,
      provisioned: mailboxes.filter((m) => m.provisioned).length,
      totalUnread: mailboxes.reduce((sum, m) => sum + m.unread, 0),
      totalMessages: mailboxes.reduce((sum, m) => sum + m.totalCached, 0),
      sendsToday,
      messagesToday,
      errorsToday: errorCount,
      quotaSentToday: mailboxes.reduce((sum, m) => sum + m.sendsToday, 0),
      quotaCeilingPerAgent: mailboxes[0]?.quota.messagesPerDay ?? 100,
    },
    activity: activity.map((log) => ({
      id: log.id,
      agentSlug: log.agentSlug,
      action: log.action,
      summary: log.summary,
      status: log.status,
      createdAt: log.createdAt.toISOString(),
    })),
  });
}

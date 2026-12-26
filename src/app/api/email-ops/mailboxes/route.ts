/**
 * GET /api/email-ops/mailboxes — every agent's dedicated inbox with live
 * sync state, unread counts and INDEPENDENT per-account quota usage.
 */

import { NextResponse } from 'next/server';

import { listMailboxStatuses } from '@/lib/email-ops/sync';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  const mailboxes = await listMailboxStatuses();
  return NextResponse.json({
    provider: 'atomicmail.ai',
    protocol: 'JMAP (RFC 8620/8621)',
    independentRateLimits: true,
    total: mailboxes.length,
    totalUnread: mailboxes.reduce((sum, m) => sum + m.unread, 0),
    mailboxes,
  });
}

/**
 * POST /api/email-ops/sync — pull live mail for one agent ({ slug }) or all
 * mailboxes ({}). Errors are isolated per agent; a slow PoW re-auth on one
 * account never blocks the others.
 */

import { NextResponse } from 'next/server';

import { mailboxForAgent } from '@/lib/atomicmail/agents';
import { syncAgentMailbox, syncAllMailboxes } from '@/lib/email-ops/sync';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  let body: { slug?: string } = {};
  try {
    body = (await request.json()) as { slug?: string };
  } catch {
    body = {};
  }

  if (body.slug) {
    if (!mailboxForAgent(body.slug)) {
      return NextResponse.json({ error: 'Unknown agent slug.' }, { status: 400 });
    }
    const result = await syncAgentMailbox(body.slug);
    return NextResponse.json({ ok: result.ok, result });
  }

  const all = await syncAllMailboxes({ concurrency: 4 });
  return NextResponse.json({
    ok: all.failed === 0,
    okCount: all.ok,
    failed: all.failed,
    fresh: all.fresh,
    durationMs: all.durationMs,
    results: all.results,
  });
}

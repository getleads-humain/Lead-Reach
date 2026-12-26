/**
 * GET /api/agenticmail/inbox?slug=<workforce slug> — the agent's AgenticMail
 * inbox envelopes (self-hosted mail channel).
 */

import { NextResponse } from 'next/server';

import { agentInbox } from '@/lib/agenticmail/actions';
import { commsForAgent } from '@/lib/agenticmail/agents';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') || '').trim();
  const limit = Number(url.searchParams.get('limit') || '20');
  if (!commsForAgent(slug)) {
    return NextResponse.json({ error: 'Unknown workforce agent slug.' }, { status: 400 });
  }

  const outcome = await agentInbox(slug, limit);
  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: 400 });
  }
  return NextResponse.json({ inbox: outcome.inbox });
}

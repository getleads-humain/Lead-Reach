/**
 * GET /api/agenticmail/sms/messages — sync the agent's SMS from the
 * AgenticMail server (inbound + outbound, deduped) and return the local
 * feed newest-first. Optional ?slug=<workforce slug> filters the feed.
 */

import { NextResponse } from 'next/server';

import { listAgentSms, syncAgentSms } from '@/lib/agenticmail/actions';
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
  if (slug && !commsForAgent(slug)) {
    return NextResponse.json({ error: 'Unknown workforce agent slug.' }, { status: 400 });
  }

  if (slug) {
    // Best-effort live sync; the local feed still returns on failure.
    await syncAgentSms(slug);
  }
  const messages = await listAgentSms(slug || null);
  return NextResponse.json({ messages, count: messages.length });
}

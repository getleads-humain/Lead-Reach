/**
 * GET /api/agenticmail/voice/calls — voice-call mission feed (refreshes
 * non-terminal missions from the server first). Optional ?slug= filter.
 */

import { NextResponse } from 'next/server';

import { listAgentCalls } from '@/lib/agenticmail/actions';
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

  const missions = await listAgentCalls(slug || null);
  return NextResponse.json({ missions, count: missions.length });
}

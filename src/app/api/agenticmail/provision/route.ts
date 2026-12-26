/**
 * POST /api/agenticmail/provision — mint a workforce agent's AgenticMail
 * account (master key → POST /accounts) and seal its ak_ key into the
 * AgentCommsCredential table.
 */

import { NextResponse } from 'next/server';

import { provisionAgent } from '@/lib/agenticmail/actions';
import { commsForAgent } from '@/lib/agenticmail/agents';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  let body: { slug?: string };
  try {
    body = (await request.json()) as { slug?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const slug = (body.slug ?? '').trim();
  if (!commsForAgent(slug)) {
    return NextResponse.json({ error: 'Unknown workforce agent slug.' }, { status: 400 });
  }

  const outcome = await provisionAgent(slug);
  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: 502 });
  }
  return NextResponse.json({ ok: true, agentName: outcome.agentName, email: outcome.email });
}

/**
 * POST /api/agenticmail/sms/send — the founder (or an authorized runtime)
 * sends a real SMS from a workforce agent's dedicated AgenticMail number.
 */

import { NextResponse } from 'next/server';

import { sendAgentSms } from '@/lib/agenticmail/actions';
import { commsForAgent } from '@/lib/agenticmail/agents';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  let body: { agentSlug?: string; to?: string; body?: string };
  try {
    body = (await request.json()) as { agentSlug?: string; to?: string; body?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const agentSlug = (body.agentSlug ?? '').trim();
  const to = (body.to ?? '').trim();
  const text = (body.body ?? '').trim();
  if (!commsForAgent(agentSlug)) {
    return NextResponse.json({ error: 'Choose a valid sending agent.' }, { status: 400 });
  }

  const outcome = await sendAgentSms(agentSlug, to, text);
  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, sms: outcome.sms });
}

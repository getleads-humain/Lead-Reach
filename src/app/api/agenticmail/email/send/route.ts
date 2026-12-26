/**
 * POST /api/agenticmail/email/send — send a real email from a workforce
 * agent's AgenticMail account (the self-hosted mail channel; the
 * @atomicmail.ai mailboxes remain the primary hosted channel).
 */

import { NextResponse } from 'next/server';

import { sendAgentEmail } from '@/lib/agenticmail/actions';
import { commsForAgent } from '@/lib/agenticmail/agents';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  let body: { agentSlug?: string; to?: string; subject?: string; text?: string };
  try {
    body = (await request.json()) as { agentSlug?: string; to?: string; subject?: string; text?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const agentSlug = (body.agentSlug ?? '').trim();
  const to = (body.to ?? '').trim();
  const subject = (body.subject ?? '').trim();
  const text = (body.text ?? '').trim();
  if (!commsForAgent(agentSlug)) {
    return NextResponse.json({ error: 'Choose a valid sending agent.' }, { status: 400 });
  }

  const outcome = await sendAgentEmail(agentSlug, to, subject, text);
  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: 400 });
  }
  return NextResponse.json({
    ok: true,
    messageId: outcome.result.messageId ?? null,
    blocked: outcome.result.blocked ?? false,
  });
}

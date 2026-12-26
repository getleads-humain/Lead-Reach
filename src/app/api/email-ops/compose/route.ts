/**
 * POST /api/email-ops/compose — the founder sends a real email from a chosen
 * agent's dedicated inbox (real JMAP send, logged in the audit ledger).
 */

import { NextResponse } from 'next/server';

import { mailboxForAgent } from '@/lib/atomicmail/agents';
import { sendAsAgent } from '@/lib/email-ops/agent-ops';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  let body: { fromSlug?: string; to?: string; subject?: string; text?: string };
  try {
    body = (await request.json()) as { fromSlug?: string; to?: string; subject?: string; text?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const fromSlug = (body.fromSlug ?? '').trim();
  const to = (body.to ?? '').trim();
  const subject = (body.subject ?? '').trim();
  const text = (body.text ?? '').trim();

  if (!mailboxForAgent(fromSlug)) {
    return NextResponse.json({ error: 'Choose a valid sending agent.' }, { status: 400 });
  }
  if (!EMAIL_RE.test(to)) {
    return NextResponse.json({ error: 'A valid recipient address is required.' }, { status: 400 });
  }
  if (subject.length < 3) {
    return NextResponse.json({ error: 'Subject must be at least 3 characters.' }, { status: 400 });
  }
  if (text.length < 3) {
    return NextResponse.json({ error: 'Message body must be at least 3 characters.' }, { status: 400 });
  }

  try {
    const sent = await sendAsAgent(fromSlug, {
      to: [{ email: to }],
      subject,
      textBody: `${text}\n\n— sent by the founder via the Email Ops Console\n  (from ${mailboxForAgent(fromSlug)!.email})`,
      fromName: fromSlug,
    });
    await db.emailOpsLog.create({
      data: {
        agentSlug: fromSlug,
        action: 'compose',
        summary: `Founder composed & sent "${subject}" → ${to}`,
        detail: JSON.stringify({ emailId: sent.emailId, to, viaConsole: true }),
        status: 'ok',
      },
    });
    return NextResponse.json({ ok: true, emailId: sent.emailId, from: mailboxForAgent(fromSlug)!.email });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: detail.slice(0, 300) }, { status: 502 });
  }
}

/**
 * GET /api/email-ops/message?slug=…&emailId=… — full message body (live JMAP
 * fetch on first open, cached afterwards).
 */

import { NextResponse } from 'next/server';

import { mailboxForAgent } from '@/lib/atomicmail/agents';
import { getMessageBody } from '@/lib/email-ops/sync';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const slug = url.searchParams.get('slug') ?? '';
  const emailId = url.searchParams.get('emailId') ?? '';
  if (!mailboxForAgent(slug) || !emailId) {
    return NextResponse.json({ error: 'slug and emailId are required.' }, { status: 400 });
  }

  try {
    const message = await getMessageBody(slug, emailId);
    if (!message) {
      return NextResponse.json({ error: 'Message not found.' }, { status: 404 });
    }
    return NextResponse.json(message);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: detail.slice(0, 200) }, { status: 502 });
  }
}

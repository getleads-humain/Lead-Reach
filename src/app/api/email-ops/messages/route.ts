/**
 * GET  /api/email-ops/messages?slug=…&limit=N — cached inbox for one agent.
 * POST /api/email-ops/messages { slug, markSeen: [emailId, …] } — mark read.
 */

import { NextResponse } from 'next/server';

import { mailboxForAgent } from '@/lib/atomicmail/agents';
import { listCachedMessages, markCachedSeen } from '@/lib/email-ops/sync';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const slug = url.searchParams.get('slug') ?? '';
  const limit = Math.min(Number(url.searchParams.get('limit') ?? 60) || 60, 200);
  if (!mailboxForAgent(slug)) {
    return NextResponse.json({ error: 'Unknown agent slug.' }, { status: 400 });
  }

  const messages = await listCachedMessages(slug, limit);
  const unread = messages.filter((m) => !m.seen).length;
  return NextResponse.json({ slug, unread, count: messages.length, messages });
}

export async function POST(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  let body: { slug?: string; markSeen?: string[] };
  try {
    body = (await request.json()) as { slug?: string; markSeen?: string[] };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const slug = body.slug ?? '';
  if (!mailboxForAgent(slug)) {
    return NextResponse.json({ error: 'Unknown agent slug.' }, { status: 400 });
  }
  const marked = await markCachedSeen(slug, (body.markSeen ?? []).slice(0, 100));
  return NextResponse.json({ ok: true, marked });
}

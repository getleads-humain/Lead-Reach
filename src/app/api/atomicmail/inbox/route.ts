/**
 * /api/atomicmail/inbox — read an agent's dedicated inbox.
 *
 * GET  ?slug=sales-engine[&limit=20]      → newest inbox messages (summaries)
 * GET  ?slug=…&messageId=<id>             → one full message (text + html)
 * GET  ?slug=…&search=free+text           → search across the account's mail
 * POST { slug, markSeen: string[] }       → mark message ids as seen
 */

import { NextRequest, NextResponse } from 'next/server';

import { AGENT_MAILBOX_MAP } from '@/lib/atomicmail/agents';
import { getClient } from '@/lib/atomicmail/client';
import { authorizedAtomicMail } from '@/lib/atomicmail/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

function resolveSlug(request: NextRequest): string | null {
  const slug = request.nextUrl.searchParams.get('slug');
  if (!slug || !AGENT_MAILBOX_MAP[slug]) return null;
  return slug;
}

export async function GET(request: NextRequest) {
  const guard = authorizedAtomicMail(request);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.reason }, { status: 401 });
  }

  const slug = resolveSlug(request);
  if (!slug) {
    return NextResponse.json(
      { error: 'Unknown or missing slug.', knownSlugs: Object.keys(AGENT_MAILBOX_MAP) },
      { status: 400 },
    );
  }

  const messageId = request.nextUrl.searchParams.get('messageId');
  const search = request.nextUrl.searchParams.get('search');
  const limitParam = parseInt(request.nextUrl.searchParams.get('limit') ?? '20', 10);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 50) : 20;

  try {
    const client = await getClient(slug);
    const inbox = client.fullInboxAddress();

    if (messageId) {
      const message = await client.getMessage(messageId);
      if (!message) {
        return NextResponse.json({ error: 'Message not found.' }, { status: 404 });
      }
      return NextResponse.json({ inbox, message });
    }

    const messages = search
      ? await client.searchMessages(search, limit)
      : await client.readInbox(limit);

    return NextResponse.json({
      inbox,
      count: messages.length,
      unread: messages.filter((m) => !m.seen).length,
      messages,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes('not provisioned') ? 409 : 502;
    return NextResponse.json({ error: message.slice(0, 400), agent: slug }, { status });
  }
}

export async function POST(request: NextRequest) {
  const guard = authorizedAtomicMail(request);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.reason }, { status: 401 });
  }

  let body: { slug?: string; markSeen?: string[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  const { slug, markSeen } = body;
  if (!slug || !AGENT_MAILBOX_MAP[slug]) {
    return NextResponse.json(
      { error: 'Unknown or missing slug.', knownSlugs: Object.keys(AGENT_MAILBOX_MAP) },
      { status: 400 },
    );
  }
  if (!Array.isArray(markSeen) || markSeen.length === 0) {
    return NextResponse.json({ error: 'markSeen must be a non-empty array of message ids.' }, { status: 400 });
  }

  try {
    const client = await getClient(slug);
    const marked = await client.markSeen(markSeen);
    return NextResponse.json({ inbox: client.fullInboxAddress(), marked });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes('not provisioned') ? 409 : 502;
    return NextResponse.json({ error: message.slice(0, 400), agent: slug }, { status });
  }
}

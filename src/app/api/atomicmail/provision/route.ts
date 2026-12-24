/**
 * /api/atomicmail/provision — register an agent's dedicated inbox.
 *
 * POST { slug?: string }
 *   - with slug: provision that one agent
 *   - without slug: provision ALL agents (long-running; each missing signup
 *     solves one scrypt proof-of-work, ~5-75 s each)
 *
 * Idempotent: already-provisioned agents are returned as `already-provisioned`
 * (credential reuse, no new signup). Use scripts/atomicmail-provision.ts for
 * bulk CLI provisioning.
 */

import { NextRequest, NextResponse } from 'next/server';

import { AGENT_MAILBOXES, AGENT_MAILBOX_MAP } from '@/lib/atomicmail/agents';
import { AtomicMailClient } from '@/lib/atomicmail/client';
import { authorizedAtomicMail } from '@/lib/atomicmail/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const guard = authorizedAtomicMail(request);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.reason }, { status: 401 });
  }

  let slug: string | undefined;
  try {
    const body = (await request.json()) as { slug?: string };
    slug = body.slug;
  } catch {
    // empty body → provision all
  }

  const targets = slug ? [AGENT_MAILBOX_MAP[slug]] : AGENT_MAILBOXES;
  if (!slug || targets[0] === undefined) {
    return NextResponse.json(
      {
        error: 'Unknown slug.',
        knownSlugs: AGENT_MAILBOXES.map((m) => m.slug),
      },
      { status: 400 },
    );
  }

  const results: Array<Record<string, unknown>> = [];
  for (const spec of targets) {
    const t0 = Date.now();
    try {
      const client = new AtomicMailClient(spec.slug, spec);
      const result = await client.register();
      results.push({
        slug: spec.slug,
        email: result.inbox.includes('@') ? result.inbox : `${result.inbox}@atomicmail.ai`,
        status: result.idempotent ? 'already-provisioned' : 'provisioned',
        seconds: Number(((Date.now() - t0) / 1000).toFixed(1)),
      });
    } catch (err) {
      results.push({
        slug: spec.slug,
        email: spec.email,
        status: 'failed',
        error: err instanceof Error ? err.message.slice(0, 300) : String(err),
        seconds: Number(((Date.now() - t0) / 1000).toFixed(1)),
      });
    }
  }

  const failed = results.filter((r) => r.status === 'failed').length;
  return NextResponse.json(
    { results, failed },
    { status: failed > 0 ? 207 : 200 },
  );
}

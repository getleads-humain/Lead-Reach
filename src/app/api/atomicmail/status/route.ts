/**
 * /api/atomicmail/status — dedicated per-agent inbox inventory.
 *
 * GET: returns every workforce agent's mailbox state, read from the local
 * credential store (no network calls, so this is safe for dashboards and
 * polling). Each agent owns a SEPARATE Atomic Mail account — the quota
 * block shown per agent is enforced per account, never shared.
 */

import { NextResponse } from 'next/server';

import { AGENT_MAILBOXES } from '@/lib/atomicmail/agents';
import { loadCredentials } from '@/lib/atomicmail/client';
import { ACCOUNT_QUOTAS } from '@/lib/atomicmail/constants';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const agents = await Promise.all(
    AGENT_MAILBOXES.map(async (spec) => {
      const creds = await loadCredentials(spec.slug);
      return {
        slug: spec.slug,
        username: spec.username,
        email: spec.email,
        purpose: spec.purpose,
        provisioned: Boolean(creds?.apiKey),
        provisionedAt: creds?.provisionedAt ?? null,
        /** Independent per-account quotas (each agent = its own account). */
        quotas: {
          messagesPerDay: ACCOUNT_QUOTAS.messagesPerDay,
          recipientsPerDay: ACCOUNT_QUOTAS.recipientsPerDay,
          recipientsPerMessage: ACCOUNT_QUOTAS.recipientsPerMessage,
          authRequestsPerWindow: ACCOUNT_QUOTAS.authRequestsPerWindow,
          authWindowSeconds: ACCOUNT_QUOTAS.authWindowSeconds,
          storageMb: ACCOUNT_QUOTAS.storageMb,
        },
      };
    }),
  );

  const provisioned = agents.filter((a) => a.provisioned).length;
  return NextResponse.json({
    provider: 'atomicmail.ai',
    protocol: 'JMAP (RFC 8620/8621)',
    vendoredUpstream: 'vendor/atomic-mail-agentic (commit 72b824c)',
    independentRateLimits: true,
    rateLimitModel:
      'one account per agent — each inbox has its own API key, auth bucket, ' +
      'daily sending quota, and storage; no cross-agent dependency',
    provisioned,
    total: agents.length,
    agents,
  });
}

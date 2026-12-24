/**
 * /api/atomicmail/send — send an email FROM an agent's dedicated inbox.
 *
 * POST {
 *   slug: string,          // workforce agent whose inbox sends (e.g. 'sales-engine')
 *   to: string | string[], // recipient address(es)
 *   subject: string,
 *   text: string,          // plain-text body
 *   html?: string,         // optional HTML body
 *   cc?: string | string[],
 *   bcc?: string | string[],
 *   fromName?: string,     // display name for the From header
 * }
 *
 * The mail goes out over JMAP with this agent's OWN capability token — the
 * send is charged to this agent's OWN daily quota only.
 */

import { NextRequest, NextResponse } from 'next/server';

import { AGENT_MAILBOX_MAP } from '@/lib/atomicmail/agents';
import { getClient } from '@/lib/atomicmail/client';
import { ACCOUNT_QUOTAS } from '@/lib/atomicmail/constants';
import { authorizedAtomicMail } from '@/lib/atomicmail/guard';
import type { EmailAddress } from '@/lib/atomicmail/jmap';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

function toAddresses(value: string | string[] | undefined): EmailAddress[] {
  if (!value) return [];
  const list = Array.isArray(value) ? value : [value];
  return list
    .map((raw) => raw.trim())
    .filter((raw) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw))
    .map((email) => ({ email }));
}

export async function POST(request: NextRequest) {
  const guard = authorizedAtomicMail(request);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.reason }, { status: 401 });
  }

  let body: {
    slug?: string;
    to?: string | string[];
    subject?: string;
    text?: string;
    html?: string;
    cc?: string | string[];
    bcc?: string | string[];
    fromName?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const { slug, subject, text } = body;
  if (!slug || !AGENT_MAILBOX_MAP[slug]) {
    return NextResponse.json(
      {
        error: 'Unknown or missing slug.',
        knownSlugs: Object.keys(AGENT_MAILBOX_MAP),
      },
      { status: 400 },
    );
  }
  if (!subject || typeof subject !== 'string') {
    return NextResponse.json({ error: 'subject is required.' }, { status: 400 });
  }
  if (!text || typeof text !== 'string') {
    return NextResponse.json({ error: 'text (plain-text body) is required.' }, { status: 400 });
  }

  const to = toAddresses(body.to);
  const cc = toAddresses(body.cc);
  const bcc = toAddresses(body.bcc);
  if (to.length === 0) {
    return NextResponse.json(
      { error: 'at least one valid "to" address is required.' },
      { status: 400 },
    );
  }
  const recipientCount = to.length + cc.length + bcc.length;
  if (recipientCount > ACCOUNT_QUOTAS.recipientsPerMessage) {
    return NextResponse.json(
      {
        error: `tooManyRecipients: ${recipientCount} > ${ACCOUNT_QUOTAS.recipientsPerMessage} per message.`,
      },
      { status: 400 },
    );
  }

  try {
    const client = await getClient(slug);
    const result = await client.sendEmail({
      to,
      cc: cc.length > 0 ? cc : undefined,
      bcc: bcc.length > 0 ? bcc : undefined,
      subject,
      textBody: text,
      htmlBody: body.html,
      fromName: body.fromName,
    });
    return NextResponse.json({
      sent: true,
      from: result.from,
      emailId: result.emailId,
      submissionId: result.submissionId,
      sentAt: result.sentAt,
      quotaChargedTo: slug,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes('not provisioned') ? 409 : 502;
    return NextResponse.json(
      { error: message.slice(0, 400), agent: slug },
      { status },
    );
  }
}

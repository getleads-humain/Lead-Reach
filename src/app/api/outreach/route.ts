import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { assertOutreachAllowed } from '@/lib/lifecycle/consent';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const leadId = searchParams.get('leadId');

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (leadId) where.leadId = leadId;

    const outreach = await db.outreach.findMany({
      where,
      include: { lead: { select: { companyName: true, keyContactName: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(outreach);
  } catch (error) {
    console.error('Error fetching outreach:', error);
    return NextResponse.json({ error: 'Failed to fetch outreach' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { leadId, channel, type, subject, body: messageBody } = body;

    if (!leadId || !channel || !type || !messageBody) {
      return NextResponse.json({ error: 'leadId, channel, type, and body are required' }, { status: 400 });
    }

    const outreach = await db.outreach.create({
      data: {
        leadId,
        channel,
        type,
        subject: subject || null,
        body: messageBody,
        status: 'draft',
      },
    });

    return NextResponse.json(outreach, { status: 201 });
  } catch (error) {
    console.error('Error creating outreach:', error);
    return NextResponse.json({ error: 'Failed to create outreach' }, { status: 500 });
  }
}

/**
 * PATCH /api/outreach — status transition with the Gatekeeper policy gate.
 *
 * No outbound message may be SENT without Gatekeeper clearance (doc Gap 6 /
 * "no outbound action should execute without Gatekeeper clearance"):
 *   - global suppression ledger (email / phone / domain)
 *   - jurisdictional opt-in consent when the channel requires it
 *   - frequency caps (1 send / lead / 24h, 5 / lead / 30d)
 *
 * Rejected sends return 403 with the exact policy reasons.
 */
export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as { id?: string; status?: string; requiresOptIn?: boolean; replyText?: string };
    const { id, status } = body;
    if (!id || !status) {
      return NextResponse.json({ error: 'id and status are required' }, { status: 400 });
    }
    const existing = await db.outreach.findUnique({ where: { id }, include: { lead: true } });
    if (!existing) return NextResponse.json({ error: 'Outreach not found' }, { status: 404 });

    const data: Record<string, unknown> = { status };
    if (status === 'sent') data.sentAt = new Date();
    if (status === 'delivered') data.sentAt = existing.sentAt ?? new Date();
    if (status === 'opened') data.openedAt = new Date();
    if (status === 'replied') data.repliedAt = new Date();

    // ── Reply intelligence (Liaison, doc Gap 9): classify the reply text ──
    let classification: { sentiment: string; score: number; matched: string[] } | null = null;
    if (status === 'replied' && body.replyText?.trim()) {
      const { classifySentiment } = await import('@/lib/lifecycle/sentiment');
      const result = classifySentiment(body.replyText);
      classification = { sentiment: result.sentiment, score: result.score, matched: result.matched };
      data.replySummary = body.replyText.slice(0, 500);
      data.replySentiment = result.sentiment;
    }

    // ── Gatekeeper hard gate on SEND ──
    let gate: Awaited<ReturnType<typeof assertOutreachAllowed>> | null = null;
    if (status === 'sent' && existing.status !== 'sent') {
      gate = await assertOutreachAllowed({
        email: existing.lead.keyContactEmail || existing.lead.generalEmail,
        phone: existing.lead.phoneMain,
        domain: existing.lead.website,
        channel: existing.channel,
        leadId: existing.leadId,
        requiresOptIn: body.requiresOptIn ?? false,
      });
      if (!gate.allowed) {
        return NextResponse.json(
          { error: 'Blocked by Gatekeeper policy', reasons: gate.reasons, checked: gate.checked },
          { status: 403 },
        );
      }
    }

    const outreach = await db.outreach.update({ where: { id }, data });

    // Lifecycle events for the account timeline
    try {
      const { recordEvent } = await import('@/lib/lifecycle/events');
      const leadAccount = existing.lead.accountId;
      if (status !== existing.status) {
        await recordEvent({
          eventType:
            status === 'sent' ? 'message_sent' :
            status === 'replied' ? 'message_replied' :
            status === 'bounced' ? 'message_bounced' :
            'message_sent',
          accountId: leadAccount,
          entityType: 'lead',
          entityId: existing.leadId,
          actorType: 'user',
          actorId: null,
          summary: `${existing.channel} ${existing.type} → ${status} (lead: ${existing.lead.companyName})`,
          payload: { outreachId: id, from: existing.status, to: status },
        });
      }
      // Classified replies get their own audit event + health recompute.
      if (classification) {
        await recordEvent({
          eventType: 'reply_classified',
          accountId: leadAccount,
          entityType: 'lead',
          entityId: existing.leadId,
          actorType: 'user',
          actorId: null,
          summary: `Reply from ${existing.lead.companyName} classified ${classification.sentiment} (${classification.score > 0 ? '+' : ''}${classification.score})`,
          payload: { outreachId: id, sentiment: classification.sentiment, score: classification.score, matched: classification.matched },
        });
        if (leadAccount) {
          const { computeHealthSnapshot } = await import('@/lib/lifecycle/health');
          await computeHealthSnapshot(leadAccount, { actorType: 'user', actorId: null });
        }
      }
    } catch (eventError) {
      console.error('[outreach PATCH] lifecycle event failed:', eventError);
    }

    return NextResponse.json(outreach);
  } catch (error) {
    console.error('Error updating outreach:', error);
    return NextResponse.json({ error: 'Failed to update outreach' }, { status: 500 });
  }
}

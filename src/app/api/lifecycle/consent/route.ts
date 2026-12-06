import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { recordConsent, removeSuppression, upsertSuppression } from '@/lib/lifecycle/consent';

/**
 * GET  /api/lifecycle/consent — the preference & suppression center:
 *        consent records (with status filter) + the global suppression ledger.
 * POST /api/lifecycle/consent — record consent / opt-out:
 *        { subjectEmail?, subjectPhone?, accountId?, purpose?, channel?,
 *          status: 'granted'|'withdrawn'|'objected', source?, jurisdiction?, evidence? }
 *        or manage suppression: { action: 'suppress'|'unsuppress', identifier, idType, reason? }
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const [consents, suppressions, counts] = await Promise.all([
      db.consentRecord.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 200,
        include: { account: { select: { name: true } } },
      }),
      db.suppressionEntry.findMany({ where: { active: true }, orderBy: { createdAt: 'desc' }, take: 200 }),
      db.consentRecord.groupBy({ by: ['status'], _count: true }),
    ]);
    return NextResponse.json({
      consents,
      suppressions,
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
    });
  } catch (error) {
    console.error('[lifecycle/consent GET] failed:', error);
    return NextResponse.json({ error: 'Failed to load consent center' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action?: string; identifier?: string; idType?: string; reason?: string;
      subjectEmail?: string; subjectPhone?: string; accountId?: string;
      purpose?: string; channel?: string; status?: string;
      source?: string; jurisdiction?: string; evidence?: string;
    };

    if (body.action === 'suppress') {
      if (!body.identifier || !body.idType) {
        return NextResponse.json({ error: 'identifier and idType (email|phone|domain) are required' }, { status: 400 });
      }
      const entry = await upsertSuppression(
        body.identifier,
        body.idType as 'email' | 'phone' | 'domain',
        body.reason ?? 'manual',
        'consent-center',
      );
      return NextResponse.json({ ok: true, entry });
    }
    if (body.action === 'unsuppress') {
      if (!body.identifier || !body.idType) {
        return NextResponse.json({ error: 'identifier and idType are required' }, { status: 400 });
      }
      await removeSuppression(body.identifier, body.idType as 'email' | 'phone' | 'domain');
      return NextResponse.json({ ok: true });
    }

    const status = body.status as 'granted' | 'withdrawn' | 'objected' | undefined;
    if (status && !['granted', 'withdrawn', 'objected'].includes(status)) {
      return NextResponse.json({ error: 'status must be granted, withdrawn or objected' }, { status: 400 });
    }
    const result = await recordConsent({
      subjectEmail: body.subjectEmail ?? null,
      subjectPhone: body.subjectPhone ?? null,
      accountId: body.accountId ?? null,
      purpose: body.purpose,
      channel: body.channel,
      status,
      source: body.source,
      jurisdiction: body.jurisdiction ?? null,
      evidence: body.evidence ?? null,
    });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, record: result.record, suppressed: result.suppressed }, { status: 201 });
  } catch (error) {
    console.error('[lifecycle/consent POST] failed:', error);
    return NextResponse.json({ error: 'Failed to record consent' }, { status: 500 });
  }
}

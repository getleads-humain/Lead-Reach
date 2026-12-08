import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { recordEvent } from '@/lib/lifecycle/events';

/**
 * Product-event ingestion endpoint — Activate agent (doc Gap 5 / §6.1).
 * ==================================================================
 *
 * Product usage previously only entered the system through the manual
 * Activate agent action. This endpoint makes adoption instrumentation REAL:
 * product teams can stream usage events straight into the customer graph
 * (login / feature_use / workflow_completed / integration_success /
 * integration_failure / outcome_event), which drives the adoption-depth
 * health component (20%), activation metrics and time-to-value.
 *
 * AUTHENTICATION (machine-to-machine):
 *   Authorization: Bearer $LIFECYCLE_INGEST_KEY
 *
 * When LIFECYCLE_INGEST_KEY is not configured, same-origin requests are
 * allowed (local development / the platform UI); cross-origin requests are
 * rejected with setup instructions. Configure the key in .env to open the
 * endpoint to your product's servers.
 *
 * POST /api/lifecycle/product-events
 *   { accountId, events: [{ eventType, feature?, userId?, occurredAt?, properties? }], source? }
 *   — batch up to 100 events; unknown accounts 404; invalid payloads 400.
 * GET  /api/lifecycle/product-events?accountId=…&take=50 — recent events (audit).
 */

const ALLOWED_EVENT_TYPES = new Set([
  'login', 'feature_use', 'workflow_completed', 'integration_success', 'integration_failure', 'outcome_event',
]);

function authorized(request: NextRequest): { ok: boolean; reason?: string } {
  const key = process.env.LIFECYCLE_INGEST_KEY;
  const auth = request.headers.get('authorization');
  if (key && auth === `Bearer ${key}`) return { ok: true };
  if (key) return { ok: false, reason: 'Invalid or missing Authorization: Bearer <LIFECYCLE_INGEST_KEY>' };
  // No key configured: allow same-origin only (dev/UI); block cross-origin.
  const origin = request.headers.get('origin') ?? request.headers.get('referer');
  const host = request.headers.get('host');
  if (origin && host && origin.includes(host)) return { ok: true };
  return {
    ok: false,
    reason: 'Ingestion key not configured. Set LIFECYCLE_INGEST_KEY in the environment and send it as a Bearer token.',
  };
}

export async function POST(request: NextRequest) {
  try {
    const auth = authorized(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.reason }, { status: 401 });
    }

    const body = (await request.json()) as {
      accountId?: string;
      events?: Array<{ eventType?: string; feature?: string; userId?: string; occurredAt?: string; properties?: Record<string, unknown> }>;
      source?: string;
    };
    const accountId = body.accountId?.trim();
    const events = Array.isArray(body.events) ? body.events.slice(0, 100) : [];
    if (!accountId || events.length === 0) {
      return NextResponse.json({ error: 'accountId and a non-empty events[] array are required' }, { status: 400 });
    }

    const account = await db.account.findUnique({ where: { id: accountId }, select: { id: true, name: true } });
    if (!account) return NextResponse.json({ error: 'Account not found' }, { status: 404 });

    let ingested = 0;
    let firstValue = false;
    const rejected: Array<{ index: number; reason: string }> = [];
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      const eventType = String(e.eventType ?? '');
      if (!ALLOWED_EVENT_TYPES.has(eventType)) {
        rejected.push({ index: i, reason: `eventType must be one of ${[...ALLOWED_EVENT_TYPES].join(' | ')}` });
        continue;
      }
      const occurredAt = e.occurredAt && !Number.isNaN(new Date(e.occurredAt).getTime()) ? new Date(e.occurredAt) : new Date();
      await db.productEvent.create({
        data: {
          accountId,
          eventType,
          feature: e.feature ? String(e.feature).slice(0, 200) : null,
          userIdentity: e.userId ? String(e.userId).slice(0, 200) : null,
          occurredAt,
          metadata: e.properties ? JSON.stringify(e.properties).slice(0, 4000) : null,
        },
      });
      ingested++;
      if (eventType === 'workflow_completed') firstValue = true;
    }

    await recordEvent({
      eventType: 'product_event_logged',
      accountId,
      entityType: 'account',
      entityId: accountId,
      actorType: 'system',
      actorId: body.source?.slice(0, 100) ?? 'product-events-api',
      summary: `${ingested} product event(s) ingested for ${account.name}${firstValue ? ' — critical workflow completed (first-value candidate)' : ''}`,
      payload: { ingested, rejected: rejected.length, firstValue },
    });

    return NextResponse.json({ ok: true, ingested, rejected: rejected.length, details: rejected.slice(0, 10) }, { status: ingested > 0 ? 201 : 400 });
  } catch (error) {
    console.error('[lifecycle/product-events POST] failed:', error);
    return NextResponse.json({ error: 'Failed to ingest product events' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const auth = authorized(request);
    if (!auth.ok) return NextResponse.json({ error: auth.reason }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const accountId = searchParams.get('accountId');
    const take = Math.min(Number(searchParams.get('take') ?? 50) || 50, 200);
    const events = await db.productEvent.findMany({
      where: accountId ? { accountId } : undefined,
      orderBy: { occurredAt: 'desc' },
      take,
      include: { account: { select: { name: true } } },
    });
    return NextResponse.json({
      events: events.map((e) => ({
        id: e.id,
        accountId: e.accountId,
        accountName: e.account.name,
        eventType: e.eventType,
        feature: e.feature,
        userIdentity: e.userIdentity,
        occurredAt: e.occurredAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('[lifecycle/product-events GET] failed:', error);
    return NextResponse.json({ error: 'Failed to list product events' }, { status: 500 });
  }
}

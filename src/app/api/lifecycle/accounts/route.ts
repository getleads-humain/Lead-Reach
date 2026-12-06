import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { recordEvent } from '@/lib/lifecycle/events';
import { normalizeDomain, ACCOUNT_STATES, type AccountState } from '@/lib/lifecycle/types';

/**
 * GET  /api/lifecycle/accounts — list the customer graph with latest health.
 * POST /api/lifecycle/accounts — create an account manually (or from a lead id).
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const state = searchParams.get('state');
    const search = searchParams.get('q')?.toLowerCase();

    const where: Record<string, unknown> = {};
    if (state) where.state = state;
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { domain: { contains: search } },
        { industry: { contains: search } },
      ];
    }

    const accounts = await db.account.findMany({
      where,
      include: {
        healthSnapshots: { orderBy: { computedAt: 'desc' }, take: 1 },
        _count: { select: { leads: true, people: true, opportunities: true, supportCases: true, productEvents: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });

    return NextResponse.json(
      accounts.map((a) => ({
        id: a.id, name: a.name, domain: a.domain, industry: a.industry, country: a.country,
        state: a.state, tier: a.tier, mrr: a.mrr, renewalDate: a.renewalDate?.toISOString() ?? null,
        createdAt: a.createdAt.toISOString(), updatedAt: a.updatedAt.toISOString(),
        health: a.healthSnapshots[0]
          ? { overall: a.healthSnapshots[0].overall, state: a.healthSnapshots[0].state, computedAt: a.healthSnapshots[0].computedAt.toISOString() }
          : null,
        counts: a._count,
      })),
    );
  } catch (error) {
    console.error('[lifecycle/accounts GET] failed:', error);
    return NextResponse.json({ error: 'Failed to list accounts' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      name?: string; website?: string; industry?: string; country?: string;
      city?: string; employeeCount?: number; state?: string; sourceLeadId?: string;
    };
    const name = body.name?.trim();
    if (!name) return NextResponse.json({ error: 'name is required' }, { status: 400 });

    const domain = normalizeDomain(body.website ?? null);
    if (domain) {
      const existing = await db.account.findUnique({ where: { domain } });
      if (existing) {
        return NextResponse.json({ error: `An account with domain ${domain} already exists: ${existing.name}`, accountId: existing.id }, { status: 409 });
      }
    }

    const state = body.state && ACCOUNT_STATES.includes(body.state as AccountState) ? body.state : 'prospect';
    const account = await db.account.create({
      data: {
        name,
        domain,
        industry: body.industry?.trim() || null,
        country: body.country?.trim() || null,
        city: body.city?.trim() || null,
        employeeCount: body.employeeCount ?? null,
        state,
        sourceLeadId: body.sourceLeadId ?? null,
      },
    });
    await recordEvent({
      eventType: 'account_created', accountId: account.id, entityType: 'account', entityId: account.id,
      actorType: 'user', actorId: null,
      summary: `Account ${account.name} created manually`,
      payload: { domain },
    });
    return NextResponse.json(account, { status: 201 });
  } catch (error) {
    console.error('[lifecycle/accounts POST] failed:', error);
    return NextResponse.json({ error: 'Failed to create account' }, { status: 500 });
  }
}
